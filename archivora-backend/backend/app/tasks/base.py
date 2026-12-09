"""Shared stage runner: idempotency guard, retries, failure classification, state transitions."""
from __future__ import annotations

import logging
import uuid
from collections.abc import Callable

from celery.exceptions import SoftTimeLimitExceeded

from app.config import get_settings
from app.core.exceptions import ContentRestrictedError, PermanentError, TransientError
from app.db.session import session_scope
from app.models.content import Post
from app.models.enums import ProcessingStatus, Stage, StepStatus
from app.repositories import job_repository as jobs
from app.services import processing

log = logging.getLogger(__name__)

# (message, data, skipped)
StageResult = tuple[str, dict | None, bool]
StageFn = Callable[[object, object, Post], StageResult]

FATAL_STAGES = {Stage.FETCH, Stage.EXTRACT}  # without text there is nothing to save; later stages degrade gracefully


def run_stage(task, job_id: str, stage: Stage, start_message: str, work: StageFn) -> None:
    jid = uuid.UUID(job_id)
    with session_scope() as db:
        job = jobs.get(db, jid)
        if job is None:
            return
        if job.halted or job.status == ProcessingStatus.FAILED:
            return
        if processing.step_status(job, stage) in (StepStatus.COMPLETED.value, StepStatus.SKIPPED.value):
            return  # already done (redelivery / retry of the whole chain)
        post = db.get(Post, job.post_id)
        if post is None:  # user deleted the post while it was queued
            return
        processing.start_stage(db, job, stage, start_message)
        try:
            message, data, skipped = work(db, job, post)
            processing.complete_stage(db, job, stage, message, data=data, skipped=skipped)
        except ContentRestrictedError as exc:
            db.rollback()
            _restricted(db, jid, stage, exc)
        except (TransientError, SoftTimeLimitExceeded) as exc:
            db.rollback()
            retries = task.request.retries
            if retries < get_settings().task_max_retries and not task.request.is_eager:
                job = jobs.get(db, jid)
                job.attempts += 1
                processing.emit(db, job, stage=stage.value, status="retrying", message="Temporary problem, retrying shortly.",
                                data={"attempt": retries + 1})
                raise task.retry(exc=exc, countdown=min(5 * 2 ** retries, 120))
            _fail(db, jid, stage, "temporary_failure", "An external service stayed unavailable. Please retry later.")
        except PermanentError as exc:
            db.rollback()
            _fail(db, jid, stage, exc.code, str(exc))
        except Exception:
            db.rollback()
            log.exception("unexpected error in stage", extra={"job_id": job_id, "stage": stage.value})
            _fail(db, jid, stage, "internal_error", "An unexpected error occurred while processing.")


def _fail(db, jid, stage: Stage, code: str, message: str) -> None:
    job = jobs.get(db, jid)
    fatal = stage in FATAL_STAGES
    processing.fail_stage(db, job, stage, code=code, message=message, fatal=fatal)
    if fatal:
        processing.finish_job(db, job, ProcessingStatus.FAILED, message=message, code=code, error=message)


def _restricted(db, jid, stage: Stage, exc: ContentRestrictedError) -> None:
    job = jobs.get(db, jid)
    processing.fail_stage(db, job, stage, code=exc.code, message=str(exc), fatal=True)
    post = db.get(Post, job.post_id)
    if post is not None:
        post.needs_review, post.review_reason = True, "content_restricted"
    processing.finish_job(db, job, ProcessingStatus.REVIEW_REQUIRED, message="LinkedIn did not share this post. Paste its text to continue.",
                          code=exc.code, error=str(exc))
