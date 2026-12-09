"""Background job: retrieve the post content for URL submissions."""
from __future__ import annotations

from datetime import datetime, timezone

from app.core.exceptions import ContentRestrictedError, PermanentError, TransientError
from app.core.text import clean_text
from app.config import get_settings
from app.models.enums import DocumentKind, FetchStatus, SourceKind, Stage
from app.repositories import content_repository as repo
from app.services.ingestion import linkedin
from app.tasks.base import run_stage
from app.tasks.celery_app import celery_app


def _work(db, job, post):
    source = repo.get_source(db, post.id)
    if source is None or source.kind != SourceKind.URL:
        return "Not a link submission; nothing to fetch.", None, True
    if post.text_content:  # user-provided text, or fetched on an earlier run
        return "Post text already available.", None, True

    result = linkedin.fetch_post(source.canonical_url)
    source.http_status = result.http_status
    source.raw_metadata = {**(source.raw_metadata or {}), "fetch": result.meta, "truncated": result.truncated}
    if result.status == "restricted":
        source.fetch_status = FetchStatus.RESTRICTED
        db.commit()
        raise ContentRestrictedError()
    if result.status == "failed":
        if result.http_status in (404, 410):
            source.fetch_status = FetchStatus.FAILED
            db.commit()
            raise PermanentError("LinkedIn says this post no longer exists.", code="post_not_found")
        raise TransientError("LinkedIn fetch failed")

    text = clean_text(result.text, get_settings().max_text_chars)
    post.text_content = text
    post.title = post.title or result.title
    post.author_name = post.author_name or result.author_name
    post.author_headline = result.author_headline or post.author_headline
    post.author_profile_url = result.author_profile_url or post.author_profile_url
    post.posted_at = result.posted_at or post.posted_at
    source.fetch_status = FetchStatus.FETCHED
    source.fetched_at = datetime.now(timezone.utc)
    repo.replace_document(db, user_id=post.user_id, post_id=post.id, attachment_id=None, kind=DocumentKind.LINK_TEXT, text_=text,
                          extraction_method="html")
    if result.truncated:
        opts = dict(job.options or {})
        opts["review_flags"] = [*opts.get("review_flags", []), "text_may_be_truncated"]
        job.options = opts
    return f"Retrieved {len(text)} characters from LinkedIn.", {"chars": len(text), "truncated": result.truncated}, False


@celery_app.task(name="archivora.ingestion.fetch_content", bind=True, acks_late=True, max_retries=5)
def fetch_content(self, job_id: str):
    run_stage(self, job_id, Stage.FETCH, "Retrieving the post from LinkedIn", _work)
