"""Password hashing and token creation / verification."""
from __future__ import annotations

import base64
import hashlib
import secrets
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt

from app.config import get_settings
from app.core.exceptions import UnauthorizedError


def _prehash(password: str) -> bytes:
    # bcrypt only looks at the first 72 bytes; pre-hashing makes long passphrases safe.
    return base64.b64encode(hashlib.sha256(password.encode("utf-8")).digest())


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_prehash(password), bcrypt.gensalt(rounds=get_settings().bcrypt_rounds)).decode()


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return bcrypt.checkpw(_prehash(password), password_hash.encode())
    except ValueError:
        return False


_DUMMY_HASH: str | None = None


def dummy_verify(password: str) -> None:
    """Burn the same CPU as a real check so unknown emails are not distinguishable by timing."""
    global _DUMMY_HASH
    if _DUMMY_HASH is None:
        _DUMMY_HASH = hash_password("archivora-dummy-password")
    verify_password(password, _DUMMY_HASH)


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _encode(claims: dict[str, Any], ttl: timedelta) -> str:
    s = get_settings()
    now = _now()
    payload = {**claims, "iat": now, "exp": now + ttl, "jti": uuid.uuid4().hex}
    return jwt.encode(payload, s.jwt_secret.get_secret_value(), algorithm=s.jwt_algorithm)


def create_access_token(user_id: uuid.UUID, role: str) -> str:
    return _encode({"sub": str(user_id), "role": role, "typ": "access"}, timedelta(minutes=get_settings().access_token_minutes))


def create_sse_ticket(user_id: uuid.UUID, job_id: uuid.UUID) -> str:
    """Very short-lived token scoped to ONE job's event stream, so no real credential goes in a URL."""
    return _encode({"sub": str(user_id), "job": str(job_id), "typ": "sse"}, timedelta(seconds=get_settings().sse_ticket_seconds))


def decode_token(token: str, expected_type: str) -> dict[str, Any]:
    s = get_settings()
    try:
        claims = jwt.decode(token, s.jwt_secret.get_secret_value(), algorithms=[s.jwt_algorithm],
                            options={"require": ["exp", "iat", "sub", "typ"]})
    except jwt.ExpiredSignatureError:
        raise UnauthorizedError("Token has expired.", code="token_expired")
    except jwt.PyJWTError:
        raise UnauthorizedError("Invalid token.", code="invalid_token")
    if claims.get("typ") != expected_type:
        raise UnauthorizedError("Invalid token type.", code="invalid_token")
    return claims


def new_refresh_token() -> str:
    return secrets.token_urlsafe(48)


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
