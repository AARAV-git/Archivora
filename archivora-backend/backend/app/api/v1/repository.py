import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Response, status

from app.core.rate_limit import limit_default
from app.dependencies import CurrentUser, DbSession, Paging
from app.repositories import taxonomy_repository as tax
from app.repositories.content_repository import PostFilters
from app.schemas.common import Page
from app.schemas.content import ContentSummary
from app.schemas.repository import (DomainCreate, DomainOut, DomainTree, DomainUpdate, TopicCreate, TopicOut, TopicUpdate)
from app.services import content as content_service
from app.services import repository as service

router = APIRouter(prefix="/repository", tags=["repository"], dependencies=[Depends(limit_default)])


@router.get("/tree", response_model=list[DomainTree])
def library_tree(db: DbSession, user: CurrentUser):
    """The whole folder-like library in one call: domains -> topics, with post counts."""
    return service.tree(db, user)


@router.get("/domains", response_model=list[DomainOut])
def list_domains(db: DbSession, user: CurrentUser):
    return service.list_domains(db, user)


@router.post("/domains", response_model=DomainOut, status_code=status.HTTP_201_CREATED)
def create_domain(data: DomainCreate, db: DbSession, user: CurrentUser):
    return service.create_domain(db, user, data)


@router.patch("/domains/{domain_id}", response_model=DomainOut)
def update_domain(domain_id: uuid.UUID, data: DomainUpdate, db: DbSession, user: CurrentUser):
    return service.update_domain(db, user, domain_id, data)


@router.delete("/domains/{domain_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_domain(domain_id: uuid.UUID, db: DbSession, user: CurrentUser):
    service.delete_domain(db, user, domain_id)
    return Response(status_code=204)


@router.get("/domains/{domain_id}/topics", response_model=list[TopicOut])
def list_topics(domain_id: uuid.UUID, db: DbSession, user: CurrentUser):
    return service.list_topics(db, user, domain_id)


@router.post("/domains/{domain_id}/topics", response_model=TopicOut, status_code=status.HTTP_201_CREATED)
def create_topic(domain_id: uuid.UUID, data: TopicCreate, db: DbSession, user: CurrentUser):
    return service.create_topic(db, user, domain_id, data)


@router.patch("/topics/{topic_id}", response_model=TopicOut)
def update_topic(topic_id: uuid.UUID, data: TopicUpdate, db: DbSession, user: CurrentUser):
    return service.update_topic(db, user, topic_id, data)


@router.delete("/topics/{topic_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_topic(topic_id: uuid.UUID, db: DbSession, user: CurrentUser):
    service.delete_topic(db, user, topic_id)
    return Response(status_code=204)


@router.get("/domains/{domain_id}/content", response_model=Page[ContentSummary])
def domain_content(domain_id: uuid.UUID, db: DbSession, user: CurrentUser, page: Paging):
    service.get_domain(db, user, domain_id)
    items, total = content_service.list_content(db, user.id, PostFilters(domain_id=domain_id), sort="created_at", desc=True,
                                                limit=page.limit, offset=page.offset)
    return Page(items=items, total=total, limit=page.limit, offset=page.offset)


@router.get("/topics/{topic_id}/content", response_model=Page[ContentSummary])
def topic_content(topic_id: uuid.UUID, db: DbSession, user: CurrentUser, page: Paging):
    if tax.get_topic(db, topic_id, user.id) is None:
        from app.core.exceptions import NotFoundError
        raise NotFoundError("Topic not found.")
    items, total = content_service.list_content(db, user.id, PostFilters(topic_id=topic_id), sort="created_at", desc=True,
                                                limit=page.limit, offset=page.offset)
    return Page(items=items, total=total, limit=page.limit, offset=page.offset)


@router.get("/tags")
def list_tags(db: DbSession, user: CurrentUser, limit: Annotated[int, Query(ge=1, le=500)] = 200):
    return [{"id": t.id, "name": t.name, "slug": t.slug, "post_count": n} for t, n in tax.list_tags(db, user.id, limit)]
