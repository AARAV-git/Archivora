"""Keyword (PostgreSQL full-text) and semantic (pgvector) retrieval. Always scoped to one user."""
from __future__ import annotations

import html
import uuid

from sqlalchemy import cast, func, select, text
from sqlalchemy.dialects.postgresql import REGCONFIG
from sqlalchemy.orm import Session

from app.config import get_settings
from app.models.content import Post
from app.models.embedding import Embedding
from app.repositories.content_repository import PostFilters

_START, _STOP = "\x02", "\x03"


def keyword_search(db: Session, user_id: uuid.UUID, query: str, flt: PostFilters, *, pool: int) -> list[tuple[uuid.UUID, float]]:
    cfg = cast(get_settings().fts_config, REGCONFIG)
    tsq = func.websearch_to_tsquery(cfg, query)
    rank = func.ts_rank_cd(Post.search_vector, tsq, 32).label("rank")
    stmt = (select(Post.id, rank).where(*flt.conditions(user_id), Post.search_vector.is_not(None), Post.search_vector.op("@@")(tsq))
            .order_by(rank.desc(), Post.id).limit(pool))
    return [(pid, float(r)) for pid, r in db.execute(stmt).all()]


def semantic_search(db: Session, user_id: uuid.UUID, vector: list[float], flt: PostFilters, *, pool: int) -> list[tuple[uuid.UUID, float]]:
    """Best-matching chunk per post, as (post_id, cosine similarity)."""
    # HNSW is approximate and applies WHERE after the scan; widen the candidate list so per-user filters keep recall.
    db.execute(text("SET LOCAL hnsw.ef_search = 200"))
    dist = Embedding.embedding.cosine_distance(vector).label("distance")
    inner = (select(Embedding.post_id.label("post_id"), dist)
             .join(Post, Post.id == Embedding.post_id)
             .where(*flt.conditions(user_id), Embedding.user_id == user_id)
             .order_by(dist).limit(pool * 3).subquery())
    best = func.min(inner.c.distance).label("best")
    rows = db.execute(select(inner.c.post_id, best).group_by(inner.c.post_id).order_by(best).limit(pool)).all()
    return [(pid, float(1.0 - d)) for pid, d in rows]


def snippets(db: Session, post_ids: list[uuid.UUID], query: str) -> dict[uuid.UUID, str]:
    """Highlighted excerpts for the visible page only. Returned as HTML-escaped text with <mark> tags ONLY."""
    if not post_ids:
        return {}
    cfg = cast(get_settings().fts_config, REGCONFIG)
    tsq = func.websearch_to_tsquery(cfg, query)
    head = func.ts_headline(cfg, func.left(func.coalesce(Post.text_content, ""), 20000), tsq,
                            f"StartSel={_START}, StopSel={_STOP}, MaxFragments=2, MaxWords=28, MinWords=10, FragmentDelimiter= … ")
    out = {}
    for pid, h in db.execute(select(Post.id, head).where(Post.id.in_(post_ids))).all():
        if h and _START in h:
            out[pid] = html.escape(h).replace(_START, "<mark>").replace(_STOP, "</mark>")
    return out
