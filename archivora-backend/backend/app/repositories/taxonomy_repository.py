"""Domains, topics and tags. System rows have user_id NULL and are visible to everyone."""
from __future__ import annotations

import uuid

from sqlalchemy import and_, delete, func, or_, select
from sqlalchemy.orm import Session

from app.core.text import slugify
from app.models.content import Post
from app.models.domain import Domain
from app.models.enums import TagSource
from app.models.tag import PostTag, Tag
from app.models.topic import Topic


# --- domains ----------------------------------------------------------------
def _visible_domain(user_id):
    return or_(Domain.user_id.is_(None), Domain.user_id == user_id)


def list_domains(db: Session, user_id: uuid.UUID) -> list[tuple[Domain, int, int]]:
    post_count = (select(Post.domain_id, func.count().label("n")).where(Post.user_id == user_id).group_by(Post.domain_id).subquery())
    topic_count = (select(Topic.domain_id, func.count().label("n")).where(or_(Topic.user_id.is_(None), Topic.user_id == user_id))
                   .group_by(Topic.domain_id).subquery())
    rows = db.execute(
        select(Domain, func.coalesce(post_count.c.n, 0), func.coalesce(topic_count.c.n, 0))
        .outerjoin(post_count, post_count.c.domain_id == Domain.id)
        .outerjoin(topic_count, topic_count.c.domain_id == Domain.id)
        .where(_visible_domain(user_id)).order_by(Domain.sort_order, Domain.name)).all()
    return [(d, int(p), int(t)) for d, p, t in rows]


def list_domain_candidates(db: Session, user_id: uuid.UUID) -> list[Domain]:
    return list(db.scalars(select(Domain).where(_visible_domain(user_id)).order_by(Domain.sort_order, Domain.name)).all())


def get_domain(db: Session, domain_id: uuid.UUID, user_id: uuid.UUID) -> Domain | None:
    return db.scalar(select(Domain).where(Domain.id == domain_id, _visible_domain(user_id)))


def get_domain_by_slug(db: Session, slug: str, user_id: uuid.UUID) -> Domain | None:
    # system domains win over a same-slug user domain
    return db.scalar(select(Domain).where(Domain.slug == slug, _visible_domain(user_id))
                     .order_by(Domain.user_id.is_(None).desc()).limit(1))


def create_domain(db: Session, *, user_id: uuid.UUID | None, name: str, description: str | None, sort_order: int = 100) -> Domain:
    d = Domain(user_id=user_id, name=name, slug=slugify(name, 80) or "domain", description=description, sort_order=sort_order)
    db.add(d)
    db.flush()
    return d


def delete_domain(db: Session, domain: Domain) -> None:
    db.delete(domain)
    db.flush()


# --- topics -----------------------------------------------------------------
def _visible_topic(user_id):
    return or_(Topic.user_id.is_(None), Topic.user_id == user_id)


def list_topics(db: Session, domain_id: uuid.UUID, user_id: uuid.UUID) -> list[tuple[Topic, int]]:
    counts = (select(Post.topic_id, func.count().label("n")).where(Post.user_id == user_id).group_by(Post.topic_id).subquery())
    rows = db.execute(select(Topic, func.coalesce(counts.c.n, 0)).outerjoin(counts, counts.c.topic_id == Topic.id)
                      .where(Topic.domain_id == domain_id, _visible_topic(user_id)).order_by(Topic.name)).all()
    return [(t, int(n)) for t, n in rows]


def topics_by_domain_slug(db: Session, user_id: uuid.UUID) -> dict[str, list[str]]:
    rows = db.execute(select(Domain.slug, Topic.name).join(Topic, Topic.domain_id == Domain.id)
                      .where(_visible_domain(user_id), _visible_topic(user_id)).order_by(Topic.name)).all()
    out: dict[str, list[str]] = {}
    for slug, name in rows:
        out.setdefault(slug, []).append(name)
    return out


def get_topic(db: Session, topic_id: uuid.UUID, user_id: uuid.UUID) -> Topic | None:
    return db.scalar(select(Topic).where(Topic.id == topic_id, _visible_topic(user_id)))


def find_topic(db: Session, domain_id: uuid.UUID, user_id: uuid.UUID, slug: str) -> Topic | None:
    return db.scalar(select(Topic).where(Topic.domain_id == domain_id, Topic.slug == slug, _visible_topic(user_id))
                     .order_by(Topic.user_id.is_(None).desc()).limit(1))


def create_topic(db: Session, *, domain_id: uuid.UUID, user_id: uuid.UUID | None, name: str, description: str | None = None) -> Topic:
    t = Topic(domain_id=domain_id, user_id=user_id, name=name, slug=slugify(name, 100) or "topic", description=description)
    db.add(t)
    db.flush()
    return t


def delete_topic(db: Session, topic: Topic) -> None:
    db.delete(topic)
    db.flush()


# --- tags -------------------------------------------------------------------
def get_or_create_tags(db: Session, user_id: uuid.UUID, names: list[str]) -> list[Tag]:
    wanted: dict[str, str] = {}
    for n in names:
        s = slugify(n, 60)
        if s:
            wanted.setdefault(s, n.strip()[:60])
    if not wanted:
        return []
    existing = {t.slug: t for t in db.scalars(select(Tag).where(Tag.user_id == user_id, Tag.slug.in_(list(wanted)))).all()}
    for slug, name in wanted.items():
        if slug not in existing:
            t = Tag(user_id=user_id, slug=slug, name=name)
            db.add(t)
            existing[slug] = t
    db.flush()
    return [existing[s] for s in wanted]


def set_post_tags(db: Session, post_id: uuid.UUID, user_id: uuid.UUID, names: list[str], source: TagSource, *, replace_all: bool = False) -> None:
    """AI tagging replaces only AI-sourced tags (user tags survive re-analysis); user edits replace everything."""
    if replace_all:
        db.execute(delete(PostTag).where(PostTag.post_id == post_id))
    else:
        db.execute(delete(PostTag).where(PostTag.post_id == post_id, PostTag.source == source))
    tags = get_or_create_tags(db, user_id, names)
    have = set(db.scalars(select(PostTag.tag_id).where(PostTag.post_id == post_id)).all())
    for t in tags:
        if t.id not in have:
            db.add(PostTag(post_id=post_id, tag_id=t.id, source=source))
    db.flush()


def list_tags(db: Session, user_id: uuid.UUID, limit: int = 200) -> list[tuple[Tag, int]]:
    rows = db.execute(select(Tag, func.count(PostTag.post_id)).outerjoin(PostTag, PostTag.tag_id == Tag.id)
                      .where(Tag.user_id == user_id).group_by(Tag.id).order_by(func.count(PostTag.post_id).desc(), Tag.name).limit(limit)).all()
    return [(t, int(n)) for t, n in rows]


def prune_unused_tags(db: Session, user_id: uuid.UUID) -> None:
    used = select(PostTag.tag_id)
    db.execute(delete(Tag).where(Tag.user_id == user_id, Tag.id.not_in(used)))
