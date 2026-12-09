from __future__ import annotations

import re
import uuid

from pydantic import BaseModel, Field, field_validator

from app.schemas.common import ORMModel


class TopicOut(ORMModel):
    id: uuid.UUID
    domain_id: uuid.UUID
    slug: str
    name: str
    description: str | None
    is_system: bool
    post_count: int = 0


class DomainOut(ORMModel):
    id: uuid.UUID
    slug: str
    name: str
    description: str | None
    is_system: bool
    post_count: int = 0
    topic_count: int = 0


class DomainTree(DomainOut):
    topics: list[TopicOut] = []


class DomainCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    system: bool = False  # admins only

    @field_validator("name")
    @classmethod
    def _strip(cls, v):
        return re.sub(r"\s+", " ", v).strip()


class DomainUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    description: str | None = Field(default=None, max_length=500)


class TopicCreate(BaseModel):
    name: str = Field(min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=500)
    system: bool = False


class TopicUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=140)
    description: str | None = Field(default=None, max_length=500)
