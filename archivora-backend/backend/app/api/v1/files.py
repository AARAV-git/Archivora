import uuid

from fastapi import APIRouter, Depends, Query
from fastapi.responses import RedirectResponse

from app.core.rate_limit import limit_default
from app.dependencies import CurrentUser, DbSession
from app.schemas.file import DownloadLink
from app.services import files as service

router = APIRouter(prefix="/files", tags=["files"], dependencies=[Depends(limit_default)])


@router.get("/{file_id}/link", response_model=DownloadLink)
def get_link(file_id: uuid.UUID, db: DbSession, user: CurrentUser, download: bool = False):
    """Short-lived signed URL for a stored screenshot/document. Buckets stay private."""
    return service.create_download_link(db, user.id, file_id, download=download)


@router.get("/{file_id}/download")
def download(file_id: uuid.UUID, db: DbSession, user: CurrentUser, attachment: bool = Query(False)):
    link = service.create_download_link(db, user.id, file_id, download=attachment)
    return RedirectResponse(link.url, status_code=307, headers={"Cache-Control": "no-store"})
