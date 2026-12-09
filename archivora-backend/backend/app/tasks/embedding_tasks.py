"""Background job: embeddings for semantic search + near-duplicate check."""
from __future__ import annotations

from app.models.enums import Stage
from app.services.ingestion import duplicate_detection
from app.services.intelligence import embeddings
from app.tasks.base import run_stage
from app.tasks.celery_app import celery_app


def _work(db, job, post):
    n = embeddings.run_embedding(db, post)
    db.flush()
    near = duplicate_detection.mark_near_duplicate(db, post)
    return f"Stored {n} search vectors.", {"chunks": n, "possible_duplicate": near}, False


@celery_app.task(name="archivora.embedding.embed_content", bind=True, acks_late=True, max_retries=5)
def embed_content(self, job_id: str):
    run_stage(self, job_id, Stage.EMBED, "Creating search vectors", _work)
