"""The saved LinkedIn post. The blueprint calls the table `posts`; the Python module is content.py
(matches the folder tree and the /content API). Decision: table = posts, class = Post."""
import uuid
from datetime import datetime

import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import TSVECTOR
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base
from app.models.analysis import Analysis
from app.models.attachment import Attachment
from app.models.domain import Domain
from app.models.enums import ClassificationSource, ProcessingStatus
from app.models.mixins import Timestamps, UUIDPk, enum_col
from app.models.source import Source
from app.models.tag import Tag
from app.models.topic import Topic


class Post(UUIDPk, Timestamps, Base):
    __tablename__ = "posts"

    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str | None] = mapped_column(sa.String(300))
    author_name: Mapped[str | None] = mapped_column(sa.String(200))
    author_headline: Mapped[str | None] = mapped_column(sa.String(400))
    author_profile_url: Mapped[str | None] = mapped_column(sa.String(500))
    posted_at: Mapped[datetime | None] = mapped_column(sa.DateTime(timezone=True))
    text_content: Mapped[str | None] = mapped_column(sa.Text)
    visual_description: Mapped[str | None] = mapped_column(sa.Text)  # what diagrams / images in a screenshot show
    language: Mapped[str | None] = mapped_column(sa.String(16))
    content_hash: Mapped[str | None] = mapped_column(sa.String(64))  # sha256 of normalised text
    status: Mapped[ProcessingStatus] = mapped_column(enum_col(ProcessingStatus), default=ProcessingStatus.PENDING,
                                                    server_default=ProcessingStatus.PENDING.value, nullable=False)

    domain_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("domains.id", ondelete="SET NULL"))
    topic_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("topics.id", ondelete="SET NULL"))
    classification_confidence: Mapped[float | None] = mapped_column(sa.Float)
    classification_source: Mapped[ClassificationSource | None] = mapped_column(enum_col(ClassificationSource))

    needs_review: Mapped[bool] = mapped_column(sa.Boolean, default=False, server_default=sa.false(), nullable=False)
    review_reason: Mapped[str | None] = mapped_column(sa.String(200))
    duplicate_of_id: Mapped[uuid.UUID | None] = mapped_column(sa.ForeignKey("posts.id", ondelete="SET NULL"))
    duplicate_score: Mapped[float | None] = mapped_column(sa.Float)

    search_vector = mapped_column(TSVECTOR)  # maintained by content_repository.refresh_search_vector()

    domain: Mapped[Domain | None] = relationship(lazy="joined", foreign_keys=[domain_id])
    topic: Mapped[Topic | None] = relationship(lazy="joined", foreign_keys=[topic_id])
    source: Mapped[Source | None] = relationship(uselist=False, lazy="selectin", cascade="all, delete-orphan", passive_deletes=True)
    attachments: Mapped[list[Attachment]] = relationship(lazy="selectin", cascade="all, delete-orphan", passive_deletes=True,
                                                        order_by=Attachment.created_at)
    tags: Mapped[list[Tag]] = relationship(secondary="post_tags", viewonly=True, lazy="selectin", order_by=Tag.name)
    current_analysis: Mapped[Analysis | None] = relationship(
        primaryjoin="and_(Post.id == Analysis.post_id, Analysis.is_current.is_(True))",
        viewonly=True, uselist=False, lazy="selectin")

    __table_args__ = (
        sa.Index("ix_posts_user_created", "user_id", sa.text("created_at DESC")),
        sa.Index("ix_posts_user_domain", "user_id", "domain_id"),
        sa.Index("ix_posts_user_topic", "user_id", "topic_id"),
        sa.Index("ix_posts_user_status", "user_id", "status"),
        sa.Index("ix_posts_user_content_hash", "user_id", "content_hash"),
        sa.Index("ix_posts_search_vector", "search_vector", postgresql_using="gin"),
    )
