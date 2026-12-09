"""Turns a post into vectors for semantic search (chunk 0 = overview, then body chunks)."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.exceptions import PermanentError
from app.core.text import chunk_text
from app.integrations.gemini.client import get_ai_client
from app.models.content import Post
from app.repositories import content_repository as repo


def build_chunks(db: Session, post: Post) -> list[str]:
    analysis = repo.current_analysis(db, post.id)
    overview_parts = [post.title or "", analysis.summary if analysis else ""]
    if analysis:
        overview_parts += list(analysis.key_points[:5]) + [" ".join(analysis.tags)]
    overview = "\n".join(p for p in overview_parts if p).strip()
    body = post.text_content or ""
    for d in repo.list_documents(db, post.id):
        if d.attachment_id:
            body += "\n" + d.text[:20000]
    chunks = [overview] if overview else []
    chunks += chunk_text(body, max_chunks=19)
    return [c for c in chunks if c.strip()]


def run_embedding(db: Session, post: Post) -> int:
    chunks = build_chunks(db, post)
    if not chunks:
        raise PermanentError("Nothing to embed.", code="no_text")
    client = get_ai_client()
    vectors = client.embed(chunks)
    return repo.replace_embeddings(db, user_id=post.user_id, post_id=post.id, model=client.embedding_model_name,
                                   chunks=list(zip(chunks, vectors)))


def embed_query(query: str) -> list[float]:
    return get_ai_client().embed([query], query=True)[0]
