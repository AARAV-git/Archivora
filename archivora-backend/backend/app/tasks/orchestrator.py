"""Runs the steps in order: fetch -> extract -> analyse -> embed -> finish."""
from __future__ import annotations

import logging

from celery import chain

from app.models.processing_job import ProcessingJob
from app.tasks.analysis_tasks import analyze_content
from app.tasks.callbacks import finalize_job, on_pipeline_error
from app.tasks.embedding_tasks import embed_content
from app.tasks.extraction_tasks import extract_content
from app.tasks.ingestion_tasks import fetch_content

log = logging.getLogger(__name__)


def build_pipeline(job_id: str):
    return chain(fetch_content.si(job_id), extract_content.si(job_id), analyze_content.si(job_id),
                 embed_content.si(job_id), finalize_job.si(job_id))


def enqueue_pipeline(job: ProcessingJob) -> str:
    """Call AFTER the job row is committed so the worker can see it. Returns the Celery id."""
    job_id = str(job.id)
    result = build_pipeline(job_id).apply_async(link_error=on_pipeline_error.si(job_id))
    log.info("pipeline enqueued", extra={"job_id": job_id})
    return str(result.id)
