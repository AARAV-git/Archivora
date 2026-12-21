"""Completion / failure callbacks: decide the final status and tell the frontend."""
from __future__ import annotations

import logging
import uuid

from app.db.session import session_scope
from app.models.content import Post
from app.models.enums import ProcessingStatus, Stage, StepStatus
from app.repositories import job_repository as jobs
from app.services import processing
from app.tasks.celery_app import celery_app

log = logging.getLogger(__name__)

REVIEW_MESSAGES = {
    "low_confidence_classification": "The AI was unsure about the category. Please confirm or change it.",
    "unrecognised_domain": "The AI proposed an unknown category. Please choose one.",
    "no_matching_domain": "No category fit well. Please choose one.",
    "low_ocr_confidence": "The screenshot was hard to read. Please check the extracted text.",
    "not_a_linkedin_post": "This image may not be a LinkedIn post. Please check it.",
    "text_may_be_truncated": "LinkedIn only shared part of the post. Paste the full text for a better result.",
}


def decide_final_status(job, post: Post) -> tuple[ProcessingStatus, str]:
    steps = job.step_states or {}
    failed = [k for k, v in steps.items() if v.get("status") == StepStatus.FAILED.value]
    if failed:
        return ProcessingStatus.PARTIALLY_COMPLETED, f"Saved, but the {' and '.join(failed)} step failed. Keyword search still works."
    if post.needs_review:
        return ProcessingStatus.REVIEW_REQUIRED, REVIEW_MESSAGES.get(post.review_reason or "", "Please review this post.")
    return ProcessingStatus.COMPLETED, "Done. Your post is saved and searchable."


@celery_app.task(name="archivora.callbacks.finalize_job", bind=True, acks_late=True)
def finalize_job(self, job_id: str):
    with session_scope() as db:
        job = jobs.get(db, uuid.UUID(job_id))
        if job is None or job.status.is_terminal and job.halted:
            return
        post = db.get(Post, job.post_id)
        if post is None:
            return
        if job.status == ProcessingStatus.FAILED:
            return
        flags = [f for f in (job.options or {}).get("review_flags", []) if f not in ("text_may_be_truncated", "low_ocr_confidence")]
        if flags and not post.needs_review:
            post.needs_review, post.review_reason = True, flags[0]
        processing.start_stage(db, job, Stage.FINALIZE, "Finishing up")
        status, message = decide_final_status(job, post)
        if post.duplicate_of_id and status == ProcessingStatus.COMPLETED:
            message += " It looks similar to a post you already saved."
        processing.finish_job(db, job, status, message=message)


@celery_app.task(name="archivora.callbacks.on_pipeline_error", acks_late=True)
def on_pipeline_error(job_id: str):
    """Safety net for crashes that escaped the stage runner (e.g. database down mid-stage)."""
    with session_scope() as db:
        job = jobs.get(db, uuid.UUID(job_id))
        if job is None or job.status.is_terminal:
            return
        job.halted = True
        processing.finish_job(db, job, ProcessingStatus.FAILED, message="Processing stopped unexpectedly. You can retry.",
                              code="pipeline_error", error="Processing stopped unexpectedly.")
