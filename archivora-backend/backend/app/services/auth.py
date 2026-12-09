"""Register / login / refresh (rotating, reuse-detecting) / logout."""
from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from fastapi import Request
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core import security
from app.core.exceptions import ConflictError, UnauthorizedError
from app.core.rate_limit import client_ip
from app.models.enums import UserRole
from app.models.user import User
from app.repositories import user_repository as users
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UserOut
from app.services import audit


def _issue(db: Session, user: User, request: Request | None, family_id: uuid.UUID | None = None) -> TokenResponse:
    s = get_settings()
    raw = security.new_refresh_token()
    users.add_refresh_token(db, user_id=user.id, token_hash=security.hash_token(raw), family_id=family_id or uuid.uuid4(),
                            expires_at=datetime.now(timezone.utc) + timedelta(days=s.refresh_token_days),
                            user_agent=request.headers.get("user-agent") if request else None,
                            ip=client_ip(request) if request else None)
    return TokenResponse(access_token=security.create_access_token(user.id, user.role.value), refresh_token=raw,
                         expires_in=s.access_token_minutes * 60, user=UserOut.model_validate(user))


def register(db: Session, data: RegisterRequest, request: Request | None = None) -> TokenResponse:
    if users.get_by_email(db, data.email):
        raise ConflictError("An account with this email already exists.", code="email_taken")
    try:
        user = users.create(db, email=data.email, password_hash=security.hash_password(data.password),
                            display_name=data.display_name, role=UserRole.USER)
    except IntegrityError:
        db.rollback()
        raise ConflictError("An account with this email already exists.", code="email_taken")
    users.touch_login(db, user)
    audit.log_action(db, request, user.id, "auth.register", "user", user.id)
    return _issue(db, user, request)


def login(db: Session, data: LoginRequest, request: Request | None = None) -> TokenResponse:
    user = users.get_by_email(db, data.email)
    if user is None:
        security.dummy_verify(data.password)
        raise UnauthorizedError("Incorrect email or password.", code="invalid_credentials")
    if not security.verify_password(data.password, user.password_hash) or not user.is_active:
        audit.log_action(db, request, user.id, "auth.login_failed", "user", user.id)
        db.commit()
        raise UnauthorizedError("Incorrect email or password.", code="invalid_credentials")
    users.touch_login(db, user)
    audit.log_action(db, request, user.id, "auth.login", "user", user.id)
    return _issue(db, user, request)


def refresh(db: Session, refresh_token: str, request: Request | None = None) -> TokenResponse:
    rt = users.get_refresh_token(db, security.hash_token(refresh_token), for_update=True)
    if rt is None:
        raise UnauthorizedError("Invalid refresh token.", code="invalid_token")
    now = datetime.now(timezone.utc)
    if rt.revoked_at is not None:
        # A rotated-out token was presented again => likely theft. Kill the whole family.
        users.revoke_family(db, rt.family_id)
        audit.log_action(db, request, rt.user_id, "auth.refresh_reuse_detected", "user", rt.user_id)
        db.commit()
        raise UnauthorizedError("Refresh token was already used. Please sign in again.", code="token_reused")
    if rt.expires_at < now:
        raise UnauthorizedError("Refresh token expired. Please sign in again.", code="token_expired")
    user = users.get_by_id(db, rt.user_id)
    if user is None or not user.is_active:
        raise UnauthorizedError("Account unavailable.", code="invalid_token")
    users.revoke_token(db, rt)
    return _issue(db, user, request, family_id=rt.family_id)


def logout(db: Session, refresh_token: str, request: Request | None = None) -> None:
    """Works even when the access token has already expired: the refresh token is the credential."""
    rt = users.get_refresh_token(db, security.hash_token(refresh_token))
    if rt:
        users.revoke_family(db, rt.family_id)
        audit.log_action(db, request, rt.user_id, "auth.logout", "user", rt.user_id)


def logout_all(db: Session, user: User, request: Request | None = None) -> None:
    users.revoke_all_for_user(db, user.id)
    audit.log_action(db, request, user.id, "auth.logout_all", "user", user.id)
