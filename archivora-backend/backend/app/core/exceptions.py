"""Application error types. Every error is rendered in one JSON shape (see main.py)."""
from __future__ import annotations

from typing import Any


class AppError(Exception):
    status_code = 500
    code = "internal_error"

    def __init__(self, message: str | None = None, *, code: str | None = None, details: Any = None,
                 headers: dict[str, str] | None = None):
        self.message = message or self.__class__.__name__
        if code:
            self.code = code
        self.details = details
        self.headers = headers
        super().__init__(self.message)


class BadRequestError(AppError):
    status_code, code = 400, "bad_request"


class UnauthorizedError(AppError):
    status_code, code = 401, "unauthorized"


class ForbiddenError(AppError):
    status_code, code = 403, "forbidden"


class NotFoundError(AppError):
    status_code, code = 404, "not_found"


class ConflictError(AppError):
    status_code, code = 409, "conflict"


class PayloadTooLargeError(AppError):
    status_code, code = 413, "payload_too_large"


class UnsupportedMediaError(AppError):
    status_code, code = 415, "unsupported_media_type"


class ValidationFailedError(AppError):
    status_code, code = 422, "validation_error"


class RateLimitedError(AppError):
    status_code, code = 429, "rate_limited"


class ServiceUnavailableError(AppError):
    status_code, code = 503, "service_unavailable"


# --- errors raised inside background tasks / integrations ------------------
class TransientError(Exception):
    """Temporary failure (network, 429/5xx from Gemini, R2 hiccup). The task is retried."""


class PermanentError(Exception):
    """Failure that retrying cannot fix. The stage is marked failed."""

    def __init__(self, message: str, code: str = "processing_failed"):
        super().__init__(message)
        self.code = code


class ContentRestrictedError(PermanentError):
    """LinkedIn refused to give us the post text; we need the user to supply it."""

    def __init__(self, message: str = "The post content could not be retrieved automatically."):
        super().__init__(message, code="content_restricted")
