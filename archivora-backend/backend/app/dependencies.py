"""Shared FastAPI dependencies: database session, current user, pagination."""
from __future__ import annotations

import uuid
from typing import Annotated

from fastapi import Depends, Query, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.exceptions import ForbiddenError, UnauthorizedError
from app.core.security import decode_token
from app.db.session import get_db
from app.models.enums import UserRole
from app.models.user import User
from app.repositories import user_repository

bearer = HTTPBearer(auto_error=False)

DbSession = Annotated[Session, Depends(get_db)]


def get_current_user(request: Request, db: DbSession,
                     creds: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)] = None) -> User:
    if creds is None:
        raise UnauthorizedError("Not authenticated.", code="not_authenticated", headers={"WWW-Authenticate": "Bearer"})
    claims = decode_token(creds.credentials, "access")
    user = user_repository.get_by_id(db, uuid.UUID(claims["sub"]))
    if user is None or not user.is_active:
        raise UnauthorizedError("Account unavailable.", code="invalid_token")
    request.state.user_id = str(user.id)  # used by the rate limiter
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_admin(user: CurrentUser) -> User:
    if user.role != UserRole.ADMIN:
        raise ForbiddenError("Administrator access required.")
    return user


class Pagination:
    def __init__(self, limit: Annotated[int, Query(ge=1, le=100)] = 20, offset: Annotated[int, Query(ge=0, le=100000)] = 0):
        self.limit, self.offset = limit, offset


Paging = Annotated[Pagination, Depends()]
