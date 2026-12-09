"""Maps the model's suggested domain/topic onto the real taxonomy (never trusting free text blindly)."""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.text import slugify
from app.models.domain import Domain
from app.models.topic import Topic
from app.repositories import taxonomy_repository as tax
from app.schemas.ai_output import AIAnalysis


@dataclass
class Classification:
    domain: Domain | None
    topic: Topic | None
    confidence: float
    needs_review: bool
    review_reason: str | None


def resolve(db: Session, user_id, a: AIAnalysis) -> Classification:
    s = get_settings()
    slug = slugify(a.domain, 80)
    domain = tax.get_domain_by_slug(db, slug, user_id)
    confidence = a.confidence
    reason = None
    if domain is None:  # model invented a domain -> fall back to 'other' and distrust it
        domain = tax.get_domain_by_slug(db, "other", user_id)
        confidence = min(confidence, 0.4)
        reason = "unrecognised_domain"
    topic = None
    if domain is not None:
        tslug = slugify(a.topic, 100)
        if tslug:
            topic = tax.find_topic(db, domain.id, user_id, tslug)
            if topic is None and confidence >= s.classification_min_confidence:
                topic = tax.create_topic(db, domain_id=domain.id, user_id=user_id, name=a.topic.strip()[:140])
    if confidence < s.classification_min_confidence:
        reason = reason or "low_confidence_classification"
    elif domain is not None and domain.slug == "other":
        reason = reason or "no_matching_domain"
    return Classification(domain, topic, confidence, reason is not None, reason)
