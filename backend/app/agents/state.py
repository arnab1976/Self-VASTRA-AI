"""Persisted graph state (mirrors the blueprint's state contract)."""
from __future__ import annotations

from typing import Any, TypedDict


class AssetRef(TypedDict):
    id: str
    name: str
    role: str
    checksum: str
    path: str
    width: int
    height: int
    size: int
    mime: str


class CatalogueState(TypedDict, total=False):
    tenant_id: str
    job_id: str
    category: str
    channel: str
    claims: list[str]
    config_version: int
    allow_quality_override: bool
    simulate_hallucination: bool
    assets: list[AssetRef]
    supplier_record: dict[str, Any]

    intake: dict[str, Any]
    quality: dict[str, dict]
    observations: dict[str, dict]
    merged: dict[str, dict]
    category_warning: str | None
    label: dict[str, Any]
    recon: dict[str, dict]
    draft: dict[str, Any]
    review_decision: dict[str, Any] | None
    final: dict[str, Any] | None
    halt: str | None
