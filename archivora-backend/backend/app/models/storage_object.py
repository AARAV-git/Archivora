import uuid
from datetime import datetime

import sqlalchemy as sa
from sqlalchemy import func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.enums import StorageKind, StorageStatus
from app.models.mixins import UUIDPk, enum_col


class StorageObject(UUIDPk, Base):
    """DB record for a file that lives in Cloudflare R2 (Neon and R2 cannot share a transaction,
    so `status` + reconciliation script keep them consistent)."""
    __tablename__ = "storage_objects"

    # SET NULL (not CASCADE): if an account is deleted before R2 cleanup succeeds, the row survives
    # as an orphan record that scripts/reconcile_storage.py can finish deleting.
    user_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="SET NULL"), index=True)
    post_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("posts.id", ondelete="SET NULL"), index=True)
    kind: Mapped[StorageKind] = mapped_column(enum_col(StorageKind), nullable=False)
    bucket: Mapped[str] = mapped_column(sa.String(120), nullable=False)
    key: Mapped[str] = mapped_column(sa.String(500), nullable=False)
    original_filename: Mapped[str | None] = mapped_column(sa.String(255))
    content_type: Mapped[str] = mapped_column(sa.String(120), nullable=False)
    size_bytes: Mapped[int] = mapped_column(sa.BigInteger, nullable=False)
    sha256: Mapped[str] = mapped_column(sa.String(64), nullable=False)
    status: Mapped[StorageStatus] = mapped_column(enum_col(StorageStatus), default=StorageStatus.UPLOADING,
                                                 server_default=StorageStatus.UPLOADING.value, nullable=False)
    created_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=func.now(), nullable=False)
    uploaded_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))

    __table_args__ = (
        sa.UniqueConstraint("bucket", "key", name="uq_storage_objects_bucket_key"),
        sa.Index("ix_storage_objects_status_created", "status", "created_at"),
    )
