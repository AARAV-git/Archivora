"""Backward-compatible re-export for S3Storage (use app.integrations.s3.client)."""
from app.integrations.s3.client import S3Storage as R2Storage
from app.integrations.s3.client import get_storage

__all__ = ["R2Storage", "get_storage"]
