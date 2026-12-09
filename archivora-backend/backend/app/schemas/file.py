from __future__ import annotations

import uuid
from datetime import datetime

from pydantic import BaseModel


class DownloadLink(BaseModel):
    file_id: uuid.UUID
    url: str
    expires_at: datetime
    filename: str | None
    content_type: str
    size_bytes: int
