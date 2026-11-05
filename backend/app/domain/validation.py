"""Catalogue writer fallback, validation rules and bounded schema repair."""
from __future__ import annotations

import re

from .categories import CATEGORIES, CHANNELS, MATERIAL_FIELDS, MATERIAL_WORDS, title_for, visual_fields

MAX_REPAIRS = 2


def _cap(s: str) -> str:
    return re.sub(r"(^|[\s-])([a-z])", lambda m: m.group(1) + m.group(2).upper(), str(s))


def _filler(c: dict) -> list[str]:
    return [f"Category: {c['label']}", f"Range: {c['family']}", "See the size and fit guide before ordering",
            "Product details verified against photos and label", "Colour may vary slightly by screen"]


def template_writer(category: str, channel: str, facts: dict) -> dict:
    """Deterministic writer used in demo mode and as the LLM fallback. Uses confirmed facts only."""
    c, ch = CATEGORIES[category], CHANNELS[channel]
    vis = [f for f in visual_fields(category) if facts.get(f["key"]) and f["key"] != "category"]
    bullets = [f"{f['label']}: {_cap(facts[f['key']])}" for f in vis]
    bullets += [f"{f['label']}: {facts[f['key']]}" for f in c["fields"] if f["source"] == "evidence" and facts.get(f["key"])]
    for extra in _filler(c):
        if len(bullets) >= ch["bullets"]:
            break
        if extra not in bullets:
            bullets.append(extra)
    bullets = bullets[: ch["bullets"]]

    pat = facts.get("pattern")
    pat = {"stripes": "striped pattern", "checks": "checked pattern", "solid": "solid colour"}.get(pat, pat) if pat else None
    plural = c["label"].endswith("s")
    subject = " ".join(x for x in [facts.get("primary_colour"), c["label"].lower()] if x)
    parts = [f"{'This pair of' if plural else 'This'} {subject} {'comes in a ' + pat if pat else 'is ready for everyday wear'}."]
    noun = {"sole_colour": "sole", "fastening": "fastening", "silhouette": "silhouette", "hardware_colour": "hardware"}
    det = [f"{facts[f['key']]} {noun[f['key']]}" if f["key"] in noun and noun[f["key"]] not in facts[f["key"]] else facts[f["key"]]
           for f in vis if f["key"] not in ("primary_colour", "pattern", "bag_type")]
    if det:
        parts.append(f"Details include {', '.join(det[:-1])}{' and ' if len(det) > 1 else ''}{det[-1]}.")
    mats = [f"{f['label'].lower()} {facts[f['key']]}" for f in c["fields"] if f["key"] in MATERIAL_FIELDS and facts.get(f["key"])]
    if mats:
        parts.append(f"As stated on the label: {'; '.join(mats)}.")
    if facts.get("care_instructions"):
        parts.append(f"Care: {facts['care_instructions']}")
    parts.append("Check the listed dimensions before ordering." if c["family"] == "Accessories"
                 else "Check the size chart before ordering and compare with a similar item you own.")
    tags = list(dict.fromkeys([c["label"].lower(), c["family"].lower()] + [str(facts[f["key"]]).lower() for f in vis]))[:10]
    filler = ["new arrivals", "catalogue", "everyday", "casual wear"]
    while len(tags) < 6:
        tags.append(filler[len(tags) % 4])
    return {"title": title_for(category, facts), "bullets": bullets, "description": " ".join(parts), "tags": tags}


def _word_re(w: str) -> re.Pattern:
    return re.compile(r"\b" + re.escape(w) + r"\b", re.I)


def validate(category: str, channel: str, draft: dict, facts: dict, claims: list[str]) -> dict:
    ch, c = CHANNELS[channel], CATEGORIES[category]
    text = " \n ".join([draft.get("title", ""), *draft.get("bullets", []), draft.get("description", ""), *draft.get("tags", [])])
    checks = []
    title = draft.get("title", "")
    checks.append({"id": "title", "ok": len(title) <= ch["title_max"], "message": f"Title length {len(title)}/{ch['title_max']}"})
    nb = len(draft.get("bullets", []))
    checks.append({"id": "bullets", "ok": nb == ch["bullets"], "message": f"{nb} of {ch['bullets']} bullet points"})
    hits = [w for w in claims if _word_re(w).search(text)]
    checks.append({"id": "claims", "ok": not hits, "message": f"Prohibited claims found: {', '.join(hits)}" if hits else "No prohibited claims", "hits": hits})
    evidenced = " ".join(str(facts.get(k, "")).lower() for k in MATERIAL_FIELDS)
    mats = [m for m in MATERIAL_WORDS if _word_re(m).search(text) and not _word_re(m).search(evidenced)]
    checks.append({"id": "material", "ok": not mats,
                   "message": f"Unsupported material claim: {', '.join(mats)}" if mats else "Every material claim has label or supplier evidence", "hits": mats})
    bad = [f"{f['label']}='{facts[f['key']]}'" for f in c["fields"] if f["values"] and facts.get(f["key"]) and facts[f["key"]] not in f["values"]]
    checks.append({"id": "vocab", "ok": not bad, "message": f"Values outside vocabulary: {', '.join(bad)}" if bad else "All values match the controlled vocabulary"})
    missing = [f["label"] for f in c["fields"] if f["required"] and not facts.get(f["key"])]
    checks.append({"id": "required", "ok": not missing, "soft": True,
                   "message": f"Required fields held for review: {', '.join(missing)}" if missing else "All required fields confirmed"})
    errors = [x for x in checks if not x["ok"] and not x.get("soft")]
    return {"checks": checks, "errors": [e["id"] for e in errors], "error_messages": [e["message"] for e in errors], "hits": hits + mats}


def repair(category: str, channel: str, draft: dict, report: dict, facts: dict) -> dict:
    ch = CHANNELS[channel]
    bad = [h.lower() for h in report["hits"]]

    def has_bad(s: str) -> bool:
        return any(_word_re(b).search(s) for b in bad)

    def scrub(s: str) -> str:
        for b in bad:
            s = re.sub(r"\b" + re.escape(b) + r"\b[\s-]*", "", s, flags=re.I)
        return re.sub(r"\s{2,}", " ", s).strip()

    r = dict(draft)
    r["title"] = re.sub(r"^\W+", "", scrub(r.get("title", "")))
    if len(r["title"]) > ch["title_max"]:
        r["title"] = re.sub(r"\s+\S*$", "", r["title"][: ch["title_max"]])
    r["bullets"] = [b for b in r.get("bullets", []) if not has_bad(b)]
    r["description"] = " ".join(s for s in re.split(r"(?<=\.)\s+", r.get("description", "")) if not has_bad(s))
    r["tags"] = [t for t in r.get("tags", []) if not has_bad(t)]
    for b in template_writer(category, channel, facts)["bullets"]:
        if len(r["bullets"]) >= ch["bullets"]:
            break
        if b not in r["bullets"]:
            r["bullets"].append(b)
    for extra in _filler(CATEGORIES[category]):
        if len(r["bullets"]) >= ch["bullets"]:
            break
        if extra not in r["bullets"]:
            r["bullets"].append(extra)
    r["bullets"] = r["bullets"][: ch["bullets"]]
    return r


def validate_with_repair(category: str, channel: str, draft: dict, facts: dict, claims: list[str]) -> dict:
    original = draft
    report = validate(category, channel, draft, facts, claims)
    repairs = []
    while report["errors"] and len(repairs) < MAX_REPAIRS:
        repairs.append({"attempt": len(repairs) + 1, "fixed": report["error_messages"], "before": draft, "before_hits": report["hits"]})
        draft = repair(category, channel, draft, report, facts)
        report = validate(category, channel, draft, facts, claims)
    first_hits = repairs[0]["before_hits"] if repairs else []
    return {"draft": draft, "original": original, "original_hits": first_hits, "validation": report, "repairs": repairs}
