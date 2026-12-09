from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog


def record(db: Session, *, user_id, action: str, entity_type: str | None = None, entity_id=None, ip: str | None = None,
           user_agent: str | None = None, details: dict | None = None) -> AuditLog:
    row = AuditLog(user_id=user_id, action=action, entity_type=entity_type, entity_id=str(entity_id) if entity_id else None,
                   ip_address=ip, user_agent=(user_agent or "")[:300] or None, details=details or {})
    db.add(row)
    db.flush()
    return row
