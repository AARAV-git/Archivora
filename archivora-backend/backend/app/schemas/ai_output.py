"""The exact shapes Gemini must answer in. Answers are validated against these before anything is saved."""
from __future__ import annotations

import re
from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, field_validator

ContentType = Literal["text_post", "article_share", "carousel_or_slides", "infographic", "job_post",
                      "announcement", "poll", "other"]


def _clamp01(v):
    try:
        return max(0.0, min(1.0, float(v)))
    except (TypeError, ValueError):
        return 0.0


Confidence = Annotated[float, BeforeValidator(_clamp01)]


def _str_or_none(v):
    if v is None:
        return None
    v = str(v).strip()
    return v or None


OptStr = Annotated[str | None, BeforeValidator(_str_or_none)]


class OCRResult(BaseModel):
    model_config = ConfigDict(extra="ignore")
    text: str = ""
    author_name: OptStr = None
    author_headline: OptStr = None
    posted_at_text: OptStr = None
    visual_description: OptStr = None
    language: OptStr = None
    is_linkedin_post: bool = True
    confidence: Confidence = 0.0


class DocumentText(BaseModel):
    model_config = ConfigDict(extra="ignore")
    text: str = ""
    visual_description: OptStr = None


class AIAnalysis(BaseModel):
    model_config = ConfigDict(extra="ignore")
    title: str = Field(min_length=1, max_length=300)
    summary: str = Field(min_length=10)
    key_points: list[str] = Field(min_length=1)
    tags: list[str] = Field(default_factory=list)
    domain: str = Field(min_length=1)
    topic: str = Field(min_length=1, max_length=140)
    confidence: Confidence
    content_type: ContentType = "other"
    language: OptStr = None
    entities: list[str] = Field(default_factory=list)

    @field_validator("title", "summary", "topic", "domain", mode="before")
    @classmethod
    def _strip(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("key_points", mode="after")
    @classmethod
    def _points(cls, v: list[str]):
        out = [p.strip() for p in v if isinstance(p, str) and p.strip()]
        if not out:
            raise ValueError("key_points must contain at least one non-empty item")
        return out[:10]

    @field_validator("tags", mode="after")
    @classmethod
    def _tags(cls, v: list[str]):
        seen, out = set(), []
        for t in v:
            t = re.sub(r"\s+", " ", str(t).strip().lstrip("#").lower())[:60]
            if t and t not in seen:
                seen.add(t)
                out.append(t)
        return out[:8]

    @field_validator("entities", mode="after")
    @classmethod
    def _entities(cls, v: list[str]):
        return [e.strip()[:80] for e in v if isinstance(e, str) and e.strip()][:10]

    @field_validator("content_type", mode="before")
    @classmethod
    def _ctype(cls, v):
        allowed = {"text_post", "article_share", "carousel_or_slides", "infographic", "job_post", "announcement", "poll", "other"}
        return v if v in allowed else "other"
