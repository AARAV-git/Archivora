"""Test harness: REAL PostgreSQL (+pgvector), REAL Redis, moto-mocked S3 (stands in for R2),
deterministic fake Gemini, and Celery in eager mode so the whole pipeline runs in-process."""
import io
import os
import struct
import zlib

os.environ.update({
    "ENVIRONMENT": "test", "AI_PROVIDER": "fake", "CELERY_TASK_ALWAYS_EAGER": "true", "LOG_JSON": "false", "LOG_LEVEL": "WARNING",
    "DATABASE_URL": os.environ.get("TEST_DATABASE_URL", "postgresql+psycopg2://archivora:archivora@localhost:5432/archivora_test"),
    "REDIS_URL": "redis://localhost:6379/15", "JWT_SECRET": "test-secret-test-secret-test-secret-123456",
    "BCRYPT_ROUNDS": "4", "R2_BUCKET": "archivora-test", "R2_ENDPOINT_URL": "", "R2_ACCESS_KEY_ID": "test", "R2_SECRET_ACCESS_KEY": "test",
    "AWS_DEFAULT_REGION": "us-east-1", "R2_REGION": "us-east-1", "SEMANTIC_MIN_SIMILARITY": "0.05", "RATE_LIMIT_ENABLED": "false",
    "LINKEDIN_FETCH_ENABLED": "false",
})

import boto3
import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from moto import mock_aws
from sqlalchemy import text

from app.config import get_settings


@pytest.fixture(scope="session", autouse=True)
def _migrate():
    from app.db.session import dispose_engine, get_engine
    eng = get_engine()
    with eng.begin() as c:
        c.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"))
    cfg = Config("alembic.ini")
    command.upgrade(cfg, "head")
    from scripts.seed_domains import seed
    seed()
    yield
    dispose_engine()


@pytest.fixture(autouse=True)
def _clean_state():
    from app.db.session import get_engine
    from app.integrations.redis.client import get_redis
    yield
    with get_engine().begin() as c:  # keep the seeded system domains/topics, wipe everything user-owned
        # DELETE (not TRUNCATE ... CASCADE, which would also wipe the seeded system domains)
        c.execute(text("DELETE FROM users"))
        c.execute(text("DELETE FROM storage_objects"))
        c.execute(text("DELETE FROM audit_logs"))
    try:
        get_redis().flushdb()
    except Exception:
        pass


@pytest.fixture(autouse=True)
def s3():
    with mock_aws():
        boto3.client("s3", region_name="us-east-1").create_bucket(Bucket=get_settings().r2_bucket)
        from app.integrations.cloudflare_r2 import client as r2
        r2.get_storage.cache_clear()
        yield boto3.client("s3", region_name="us-east-1")
        r2.get_storage.cache_clear()


@pytest.fixture
def client():
    from app.main import app
    with TestClient(app, raise_server_exceptions=False) as c:
        yield c


def png_with_text(text: str, size=(120, 120)) -> bytes:
    """A real, valid PNG that carries the 'screenshot text' for the fake OCR in a tEXt chunk."""
    from PIL import Image
    from PIL.PngImagePlugin import PngInfo
    im = Image.new("RGB", size, (30 + len(text) % 200, 80, 140))
    info = PngInfo()
    info.add_text("note", f"ARCHIVORA_TEXT:{text}:END")
    buf = io.BytesIO()
    im.save(buf, "PNG", pnginfo=info)
    return buf.getvalue()


@pytest.fixture
def make_user(client):
    counter = {"n": 0}

    def _make(email=None, password="Str0ng-pass-123"):
        counter["n"] += 1
        email = email or f"user{counter['n']}@example.com"
        r = client.post("/api/v1/auth/register", json={"email": email, "password": password, "display_name": "T"})
        assert r.status_code == 201, r.text
        body = r.json()
        return {"email": email, "password": password, "headers": {"Authorization": f"Bearer {body['access_token']}"},
                "refresh": body["refresh_token"], "id": body["user"]["id"]}
    return _make


@pytest.fixture
def user(make_user):
    return make_user()
