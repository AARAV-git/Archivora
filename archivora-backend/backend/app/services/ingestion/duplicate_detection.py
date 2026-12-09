"""Exact + near-duplicate detection. Never blocks saving a post: it flags the relationship instead."""
from __future__ import annotations

import uuid

from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import ConflictError
from app.models.content import Post
from app.repositories import content_repository as repo


def assert_url_not_saved(db: Session, user_id: uuid.UUID, canonical_url: str) -> None:
    existing = repo.find_source_by_canonical(db, user_id, canonical_url)
    if existing:
        raise ConflictError("You have already saved this post.", code="duplicate_content",
                            details={"content_id": str(existing.post_id)})


def assert_image_not_saved(db: Session, user_id: uuid.UUID, sha256: str) -> None:
    existing = repo.find_source_by_image_hash(db, user_id, sha256)
    if existing:
        raise ConflictError("You have already saved this exact screenshot.", code="duplicate_content",
                            details={"content_id": str(existing.post_id)})


def mark_exact_text_duplicate(db: Session, post: Post) -> bool:
    if not post.content_hash:
        return False
    other = repo.find_post_by_content_hash(db, post.user_id, post.content_hash, post.id)
    if other:
        post.duplicate_of_id, post.duplicate_score = other.id, 1.0
        return True
    return False


def mark_near_duplicate(db: Session, post: Post) -> bool:
    """Compare this post's overview embedding with the user's other posts."""
    vec = repo.overview_vector(db, post.id)
    if vec is None:
        return False
    hits = repo.nearest_overviews(db, post.user_id, vec, exclude_post_id=post.id, limit=1)
    if hits and hits[0][1] >= get_settings().duplicate_similarity_threshold:
        # keep an exact-duplicate link if one exists; otherwise record the near one
        if post.duplicate_of_id is None:
            post.duplicate_of_id, post.duplicate_score = hits[0][0], round(hits[0][1], 4)
        return True
    return False
