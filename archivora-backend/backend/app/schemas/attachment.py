from __future__ import annotations

import uuid
from datetime import datetime

from app.models.enums import AttachmentKind, ExtractionStatus
from app.schemas.common import ORMModel


class AttachmentOut(ORMModel):
    id: uuid.UUID
    kind: AttachmentKind
    filename: str
    content_type: str
    size_bytes: int
    page_count: int | None
    extraction_status: ExtractionStatus
    extraction_error: str | None
    storage_object_id: uuid.UUID | None
    created_at: datetime
