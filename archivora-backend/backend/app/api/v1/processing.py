"""Job status + live progress (Server-Sent Events)."""
from __future__ import annotations

import asyncio
import json
import time
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Header, Query, Request, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import StreamingResponse

from app.api.v1.ingestion import response_for
from app.core.exceptions import NotFoundError, UnauthorizedError
from app.core.rate_limit import limit_default
from app.core.security import decode_token
from app.db.session import get_session_factory
from app.dependencies import CurrentUser, DbSession, Paging
from app.integrations.redis.client import get_async_redis, job_channel
from app.models.enums import ProcessingStatus
from app.repositories import job_repository as jobs
from app.schemas.common import Page
from app.schemas.ingestion import IngestionResponse
from app.schemas.processing import JobDetail, JobEventOut, JobOut, StreamTicket
from app.services import processing
from app.services.ingestion.common import commit_and_enqueue

router = APIRouter(prefix="/jobs", tags=["processing"])

HEARTBEAT_SECONDS = 15
MAX_STREAM_SECONDS = 600


@router.get("", response_model=Page[JobOut], dependencies=[Depends(limit_default)])
def list_jobs(db: DbSession, user: CurrentUser, page: Paging, status_: Annotated[ProcessingStatus | None, Query(alias="status")] = None):
    items, total = jobs.list_for_user(db, user.id, status=status_, limit=page.limit, offset=page.offset)
    return Page(items=[JobOut.model_validate(j) for j in items], total=total, limit=page.limit, offset=page.offset)


@router.get("/{job_id}", response_model=JobDetail, dependencies=[Depends(limit_default)])
def get_job(job_id: uuid.UUID, db: DbSession, user: CurrentUser):
    """Authoritative status straight from PostgreSQL (use this to recover after a dropped stream)."""
    job = processing.get_job_or_404(db, job_id, user.id)
    events = jobs.events_after(db, job.id, 0, limit=500)
    return JobDetail(**JobOut.model_validate(job).model_dump(), events=[JobEventOut.model_validate(e) for e in events])


@router.post("/{job_id}/events-ticket", response_model=StreamTicket, dependencies=[Depends(limit_default)])
def stream_ticket(job_id: uuid.UUID, db: DbSession, user: CurrentUser):
    """Browsers' EventSource cannot send an Authorization header: trade the access token for a
    60-second, single-job ticket and pass THAT in the query string instead."""
    return processing.make_stream_ticket(processing.get_job_or_404(db, job_id, user.id))


@router.post("/{job_id}/retry", response_model=IngestionResponse, status_code=status.HTTP_202_ACCEPTED, dependencies=[Depends(limit_default)])
def retry_job(job_id: uuid.UUID, db: DbSession, user: CurrentUser):
    from app.core.exceptions import ConflictError
    from app.models.content import Post

    job = processing.get_job_or_404(db, job_id, user.id)
    if job.status in (ProcessingStatus.PENDING, ProcessingStatus.PROCESSING, ProcessingStatus.COMPLETED):
        raise ConflictError("This job cannot be retried in its current state.", code="job_not_retryable")
    processing.reset_for_retry(job)
    processing.emit(db, job, stage="queued", status="queued", message="Retry queued.", progress=1)
    commit_and_enqueue(db, job)
    return response_for(job, db.get(Post, job.post_id), False)


# --- SSE ----------------------------------------------------------------------
def _authenticate_stream(job_id: uuid.UUID, authorization: str | None, ticket: str | None) -> uuid.UUID:
    """Accepts either `Authorization: Bearer <access>` or `?ticket=<sse ticket>` scoped to this job."""
    if authorization and authorization.lower().startswith("bearer "):
        return uuid.UUID(decode_token(authorization[7:].strip(), "access")["sub"])
    if ticket:
        claims = decode_token(ticket, "sse")
        if claims.get("job") != str(job_id):
            raise UnauthorizedError("Ticket is not valid for this job.", code="invalid_token")
        return uuid.UUID(claims["sub"])
    raise UnauthorizedError("Not authenticated.", code="not_authenticated")


def _fetch_batch(job_id: uuid.UUID, user_id: uuid.UUID, after: int):
    db = get_session_factory()()
    try:
        job = jobs.get_for_user(db, job_id, user_id)
        if job is None:
            return None
        events = [{"id": e.id, "stage": e.stage, "status": e.status, "message": e.message, "progress": e.progress,
                   "data": e.data, "created_at": e.created_at.isoformat()} for e in jobs.events_after(db, job_id, after)]
        return events, job.status.value, job.status.is_terminal
    finally:
        db.close()


def _sse(event: str, data: dict, event_id: int | None = None) -> str:
    head = f"id: {event_id}\n" if event_id is not None else ""
    return f"{head}event: {event}\ndata: {json.dumps(data, default=str)}\n\n"


@router.get("/{job_id}/events")
async def job_events(job_id: uuid.UUID, request: Request, ticket: str | None = None,
                     authorization: Annotated[str | None, Header()] = None,
                     last_event_id: Annotated[str | None, Header(alias="Last-Event-ID")] = None):
    user_id = _authenticate_stream(job_id, authorization, ticket)
    after = int(last_event_id) if last_event_id and last_event_id.isdigit() else 0
    first = await run_in_threadpool(_fetch_batch, job_id, user_id, after)
    if first is None:
        raise NotFoundError("Job not found.")

    async def generator():
        redis = get_async_redis()
        pubsub = redis.pubsub()
        listening = False
        try:
            try:
                await pubsub.subscribe(job_channel(job_id))
                listening = True
            except Exception:
                listening = False  # fall back to polling the database
            yield "retry: 3000\n\n"
            cursor, started, last_beat = after, time.monotonic(), time.monotonic()
            batch = first
            while True:
                if batch is None:
                    batch = await run_in_threadpool(_fetch_batch, job_id, user_id, cursor)
                    if batch is None:
                        break
                events, status_value, terminal = batch
                batch = None
                for ev in events:
                    cursor = ev["id"]
                    yield _sse("progress", ev, ev["id"])
                if terminal and not events:
                    yield _sse("done", {"status": status_value})
                    break
                if time.monotonic() - started > MAX_STREAM_SECONDS:
                    yield _sse("timeout", {"message": "Reconnect to continue."})
                    break
                if await request.is_disconnected():
                    break
                if events:
                    continue  # more may already be waiting
                if listening:
                    try:
                        await pubsub.get_message(ignore_subscribe_messages=True, timeout=1.0)
                    except Exception:
                        listening = False
                        await asyncio.sleep(1)
                else:
                    await asyncio.sleep(1)
                if time.monotonic() - last_beat > HEARTBEAT_SECONDS:
                    last_beat = time.monotonic()
                    yield ": ping\n\n"
        finally:
            try:
                await pubsub.aclose()
                await redis.aclose()
            except Exception:
                pass

    return StreamingResponse(generator(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no", "Connection": "keep-alive"})
