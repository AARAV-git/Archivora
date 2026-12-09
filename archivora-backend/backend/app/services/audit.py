from __future__ import annotations

from fastapi import Request
from sqlalchemy.orm import Session

from app.core.rate_limit import client_ip
from app.repositories import audit_repository


def log_action(db: Session, request: Request | None, user_id, action: str, entity_type: str | None = None, entity_id=None,
               details: dict | None = None) -> None:
    ip = client_ip(request) if request else None
    ua = request.headers.get("user-agent") if request else None
    audit_repository.record(db, user_id=user_id, action=action, entity_type=entity_type, entity_id=entity_id, ip=ip,
                            user_agent=ua, details=details)
