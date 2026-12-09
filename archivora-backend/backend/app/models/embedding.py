import uuid
from datetime import datetime

import sqlalchemy as sa
from pgvector.sqlalchemy import Vector
from sqlalchemy import func
from sqlalchemy.orm import Mapped, mapped_column

from app.config import get_settings
from app.db.base import Base

EMBEDDING_DIM = get_settings().embedding_dim


class Embedding(Base):
    """One vector per text chunk. chunk_index 0 is the 'overview' (title + summary + tags)."""
    __tablename__ = "embeddings"

    id: Mapped[int] = mapped_column(sa.BigInteger, sa.Identity(), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    post_id: Mapped[uuid.UUID] = mapped_column(sa.ForeignKey("posts.id", ondelete="CASCADE"), nullable=False)
    chunk_index: Mapped[int] = mapped_column(sa.Integer, nullable=False)
    chunk_text: Mapped[str] = mapped_column(sa.Text, nullable=False)
    embedding = mapped_column(Vector(EMBEDDING_DIM), nullable=False)
    model: Mapped[str] = mapped_column(sa.String(80), nullable=False)
    created_at: Mapped[datetime] = mapped_column(sa.DateTime(timezone=True), server_default=func.now(), nullable=False)

    __table_args__ = (
        sa.UniqueConstraint("post_id", "chunk_index", name="uq_embeddings_post_id_chunk_index"),
        sa.Index("ix_embeddings_embedding_hnsw", "embedding", postgresql_using="hnsw",
                 postgresql_with={"m": 16, "ef_construction": 64}, postgresql_ops={"embedding": "vector_cosine_ops"}),
    )
