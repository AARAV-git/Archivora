from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.enums import StorageKind, StorageStatus
from app.models.storage_object import StorageObject


def create(db: Session, *, user_id, kind: StorageKind, bucket: str, key: str, filename: str | None, content_type: str,
           size_bytes: int, sha256: str, post_id=None) -> StorageObject:
    obj = StorageObject(user_id=user_id, post_id=post_id, kind=kind, bucket=bucket, key=key, original_filename=filename,
                        content_type=content_type, size_bytes=size_bytes, sha256=sha256, status=StorageStatus.UPLOADING)
    db.add(obj)
    db.flush()
    return obj


def mark_available(db: Session, obj: StorageObject) -> None:
    obj.status = StorageStatus.AVAILABLE
    obj.uploaded_at = datetime.now(timezone.utc)


def mark_failed(db: Session, obj: StorageObject) -> None:
    obj.status = StorageStatus.FAILED


def mark_delete_pending(db: Session, obj: StorageObject) -> None:
    obj.status = StorageStatus.DELETE_PENDING


def get_for_user(db: Session, file_id: uuid.UUID, user_id: uuid.UUID) -> StorageObject | None:
    return db.scalar(select(StorageObject).where(StorageObject.id == file_id, StorageObject.user_id == user_id))


def get(db: Session, file_id: uuid.UUID) -> StorageObject | None:
    return db.get(StorageObject, file_id)


def for_post(db: Session, post_id: uuid.UUID) -> list[StorageObject]:
    return list(db.scalars(select(StorageObject).where(StorageObject.post_id == post_id)).all())


def for_user(db: Session, user_id: uuid.UUID) -> list[StorageObject]:
    return list(db.scalars(select(StorageObject).where(StorageObject.user_id == user_id)).all())


def total_bytes(db: Session, user_id: uuid.UUID) -> int:
    return db.scalar(select(func.coalesce(func.sum(StorageObject.size_bytes), 0)).where(
        StorageObject.user_id == user_id, StorageObject.status == StorageStatus.AVAILABLE)) or 0


def stale_uploading(db: Session, older_than: datetime) -> list[StorageObject]:
    return list(db.scalars(select(StorageObject).where(
        StorageObject.status == StorageStatus.UPLOADING, StorageObject.created_at < older_than)).all())


def pending_delete(db: Session) -> list[StorageObject]:
    return list(db.scalars(select(StorageObject).where(StorageObject.status == StorageStatus.DELETE_PENDING)).all())


def failed(db: Session, older_than: datetime) -> list[StorageObject]:
    return list(db.scalars(select(StorageObject).where(
        StorageObject.status == StorageStatus.FAILED, StorageObject.created_at < older_than)).all())


def known_keys(db: Session) -> set[str]:
    return set(db.scalars(select(StorageObject.key)).all())


def delete_row(db: Session, obj: StorageObject) -> None:
    db.delete(obj)
