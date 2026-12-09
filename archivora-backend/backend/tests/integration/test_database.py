import subprocess
import sys
from datetime import datetime, timedelta, timezone

import pytest
from sqlalchemy import text

from app.db.session import session_scope


def test_migrations_match_models():
    """`alembic check` fails if the ORM models and the migration have drifted apart."""
    out = subprocess.run([sys.executable, "-m", "alembic", "check"], capture_output=True, text=True)
    assert out.returncode == 0, out.stdout + out.stderr


def test_extensions_and_key_indexes_exist():
    with session_scope() as db:
        ext = {r[0] for r in db.execute(text("SELECT extname FROM pg_extension"))}
        assert {"vector", "pg_trgm"} <= ext
        idx = {r[0] for r in db.execute(text("SELECT indexname FROM pg_indexes WHERE schemaname='public'"))}
        for name in ("ix_embeddings_embedding_hnsw", "ix_posts_search_vector", "uq_analyses_current_per_post", "uq_sources_user_canonical_url",
                     "uq_sources_user_image_sha256", "uq_domains_system_slug", "uq_processing_jobs_user_idempotency"):
            assert name in idx, name
        am = db.execute(text("SELECT am.amname FROM pg_class c JOIN pg_am am ON c.relam=am.oid WHERE c.relname='ix_embeddings_embedding_hnsw'")).scalar()
        assert am == "hnsw"


def test_seed_is_idempotent():
    from scripts.seed_domains import seed
    assert seed() == (0, 0)


def test_storage_reconciliation(client, user, s3, monkeypatch):
    from app.services.storage_reconciliation import reconcile
    from tests.api.test_pipeline import CLOUD, upload
    upload(client, user, CLOUD)
    # 1) an R2 object with no DB row, 2) a row stuck in `uploading` with a partial object, 3) a delete_pending row
    s3.put_object(Bucket="archivora-test", Key="users/ghost/old.png", Body=b"x")
    with session_scope() as db:
        from app.models.enums import StorageKind, StorageStatus
        from app.models.storage_object import StorageObject
        old = datetime.now(timezone.utc) - timedelta(hours=3)
        for key, st in (("users/u/stuck.png", StorageStatus.UPLOADING), ("users/u/pending.png", StorageStatus.DELETE_PENDING)):
            s3.put_object(Bucket="archivora-test", Key=key, Body=b"x")
            db.add(StorageObject(user_id=None, kind=StorageKind.SCREENSHOT, bucket="archivora-test", key=key, content_type="image/png",
                                 size_bytes=1, sha256="0" * 64, status=st, created_at=old))
    # make "unknown object" old enough: moto stamps now(); use a zero grace for that part
    with session_scope() as db:
        stats = reconcile(db, grace_minutes=0)
    assert stats["stale_uploads"] == 1 and stats["pending_deletes"] == 1 and stats["unknown_objects"] == 1
    keys = {o["Key"] for o in s3.list_objects_v2(Bucket="archivora-test").get("Contents", [])}
    assert len(keys) == 1 and next(iter(keys)).startswith("users/")  # only the real screenshot survives
    assert client.get("/api/v1/content", headers=user["headers"]).json()["total"] == 1
