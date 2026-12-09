"""Neon and R2 cannot share a transaction, so this job repairs the gaps (blueprint 6.4):
 - rows stuck in `uploading` / `failed`  -> delete the (maybe partial) object and the row
 - rows in `delete_pending`              -> finish the delete
 - `available` rows nothing references   -> orphaned uploads, delete
 - R2 objects with no DB row (old)       -> delete
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.integrations.cloudflare_r2.client import get_storage
from app.models.attachment import Attachment
from app.models.enums import StorageStatus
from app.models.source import Source
from app.models.storage_object import StorageObject
from app.repositories import storage_repository as repo

log = logging.getLogger(__name__)


def reconcile(db: Session, *, grace_minutes: int = 60, dry_run: bool = False) -> dict:
    storage = get_storage()
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=grace_minutes)
    stats = {"stale_uploads": 0, "pending_deletes": 0, "orphans": 0, "unknown_objects": 0, "errors": 0}

    def drop(obj: StorageObject, counter: str) -> None:
        stats[counter] += 1
        if dry_run:
            return
        try:
            storage.delete(obj.key)
            repo.delete_row(db, obj)
        except Exception:
            stats["errors"] += 1
            log.warning("reconcile delete failed", extra={"storage_object_id": str(obj.id)})

    for obj in repo.stale_uploading(db, cutoff) + repo.failed(db, cutoff):
        drop(obj, "stale_uploads")
    for obj in repo.pending_delete(db):
        drop(obj, "pending_deletes")

    referenced_src = set(db.scalars(select(Source.storage_object_id).where(Source.storage_object_id.is_not(None))).all())
    referenced_att = set(db.scalars(select(Attachment.storage_object_id).where(Attachment.storage_object_id.is_not(None))).all())
    referenced = referenced_src | referenced_att
    for obj in db.scalars(select(StorageObject).where(StorageObject.status == StorageStatus.AVAILABLE, StorageObject.created_at < cutoff)).all():
        if obj.id not in referenced:
            drop(obj, "orphans")

    db.flush()
    known = repo.known_keys(db)
    for key, modified, _size in storage.list_keys("users/"):
        if key not in known and modified < cutoff:
            stats["unknown_objects"] += 1
            if not dry_run:
                try:
                    storage.delete(key)
                except Exception:
                    stats["errors"] += 1
    log.info("storage reconciliation finished", extra=stats)
    return stats
