import uuid
from datetime import datetime

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.enums import FetchStatus, SourceKind
from app.models.mixins import Timestamps, UUIDPk, enum_col


class Source(UUIDPk, Timestamps, Base):
    """Where a post came from: a LinkedIn URL or an uploaded screenshot."""
    __tablename__ = "sources"

    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    post_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("posts.id", ondelete="CASCADE"), unique=True, nullable=False)
    kind: Mapped[SourceKind] = mapped_column(enum_col(SourceKind), nullable=False)
    url: Mapped[str | None] = mapped_column(sa.String(2000))
    canonical_url: Mapped[str | None] = mapped_column(sa.String(2000))
    external_id: Mapped[str | None] = mapped_column(sa.String(64))  # LinkedIn activity / ugcPost id
    fetch_status: Mapped[FetchStatus] = mapped_column(enum_col(FetchStatus), default=FetchStatus.NOT_APPLICABLE,
                                                     server_default=FetchStatus.NOT_APPLICABLE.value, nullable=False)
    http_status: Mapped[int | None] = mapped_column(sa.Integer)
    fetched_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    raw_metadata: Mapped[dict] = mapped_column(JSONB, default=dict, server_default=sa.text("'{}'::jsonb"), nullable=False)
    storage_object_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("storage_objects.id", ondelete="SET NULL"))
    image_sha256: Mapped[str | None] = mapped_column(sa.String(64))

    __table_args__ = (
        sa.Index("uq_sources_user_canonical_url", "user_id", "canonical_url", unique=True,
                 postgresql_where=sa.text("canonical_url IS NOT NULL")),
        sa.Index("uq_sources_user_image_sha256", "user_id", "image_sha256", unique=True,
                 postgresql_where=sa.text("image_sha256 IS NOT NULL")),
    )
