"""Fixed-window rate limiting backed by Redis (protects cost and abuse). Fails open if Redis is down."""
from __future__ import annotations

import logging
import time
from collections.abc import Callable

import redis
from fastapi import Depends, Request, Response

from app.config import get_settings
from app.core.exceptions import RateLimitedError
from app.integrations.redis.client import get_redis

log = logging.getLogger(__name__)
_UNITS = {"second": 1, "minute": 60, "hour": 3600, "day": 86400}


def parse_limit(spec: str) -> tuple[int, int]:
    count, _, unit = spec.partition("/")
    return int(count), _UNITS[unit.strip().rstrip("s")]


def client_ip(request: Request) -> str:
    fwd = request.headers.get("x-forwarded-for")  # Render sits behind a proxy
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate_limit(spec_getter: Callable[[], str], scope: str, by_user: bool = True):
    """Dependency factory. `spec_getter` is evaluated per request so settings changes/tests apply."""

    def dependency(request: Request, response: Response) -> None:
        s = get_settings()
        if not s.rate_limit_enabled:
            return
        limit, window = parse_limit(spec_getter())
        ident = None
        if by_user:
            ident = getattr(request.state, "user_id", None)
        ident = ident or client_ip(request)
        bucket = int(time.time() // window)
        key = f"archivora:rl:{scope}:{ident}:{bucket}"
        try:
            r = get_redis()
            pipe = r.pipeline()
            pipe.incr(key)
            pipe.expire(key, window + 1)
            count = pipe.execute()[0]
        except redis.RedisError:
            log.warning("rate limiter unavailable, failing open")
            return
        remaining = max(0, limit - count)
        reset = (bucket + 1) * window - int(time.time())
        response.headers["X-RateLimit-Limit"] = str(limit)
        response.headers["X-RateLimit-Remaining"] = str(remaining)
        response.headers["X-RateLimit-Reset"] = str(reset)
        if count > limit:
            raise RateLimitedError("Too many requests. Please slow down.", headers={"Retry-After": str(max(1, reset))},
                                   details={"limit": limit, "window_seconds": window})

    return dependency


limit_auth = rate_limit(lambda: get_settings().rate_limit_auth, "auth", by_user=False)
limit_ingest = rate_limit(lambda: get_settings().rate_limit_ingest, "ingest")
limit_search = rate_limit(lambda: get_settings().rate_limit_search, "search")
limit_default = rate_limit(lambda: get_settings().rate_limit_default, "default")
