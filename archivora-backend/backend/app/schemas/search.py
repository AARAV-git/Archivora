from __future__ import annotations

import uuid
from typing import Literal

from pydantic import BaseModel

from app.schemas.content import ContentSummary

SearchMode = Literal["hybrid", "keyword", "semantic"]


class SearchHit(BaseModel):
    content: ContentSummary
    score: float
    matched_by: list[Literal["keyword", "semantic"]]
    snippet: str | None = None
    keyword_rank: int | None = None
    semantic_rank: int | None = None
    similarity: float | None = None


class SearchResponse(BaseModel):
    query: str
    mode: SearchMode
    items: list[SearchHit]
    total: int
    limit: int
    offset: int
    warnings: list[str] = []
