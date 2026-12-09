from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class Preferences(BaseModel):
    """Whitelisted, typed preferences (unknown keys are rejected)."""
    model_config = ConfigDict(extra="forbid")
    default_search_mode: Literal["hybrid", "keyword", "semantic"] = "hybrid"
    theme: Literal["system", "light", "dark"] = "system"
    auto_classify: bool = True
    items_per_page: int = Field(default=20, ge=5, le=100)


class ProfileUpdate(BaseModel):
    display_name: str | None = Field(default=None, max_length=120)
    preferences: Preferences | None = None


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


class AccountDelete(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class UsageStats(BaseModel):
    posts: int
    storage_bytes: int
    domains_used: int
    daily_ingestions_used: int
    daily_ingestions_limit: int
