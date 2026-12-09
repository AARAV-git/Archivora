from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.models.user import RefreshToken, User


def get_by_id(db: Session, user_id: uuid.UUID) -> User | None:
    return db.get(User, user_id)


def get_by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email.lower()))


def create(db: Session, *, email: str, password_hash: str, display_name: str | None, role) -> User:
    user = User(email=email.lower(), password_hash=password_hash, display_name=display_name, role=role)
    db.add(user)
    db.flush()
    return user


def touch_login(db: Session, user: User) -> None:
    user.last_login_at = datetime.now(timezone.utc)


# --- refresh tokens ---------------------------------------------------------
def add_refresh_token(db: Session, *, user_id, token_hash: str, family_id, expires_at, user_agent, ip) -> RefreshToken:
    rt = RefreshToken(user_id=user_id, token_hash=token_hash, family_id=family_id, expires_at=expires_at,
                      user_agent=(user_agent or "")[:300] or None, ip_address=ip)
    db.add(rt)
    db.flush()
    return rt


def get_refresh_token(db: Session, token_hash: str, *, for_update: bool = False) -> RefreshToken | None:
    stmt = select(RefreshToken).where(RefreshToken.token_hash == token_hash)
    if for_update:
        stmt = stmt.with_for_update()
    return db.scalar(stmt)


def revoke_token(db: Session, rt: RefreshToken) -> None:
    if rt.revoked_at is None:
        rt.revoked_at = datetime.now(timezone.utc)


def revoke_family(db: Session, family_id: uuid.UUID) -> None:
    db.execute(update(RefreshToken).where(RefreshToken.family_id == family_id, RefreshToken.revoked_at.is_(None))
               .values(revoked_at=datetime.now(timezone.utc)))


def revoke_all_for_user(db: Session, user_id: uuid.UUID) -> None:
    db.execute(update(RefreshToken).where(RefreshToken.user_id == user_id, RefreshToken.revoked_at.is_(None))
               .values(revoked_at=datetime.now(timezone.utc)))


def purge_expired_tokens(db: Session) -> int:
    res = db.execute(delete(RefreshToken).where(RefreshToken.expires_at < datetime.now(timezone.utc)))
    return res.rowcount or 0


def delete_user(db: Session, user: User) -> None:
    db.delete(user)
    db.flush()
