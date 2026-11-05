"""Demo-mode ground truth for the bundled sample images, keyed by SHA-256 of the file bytes.

Demo mode replays these as the "model response" for the shipped samples only. For any other image,
demo mode reports only what code can measure (colour) and leaves other fields unknown.
"""
from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path

_PATH = Path(__file__).with_name("sample_truth.json")


@lru_cache
def _data() -> dict:
    return json.loads(_PATH.read_text())


def truth_for(checksum: str) -> dict | None:
    f = _data()["files"].get(checksum)
    if not f:
        return None
    s = _data()["samples"][f["category"]]
    return {"category": f["category"], "role": f["role"], "view": s["views"].get(f["role"]), "label": s["label"]}


def supplier_for(category: str) -> dict:
    return dict(_data()["samples"][category]["supplier"])
