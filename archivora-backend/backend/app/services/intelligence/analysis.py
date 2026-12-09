"""Runs the full AI analysis step for one post and persists the validated result."""
from __future__ import annotations

from sqlalchemy.orm import Session

from app.core.exceptions import PermanentError
from app.integrations.gemini import prompts
from app.integrations.gemini.client import get_ai_client
from app.models.content import Post
from app.models.enums import ClassificationSource, TagSource
from app.repositories import content_repository as repo
from app.repositories import taxonomy_repository as tax
from app.schemas.ai_output import AIAnalysis
from app.services.intelligence import classification, summarization

MAX_POST_CHARS = 30_000
MAX_ATTACHMENT_CHARS = 12_000


def run_analysis(db: Session, post: Post, *, reclassify: bool = True) -> dict:
    text = (post.text_content or "").strip()
    if not text and not post.visual_description:
        raise PermanentError("There is no text to analyse.", code="no_text")

    docs = [d for d in repo.list_documents(db, post.id) if d.attachment_id]
    attachments = []
    names = {a.id: a.filename for a in repo.list_attachments(db, post.id)}
    for d in docs:
        attachments.append((names.get(d.attachment_id, "attachment"), d.text[:MAX_ATTACHMENT_CHARS]))

    domains = tax.list_domain_candidates(db, post.user_id)
    prompt = prompts.build_analysis_prompt(
        text=text[:MAX_POST_CHARS], visual_description=post.visual_description, attachments=attachments[:5],
        author=post.author_name, domains=[(d.slug, d.name, d.description or "") for d in domains],
        topics_by_domain=tax.topics_by_domain_slug(db, post.user_id))

    client = get_ai_client()
    result, usage = client.generate_structured(system=prompts.ANALYSIS_SYSTEM, prompt=prompt, schema=AIAnalysis)
    summary, points = summarization.finalize_summary(result)
    cls = classification.resolve(db, post.user_id, result)

    repo.save_analysis(
        db, user_id=post.user_id, post_id=post.id, summary=summary, key_points=points, tags=result.tags, entities=result.entities,
        content_type=result.content_type, language=result.language, suggested_domain=result.domain, suggested_topic=result.topic,
        confidence=cls.confidence, model=client.model_name, prompt_version=prompts.PROMPT_VERSION,
        prompt_tokens=usage.prompt_tokens, output_tokens=usage.output_tokens, raw_output=result.model_dump())

    if not post.title:
        post.title = result.title[:300]
    post.language = result.language or post.language
    user_locked = post.classification_source == ClassificationSource.USER
    if reclassify and not user_locked:
        post.domain_id = cls.domain.id if cls.domain else None
        post.topic_id = cls.topic.id if cls.topic else None
        post.classification_confidence = cls.confidence
        post.classification_source = ClassificationSource.AI
        post.needs_review = cls.needs_review
        post.review_reason = cls.review_reason
    tax.set_post_tags(db, post.id, post.user_id, result.tags, TagSource.AI)
    db.flush()
    repo.refresh_search_vector(db, post.id)
    return {"domain": cls.domain.slug if cls.domain else None, "topic": cls.topic.name if cls.topic else None,
            "confidence": cls.confidence, "needs_review": cls.needs_review}
