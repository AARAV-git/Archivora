"""Create / read / update / delete saved posts and their attachments."""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import BadRequestError, ConflictError, NotFoundError, ValidationFailedError
from app.core.text import clean_text, content_hash
from app.models.content import Post
from app.models.enums import (AttachmentKind, ClassificationSource, DocumentKind, ExtractionStatus, FetchStatus, JobKind,
                              ProcessingStatus, SourceKind, StorageKind, TagSource)
from app.models.user import User
from app.repositories import content_repository as repo
from app.repositories import job_repository as jobs
from app.repositories import storage_repository as storage_repo
from app.repositories import taxonomy_repository as tax
from app.schemas.attachment import AttachmentOut
from app.schemas.content import (AnalysisOut, ContentDetail, ContentSummary, ContentUpdate, DomainRef, ProvideTextRequest,
                                 SimilarPost, SourceOut, TopicRef)
from app.services import files, processing
from app.services.ingestion import duplicate_detection
from app.services.ingestion.common import check_quotas, commit_and_enqueue
from app.services.validation import ALL_KINDS, validate_upload

log = logging.getLogger(__name__)


# --- mapping ----------------------------------------------------------------
def to_summary(post: Post) -> ContentSummary:
    a = post.current_analysis
    return ContentSummary(
        id=post.id, title=post.title, author_name=post.author_name, status=post.status, summary=a.summary if a else None,
        domain=DomainRef.model_validate(post.domain) if post.domain else None,
        topic=TopicRef.model_validate(post.topic) if post.topic else None,
        tags=[t.name for t in post.tags], source_kind=post.source.kind if post.source else None,
        source_url=post.source.url if post.source else None, needs_review=post.needs_review, review_reason=post.review_reason,
        duplicate_of_id=post.duplicate_of_id, created_at=post.created_at, posted_at=post.posted_at)


def to_detail(db: Session, post: Post) -> ContentDetail:
    base = to_summary(post).model_dump()
    job = jobs.latest_for_post(db, post.id)
    return ContentDetail(
        **base, author_headline=post.author_headline, author_profile_url=post.author_profile_url, text_content=post.text_content,
        visual_description=post.visual_description, language=post.language,
        classification_confidence=post.classification_confidence, classification_source=post.classification_source,
        duplicate_score=post.duplicate_score,
        analysis=AnalysisOut.model_validate(post.current_analysis) if post.current_analysis else None,
        source=SourceOut.model_validate(post.source) if post.source else None,
        attachments=[AttachmentOut.model_validate(a) for a in post.attachments],
        latest_job_id=job.id if job else None,
        screenshot_file_id=post.source.storage_object_id if post.source and post.source.kind == SourceKind.SCREENSHOT else None)


# --- reads ------------------------------------------------------------------
def get_owned(db: Session, user_id: uuid.UUID, content_id: uuid.UUID) -> Post:
    post = repo.get_post(db, content_id, user_id)
    if post is None:
        raise NotFoundError("Content not found.")
    return post


def list_content(db: Session, user_id: uuid.UUID, flt: repo.PostFilters, *, sort: str, desc: bool, limit: int, offset: int):
    posts, total = repo.list_posts(db, user_id, flt, sort=sort, desc=desc, limit=limit, offset=offset)
    return [to_summary(p) for p in posts], total


def similar(db: Session, user_id: uuid.UUID, content_id: uuid.UUID, limit: int = 5) -> list[SimilarPost]:
    post = get_owned(db, user_id, content_id)
    vec = repo.overview_vector(db, post.id)
    if vec is None:
        return []
    hits = repo.nearest_overviews(db, user_id, vec, exclude_post_id=post.id, limit=limit)
    posts = repo.get_posts_by_ids(db, [h[0] for h in hits], user_id)
    return [SimilarPost(content=to_summary(posts[pid]), similarity=round(sim, 4)) for pid, sim in hits if pid in posts]


# --- updates ----------------------------------------------------------------
def update_content(db: Session, user: User, content_id: uuid.UUID, data: ContentUpdate) -> Post:
    post = get_owned(db, user.id, content_id)
    fields = data.model_fields_set
    if "title" in fields and data.title is not None:
        post.title = data.title.strip() or None

    if "topic_id" in fields or "domain_id" in fields:
        domain = tax.get_domain(db, data.domain_id, user.id) if data.domain_id else None
        topic = tax.get_topic(db, data.topic_id, user.id) if data.topic_id else None
        if data.domain_id and domain is None:
            raise NotFoundError("Domain not found.")
        if data.topic_id and topic is None:
            raise NotFoundError("Topic not found.")
        if topic and domain and topic.domain_id != domain.id:
            raise ValidationFailedError("That topic does not belong to the chosen domain.", code="topic_domain_mismatch")
        if topic and not domain:
            domain = tax.get_domain(db, topic.domain_id, user.id)
        post.domain_id = domain.id if domain else None
        post.topic_id = topic.id if topic else None
        post.classification_source = ClassificationSource.USER
        post.classification_confidence = 1.0
        post.needs_review, post.review_reason = False, None

    if data.tags is not None:
        tax.set_post_tags(db, post.id, user.id, data.tags, TagSource.USER, replace_all=True)
    if data.summary is not None:
        analysis = repo.current_analysis(db, post.id)
        if analysis is None:
            raise BadRequestError("This post has no summary yet.", code="no_analysis")
        analysis.summary = data.summary.strip()
    if data.confirm_review:
        post.needs_review, post.review_reason = False, None
        if post.status == ProcessingStatus.REVIEW_REQUIRED:
            post.status = ProcessingStatus.COMPLETED
    db.flush()
    repo.refresh_search_vector(db, post.id)
    return get_owned(db, user.id, content_id)


def delete_content(db: Session, user: User, content_id: uuid.UUID) -> None:
    post = get_owned(db, user.id, content_id)
    objects = storage_repo.for_post(db, post.id)
    repo.delete_post(db, post)
    tax.prune_unused_tags(db, user.id)
    db.commit()
    files.discard_objects(db, objects)  # R2 cleanup after the DB commit; leftovers are reconciled later


# --- (re)processing -----------------------------------------------------------
def _assert_no_active_job(db: Session, post: Post) -> None:
    job = jobs.latest_for_post(db, post.id)
    if job and job.status in (ProcessingStatus.PENDING, ProcessingStatus.PROCESSING):
        if job.updated_at > datetime.now(timezone.utc) - timedelta(minutes=15):
            raise ConflictError("This post is already being processed.", code="job_in_progress", details={"job_id": str(job.id)})


def start_reprocess(db: Session, user: User, post: Post, *, reclassify: bool = True):
    _assert_no_active_job(db, post)
    check_quotas(db, user.id)
    job = jobs.create(db, user_id=user.id, post_id=post.id, kind=JobKind.REPROCESS, options={"reclassify": reclassify})
    post.status = ProcessingStatus.PENDING
    processing.emit(db, job, stage="queued", status="queued", message="Reprocessing queued.", progress=1)
    commit_and_enqueue(db, job)
    return job


def reprocess(db: Session, user: User, content_id: uuid.UUID, *, reclassify: bool = True):
    post = get_owned(db, user.id, content_id)
    if not post.text_content and not repo.list_documents(db, post.id):
        raise BadRequestError("There is nothing to reprocess yet. Provide the post text first.", code="no_text")
    return start_reprocess(db, user, post, reclassify=reclassify)


def provide_text(db: Session, user: User, content_id: uuid.UUID, data: ProvideTextRequest):
    """Fallback when LinkedIn would not share the post: the user pastes the text and processing resumes."""
    post = get_owned(db, user.id, content_id)
    source = post.source
    if source is None or source.kind != SourceKind.URL:
        raise BadRequestError("Text can only be provided for saved links.", code="not_a_link")
    if post.text_content and post.status not in (ProcessingStatus.REVIEW_REQUIRED, ProcessingStatus.FAILED):
        raise ConflictError("This post already has text. Use edit instead.", code="text_already_present")
    _assert_no_active_job(db, post)
    text = clean_text(data.text, get_settings().max_text_chars)
    if len(text) < get_settings().min_post_text_chars:
        raise ValidationFailedError("The text is too short.", code="text_too_short")
    post.text_content = text
    post.content_hash = content_hash(text)
    if data.author_name:
        post.author_name = data.author_name
    if data.title:
        post.title = data.title
    post.needs_review, post.review_reason = False, None
    source.fetch_status = FetchStatus.USER_PROVIDED
    repo.replace_document(db, user_id=user.id, post_id=post.id, attachment_id=None, kind=DocumentKind.USER_TEXT, text_=text,
                          extraction_method="user")
    return start_reprocess(db, user, post, reclassify=True)


# --- attachments --------------------------------------------------------------
def add_attachment(db: Session, user: User, content_id: uuid.UUID, *, filename: str | None, content_type: str | None, data: bytes):
    post = get_owned(db, user.id, content_id)
    _assert_no_active_job(db, post)
    if repo.count_attachments(db, post.id) >= get_settings().max_attachments_per_post:
        raise ValidationFailedError("Too many attachments on this post.", code="too_many_attachments")
    vf = validate_upload(filename, content_type, data, allowed=ALL_KINDS)
    if repo.find_attachment_by_hash(db, post.id, vf.sha256):
        raise ConflictError("This file is already attached.", code="duplicate_attachment")
    obj = files.store_bytes(db, user_id=user.id, data=data, vf=vf, kind=StorageKind.ATTACHMENT)
    obj.post_id = post.id
    att = repo.add_attachment(db, user_id=user.id, post_id=post.id, storage_object_id=obj.id, kind=AttachmentKind(vf.kind),
                              filename=vf.filename, content_type=vf.content_type, size_bytes=vf.size, sha256=vf.sha256,
                              extraction_status=ExtractionStatus.PENDING)
    job = start_reprocess(db, user, post, reclassify=True)
    return att, job


def delete_attachment(db: Session, user: User, content_id: uuid.UUID, attachment_id: uuid.UUID) -> None:
    post = get_owned(db, user.id, content_id)
    att = repo.get_attachment(db, attachment_id)
    if att is None or att.post_id != post.id:
        raise NotFoundError("Attachment not found.")
    obj = storage_repo.get(db, att.storage_object_id) if att.storage_object_id else None
    repo.delete_attachment(db, att)
    repo.refresh_search_vector(db, post.id)
    db.commit()
    if obj:
        files.discard_objects(db, [obj])
