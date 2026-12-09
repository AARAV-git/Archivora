from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel

from app.models.enums import JobKind, ProcessingStatus
from app.schemas.common import ORMModel


class JobOut(ORMModel):
    id: uuid.UUID
    post_id: uuid.UUID
    kind: JobKind
    status: ProcessingStatus
    current_stage: str | None
    progress: int
    step_states: dict[str, Any]
    error_code: str | None
    error_message: str | None
    attempts: int
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


class JobEventOut(ORMModel):
    id: int
    stage: str
    status: str
    message: str
    progress: int
    data: dict[str, Any]
    created_at: datetime


class JobDetail(JobOut):
    events: list[JobEventOut] = []


class StreamTicket(BaseModel):
    ticket: str
    expires_in: int
    stream_url: str
