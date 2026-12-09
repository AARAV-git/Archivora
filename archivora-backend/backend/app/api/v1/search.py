import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.core.rate_limit import limit_search
from app.dependencies import CurrentUser, DbSession, Paging
from app.repositories.content_repository import PostFilters
from app.schemas.search import SearchMode, SearchResponse
from app.services import search as service
from app.services import settings as settings_service

router = APIRouter(prefix="/search", tags=["search"], dependencies=[Depends(limit_search)])


@router.get("", response_model=SearchResponse)
def search(db: DbSession, user: CurrentUser, page: Paging, q: Annotated[str, Query(min_length=2, max_length=300)],
           mode: SearchMode | None = None, domain_id: uuid.UUID | None = None, topic_id: uuid.UUID | None = None,
           tag: Annotated[str | None, Query(max_length=60)] = None):
    """Keyword (exact words), semantic (by meaning) or hybrid (both, fused). Defaults to the user's saved preference."""
    mode = mode or settings_service.get_preferences(user).default_search_mode
    flt = PostFilters(domain_id=domain_id, topic_id=topic_id, tag=tag)
    return service.search(db, user.id, q.strip(), mode=mode, flt=flt, limit=page.limit, offset=page.offset)
