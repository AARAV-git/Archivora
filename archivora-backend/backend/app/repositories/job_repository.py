from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.enums import JobKind, ProcessingStatus
from app.models.processing_job import ProcessingEvent, ProcessingJob


def create(db: Session, *, user_id, post_id, kind: JobKind, idempotency_key: str | None = None, options: dict | None = None) -> ProcessingJob:
    job = ProcessingJob(user_id=user_id, post_id=post_id, kind=kind, idempotency_key=idempotency_key, options=options or {})
    db.add(job)
    db.flush()
    return job


def get(db: Session, job_id: uuid.UUID, *, for_update: bool = False) -> ProcessingJob | None:
    stmt = select(ProcessingJob).where(ProcessingJob.id == job_id)
    if for_update:
        stmt = stmt.with_for_update()
    return db.scalar(stmt)


def get_for_user(db: Session, job_id: uuid.UUID, user_id: uuid.UUID) -> ProcessingJob | None:
    return db.scalar(select(ProcessingJob).where(ProcessingJob.id == job_id, ProcessingJob.user_id == user_id))


def get_by_idempotency_key(db: Session, user_id: uuid.UUID, key: str) -> ProcessingJob | None:
    return db.scalar(select(ProcessingJob).where(ProcessingJob.user_id == user_id, ProcessingJob.idempotency_key == key))


def latest_for_post(db: Session, post_id: uuid.UUID) -> ProcessingJob | None:
    return db.scalar(select(ProcessingJob).where(ProcessingJob.post_id == post_id)
                     .order_by(ProcessingJob.created_at.desc()).limit(1))


def list_for_user(db: Session, user_id: uuid.UUID, *, status: ProcessingStatus | None, limit: int, offset: int):
    cond = [ProcessingJob.user_id == user_id]
    if status:
        cond.append(ProcessingJob.status == status)
    total = db.scalar(select(func.count()).select_from(ProcessingJob).where(*cond)) or 0
    rows = db.scalars(select(ProcessingJob).where(*cond).order_by(ProcessingJob.created_at.desc()).limit(limit).offset(offset)).all()
    return list(rows), total


def count_today(db: Session, user_id: uuid.UUID) -> int:
    midnight = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    return db.scalar(select(func.count()).select_from(ProcessingJob).where(
        ProcessingJob.user_id == user_id, ProcessingJob.created_at >= midnight)) or 0


# --- events -----------------------------------------------------------------
def add_event(db: Session, *, job_id, stage: str, status: str, message: str, progress: int, data: dict | None = None) -> ProcessingEvent:
    ev = ProcessingEvent(job_id=job_id, stage=stage, status=status, message=message[:500], progress=progress, data=data or {})
    db.add(ev)
    db.flush()
    return ev


def events_after(db: Session, job_id: uuid.UUID, after_id: int = 0, limit: int = 200) -> list[ProcessingEvent]:
    return list(db.scalars(select(ProcessingEvent).where(ProcessingEvent.job_id == job_id, ProcessingEvent.id > after_id)
                           .order_by(ProcessingEvent.id).limit(limit)).all())


def stuck_jobs(db: Session, older_than: datetime) -> list[ProcessingJob]:
    return list(db.scalars(select(ProcessingJob).where(
        ProcessingJob.status.in_([ProcessingStatus.PENDING, ProcessingStatus.PROCESSING]),
        ProcessingJob.updated_at < older_than)).all())
