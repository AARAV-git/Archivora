"""Handles a submitted LinkedIn URL (optionally with user-provided text) and starts processing."""
from __future__ import annotations

import logging

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import ConflictError
from app.core.text import clean_text
from app.models.enums import DocumentKind, FetchStatus, JobKind, SourceKind
from app.models.user import User
from app.repositories import content_repository as repo
from app.repositories import job_repository as jobs
from app.schemas.ingestion import LinkIngestionRequest
from app.services import processing
from app.services.ingestion import duplicate_detection, linkedin
from app.services.ingestion.common import check_quotas, commit_and_enqueue

log = logging.getLogger(__name__)


def submit_link(db: Session, user: User, payload: LinkIngestionRequest, *, idempotency_key: str | None = None):
    """Returns (job, post, reused)."""
    if idempotency_key:
        prior = jobs.get_by_idempotency_key(db, user.id, idempotency_key)
        if prior:
            return prior, repo.get_post(db, prior.post_id, user.id), True

    check_quotas(db, user.id)
    parsed = linkedin.parse_linkedin_url(payload.url)
    if parsed.kind == "short":
        parsed = linkedin.resolve_short_link(payload.url)
    duplicate_detection.assert_url_not_saved(db, user.id, parsed.canonical_url)

    text = clean_text(payload.text, get_settings().max_text_chars) if payload.text else None
    try:
        post = repo.create_post(db, user_id=user.id, text_content=text, author_name=payload.author_name)
        repo.create_source(db, user_id=user.id, post_id=post.id, kind=SourceKind.URL, url=(parsed.resolved_url or payload.url)[:2000],
                           canonical_url=parsed.canonical_url, external_id=parsed.external_id,
                           fetch_status=FetchStatus.USER_PROVIDED if text else FetchStatus.PENDING)
        if text:
            repo.replace_document(db, user_id=user.id, post_id=post.id, attachment_id=None, kind=DocumentKind.USER_TEXT,
                                  text_=text, extraction_method="user")
        job = jobs.create(db, user_id=user.id, post_id=post.id, kind=JobKind.LINK, idempotency_key=idempotency_key)
        processing.emit(db, job, stage="queued", status="queued", message="Link received. Processing will start shortly.", progress=1)
    except IntegrityError:
        db.rollback()
        raise ConflictError("You have already saved this post.", code="duplicate_content")
    commit_and_enqueue(db, job)
    return job, post, False
