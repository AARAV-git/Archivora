"""Background job: Gemini summary + classification."""
from __future__ import annotations

from app.models.enums import Stage
from app.services.intelligence import analysis
from app.tasks.base import run_stage
from app.tasks.celery_app import celery_app


def _work(db, job, post):
    reclassify = (job.options or {}).get("reclassify", True)
    out = analysis.run_analysis(db, post, reclassify=reclassify)
    return "Summary and classification ready.", out, False


@celery_app.task(name="archivora.analysis.analyze_content", bind=True, acks_late=True, max_retries=5)
def analyze_content(self, job_id: str):
    run_stage(self, job_id, Stage.ANALYZE, "Analysing the post with AI", _work)
