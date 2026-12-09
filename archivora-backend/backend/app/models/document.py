import uuid
from datetime import datetime

import sqlalchemy as sa
from sqlalchemy import func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.enums import DocumentKind
from app.models.mixins import UUIDPk, enum_col


class Document(UUIDPk, Base):
    """Text extracted from one input (screenshot OCR, fetched post text, a PDF, a deck...)."""
    __tablename__ = "documents"

    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    post_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("posts.id", ondelete="CASCADE"), index=True, nullable=False)
    attachment_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("attachments.id", ondelete="CASCADE"), index=True)
    kind: Mapped[DocumentKind] = mapped_column(enum_col(DocumentKind), nullable=False)
    text: Mapped[str] = mapped_column(sa.Text, nullable=False)
    char_count: Mapped[int] = mapped_column(sa.Integer, nullable=False)
    page_count: Mapped[int | None] = mapped_column(sa.Integer)
    extraction_method: Mapped[str] = mapped_column(sa.String(40), nullable=False)
    confidence: Mapped[float | None] = mapped_column(sa.Float)
    details: Mapped[dict] = mapped_column(JSONB, default=dict, server_default=sa.text("'{}'::jsonb"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=func.now(), nullable=False)
