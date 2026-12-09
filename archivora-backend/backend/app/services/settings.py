"""User profile, preferences, password change and account deletion."""
from __future__ import annotations

from fastapi import Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core import security
from app.core.exceptions import UnauthorizedError, ValidationFailedError
from app.models.content import Post
from app.models.user import User
from app.repositories import content_repository, job_repository, storage_repository, user_repository
from app.schemas.settings import AccountDelete, PasswordChange, Preferences, ProfileUpdate, UsageStats
from app.services import audit, files


def get_preferences(user: User) -> Preferences:
    try:
        return Preferences.model_validate(user.preferences or {})
    except Exception:
        return Preferences()


def update_profile(db: Session, user: User, data: ProfileUpdate, request: Request | None = None) -> User:
    if "display_name" in data.model_fields_set:
        user.display_name = (data.display_name or "").strip() or None
    if data.preferences is not None:
        user.preferences = data.preferences.model_dump()
    db.flush()
    audit.log_action(db, request, user.id, "settings.profile_updated", "user", user.id)
    return user


def change_password(db: Session, user: User, data: PasswordChange, request: Request | None = None) -> None:
    if not security.verify_password(data.current_password, user.password_hash):
        raise UnauthorizedError("Current password is incorrect.", code="invalid_credentials")
    if data.current_password == data.new_password:
        raise ValidationFailedError("The new password must be different.", code="password_unchanged")
    if data.new_password.isdigit() or data.new_password.isalpha():
        raise ValidationFailedError("Password must mix character types.", code="weak_password")
    user.password_hash = security.hash_password(data.new_password)
    user_repository.revoke_all_for_user(db, user.id)  # sign out everywhere
    audit.log_action(db, request, user.id, "auth.password_changed", "user", user.id)


def usage(db: Session, user: User) -> UsageStats:
    domains_used = db.scalar(select(func.count(func.distinct(Post.domain_id))).where(Post.user_id == user.id, Post.domain_id.is_not(None))) or 0
    return UsageStats(posts=content_repository.count_posts(db, user.id), storage_bytes=storage_repository.total_bytes(db, user.id),
                      domains_used=domains_used, daily_ingestions_used=job_repository.count_today(db, user.id),
                      daily_ingestions_limit=get_settings().daily_ingestion_limit)


def delete_account(db: Session, user: User, data: AccountDelete, request: Request | None = None) -> None:
    if not security.verify_password(data.password, user.password_hash):
        raise UnauthorizedError("Password is incorrect.", code="invalid_credentials")
    objects = storage_repository.for_user(db, user.id)
    uid = user.id
    audit.log_action(db, request, uid, "account.deleted", "user", uid)
    for o in objects:
        storage_repository.mark_delete_pending(db, o)
    db.commit()
    user_repository.delete_user(db, user)  # cascades posts, analyses, embeddings...; storage rows keep user_id NULL
    db.commit()
    files.discard_objects(db, objects)  # R2 files; any failure stays `delete_pending` for the reconcile job
