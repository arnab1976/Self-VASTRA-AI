"""Cross-view merging and field-specific evidence precedence."""
from __future__ import annotations

import re

from .categories import CATEGORIES, MATERIAL_FIELDS, SUPPLIER_KEY_MAP, visual_fields


def norm(v) -> str:
    return re.sub(r"[^a-z0-9%]+", "", str(v or "").lower())


def merge_views(category: str, observations: dict) -> dict:
    """observations: {asset_id: {role, name, attrs: {field: {value, evidence}}}}"""
    merged: dict[str, dict] = {}
    has_full = any(o["role"] != "detail" for o in observations.values())
    for f in visual_fields(category):
        k = f["key"]
        cands = []
        for aid, o in observations.items():
            if k == "primary_colour" and o["role"] == "detail" and has_full:
                continue  # close-ups distort colour share
            a = o["attrs"].get(k) or {}
            if a.get("value"):
                cands.append({"value": a["value"], "role": o["role"], "asset_id": aid, "evidence": a.get("evidence", "")})
        uniq = sorted({c["value"] for c in cands})
        if not cands:
            merged[k] = {"status": "unknown", "value": None, "cands": []}
        elif len(uniq) == 1:
            merged[k] = {"status": "observed", "value": uniq[0], "cands": cands}
        else:
            merged[k] = {"status": "conflict", "value": None, "cands": cands}
    return merged


def map_supplier(record: dict) -> dict:
    return {SUPPLIER_KEY_MAP.get(k, k): v for k, v in (record or {}).items()}


def reconcile(category: str, merged: dict, label_fields: dict, supplier: dict) -> dict:
    """Return {field: ReconRow}. Status: confirmed | conflict | review | unknown."""
    sup = map_supplier(supplier)
    out: dict[str, dict] = {}
    for f in CATEGORIES[category]["fields"]:
        k = f["key"]
        r = {"field": k, "label": f["label"], "required": f["required"], "source": f["source"], "visual": None,
             "label_value": None, "supplier_value": sup.get(k), "value": None, "status": "unknown", "rule": "",
             "sources": [], "options": []}
        if f["source"] == "visual":
            m = merged.get(k) or {"status": "unknown", "value": None, "cands": []}
            r["visual"] = m["value"]
            if m["status"] == "conflict":
                vals = sorted({c["value"] for c in m["cands"]})
                r.update(status="conflict", rule="Views disagree -> reviewer",
                         options=[{"value": v, "source": ", ".join(c["role"] for c in m["cands"] if c["value"] == v)} for v in vals])
            elif m["status"] == "observed" and r["supplier_value"] and norm(r["supplier_value"]) != norm(m["value"]):
                r.update(status="conflict", rule="Image vs supplier mismatch -> reviewer",
                         options=[{"value": m["value"], "source": "image"}, {"value": str(r["supplier_value"]).lower(), "source": "supplier"}])
            elif m["status"] == "observed":
                r.update(status="confirmed", value=m["value"], rule="Image and supplier agree" if r["supplier_value"] else "Observed in image",
                         sources=sorted({c["role"] for c in m["cands"]}) + (["supplier"] if r["supplier_value"] else []))
            elif r["supplier_value"]:
                r.update(status="review", value=str(r["supplier_value"]).lower(), rule="Supplier only, not visible -> reviewer confirms", sources=["supplier"])
            else:
                r["rule"] = "Not visible, required -> reviewer" if f["required"] else "Not visible"
        else:
            lv, pv = label_fields.get(k), r["supplier_value"]
            r["label_value"] = lv
            if lv and pv and norm(lv) != norm(pv):
                if k in MATERIAL_FIELDS:
                    r.update(status="conflict", rule="Composition claims disagree -> reviewer",
                             options=[{"value": lv, "source": "label"}, {"value": pv, "source": "supplier"}])
                else:
                    r.update(status="confirmed", value=lv, rule="Label preferred over supplier", sources=["label"])
            elif lv:
                r.update(status="confirmed", value=lv, rule="Label and supplier agree" if pv else "From label",
                         sources=["label", "supplier"] if pv else ["label"])
            elif pv:
                r.update(status="confirmed", value=pv, rule="From verified supplier record", sources=["supplier"])
            else:
                r["rule"] = "No evidence, required -> reviewer" if f["required"] else "No evidence"
        out[k] = r
    return out


def confirmed_facts(recon: dict) -> dict:
    return {k: r["value"] for k, r in recon.items() if r["status"] == "confirmed" and r["value"]}


def apply_review(category: str, recon: dict, values: dict) -> tuple[dict, list[dict], list[str]]:
    """Apply reviewer values. Returns (final_recon, edits, errors). Original observations stay in recon."""
    final, edits, errors = {}, [], []
    for f in CATEGORIES[category]["fields"]:
        k = f["key"]
        r = recon[k]
        val = str(values.get(k, r.get("value") or "") or "").strip()
        if r["status"] == "conflict" and not val:
            errors.append(f"Resolve the conflict on {f['label']}")
        if f["required"] and not val:
            errors.append(f"{f['label']} is required")
        changed = bool(val) and norm(val) != norm(r.get("value"))
        if changed or r["status"] in ("conflict", "review") or (r["status"] == "unknown" and val):
            edits.append({"field": k, "from": r.get("value"), "to": val, "reason": r["status"]})
        sources = list(r["sources"])
        if val and (changed or r["status"] != "confirmed") and "reviewer" not in sources:
            sources.append("reviewer")
        final[k] = {**r, "value": val or None, "status": "confirmed" if val else "unknown", "sources": sources}
    return final, edits, errors
