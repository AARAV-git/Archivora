import uuid
from datetime import datetime

import sqlalchemy as sa
from sqlalchemy import func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.enums import AttachmentKind, ExtractionStatus
from app.models.mixins import UUIDPk, enum_col


class Attachment(UUIDPk, Base):
    """A file (PDF, slides, image) attached to a post. The bytes live in R2 (storage_objects)."""
    __tablename__ = "attachments"

    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    post_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("posts.id", ondelete="CASCADE"), index=True, nullable=False)
    storage_object_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("storage_objects.id", ondelete="SET NULL"))
    kind: Mapped[AttachmentKind] = mapped_column(enum_col(AttachmentKind), nullable=False)
    filename: Mapped[str] = mapped_column(sa.String(255), nullable=False)
    content_type: Mapped[str] = mapped_column(sa.String(120), nullable=False)
    size_bytes: Mapped[int] = mapped_column(sa.BigInteger, nullable=False)
    sha256: Mapped[str] = mapped_column(sa.String(64), nullable=False)
    page_count: Mapped[int | None] = mapped_column(sa.Integer)
    extraction_status: Mapped[ExtractionStatus] = mapped_column(enum_col(ExtractionStatus), default=ExtractionStatus.PENDING,
                                                               server_default=ExtractionStatus.PENDING.value, nullable=False)
    extraction_error: Mapped[str | None] = mapped_column(sa.String(500))
    created_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (sa.UniqueConstraint("post_id", "sha256", name="uq_attachments_post_id_sha256"),)
