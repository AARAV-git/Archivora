"""Maps the model's suggested domain/topic onto the real taxonomy (never trusting free text blindly)."""
from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy.orm import Session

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
    domain_name = (a.domain or "").strip()
    slug = slugify(domain_name, 80)
    domain = tax.get_domain_by_slug(db, slug, user_id) if slug else None

    if domain is None and slug:
        # Match against existing system/user domains by name or slug overlap before creating a new one
        for candidate in tax.list_domain_candidates(db, user_id):
            c_slug = candidate.slug.lower()
            if c_slug != "other" and (slug in c_slug or c_slug in slug or domain_name.lower() in candidate.name.lower()):
                domain = candidate
                break

    if domain is None and domain_name and slug and slug != "other":
        domain = tax.create_domain(db, user_id=user_id, name=domain_name[:100], description=None)

    if domain is None:
        domain = tax.get_domain_by_slug(db, "other", user_id)

    topic = None
    if domain is not None:
        tslug = slugify(a.topic, 100)
        if tslug:
            topic = tax.find_topic(db, domain.id, user_id, tslug)
            if topic is None:
                topic = tax.create_topic(db, domain_id=domain.id, user_id=user_id, name=a.topic.strip()[:140])

    return Classification(domain, topic, a.confidence, False, None)
