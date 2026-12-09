"""Startup / shutdown actions (connect and disconnect database and Redis)."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.config import get_settings
from app.core.logging import configure_logging

log = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    configure_logging(s.log_level, s.log_json)
    from app.db.session import check_database, dispose_engine
    from app.integrations.redis.client import get_redis

    try:
        check_database()
        log.info("database connection ok")
    except Exception:  # do not crash: /ready reports it, and Neon may be waking from suspend
        log.exception("database not reachable at startup")
    try:
        get_redis().ping()
        log.info("redis connection ok")
    except Exception:
        log.warning("redis not reachable at startup")
    yield
    dispose_engine()
    try:
        get_redis().close()
    except Exception:
        pass
