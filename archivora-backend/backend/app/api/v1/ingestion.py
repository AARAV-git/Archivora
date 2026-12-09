from typing import Annotated

from fastapi import APIRouter, Depends, File, Header, Request, UploadFile, status

from app.config import get_settings
from app.core.exceptions import PayloadTooLargeError, ValidationFailedError
from app.core.rate_limit import limit_ingest
from app.dependencies import CurrentUser, DbSession
from app.models.enums import JobKind
from app.schemas.ingestion import IngestionResponse, LinkIngestionRequest
from app.services import audit
from app.services.ingestion import screenshot_ingestion, url_ingestion

router = APIRouter(prefix="/ingestions", tags=["ingestion"])

IdempotencyKey = Annotated[str | None, Header(alias="Idempotency-Key", min_length=8, max_length=100)]


def response_for(job, post, reused: bool) -> IngestionResponse:
    prefix = get_settings().api_v1_prefix
    return IngestionResponse(job_id=job.id, content_id=post.id, kind=job.kind, status=job.status, reused=reused,
                             events_url=f"{prefix}/jobs/{job.id}/events", status_url=f"{prefix}/jobs/{job.id}")


@router.post("/link", response_model=IngestionResponse, status_code=status.HTTP_202_ACCEPTED, dependencies=[Depends(limit_ingest)])
def ingest_link(data: LinkIngestionRequest, request: Request, db: DbSession, user: CurrentUser, idempotency_key: IdempotencyKey = None):
    job, post, reused = url_ingestion.submit_link(db, user, data, idempotency_key=idempotency_key)
    if not reused:
        audit.log_action(db, request, user.id, "content.link_submitted", "post", post.id)
    return response_for(job, post, reused)


def read_upload(request: Request, upload: UploadFile, max_mb: int) -> bytes:
    limit = max_mb * 1024 * 1024
    declared = request.headers.get("content-length")
    if declared and declared.isdigit() and int(declared) > limit + 64 * 1024:
        raise PayloadTooLargeError(f"File exceeds the {max_mb} MB limit.", code="file_too_large")
    data = upload.file.read(limit + 1)
    if len(data) > limit:
        raise PayloadTooLargeError(f"File exceeds the {max_mb} MB limit.", code="file_too_large")
    if not data:
        raise ValidationFailedError("The uploaded file is empty.", code="empty_file")
    return data


@router.post("/screenshots", response_model=IngestionResponse, status_code=status.HTTP_202_ACCEPTED, dependencies=[Depends(limit_ingest)])
def ingest_screenshot(request: Request, db: DbSession, user: CurrentUser, file: Annotated[UploadFile, File()],
                      idempotency_key: IdempotencyKey = None):
    data = read_upload(request, file, get_settings().max_image_mb)
    job, post, reused = screenshot_ingestion.submit_screenshot(db, user, filename=file.filename, content_type=file.content_type,
                                                               data=data, idempotency_key=idempotency_key)
    if not reused:
        audit.log_action(db, request, user.id, "content.screenshot_submitted", "post", post.id)
    return response_for(job, post, reused)
