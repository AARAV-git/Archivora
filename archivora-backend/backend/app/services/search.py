"""Combines keyword and semantic search into one ranked list (Reciprocal Rank Fusion)."""
from __future__ import annotations

import logging
import uuid

from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import PermanentError, TransientError
from app.repositories import content_repository as content_repo
from app.repositories import search_repository as repo
from app.schemas.search import SearchHit, SearchMode, SearchResponse
from app.services import content as content_service
from app.services.intelligence import embeddings

log = logging.getLogger(__name__)


def search(db: Session, user_id: uuid.UUID, query: str, *, mode: SearchMode, flt: content_repo.PostFilters, limit: int,
           offset: int) -> SearchResponse:
    s = get_settings()
    pool = max(s.search_candidate_pool, limit + offset)
    warnings: list[str] = []
    keyword: list[tuple[uuid.UUID, float]] = []
    semantic: list[tuple[uuid.UUID, float]] = []

    if mode in ("keyword", "hybrid"):
        keyword = repo.keyword_search(db, user_id, query, flt, pool=pool)
    if mode in ("semantic", "hybrid"):
        try:
            vector = embeddings.embed_query(query)
            semantic = [(pid, sim) for pid, sim in repo.semantic_search(db, user_id, vector, flt, pool=pool)
                        if sim >= s.semantic_min_similarity]
        except (TransientError, PermanentError):
            if mode == "semantic":
                raise
            warnings.append("semantic_unavailable")  # degrade gracefully to keyword-only
            log.warning("semantic search unavailable; using keyword results only")

    k_rank = {pid: i + 1 for i, (pid, _) in enumerate(keyword)}
    s_rank = {pid: i + 1 for i, (pid, _) in enumerate(semantic)}
    sims = dict(semantic)
    scores: dict[uuid.UUID, float] = {}
    for ranks in (k_rank, s_rank):
        for pid, r in ranks.items():
            scores[pid] = scores.get(pid, 0.0) + 1.0 / (s.rrf_k + r)
    ordered = sorted(scores, key=lambda p: (-scores[p], p))
    total = len(ordered)
    page_ids = ordered[offset:offset + limit]

    posts = content_repo.get_posts_by_ids(db, page_ids, user_id)
    snips = repo.snippets(db, [p for p in page_ids if p in k_rank], query) if k_rank else {}
    items = []
    for pid in page_ids:
        post = posts.get(pid)
        if post is None:
            continue
        matched = [m for m, present in (("keyword", pid in k_rank), ("semantic", pid in s_rank)) if present]
        items.append(SearchHit(content=content_service.to_summary(post), score=round(scores[pid], 6), matched_by=matched,
                               snippet=snips.get(pid), keyword_rank=k_rank.get(pid), semantic_rank=s_rank.get(pid),
                               similarity=round(sims[pid], 4) if pid in sims else None))
    return SearchResponse(query=query, mode=mode, items=items, total=total, limit=limit, offset=offset, warnings=warnings)
