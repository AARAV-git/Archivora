from fastapi import APIRouter

from app.api.v1 import auth, content, files, ingestion, processing, repository, search, settings

api_router = APIRouter()
for module in (auth, ingestion, content, processing, repository, search, files, settings):
    api_router.include_router(module.router)
