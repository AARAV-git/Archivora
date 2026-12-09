import uuid
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile, status
from pydantic import BaseModel

from app.config import get_settings
from app.core.rate_limit import limit_default, limit_ingest
from app.api.v1.ingestion import read_upload, response_for
from app.dependencies import CurrentUser, DbSession, Paging
from app.models.enums import ProcessingStatus, SourceKind
from app.repositories.content_repository import PostFilters
from app.schemas.attachment import AttachmentOut
from app.schemas.common import Page
from app.schemas.content import ContentDetail, ContentSummary, ContentUpdate, ProvideTextRequest, ReprocessRequest, SimilarPost
from app.schemas.ingestion import IngestionResponse
from app.services import audit
from app.services import content as service

router = APIRouter(prefix="/content", tags=["content"], dependencies=[Depends(limit_default)])


class AttachmentUploadResponse(BaseModel):
    attachment: AttachmentOut
    job: IngestionResponse


@router.get("", response_model=Page[ContentSummary])
def list_content(db: DbSession, user: CurrentUser, page: Paging,
                 domain_id: uuid.UUID | None = None, topic_id: uuid.UUID | None = None, tag: str | None = Query(None, max_length=60),
                 status_: Annotated[ProcessingStatus | None, Query(alias="status")] = None, needs_review: bool | None = None,
                 source_kind: SourceKind | None = None, created_from: datetime | None = None, created_to: datetime | None = None,
                 duplicates_only: bool = False, sort: Literal["created_at", "posted_at", "title"] = "created_at",
                 order: Literal["desc", "asc"] = "desc"):
    flt = PostFilters(domain_id=domain_id, topic_id=topic_id, tag=tag, status=status_, needs_review=needs_review,
                      source_kind=source_kind, created_from=created_from, created_to=created_to, duplicates_only=duplicates_only)
    items, total = service.list_content(db, user.id, flt, sort=sort, desc=order == "desc", limit=page.limit, offset=page.offset)
    return Page(items=items, total=total, limit=page.limit, offset=page.offset)


@router.get("/{content_id}", response_model=ContentDetail)
def get_content(content_id: uuid.UUID, db: DbSession, user: CurrentUser):
    return service.to_detail(db, service.get_owned(db, user.id, content_id))


@router.patch("/{content_id}", response_model=ContentDetail)
def update_content(content_id: uuid.UUID, data: ContentUpdate, request: Request, db: DbSession, user: CurrentUser):
    post = service.update_content(db, user, content_id, data)
    audit.log_action(db, request, user.id, "content.updated", "post", content_id, {"fields": sorted(data.model_fields_set)})
    return service.to_detail(db, post)


@router.delete("/{content_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_content(content_id: uuid.UUID, request: Request, db: DbSession, user: CurrentUser):
    service.delete_content(db, user, content_id)
    audit.log_action(db, request, user.id, "content.deleted", "post", content_id)
    return Response(status_code=204)


@router.get("/{content_id}/similar", response_model=list[SimilarPost])
def similar_content(content_id: uuid.UUID, db: DbSession, user: CurrentUser, limit: Annotated[int, Query(ge=1, le=20)] = 5):
    return service.similar(db, user.id, content_id, limit)


@router.post("/{content_id}/reprocess", response_model=IngestionResponse, status_code=status.HTTP_202_ACCEPTED, dependencies=[Depends(limit_ingest)])
def reprocess(content_id: uuid.UUID, db: DbSession, user: CurrentUser, data: ReprocessRequest | None = None):
    job = service.reprocess(db, user, content_id, reclassify=(data.reclassify if data else True))
    return response_for(job, service.get_owned(db, user.id, content_id), False)


@router.post("/{content_id}/provide-text", response_model=IngestionResponse, status_code=status.HTTP_202_ACCEPTED, dependencies=[Depends(limit_ingest)])
def provide_text(content_id: uuid.UUID, data: ProvideTextRequest, db: DbSession, user: CurrentUser):
    job = service.provide_text(db, user, content_id, data)
    return response_for(job, service.get_owned(db, user.id, content_id), False)


@router.post("/{content_id}/attachments", response_model=AttachmentUploadResponse, status_code=status.HTTP_202_ACCEPTED, dependencies=[Depends(limit_ingest)])
def add_attachment(content_id: uuid.UUID, request: Request, db: DbSession, user: CurrentUser, file: Annotated[UploadFile, File()]):
    data = read_upload(request, file, get_settings().max_document_mb)
    att, job = service.add_attachment(db, user, content_id, filename=file.filename, content_type=file.content_type, data=data)
    audit.log_action(db, request, user.id, "content.attachment_added", "post", content_id, {"attachment_id": str(att.id)})
    return AttachmentUploadResponse(attachment=AttachmentOut.model_validate(att), job=response_for(job, service.get_owned(db, user.id, content_id), False))


@router.delete("/{content_id}/attachments/{attachment_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_attachment(content_id: uuid.UUID, attachment_id: uuid.UUID, db: DbSession, user: CurrentUser):
    service.delete_attachment(db, user, content_id, attachment_id)
    return Response(status_code=204)
