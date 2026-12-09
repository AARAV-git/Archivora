"""Job / stage state machine. PostgreSQL is authoritative; each change commits immediately so the
SSE stream (and a reconnecting client) can always read the truth from the database."""
from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.core.security import create_sse_ticket
from app.integrations.redis.client import publish_job_wakeup
from app.models.content import Post
from app.models.enums import STAGE_PROGRESS, ProcessingStatus, Stage, StepStatus
from app.models.processing_job import ProcessingJob
from app.repositories import job_repository as jobs
from app.config import get_settings


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _set_step(job: ProcessingJob, stage: str, **fields) -> None:
    states = dict(job.step_states or {})
    cur = dict(states.get(stage, {}))
    cur.update(fields)
    states[stage] = cur
    job.step_states = states  # reassign: JSONB columns are not mutation-tracked


def emit(db: Session, job: ProcessingJob, *, stage: str, status: str, message: str, progress: int | None = None, data: dict | None = None) -> None:
    if progress is not None:
        job.progress = max(job.progress, progress)
    jobs.add_event(db, job_id=job.id, stage=stage, status=status, message=message, progress=job.progress, data=data)
    db.commit()
    publish_job_wakeup(job.id)


def step_status(job: ProcessingJob, stage: Stage) -> str | None:
    return (job.step_states or {}).get(stage.value, {}).get("status")


def start_stage(db: Session, job: ProcessingJob, stage: Stage, message: str) -> None:
    if job.started_at is None:
        job.started_at = datetime.now(timezone.utc)
    job.status = ProcessingStatus.PROCESSING
    job.current_stage = stage.value
    attempts = (job.step_states or {}).get(stage.value, {}).get("attempts", 0) + 1
    _set_step(job, stage.value, status=StepStatus.RUNNING.value, started_at=_now(), attempts=attempts)
    _sync_post(db, job, ProcessingStatus.PROCESSING)
    emit(db, job, stage=stage.value, status="started", message=message)


def complete_stage(db: Session, job: ProcessingJob, stage: Stage, message: str, *, data: dict | None = None, skipped: bool = False) -> None:
    _set_step(job, stage.value, status=(StepStatus.SKIPPED if skipped else StepStatus.COMPLETED).value, finished_at=_now(), error=None)
    emit(db, job, stage=stage.value, status="skipped" if skipped else "completed", message=message,
         progress=STAGE_PROGRESS[stage], data=data)


def fail_stage(db: Session, job: ProcessingJob, stage: Stage, *, code: str, message: str, fatal: bool) -> None:
    _set_step(job, stage.value, status=StepStatus.FAILED.value, finished_at=_now(), error={"code": code, "message": message[:300]})
    if fatal:
        job.halted = True
        job.error_code, job.error_message = code, message[:1000]
    emit(db, job, stage=stage.value, status="failed", message=message[:300], data={"code": code, "fatal": fatal})


def finish_job(db: Session, job: ProcessingJob, status: ProcessingStatus, *, message: str, code: str | None = None, error: str | None = None) -> None:
    job.status = status
    job.finished_at = datetime.now(timezone.utc)
    job.current_stage = Stage.FINALIZE.value
    if status == ProcessingStatus.COMPLETED:
        job.progress = 100
    if code:
        job.error_code = code
    if error:
        job.error_message = error[:1000]
    _sync_post(db, job, status)
    emit(db, job, stage=Stage.FINALIZE.value, status=status.value, message=message, progress=100 if status != ProcessingStatus.FAILED else None,
         data={"final": True, "status": status.value})


def _sync_post(db: Session, job: ProcessingJob, status: ProcessingStatus) -> None:
    post = db.get(Post, job.post_id)
    if post is not None:
        post.status = status


def reset_for_retry(job: ProcessingJob, *, only_failed: bool = True) -> None:
    states = {}
    for k, v in (job.step_states or {}).items():
        if only_failed and v.get("status") in (StepStatus.COMPLETED.value, StepStatus.SKIPPED.value):
            states[k] = v
    job.step_states = states
    job.halted = False
    job.error_code = job.error_message = None
    job.finished_at = None
    job.status = ProcessingStatus.PENDING
    job.progress = 0


# --- API-facing helpers -------------------------------------------------------
def get_job_or_404(db: Session, job_id: uuid.UUID, user_id: uuid.UUID) -> ProcessingJob:
    job = jobs.get_for_user(db, job_id, user_id)
    if not job:
        raise NotFoundError("Job not found.")
    return job


def make_stream_ticket(job: ProcessingJob) -> dict:
    s = get_settings()
    return {"ticket": create_sse_ticket(job.user_id, job.id), "expires_in": s.sse_ticket_seconds,
            "stream_url": f"{s.api_v1_prefix}/jobs/{job.id}/events"}
