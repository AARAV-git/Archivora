"""Handles an uploaded screenshot: validate, store in R2, create the post + job, start processing."""
from __future__ import annotations

import logging

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError
from app.models.enums import FetchStatus, JobKind, SourceKind, StorageKind
from app.models.user import User
from app.repositories import content_repository as repo
from app.repositories import job_repository as jobs
from app.services import files, processing
from app.services.ingestion import duplicate_detection
from app.services.ingestion.common import check_quotas, commit_and_enqueue
from app.services.validation import IMAGE_KINDS, validate_upload

log = logging.getLogger(__name__)


def submit_screenshot(db: Session, user: User, *, filename: str | None, content_type: str | None, data: bytes,
                      idempotency_key: str | None = None):
    if idempotency_key:
        prior = jobs.get_by_idempotency_key(db, user.id, idempotency_key)
        if prior:
            return prior, repo.get_post(db, prior.post_id, user.id), True

    check_quotas(db, user.id)
    vf = validate_upload(filename, content_type, data, allowed=IMAGE_KINDS)
    duplicate_detection.assert_image_not_saved(db, user.id, vf.sha256)

    obj = files.store_bytes(db, user_id=user.id, data=data, vf=vf, kind=StorageKind.SCREENSHOT)
    try:
        post = repo.create_post(db, user_id=user.id)
        obj.post_id = post.id
        repo.create_source(db, user_id=user.id, post_id=post.id, kind=SourceKind.SCREENSHOT, fetch_status=FetchStatus.NOT_APPLICABLE,
                           storage_object_id=obj.id, image_sha256=vf.sha256,
                           raw_metadata={"filename": vf.filename, "width": vf.width, "height": vf.height, "format": vf.fmt})
        job = jobs.create(db, user_id=user.id, post_id=post.id, kind=JobKind.SCREENSHOT, idempotency_key=idempotency_key)
        processing.emit(db, job, stage="queued", status="queued", message="Screenshot received. Processing will start shortly.", progress=1)
    except IntegrityError:
        db.rollback()
        files.discard_objects(db, [obj])
        raise ConflictError("You have already saved this exact screenshot.", code="duplicate_content")
    except Exception:
        db.rollback()
        files.discard_objects(db, [obj])
        raise
    commit_and_enqueue(db, job)
    return job, post, False
