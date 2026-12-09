import uuid
from datetime import datetime

import sqlalchemy as sa
from sqlalchemy import func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import UUIDPk


class Analysis(UUIDPk, Base):
    """AI result for a post. History is kept; exactly one row per post has is_current = true."""
    __tablename__ = "analyses"

    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    post_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("posts.id", ondelete="CASCADE"), index=True, nullable=False)
    version: Mapped[int] = mapped_column(sa.Integer, default=1, server_default="1", nullable=False)
    is_current: Mapped[bool] = mapped_column(sa.Boolean, default=True, server_default=sa.true(), nullable=False)
    summary: Mapped[str] = mapped_column(sa.Text, nullable=False)
    key_points: Mapped[list] = mapped_column(JSONB, default=list, server_default=sa.text("'[]'::jsonb"), nullable=False)
    tags: Mapped[list] = mapped_column(JSONB, default=list, server_default=sa.text("'[]'::jsonb"), nullable=False)
    entities: Mapped[list] = mapped_column(JSONB, default=list, server_default=sa.text("'[]'::jsonb"), nullable=False)
    content_type: Mapped[str | None] = mapped_column(sa.String(40))
    language: Mapped[str | None] = mapped_column(sa.String(16))
    suggested_domain: Mapped[str | None] = mapped_column(sa.String(120))
    suggested_topic: Mapped[str | None] = mapped_column(sa.String(140))
    confidence: Mapped[float | None] = mapped_column(sa.Float)
    model: Mapped[str | None] = mapped_column(sa.String(80))
    prompt_version: Mapped[str | None] = mapped_column(sa.String(20))
    prompt_tokens: Mapped[int | None] = mapped_column(sa.Integer)
    output_tokens: Mapped[int | None] = mapped_column(sa.Integer)
    raw_output: Mapped[dict | None] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        sa.Index("uq_analyses_current_per_post", "post_id", unique=True, postgresql_where=sa.text("is_current")),
    )
