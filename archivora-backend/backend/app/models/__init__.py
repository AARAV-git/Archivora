"""Import every model so Base.metadata (and Alembic) sees all tables."""
from app.models.analysis import Analysis
from app.models.attachment import Attachment
from app.models.audit_log import AuditLog
from app.models.content import Post
from app.models.document import Document
from app.models.domain import Domain
from app.models.embedding import Embedding
from app.models.processing_job import ProcessingEvent, ProcessingJob
from app.models.source import Source
from app.models.storage_object import StorageObject
from app.models.tag import PostTag, Tag
from app.models.topic import Topic
from app.models.user import RefreshToken, User

__all__ = ["Analysis", "Attachment", "AuditLog", "Document", "Domain", "Embedding", "Post", "PostTag",
           "ProcessingEvent", "ProcessingJob", "RefreshToken", "Source", "StorageObject", "Tag", "Topic", "User"]
