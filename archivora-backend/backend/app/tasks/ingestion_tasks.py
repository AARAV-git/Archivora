"""Background job: retrieve the post content for URL submissions."""
from __future__ import annotations

from datetime import datetime, timezone

from app.core.exceptions import ContentRestrictedError, PermanentError, TransientError, ValidationFailedError
from app.core.text import clean_text
from app.config import get_settings
from app.models.enums import AttachmentKind, DocumentKind, FetchStatus, SourceKind, Stage, StorageKind
from app.repositories import content_repository as repo
from app.services import files
from app.services.ingestion import linkedin
from app.services.validation import IMAGE_KINDS, validate_upload
from app.tasks.base import run_stage
from app.tasks.celery_app import celery_app


def _work(db, job, post):
    source = repo.get_source(db, post.id)
    if source is None or source.kind != SourceKind.URL:
        return "Not a link submission; nothing to fetch.", None, True
    if post.text_content:  # user-provided text, or fetched on an earlier run
        return "Post text already available.", None, True

    result = linkedin.fetch_post(source.canonical_url)
    if result.status != "fetched" and source.url and source.url != source.canonical_url:
        alt_url = source.url
        try:
            if linkedin.parse_linkedin_url(alt_url).kind == "short":
                alt_url = linkedin.resolve_short_link(alt_url).resolved_url or alt_url
        except Exception:
            pass
        if alt_url and alt_url != source.canonical_url:
            fallback_result = linkedin.fetch_post(alt_url)
            if fallback_result.status == "fetched" or (result.status == "failed" and fallback_result.status != "failed"):
                result = fallback_result
    if result.status == "restricted":
        serp = linkedin.fetch_post_via_serpapi(source.canonical_url, source.url)
        if serp is not None:
            result = serp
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

    # Download any public post images so Vision OCR + AI analysis can read them and show them in the UI.
    attached_images = 0
    max_img_bytes = get_settings().max_image_mb * 1024 * 1024
    for idx, img_url in enumerate(result.image_urls[:4], start=1):
        downloaded = linkedin.safe_get_media(img_url, max_bytes=max_img_bytes)
        if not downloaded:
            continue
        raw_bytes, ctype = downloaded
        try:
            vf = validate_upload(f"post-image-{idx}.jpg", ctype, raw_bytes, allowed=IMAGE_KINDS)
        except ValidationFailedError:
            continue
        if repo.find_attachment_by_hash(db, post.id, vf.sha256):
            continue
        obj = files.store_bytes(db, user_id=post.user_id, data=raw_bytes, vf=vf, kind=StorageKind.ATTACHMENT, post_id=post.id)
        repo.add_attachment(
            db,
            user_id=post.user_id,
            post_id=post.id,
            storage_object_id=obj.id,
            kind=AttachmentKind.IMAGE,
            filename=vf.filename,
            content_type=vf.content_type,
            size_bytes=vf.size_bytes,
            sha256=vf.sha256,
        )
        attached_images += 1

    if result.truncated:
        opts = dict(job.options or {})
        opts["review_flags"] = [*opts.get("review_flags", []), "text_may_be_truncated"]
        job.options = opts
    return (
        f"Retrieved {len(text)} characters" + (f" and {attached_images} image(s)" if attached_images else "") + " from LinkedIn.",
        {"chars": len(text), "images": attached_images, "truncated": result.truncated},
        False,
    )


@celery_app.task(name="archivora.ingestion.fetch_content", bind=True, acks_late=True, max_retries=5)
def fetch_content(self, job_id: str):
    run_stage(self, job_id, Stage.FETCH, "Retrieving the post from LinkedIn", _work)
