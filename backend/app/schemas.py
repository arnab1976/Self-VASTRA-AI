"""API contracts (Pydantic v2)."""
from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from .domain.categories import CATEGORIES, CHANNELS, ROLES


class TenantIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    category: str
    channel: str
    claims: list[str] = Field(default_factory=list)

    @field_validator("category")
    @classmethod
    def _cat(cls, v: str) -> str:
        if v not in CATEGORIES:
            raise ValueError(f"category must be one of {list(CATEGORIES)}")
        return v

    @field_validator("channel")
    @classmethod
    def _chan(cls, v: str) -> str:
        if v not in CHANNELS:
            raise ValueError(f"channel must be one of {list(CHANNELS)}")
        return v


class TenantOut(TenantIn):
    id: str
    config_version: int


class AssetOut(BaseModel):
    id: str
    filename: str
    role: str
    checksum: str
    mime: str
    size: int
    width: int
    height: int
    url: str
    duplicate: bool = False


class AssetPatch(BaseModel):
    role: Literal["front", "back", "side", "top", "detail", "label", "other"]


class JobIn(BaseModel):
    tenant_id: str
    asset_ids: list[str] = Field(min_length=1)
    supplier_record: dict[str, Any] = Field(default_factory=dict)
    allow_quality_override: bool = False
    simulate_hallucination: bool = False
    stepwise: bool = False
    seller_id: str | None = None


class JobAccepted(BaseModel):
    job_id: str
    status: str


class ReviewIn(BaseModel):
    values: dict[str, str]
    reviewer: str = "reviewer@tenant"
    expected_version: int


class ExportIn(BaseModel):
    approval_id: str
    destination: str = "marketplace-sandbox"
    format: Literal["json", "csv"] = "json"


ROLE_LIST = ROLES
