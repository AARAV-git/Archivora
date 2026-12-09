"""Posts and everything hanging off them: sources, attachments, documents, analyses, embeddings."""
from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import and_, delete, exists, func, select, text, update
from sqlalchemy.dialects.postgresql import REGCONFIG
from sqlalchemy import cast
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.analysis import Analysis
from app.models.attachment import Attachment
from app.models.content import Post
from app.models.document import Document
from app.models.embedding import Embedding
from app.models.enums import ProcessingStatus, SourceKind
from app.models.source import Source
from app.models.tag import PostTag, Tag


@dataclass
class PostFilters:
    domain_id: uuid.UUID | None = None
    topic_id: uuid.UUID | None = None
    tag: str | None = None  # slug
    status: ProcessingStatus | None = None
    needs_review: bool | None = None
    source_kind: SourceKind | None = None
    created_from: datetime | None = None
    created_to: datetime | None = None
    duplicates_only: bool = False

    def conditions(self, user_id: uuid.UUID) -> list:
        c = [Post.user_id == user_id]
        if self.domain_id:
            c.append(Post.domain_id == self.domain_id)
        if self.topic_id:
            c.append(Post.topic_id == self.topic_id)
        if self.status:
            c.append(Post.status == self.status)
        if self.needs_review is not None:
            c.append(Post.needs_review == self.needs_review)
        if self.created_from:
            c.append(Post.created_at >= self.created_from)
        if self.created_to:
            c.append(Post.created_at <= self.created_to)
        if self.duplicates_only:
            c.append(Post.duplicate_of_id.is_not(None))
        if self.tag:
            c.append(exists().where(PostTag.post_id == Post.id, PostTag.tag_id == Tag.id, Tag.slug == self.tag, Tag.user_id == user_id))
        if self.source_kind:
            c.append(exists().where(Source.post_id == Post.id, Source.kind == self.source_kind))
        return c


# --- posts ------------------------------------------------------------------
def create_post(db: Session, **fields) -> Post:
    post = Post(**fields)
    db.add(post)
    db.flush()
    return post


def get_post(db: Session, post_id: uuid.UUID, user_id: uuid.UUID | None = None) -> Post | None:
    stmt = select(Post).where(Post.id == post_id)
    if user_id is not None:
        stmt = stmt.where(Post.user_id == user_id)
    return db.scalar(stmt.execution_options(populate_existing=True))


def get_posts_by_ids(db: Session, ids: list[uuid.UUID], user_id: uuid.UUID) -> dict[uuid.UUID, Post]:
    if not ids:
        return {}
    rows = db.scalars(select(Post).where(Post.id.in_(ids), Post.user_id == user_id)).unique().all()
    return {p.id: p for p in rows}


_SORTS = {"created_at": Post.created_at, "posted_at": Post.posted_at, "title": Post.title}


def list_posts(db: Session, user_id: uuid.UUID, flt: PostFilters, *, sort: str = "created_at", desc: bool = True,
               limit: int = 20, offset: int = 0) -> tuple[list[Post], int]:
    cond = flt.conditions(user_id)
    total = db.scalar(select(func.count()).select_from(Post).where(*cond)) or 0
    col = _SORTS.get(sort, Post.created_at)
    order = (col.desc().nulls_last() if desc else col.asc().nulls_last(), Post.id)
    rows = db.scalars(select(Post).where(*cond).order_by(*order).limit(limit).offset(offset)).unique().all()
    return list(rows), total


def count_posts(db: Session, user_id: uuid.UUID) -> int:
    return db.scalar(select(func.count()).select_from(Post).where(Post.user_id == user_id)) or 0


def delete_post(db: Session, post: Post) -> None:
    # Clear self-references first so the duplicate chain never blocks a delete.
    db.execute(update(Post).where(Post.duplicate_of_id == post.id).values(duplicate_of_id=None, duplicate_score=None))
    db.delete(post)
    db.flush()


def find_post_by_content_hash(db: Session, user_id: uuid.UUID, content_hash: str, exclude_id: uuid.UUID) -> Post | None:
    return db.scalar(select(Post).where(Post.user_id == user_id, Post.content_hash == content_hash, Post.id != exclude_id)
                     .order_by(Post.created_at).limit(1))


def refresh_search_vector(db: Session, post_id: uuid.UUID) -> None:
    """Weighted full-text vector: title (A), summary/key points/tags/author (B), body + attachments (C)."""
    db.execute(text("""
        UPDATE posts p SET search_vector =
            setweight(to_tsvector(:cfg, coalesce(p.title, '')), 'A') ||
            setweight(to_tsvector(:cfg, coalesce(p.author_name, '') || ' ' ||
                coalesce((SELECT a.summary || ' ' || coalesce(a.key_points::text, '') || ' ' || coalesce(a.tags::text, '') || ' ' || coalesce(a.entities::text, '')
                          FROM analyses a WHERE a.post_id = p.id AND a.is_current), '')), 'B') ||
            setweight(to_tsvector(:cfg, left(coalesce(p.text_content, '') || ' ' || coalesce(p.visual_description, '') || ' ' ||
                coalesce((SELECT string_agg(left(d.text, 50000), ' ') FROM documents d WHERE d.post_id = p.id AND d.attachment_id IS NOT NULL), ''), 300000)), 'C')
        WHERE p.id = :pid
    """).bindparams(cfg=get_settings().fts_config, pid=post_id))


# --- sources ----------------------------------------------------------------
def create_source(db: Session, **fields) -> Source:
    s = Source(**fields)
    db.add(s)
    db.flush()
    return s


def find_source_by_canonical(db: Session, user_id: uuid.UUID, canonical_url: str) -> Source | None:
    return db.scalar(select(Source).where(Source.user_id == user_id, Source.canonical_url == canonical_url))


def find_source_by_image_hash(db: Session, user_id: uuid.UUID, sha256: str) -> Source | None:
    return db.scalar(select(Source).where(Source.user_id == user_id, Source.image_sha256 == sha256))


def get_source(db: Session, post_id: uuid.UUID) -> Source | None:
    return db.scalar(select(Source).where(Source.post_id == post_id))


# --- attachments / documents --------------------------------------------------
def add_attachment(db: Session, **fields) -> Attachment:
    a = Attachment(**fields)
    db.add(a)
    db.flush()
    return a


def get_attachment(db: Session, attachment_id: uuid.UUID) -> Attachment | None:
    return db.get(Attachment, attachment_id)


def list_attachments(db: Session, post_id: uuid.UUID) -> list[Attachment]:
    return list(db.scalars(select(Attachment).where(Attachment.post_id == post_id).order_by(Attachment.created_at)).all())


def find_attachment_by_hash(db: Session, post_id: uuid.UUID, sha256: str) -> Attachment | None:
    return db.scalar(select(Attachment).where(Attachment.post_id == post_id, Attachment.sha256 == sha256))


def count_attachments(db: Session, post_id: uuid.UUID) -> int:
    return db.scalar(select(func.count()).select_from(Attachment).where(Attachment.post_id == post_id)) or 0


def delete_attachment(db: Session, att: Attachment) -> None:
    db.delete(att)
    db.flush()


def replace_document(db: Session, *, user_id, post_id, attachment_id, kind, text_: str, extraction_method: str,
                     page_count: int | None = None, confidence: float | None = None, details: dict | None = None) -> Document:
    cond = [Document.post_id == post_id]
    cond.append(Document.attachment_id == attachment_id if attachment_id else Document.attachment_id.is_(None))
    cond.append(Document.kind == kind)
    db.execute(delete(Document).where(*cond))
    doc = Document(user_id=user_id, post_id=post_id, attachment_id=attachment_id, kind=kind, text=text_, char_count=len(text_),
                   page_count=page_count, extraction_method=extraction_method, confidence=confidence, details=details or {})
    db.add(doc)
    db.flush()
    return doc


def list_documents(db: Session, post_id: uuid.UUID) -> list[Document]:
    return list(db.scalars(select(Document).where(Document.post_id == post_id).order_by(Document.created_at)).all())


# --- analyses ---------------------------------------------------------------
def save_analysis(db: Session, *, user_id, post_id, **fields) -> Analysis:
    prev = db.scalar(select(Analysis).where(Analysis.post_id == post_id, Analysis.is_current.is_(True)))
    version = 1
    if prev:
        prev.is_current = False
        version = prev.version + 1
        db.flush()  # free the partial unique index before inserting the new current row
    row = Analysis(user_id=user_id, post_id=post_id, version=version, is_current=True, **fields)
    db.add(row)
    db.flush()
    return row


def current_analysis(db: Session, post_id: uuid.UUID) -> Analysis | None:
    return db.scalar(select(Analysis).where(Analysis.post_id == post_id, Analysis.is_current.is_(True)))


# --- embeddings -------------------------------------------------------------
def replace_embeddings(db: Session, *, user_id, post_id, model: str, chunks: list[tuple[str, list[float]]]) -> int:
    db.execute(delete(Embedding).where(Embedding.post_id == post_id))
    for i, (chunk, vec) in enumerate(chunks):
        db.add(Embedding(user_id=user_id, post_id=post_id, chunk_index=i, chunk_text=chunk, embedding=vec, model=model))
    db.flush()
    return len(chunks)


def has_embeddings(db: Session, post_id: uuid.UUID) -> bool:
    return bool(db.scalar(select(exists().where(Embedding.post_id == post_id))))


def overview_vector(db: Session, post_id: uuid.UUID):
    return db.scalar(select(Embedding.embedding).where(Embedding.post_id == post_id, Embedding.chunk_index == 0))


def nearest_overviews(db: Session, user_id: uuid.UUID, vector, *, exclude_post_id: uuid.UUID | None, limit: int = 5) -> list[tuple[uuid.UUID, float]]:
    """Returns [(post_id, cosine_similarity)] over each post's overview chunk."""
    dist = Embedding.embedding.cosine_distance(vector)
    cond = [Embedding.user_id == user_id, Embedding.chunk_index == 0]
    if exclude_post_id:
        cond.append(Embedding.post_id != exclude_post_id)
    rows = db.execute(select(Embedding.post_id, dist).where(*cond).order_by(dist).limit(limit)).all()
    return [(pid, float(1.0 - d)) for pid, d in rows]
