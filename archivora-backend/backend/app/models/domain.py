import uuid

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import Timestamps, UUIDPk


class Domain(UUIDPk, Timestamps, Base):
    """Top-level category. user_id IS NULL => system domain shared by everyone (seeded)."""
    __tablename__ = "domains"

    user_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    slug: Mapped[str] = mapped_column(sa.String(80), nullable=False)
    name: Mapped[str] = mapped_column(sa.String(120), nullable=False)
    description: Mapped[str | None] = mapped_column(sa.String(500))
    sort_order: Mapped[int] = mapped_column(sa.Integer, default=0, server_default="0", nullable=False)

    __table_args__ = (
        sa.Index("uq_domains_system_slug", "slug", unique=True, postgresql_where=sa.text("user_id IS NULL")),
        sa.Index("uq_domains_user_slug", "user_id", "slug", unique=True, postgresql_where=sa.text("user_id IS NOT NULL")),
    )
