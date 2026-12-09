import uuid
from datetime import datetime

import sqlalchemy as sa
from sqlalchemy import func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.enums import JobKind, ProcessingStatus
from app.models.mixins import Timestamps, UUIDPk, enum_col


class ProcessingJob(UUIDPk, Timestamps, Base):
    """PostgreSQL is the authoritative record of processing state (Redis only carries wake-ups)."""
    __tablename__ = "processing_jobs"

    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    post_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("posts.id", ondelete="CASCADE"), index=True, nullable=False)
    kind: Mapped[JobKind] = mapped_column(enum_col(JobKind), nullable=False)
    status: Mapped[ProcessingStatus] = mapped_column(enum_col(ProcessingStatus), default=ProcessingStatus.PENDING,
                                                    server_default=ProcessingStatus.PENDING.value, nullable=False)
    current_stage: Mapped[str | None] = mapped_column(sa.String(32))
    progress: Mapped[int] = mapped_column(sa.Integer, default=0, server_default="0", nullable=False)
    step_states: Mapped[dict] = mapped_column(JSONB, default=dict, server_default=sa.text("'{}'::jsonb"), nullable=False)
    halted: Mapped[bool] = mapped_column(sa.Boolean, default=False, server_default=sa.false(), nullable=False)
    error_code: Mapped[str | None] = mapped_column(sa.String(60))
    error_message: Mapped[str | None] = mapped_column(sa.String(1000))
    attempts: Mapped[int] = mapped_column(sa.Integer, default=0, server_default="0", nullable=False)
    idempotency_key: Mapped[str | None] = mapped_column(sa.String(100))
    celery_task_id: Mapped[str | None] = mapped_column(sa.String(64))
    options: Mapped[dict] = mapped_column(JSONB, default=dict, server_default=sa.text("'{}'::jsonb"), nullable=False)
    started_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))

    __table_args__ = (
        sa.Index("ix_processing_jobs_user_created", "user_id", sa.text("created_at DESC")),
        sa.Index("ix_processing_jobs_status", "status"),
        sa.Index("uq_processing_jobs_user_idempotency", "user_id", "idempotency_key", unique=True,
                 postgresql_where=sa.text("idempotency_key IS NOT NULL")),
    )


class ProcessingEvent(Base):
    """Append-only progress log. Powers SSE replay after a reconnect (Last-Event-ID)."""
    __tablename__ = "processing_events"

    id: Mapped[int] = mapped_column(sa.BigInteger, sa.Identity(), primary_key=True)
    job_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("processing_jobs.id", ondelete="CASCADE"), index=True, nullable=False)
    stage: Mapped[str] = mapped_column(sa.String(32), nullable=False)
    status: Mapped[str] = mapped_column(sa.String(32), nullable=False)
    message: Mapped[str] = mapped_column(sa.String(500), nullable=False)
    progress: Mapped[int] = mapped_column(sa.Integer, default=0, server_default="0", nullable=False)
    data: Mapped[dict] = mapped_column(JSONB, default=dict, server_default=sa.text("'{}'::jsonb"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=func.now(), nullable=False)
