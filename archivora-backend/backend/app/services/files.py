"""File handling that keeps Neon and R2 consistent: track the row first, upload, then mark available."""
from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import NotFoundError, ServiceUnavailableError
from app.integrations.cloudflare_r2.client import get_storage
from app.models.enums import StorageKind, StorageStatus
from app.models.storage_object import StorageObject
from app.repositories import storage_repository as repo
from app.schemas.file import DownloadLink
from app.services.validation import ValidatedFile

log = logging.getLogger(__name__)


def make_key(user_id: uuid.UUID, extension: str) -> str:
    now = datetime.now(timezone.utc)
    return f"users/{user_id}/{now:%Y/%m}/{uuid.uuid4().hex}{extension}"


def store_bytes(db: Session, *, user_id: uuid.UUID, data: bytes, vf: ValidatedFile, kind: StorageKind) -> StorageObject:
    """1) record `uploading` (committed, so a crash leaves a trackable row) 2) put to R2 3) mark `available`."""
    s = get_settings()
    obj = repo.create(db, user_id=user_id, kind=kind, bucket=s.r2_bucket, key=make_key(user_id, vf.extension),
                      filename=vf.filename, content_type=vf.content_type, size_bytes=vf.size, sha256=vf.sha256)
    db.commit()
    try:
        get_storage().put(obj.key, data, vf.content_type, vf.filename)
    except Exception as exc:
        repo.mark_failed(db, obj)
        db.commit()
        log.error("r2 upload failed", extra={"storage_object_id": str(obj.id)})
        raise ServiceUnavailableError("File storage is temporarily unavailable. Please try again.", code="storage_unavailable") from exc
    repo.mark_available(db, obj)
    db.flush()
    return obj


def discard_objects(db: Session, objects: list[StorageObject]) -> None:
    """Delete from R2 then drop the row. If R2 fails the row stays `delete_pending` for the reconcile job."""
    if not objects:
        return
    for obj in objects:
        repo.mark_delete_pending(db, obj)
    db.commit()
    storage = get_storage()
    for obj in objects:
        try:
            storage.delete(obj.key)
            repo.delete_row(db, obj)
        except Exception:
            log.warning("r2 delete failed; left for reconciliation", extra={"storage_object_id": str(obj.id)})
    db.commit()


def read_object(obj: StorageObject, max_bytes: int | None = None) -> bytes:
    return get_storage().get(obj.key, max_bytes=max_bytes)


def create_download_link(db: Session, user_id: uuid.UUID, file_id: uuid.UUID, *, download: bool = False) -> DownloadLink:
    obj = repo.get_for_user(db, file_id, user_id)  # ownership enforced in the query
    if obj is None or obj.status != StorageStatus.AVAILABLE:
        raise NotFoundError("File not found.")
    url, expires = get_storage().presign_get(obj.key, filename=obj.original_filename, content_type=obj.content_type, inline=not download)
    return DownloadLink(file_id=obj.id, url=url, expires_at=expires, filename=obj.original_filename,
                        content_type=obj.content_type, size_bytes=obj.size_bytes)
