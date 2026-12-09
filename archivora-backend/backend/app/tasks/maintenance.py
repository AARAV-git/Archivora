"""Periodic housekeeping (Celery beat): stuck jobs, R2/DB reconciliation, expired refresh tokens."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from app.db.session import session_scope
from app.models.enums import ProcessingStatus
from app.repositories import job_repository as jobs
from app.repositories import user_repository as users
from app.services import processing
from app.tasks.celery_app import celery_app

log = logging.getLogger(__name__)


@celery_app.task(name="archivora.maintenance.sweep_stuck_jobs")
def sweep_stuck_jobs(minutes: int = 20, max_attempts: int = 3) -> int:
    from app.tasks.orchestrator import enqueue_pipeline

    cutoff = datetime.now(timezone.utc) - timedelta(minutes=minutes)
    n = 0
    with session_scope() as db:
        for job in jobs.stuck_jobs(db, cutoff):
            job.attempts += 1
            if job.attempts > max_attempts:
                processing.finish_job(db, job, ProcessingStatus.FAILED, message="Processing timed out. You can retry.",
                                      code="timeout", error="Processing timed out.")
                continue
            processing.reset_for_retry(job)
            db.commit()
            job.celery_task_id = enqueue_pipeline(job)
            n += 1
    return n


@celery_app.task(name="archivora.maintenance.reconcile_storage")
def reconcile_storage() -> dict:
    from app.services.storage_reconciliation import reconcile

    with session_scope() as db:
        return reconcile(db)


@celery_app.task(name="archivora.maintenance.purge_expired_tokens")
def purge_expired_tokens() -> int:
    with session_scope() as db:
        return users.purge_expired_tokens(db)
