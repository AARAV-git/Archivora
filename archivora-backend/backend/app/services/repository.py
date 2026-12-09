"""Logic for organising and browsing the domain / topic library."""
from __future__ import annotations

import uuid

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.exceptions import ConflictError, ForbiddenError, NotFoundError
from app.core.text import slugify
from app.models.domain import Domain
from app.models.enums import UserRole
from app.models.topic import Topic
from app.models.user import User
from app.repositories import taxonomy_repository as tax
from app.schemas.repository import (DomainCreate, DomainOut, DomainTree, DomainUpdate, TopicCreate, TopicOut, TopicUpdate)


def _domain_out(d: Domain, posts: int, topics: int) -> DomainOut:
    return DomainOut(id=d.id, slug=d.slug, name=d.name, description=d.description, is_system=d.user_id is None,
                     post_count=posts, topic_count=topics)


def _topic_out(t: Topic, posts: int = 0) -> TopicOut:
    return TopicOut(id=t.id, domain_id=t.domain_id, slug=t.slug, name=t.name, description=t.description,
                    is_system=t.user_id is None, post_count=posts)


def list_domains(db: Session, user: User) -> list[DomainOut]:
    return [_domain_out(*row) for row in tax.list_domains(db, user.id)]


def tree(db: Session, user: User) -> list[DomainTree]:
    out = []
    for d, posts, topics in tax.list_domains(db, user.id):
        base = _domain_out(d, posts, topics).model_dump()
        out.append(DomainTree(**base, topics=[_topic_out(t, n) for t, n in tax.list_topics(db, d.id, user.id)]))
    return out


def get_domain(db: Session, user: User, domain_id: uuid.UUID) -> Domain:
    d = tax.get_domain(db, domain_id, user.id)
    if d is None:
        raise NotFoundError("Domain not found.")
    return d


def list_topics(db: Session, user: User, domain_id: uuid.UUID) -> list[TopicOut]:
    d = get_domain(db, user, domain_id)
    return [_topic_out(t, n) for t, n in tax.list_topics(db, d.id, user.id)]


def _writable(user: User, owner_id: uuid.UUID | None, system_requested: bool = False) -> uuid.UUID | None:
    """System rows may only be changed by admins; users change only their own."""
    if owner_id is None or system_requested:
        if user.role != UserRole.ADMIN:
            raise ForbiddenError("Only administrators can change shared categories.")
        return None
    if owner_id != user.id:
        raise NotFoundError("Not found.")
    return user.id


def create_domain(db: Session, user: User, data: DomainCreate) -> DomainOut:
    owner = _writable(user, user.id, data.system) if data.system else user.id
    try:
        d = tax.create_domain(db, user_id=owner, name=data.name, description=data.description)
    except IntegrityError:
        db.rollback()
        raise ConflictError("A domain with that name already exists.", code="domain_exists")
    return _domain_out(d, 0, 0)


def update_domain(db: Session, user: User, domain_id: uuid.UUID, data: DomainUpdate) -> DomainOut:
    d = get_domain(db, user, domain_id)
    _writable(user, d.user_id)
    if data.name:
        d.name, d.slug = data.name.strip(), slugify(data.name, 80)
    if "description" in data.model_fields_set:
        d.description = data.description
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise ConflictError("A domain with that name already exists.", code="domain_exists")
    return _domain_out(d, 0, 0)


def delete_domain(db: Session, user: User, domain_id: uuid.UUID) -> None:
    d = get_domain(db, user, domain_id)
    _writable(user, d.user_id)
    tax.delete_domain(db, d)  # posts keep existing (domain_id -> NULL), topics cascade


def create_topic(db: Session, user: User, domain_id: uuid.UUID, data: TopicCreate) -> TopicOut:
    d = get_domain(db, user, domain_id)
    owner = _writable(user, user.id, True) if data.system else user.id
    try:
        t = tax.create_topic(db, domain_id=d.id, user_id=owner, name=data.name.strip(), description=data.description)
    except IntegrityError:
        db.rollback()
        raise ConflictError("A topic with that name already exists in this domain.", code="topic_exists")
    return _topic_out(t)


def _topic(db: Session, user: User, topic_id: uuid.UUID) -> Topic:
    t = tax.get_topic(db, topic_id, user.id)
    if t is None:
        raise NotFoundError("Topic not found.")
    return t


def update_topic(db: Session, user: User, topic_id: uuid.UUID, data: TopicUpdate) -> TopicOut:
    t = _topic(db, user, topic_id)
    _writable(user, t.user_id)
    if data.name:
        t.name, t.slug = data.name.strip(), slugify(data.name, 100)
    if "description" in data.model_fields_set:
        t.description = data.description
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise ConflictError("A topic with that name already exists in this domain.", code="topic_exists")
    return _topic_out(t)


def delete_topic(db: Session, user: User, topic_id: uuid.UUID) -> None:
    t = _topic(db, user, topic_id)
    _writable(user, t.user_id)
    tax.delete_topic(db, t)
