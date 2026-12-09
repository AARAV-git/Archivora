from __future__ import annotations

import logging
import uuid

from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import RateLimitedError, ServiceUnavailableError
from app.models.enums import ProcessingStatus
from app.models.processing_job import ProcessingJob
from app.repositories import content_repository, job_repository
from app.services import processing

log = logging.getLogger(__name__)


def check_quotas(db: Session, user_id: uuid.UUID) -> None:
    s = get_settings()
    if job_repository.count_today(db, user_id) >= s.daily_ingestion_limit:
        raise RateLimitedError("Daily processing limit reached. Try again tomorrow.", code="quota_exceeded",
                               details={"daily_limit": s.daily_ingestion_limit})
    if content_repository.count_posts(db, user_id) >= s.max_posts_per_user:
        raise RateLimitedError("Your library has reached its maximum size.", code="quota_exceeded")


def commit_and_enqueue(db: Session, job: ProcessingJob) -> None:
    """Commit first so the worker can see the rows, then queue. If the queue is down, fail the job cleanly."""
    from app.tasks.orchestrator import enqueue_pipeline

    db.commit()
    try:
        job.celery_task_id = enqueue_pipeline(job)
        db.commit()
    except Exception as exc:
        log.exception("could not enqueue pipeline", extra={"job_id": str(job.id)})
        job.halted = True
        processing.finish_job(db, job, ProcessingStatus.FAILED, message="Processing could not be started. Please retry.",
                              code="queue_unavailable", error="The processing queue is unavailable.")
        raise ServiceUnavailableError("Processing is temporarily unavailable. Please retry in a moment.", code="queue_unavailable") from exc
