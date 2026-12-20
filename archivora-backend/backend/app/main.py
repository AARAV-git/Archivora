"""FastAPI entry point: creates the app, wires middleware, error handlers and routes."""
from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.api.v1.router import api_router
from app.config import get_settings
from app.core.events import lifespan
from app.core.exceptions import AppError
from app.core.middleware import RequestContextMiddleware

log = logging.getLogger(__name__)


def _error(request: Request, status_code: int, code: str, message: str, details=None, headers=None) -> JSONResponse:
    rid = getattr(request.state, "request_id", None)
    return JSONResponse(status_code=status_code, headers=headers,
                        content={"error": {"code": code, "message": message, "details": details, "request_id": rid}})


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(title=s.app_name, version=s.app_version, lifespan=lifespan,
                  docs_url=None if s.is_production else "/docs", redoc_url=None, openapi_url=None if s.is_production else "/openapi.json")

    app.add_middleware(CORSMiddleware, allow_origins=s.cors_origins, allow_credentials=False,
                       allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
                       allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "Last-Event-ID", "X-Request-ID"],
                       expose_headers=["X-Request-ID", "X-RateLimit-Limit", "X-RateLimit-Remaining", "X-RateLimit-Reset", "Retry-After"],
                       max_age=600)
    app.add_middleware(RequestContextMiddleware, hsts=s.is_production)

    @app.exception_handler(AppError)
    async def app_error(request: Request, exc: AppError):
        if exc.status_code >= 500:
            log.error("app error", extra={"code": exc.code, "message_": exc.message})
        return _error(request, exc.status_code, exc.code, exc.message, exc.details, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, exc: RequestValidationError):
        details = [{"field": ".".join(str(p) for p in e["loc"][1:]) or e["loc"][0], "message": e["msg"]} for e in exc.errors()]
        return _error(request, 422, "validation_error", "The request is invalid.", details)

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException):
        code = {404: "not_found", 405: "method_not_allowed"}.get(exc.status_code, "http_error")
        return _error(request, exc.status_code, code, str(exc.detail), headers=getattr(exc, "headers", None))

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        log.exception("unhandled error")
        return _error(request, 500, "internal_error", "Something went wrong on our side.")

    @app.get("/health", tags=["system"], include_in_schema=False)
    @app.get(f"{s.api_v1_prefix}/health", tags=["system"], include_in_schema=False)
    def health():
        return {"status": "ok"}

    @app.get("/ready", tags=["system"], include_in_schema=False)
    @app.get(f"{s.api_v1_prefix}/ready", tags=["system"], include_in_schema=False)
    def ready():
        checks, ok = {}, True
        from app.db.session import check_database
        from app.integrations.redis.client import ping
        from app.integrations.s3.client import get_storage
        for name, fn in (("database", check_database), ("redis", ping), ("storage", lambda: get_storage().check())):
            try:
                fn()
                checks[name] = "ok"
            except Exception as exc:
                ok = False
                checks[name] = f"error: {exc.__class__.__name__}"
        return JSONResponse(status_code=200 if ok else 503, content={"status": "ready" if ok else "degraded", "checks": checks})

    app.include_router(api_router, prefix=s.api_v1_prefix)
    return app


app = create_app()
