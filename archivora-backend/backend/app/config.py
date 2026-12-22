"""Central application settings, read once from environment variables / .env."""
from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_INSECURE_JWT_DEFAULT = "change-me-in-production-change-me-in-production"


def normalize_database_url(url: str) -> str:
    """Accept postgres://, postgresql:// (as Neon/Render hand them out) and force psycopg2."""
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg2://" + url[len("postgresql://"):]
    return url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore", case_sensitive=False)

    # --- general ---------------------------------------------------------
    app_name: str = "Archivora API"
    app_version: str = "1.0.0"
    environment: Literal["development", "test", "production"] = "development"
    debug: bool = False
    log_level: str = "INFO"
    log_json: bool = True
    api_v1_prefix: str = "/api/v1"
    cors_origins: list[str] | str = Field(default_factory=lambda: ["http://localhost:3000"])

    # --- database (Neon) -------------------------------------------------
    # Use Neon's *pooled* URL for the API and the *direct* URL for migrations.
    database_url: str = "postgresql+psycopg2://archivora:archivora@localhost:5432/archivora"
    database_url_direct: str | None = None
    db_pool_size: int = 10
    db_max_overflow: int = 10
    db_pool_recycle_seconds: int = 300  # Neon suspends idle compute; recycle before it happens
    db_pool_timeout_seconds: int = 30
    db_echo: bool = False
    fts_config: Literal["english", "simple"] = "english"

    # --- redis / celery --------------------------------------------------
    redis_url: str = "redis://localhost:6379/0"
    celery_broker_url: str | None = None
    celery_task_always_eager: bool = False  # tests / local debugging only
    task_soft_time_limit_seconds: int = 240
    task_time_limit_seconds: int = 300
    task_max_retries: int = 4

    # --- auth ------------------------------------------------------------
    jwt_secret: SecretStr = SecretStr(_INSECURE_JWT_DEFAULT)
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    sse_ticket_seconds: int = 60
    bcrypt_rounds: int = 12
    password_min_length: int = 10

    # --- Gemini ----------------------------------------------------------
    ai_provider: Literal["gemini", "fake"] = "gemini"
    gemini_api_key: SecretStr | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_embedding_model: str = "gemini-embedding-001"
    embedding_dim: int = 768  # changing this requires a migration (vector column size)
    gemini_timeout_seconds: int = 90
    gemini_max_retries: int = 3
    gemini_max_output_tokens: int = 4096

    # --- AWS Bedrock AI Fallback ----------------------------------------
    bedrock_fallback_enabled: bool = True
    bedrock_region: str | None = None
    bedrock_model: str = "apac.amazon.nova-lite-v1:0"
    bedrock_embedding_model: str = "amazon.titan-embed-text-v2:0"

    # --- Object Storage (AWS S3 in production, MinIO/R2 compatible) ------
    s3_bucket: str | None = None
    aws_region: str = "ap-south-1"
    r2_account_id: str | None = None
    r2_access_key_id: SecretStr | None = None
    r2_secret_access_key: SecretStr | None = None
    r2_bucket: str = "archivora"
    r2_endpoint_url: str | None = None  # override (MinIO locally, moto in tests)
    r2_region: str = "auto"
    signed_url_ttl_seconds: int = 300

    # --- upload / content limits ----------------------------------------
    max_image_mb: int = 10
    max_document_mb: int = 25
    max_image_pixels: int = 40_000_000
    max_attachments_per_post: int = 10
    max_text_chars: int = 60_000  # text kept per post
    max_pdf_pages: int = 60
    max_office_uncompressed_mb: int = 150  # zip-bomb guard for docx/pptx
    clamav_host: str | None = None
    clamav_port: int = 3310

    # --- LinkedIn retrieval ---------------------------------------------
    linkedin_fetch_enabled: bool = True
    linkedin_fetch_timeout_seconds: int = 10
    linkedin_fetch_max_bytes: int = 2_000_000
    linkedin_user_agent: str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
    serpapi_api_key: SecretStr | None = None

    # --- intelligence tuning --------------------------------------------
    classification_min_confidence: float = 0.55
    min_post_text_chars: int = 20
    duplicate_similarity_threshold: float = 0.93
    semantic_min_similarity: float = 0.30
    search_candidate_pool: int = 60
    rrf_k: int = 60

    # --- rate limits / quotas -------------------------------------------
    rate_limit_enabled: bool = True
    rate_limit_auth: str = "10/minute"
    rate_limit_ingest: str = "30/minute"
    rate_limit_search: str = "60/minute"
    rate_limit_default: str = "240/minute"
    daily_ingestion_limit: int = 200
    max_posts_per_user: int = 20_000

    @field_validator("database_url", "database_url_direct")
    @classmethod
    def _norm_db(cls, v: str | None) -> str | None:
        return normalize_database_url(v) if v else v

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, v):
        if isinstance(v, str) and not v.strip().startswith("["):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    @model_validator(mode="after")
    def _production_checks(self):
        if self.environment == "production":
            secret = self.jwt_secret.get_secret_value()
            if secret == _INSECURE_JWT_DEFAULT or len(secret) < 32:
                raise ValueError("JWT_SECRET must be set to a random value of 32+ characters in production")
            if self.ai_provider == "gemini" and not self.gemini_api_key:
                raise ValueError("GEMINI_API_KEY is required when AI_PROVIDER=gemini")
            if "*" in self.cors_origins:
                raise ValueError("CORS_ORIGINS must not contain '*' in production")
        return self

    @property
    def migration_database_url(self) -> str:
        return self.database_url_direct or self.database_url

    @property
    def broker_url(self) -> str:
        return self.celery_broker_url or self.redis_url

    @property
    def storage_bucket(self) -> str:
        return self.s3_bucket or self.r2_bucket

    @property
    def storage_region(self) -> str:
        if self.s3_bucket or (not self.r2_account_id and self.r2_region == "auto"):
            return self.aws_region
        return self.r2_region

    @property
    def r2_endpoint(self) -> str | None:
        if self.r2_endpoint_url:
            return self.r2_endpoint_url
        if self.r2_account_id:
            return f"https://{self.r2_account_id}.r2.cloudflarestorage.com"
        return None

    @property
    def is_production(self) -> bool:
        return self.environment == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()
