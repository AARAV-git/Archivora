"""Background job: text extraction + OCR (screenshot and attachments)."""
from __future__ import annotations

from app.core.exceptions import PermanentError
from app.core.text import clean_text, content_hash
from app.integrations.cloudflare_r2.client import get_storage
from app.models.enums import AttachmentKind, DocumentKind, ExtractionStatus, SourceKind, Stage
from app.repositories import content_repository as repo
from app.repositories import storage_repository as storage_repo
from app.services.extraction import ocr, text_extraction
from app.services.ingestion import duplicate_detection
from app.config import get_settings
from app.tasks.base import run_stage
from app.tasks.celery_app import celery_app


def _flag(job, flag: str) -> None:
    opts = dict(job.options or {})
    flags = list(opts.get("review_flags", []))
    if flag not in flags:
        flags.append(flag)
    opts["review_flags"] = flags
    job.options = opts


def _extract_screenshot(db, job, post, source) -> None:
    has_ocr = any(d.kind == DocumentKind.SCREENSHOT_OCR for d in repo.list_documents(db, post.id))
    if has_ocr and post.text_content:
        return  # idempotent on re-run
    obj = storage_repo.get(db, source.storage_object_id) if source.storage_object_id else None
    if obj is None:
        raise PermanentError("The stored screenshot is missing.", code="storage_object_missing")
    data = get_storage().get(obj.key, max_bytes=get_settings().max_image_mb * 1024 * 1024)
    result = ocr.ocr_image(data, obj.content_type)
    if not result.text:
        raise PermanentError("No readable text was found in the screenshot.", code="no_text_found")
    post.text_content = result.text
    post.author_name = post.author_name or result.author_name
    post.author_headline = post.author_headline or result.author_headline
    post.visual_description = result.visual_description
    post.language = post.language or result.language
    repo.replace_document(db, user_id=post.user_id, post_id=post.id, attachment_id=None, kind=DocumentKind.SCREENSHOT_OCR,
                          text_=result.text, extraction_method="gemini_vision", confidence=result.confidence,
                          details={"is_linkedin_post": result.is_linkedin_post})
    if not result.is_linkedin_post:
        _flag(job, "not_a_linkedin_post")
    elif result.confidence < 0.6:
        _flag(job, "low_ocr_confidence")


def _extract_attachment(db, post, att) -> bool:
    from app.models.storage_object import StorageObject  # noqa
    obj = storage_repo.get(db, att.storage_object_id) if att.storage_object_id else None
    if obj is None:
        att.extraction_status, att.extraction_error = ExtractionStatus.FAILED, "stored file missing"
        return False
    data = get_storage().get(obj.key, max_bytes=get_settings().max_document_mb * 1024 * 1024)
    try:
        if att.kind == AttachmentKind.IMAGE:
            r = ocr.ocr_image(data, att.content_type)
            text, method, pages, kind, visual = r.text, "gemini_vision", None, DocumentKind.IMAGE_OCR, r.visual_description
        else:
            ex = text_extraction.extract_text(att.kind, data)
            text, method, pages, kind, visual = ex.text, ex.method, ex.page_count, ex.kind, None
            if att.kind == AttachmentKind.PDF and len(text) < 50:  # scanned PDF: no text layer
                scanned = ocr.read_scanned_pdf(data)
                text, method, visual = scanned.text, "gemini_pdf", scanned.visual_description
    except PermanentError as exc:
        att.extraction_status, att.extraction_error = ExtractionStatus.FAILED, str(exc)[:500]
        return False
    if visual:
        text = f"{text}\n\n[Visual content] {visual}".strip()
    if not text.strip():
        att.extraction_status, att.extraction_error = ExtractionStatus.FAILED, "no text found"
        return False
    repo.replace_document(db, user_id=post.user_id, post_id=post.id, attachment_id=att.id, kind=kind, text_=text,
                          extraction_method=method, page_count=pages)
    att.page_count = pages or att.page_count
    att.extraction_status, att.extraction_error = ExtractionStatus.COMPLETED, None
    return True


def _work(db, job, post):
    source = repo.get_source(db, post.id)
    if source and source.kind == SourceKind.SCREENSHOT:
        _extract_screenshot(db, job, post, source)
    done = failed = 0
    for att in repo.list_attachments(db, post.id):
        if att.extraction_status == ExtractionStatus.COMPLETED:
            continue
        if _extract_attachment(db, post, att):
            done += 1
        else:
            failed += 1
        db.commit()  # keep progress if a later attachment hits a transient error

    docs = repo.list_documents(db, post.id)
    combined = (post.text_content or "") + "\n".join(d.text for d in docs if d.attachment_id)
    if not combined.strip():
        raise PermanentError("No text could be extracted from this submission.", code="no_text_found")
    if post.text_content:
        post.text_content = clean_text(post.text_content, get_settings().max_text_chars)
    post.content_hash = content_hash(combined)
    duplicate = duplicate_detection.mark_exact_text_duplicate(db, post)
    db.flush()
    repo.refresh_search_vector(db, post.id)  # keyword search works even if AI stages fail later
    return (f"Extracted text ({len(combined)} characters).",
            {"chars": len(combined), "attachments_ok": done, "attachments_failed": failed, "exact_duplicate": duplicate}, False)


@celery_app.task(name="archivora.extraction.extract_content", bind=True, acks_late=True, max_retries=5)
def extract_content(self, job_id: str):
    run_stage(self, job_id, Stage.EXTRACT, "Extracting text", _work)
