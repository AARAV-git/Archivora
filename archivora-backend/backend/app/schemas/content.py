from __future__ import annotations

import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, Field

from app.models.enums import ClassificationSource, FetchStatus, ProcessingStatus, SourceKind
from app.schemas.attachment import AttachmentOut
from app.schemas.common import ORMModel


class DomainRef(ORMModel):
    id: uuid.UUID
    slug: str
    name: str


class TopicRef(ORMModel):
    id: uuid.UUID
    slug: str
    name: str


class SourceOut(ORMModel):
    kind: SourceKind
    url: str | None
    canonical_url: str | None
    fetch_status: FetchStatus
    storage_object_id: uuid.UUID | None


class AnalysisOut(ORMModel):
    summary: str
    key_points: list[str]
    entities: list[str]
    content_type: str | None
    language: str | None
    confidence: float | None
    model: str | None
    created_at: datetime


class ContentSummary(ORMModel):
    """List-view shape."""
    id: uuid.UUID
    title: str | None
    author_name: str | None
    status: ProcessingStatus
    summary: str | None = None
    domain: DomainRef | None
    topic: TopicRef | None
    tags: list[str] = []
    source_kind: SourceKind | None = None
    source_url: str | None = None
    needs_review: bool
    review_reason: str | None
    duplicate_of_id: uuid.UUID | None
    created_at: datetime
    posted_at: datetime | None


class ContentDetail(ContentSummary):
    author_headline: str | None
    author_profile_url: str | None
    text_content: str | None
    visual_description: str | None
    language: str | None
    classification_confidence: float | None
    classification_source: ClassificationSource | None
    duplicate_score: float | None
    analysis: AnalysisOut | None
    source: SourceOut | None
    attachments: list[AttachmentOut]
    latest_job_id: uuid.UUID | None = None
    screenshot_file_id: uuid.UUID | None = None


class ContentUpdate(BaseModel):
    """User edits. Changing domain/topic marks the classification as user-confirmed."""
    title: str | None = Field(default=None, max_length=300)
    domain_id: uuid.UUID | None = None
    topic_id: uuid.UUID | None = None
    tags: list[str] | None = Field(default=None, max_length=15)
    summary: str | None = Field(default=None, min_length=1, max_length=2000)
    confirm_review: bool | None = None  # clear the needs-review flag


class ProvideTextRequest(BaseModel):
    text: str = Field(min_length=20, max_length=60000)
    author_name: str | None = Field(default=None, max_length=200)
    title: str | None = Field(default=None, max_length=300)


class SimilarPost(BaseModel):
    content: ContentSummary
    similarity: float


class ReprocessRequest(BaseModel):
    reclassify: bool = True
