"""Redis connections: queue broker (via Celery), rate limiting, and SSE wake-up messages."""
from __future__ import annotations

import logging
import uuid
from functools import lru_cache

import redis
import redis.asyncio as aredis

from app.config import get_settings

log = logging.getLogger(__name__)


@lru_cache
def get_redis() -> redis.Redis:
    return redis.Redis.from_url(get_settings().redis_url, decode_responses=True, socket_timeout=3,
                                socket_connect_timeout=3, health_check_interval=30)


def get_async_redis() -> aredis.Redis:
    # Not cached: each SSE stream owns its connection so cancellation cannot poison a shared one.
    return aredis.Redis.from_url(get_settings().redis_url, decode_responses=True)


def job_channel(job_id: uuid.UUID | str) -> str:
    return f"archivora:job:{job_id}"


def publish_job_wakeup(job_id: uuid.UUID | str) -> None:
    """Tell open SSE streams 'new event row exists'. Best effort: the DB is the source of truth."""
    try:
        get_redis().publish(job_channel(job_id), "1")
    except redis.RedisError:
        log.warning("redis publish failed (SSE will fall back to polling)", extra={"job_id": str(job_id)})


def ping() -> bool:
    return bool(get_redis().ping())
