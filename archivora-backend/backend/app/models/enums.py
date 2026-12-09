from enum import StrEnum


class UserRole(StrEnum):
    USER = "user"
    ADMIN = "admin"


class ProcessingStatus(StrEnum):
    """Used for both posts and jobs (blueprint section 5.3)."""
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    PARTIALLY_COMPLETED = "partially_completed"
    REVIEW_REQUIRED = "review_required"
    FAILED = "failed"

    @property
    def is_terminal(self) -> bool:
        return self in {ProcessingStatus.COMPLETED, ProcessingStatus.PARTIALLY_COMPLETED,
                        ProcessingStatus.REVIEW_REQUIRED, ProcessingStatus.FAILED}


class JobKind(StrEnum):
    LINK = "link"
    SCREENSHOT = "screenshot"
    REPROCESS = "reprocess"


class Stage(StrEnum):
    VALIDATE = "validate"
    FETCH = "fetch"
    EXTRACT = "extract"
    ANALYZE = "analyze"
    EMBED = "embed"
    FINALIZE = "finalize"


STAGE_ORDER = [Stage.VALIDATE, Stage.FETCH, Stage.EXTRACT, Stage.ANALYZE, Stage.EMBED, Stage.FINALIZE]
STAGE_PROGRESS = {Stage.VALIDATE: 5, Stage.FETCH: 20, Stage.EXTRACT: 45, Stage.ANALYZE: 75, Stage.EMBED: 90, Stage.FINALIZE: 100}


class StepStatus(StrEnum):
    PENDING = "pending"
    RUNNING = "running"
    COMPLETED = "completed"
    SKIPPED = "skipped"
    FAILED = "failed"


class SourceKind(StrEnum):
    URL = "url"
    SCREENSHOT = "screenshot"


class FetchStatus(StrEnum):
    NOT_APPLICABLE = "not_applicable"
    PENDING = "pending"
    FETCHED = "fetched"
    RESTRICTED = "restricted"
    FAILED = "failed"
    USER_PROVIDED = "user_provided"


class StorageStatus(StrEnum):
    UPLOADING = "uploading"
    AVAILABLE = "available"
    FAILED = "failed"
    DELETE_PENDING = "delete_pending"


class StorageKind(StrEnum):
    SCREENSHOT = "screenshot"
    ATTACHMENT = "attachment"
    ARTIFACT = "artifact"


class AttachmentKind(StrEnum):
    IMAGE = "image"
    PDF = "pdf"
    DOCX = "docx"
    PPTX = "pptx"


class ExtractionStatus(StrEnum):
    PENDING = "pending"
    COMPLETED = "completed"
    FAILED = "failed"


class DocumentKind(StrEnum):
    SCREENSHOT_OCR = "screenshot_ocr"
    LINK_TEXT = "link_text"
    USER_TEXT = "user_text"
    PDF = "pdf"
    DOCX = "docx"
    PPTX = "pptx"
    IMAGE_OCR = "image_ocr"


class TagSource(StrEnum):
    AI = "ai"
    USER = "user"


class ClassificationSource(StrEnum):
    AI = "ai"
    USER = "user"
