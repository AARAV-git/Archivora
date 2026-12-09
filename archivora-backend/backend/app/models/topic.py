import uuid

import sqlalchemy as sa
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import Timestamps, UUIDPk


class Topic(UUIDPk, Timestamps, Base):
    """Subcategory inside a domain. user_id IS NULL => system topic."""
    __tablename__ = "topics"

    domain_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("domains.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True)
    slug: Mapped[str] = mapped_column(sa.String(100), nullable=False)
    name: Mapped[str] = mapped_column(sa.String(140), nullable=False)
    description: Mapped[str | None] = mapped_column(sa.String(500))

    __table_args__ = (
        sa.Index("uq_topics_system_slug", "domain_id", "slug", unique=True, postgresql_where=sa.text("user_id IS NULL")),
        sa.Index("uq_topics_user_slug", "domain_id", "user_id", "slug", unique=True, postgresql_where=sa.text("user_id IS NOT NULL")),
    )
