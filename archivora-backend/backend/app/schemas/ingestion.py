from __future__ import annotations

import uuid

from pydantic import BaseModel, Field, HttpUrl, field_validator

from app.models.enums import JobKind, ProcessingStatus


class LinkIngestionRequest(BaseModel):
    url: str = Field(min_length=10, max_length=2000)
    # Fallback when LinkedIn will not hand over the post text: the user pastes it.
    text: str | None = Field(default=None, min_length=20, max_length=60000)
    author_name: str | None = Field(default=None, max_length=200)

    @field_validator("url")
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()


class IngestionResponse(BaseModel):
    job_id: uuid.UUID
    content_id: uuid.UUID
    kind: JobKind
    status: ProcessingStatus
    events_url: str
    status_url: str
    reused: bool = False  # true when the Idempotency-Key matched an earlier request
