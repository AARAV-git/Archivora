"""S3-compatible object storage client (AWS S3 via IAM task role in prod, MinIO/R2 locally)."""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import Iterator
from urllib.parse import quote

import boto3
from botocore.client import Config
from botocore.exceptions import BotoCoreError, ClientError

from app.config import get_settings
from app.core.exceptions import PermanentError, TransientError

log = logging.getLogger(__name__)

_TRANSIENT_CODES = {"SlowDown", "RequestTimeout", "InternalError", "ServiceUnavailable", "Throttling", "ThrottlingException"}


def _map_error(exc: Exception, action: str) -> Exception:
    if isinstance(exc, ClientError):
        status = exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode", 0)
        code = exc.response.get("Error", {}).get("Code", "")
        if status >= 500 or status == 429 or code in _TRANSIENT_CODES:
            return TransientError(f"Storage {action} failed temporarily ({code or status})")
        if code in {"NoSuchKey", "404", "NotFound"}:
            return PermanentError(f"Storage object not found during {action}", code="storage_object_missing")
        return PermanentError(f"Storage {action} failed ({code or status})", code="storage_error")
    return TransientError(f"Storage {action} failed: {exc.__class__.__name__}")


class S3Storage:
    def __init__(self, bucket: str | None = None):
        s = get_settings()
        self.bucket = bucket or s.storage_bucket
        self._ttl = s.signed_url_ttl_seconds
        s3_cfg = {"addressing_style": "path"} if s.r2_endpoint else {}
        kwargs = dict(
            region_name=s.storage_region,
            config=Config(
                signature_version="s3v4",
                retries={"max_attempts": 3, "mode": "standard"},
                connect_timeout=5,
                read_timeout=30,
                **({"s3": s3_cfg} if s3_cfg else {}),
            ),
        )
        if s.r2_endpoint:
            kwargs["endpoint_url"] = s.r2_endpoint
        if s.r2_access_key_id and s.r2_secret_access_key:
            kwargs["aws_access_key_id"] = s.r2_access_key_id.get_secret_value()
            kwargs["aws_secret_access_key"] = s.r2_secret_access_key.get_secret_value()
        self._client = boto3.client("s3", **kwargs)

    def put(self, key: str, data: bytes, content_type: str, filename: str | None = None) -> None:
        extra = {}
        if filename:
            extra["Metadata"] = {"original-filename": quote(filename)[:200]}
        try:
            self._client.put_object(Bucket=self.bucket, Key=key, Body=data, ContentType=content_type, **extra)
        except (ClientError, BotoCoreError) as exc:
            raise _map_error(exc, "upload") from exc

    def get(self, key: str, max_bytes: int | None = None) -> bytes:
        try:
            resp = self._client.get_object(Bucket=self.bucket, Key=key)
            if max_bytes and resp.get("ContentLength", 0) > max_bytes:
                raise PermanentError("Stored object exceeds the processing size limit", code="file_too_large")
            return resp["Body"].read()
        except (ClientError, BotoCoreError) as exc:
            raise _map_error(exc, "download") from exc

    def exists(self, key: str) -> bool:
        try:
            self._client.head_object(Bucket=self.bucket, Key=key)
            return True
        except ClientError as exc:
            if exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode") == 404:
                return False
            raise _map_error(exc, "head") from exc
        except BotoCoreError as exc:
            raise _map_error(exc, "head") from exc

    def delete(self, key: str) -> None:
        try:
            self._client.delete_object(Bucket=self.bucket, Key=key)
        except (ClientError, BotoCoreError) as exc:
            raise _map_error(exc, "delete") from exc

    def presign_get(self, key: str, filename: str | None = None, content_type: str | None = None,
                    ttl: int | None = None, inline: bool = True) -> tuple[str, datetime]:
        ttl = ttl or self._ttl
        params = {"Bucket": self.bucket, "Key": key}
        if filename:
            safe = quote(filename)
            params["ResponseContentDisposition"] = f"{'inline' if inline else 'attachment'}; filename*=UTF-8''{safe}"
        if content_type:
            params["ResponseContentType"] = content_type
        url = self._client.generate_presigned_url("get_object", Params=params, ExpiresIn=ttl)
        return url, datetime.now(timezone.utc) + timedelta(seconds=ttl)

    def list_keys(self, prefix: str = "") -> Iterator[tuple[str, datetime, int]]:
        paginator = self._client.get_paginator("list_objects_v2")
        try:
            for page in paginator.paginate(Bucket=self.bucket, Prefix=prefix):
                for obj in page.get("Contents", []):
                    yield obj["Key"], obj["LastModified"], obj["Size"]
        except (ClientError, BotoCoreError) as exc:
            raise _map_error(exc, "list") from exc

    def check(self) -> bool:
        self._client.head_bucket(Bucket=self.bucket)
        return True


@lru_cache
def get_storage() -> S3Storage:
    return S3Storage()
