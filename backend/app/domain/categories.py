"""Category schemas, channel policies and claim rules. In production these are versioned tenant configuration."""
from __future__ import annotations

from typing import Callable

COLOURS: list[tuple[str, tuple[int, int, int]]] = [
    ("black", (22, 22, 24)), ("white", (246, 246, 244)), ("grey", (128, 128, 132)), ("navy", (30, 40, 80)),
    ("blue", (47, 85, 164)), ("light blue", (156, 194, 232)), ("teal", (0, 128, 128)), ("green", (46, 125, 50)),
    ("olive", (110, 115, 50)), ("yellow", (240, 204, 40)), ("mustard", (205, 155, 30)), ("orange", (235, 120, 30)),
    ("red", (200, 35, 40)), ("maroon", (120, 25, 40)), ("pink", (235, 130, 170)), ("purple", (110, 50, 140)),
    ("beige", (222, 203, 170)), ("tan", (196, 150, 100)), ("brown", (110, 70, 40)), ("cream", (245, 236, 215)),
]
COLOUR_NAMES = [c[0] for c in COLOURS]
MATERIAL_FIELDS = ["material_composition", "upper_material", "sole_material", "material", "lining"]
MATERIAL_WORDS = ["cotton", "silk", "linen", "polyester", "leather", "wool", "rayon", "viscose", "denim", "suede",
                  "nylon", "pu", "synthetic", "rubber", "khadi", "chiffon", "georgette"]
DEFAULT_CLAIMS = ["sustainable", "eco-friendly", "premium", "luxury", "organic", "handmade", "best",
                  "100% authentic", "certified", "guaranteed"]
ROLES = ["front", "back", "side", "top", "detail", "label", "other"]


def F(k: str, label: str, src: str, req: bool, values: list[str] | None = None) -> dict:
    return {"key": k, "label": label, "source": src, "required": req, "values": values}


def _t(s: str) -> str:
    import re
    return re.sub(r"(^|[\s-])([a-z])", lambda m: m.group(1) + m.group(2).upper(), str(s))


def _kurta_title(f: dict) -> str:
    base = " ".join(_t(v) for v in [f.get("primary_colour"), f.get("pattern"), f.get("neckline"), f.get("category")] if v)
    return base + (f" with {_t(f['sleeve_length'])}" if f.get("sleeve_length") else "")


def _shirt_title(f: dict) -> str:
    pat = {"stripes": "striped", "checks": "checked"}.get(f.get("pattern") or "", f.get("pattern"))
    base = " ".join(_t(v) for v in [f.get("primary_colour"), pat, f.get("collar"), f.get("category")] if v)
    return base + (f" with {_t(f['sleeve_length'])}" if f.get("sleeve_length") else "")


def _sneaker_title(f: dict) -> str:
    return " ".join(_t(v) for v in [f.get("primary_colour"), f.get("ankle_height"), f.get("fastening"), f.get("category")] if v)


def _bag_title(f: dict) -> str:
    base = " ".join(_t(v) for v in [f.get("primary_colour"), f.get("bag_type")] if v)
    if f.get("strap"):
        base += f" with {_t(f['strap'])}"
    if f.get("closure"):
        base += f" and {_t(f['closure'])}"
    return base


CATEGORIES: dict[str, dict] = {
    "kurta": {"label": "Kurta", "family": "Apparel", "views": ["front", "back", "label"], "fields": [
        F("category", "Category", "visual", True, ["kurta", "kurti", "tunic"]),
        F("primary_colour", "Primary colour", "visual", True, COLOUR_NAMES),
        F("pattern", "Pattern", "visual", True, ["solid", "floral print", "geometric print", "stripes", "checks", "embroidered", "abstract print"]),
        F("neckline", "Neckline", "visual", True, ["round neck", "v-neck", "mandarin collar", "boat neck", "keyhole neck", "notched neck"]),
        F("sleeve_length", "Sleeve length", "visual", True, ["sleeveless", "short sleeves", "elbow sleeves", "three-quarter sleeves", "full sleeves"]),
        F("silhouette", "Silhouette", "visual", False, ["straight", "a-line", "anarkali", "kaftan", "flared"]),
        F("length", "Length", "visual", False, ["hip length", "knee length", "calf length", "ankle length"]),
        F("material_composition", "Material composition", "evidence", True),
        F("care_instructions", "Care instructions", "evidence", True),
        F("country_of_origin", "Country of origin", "evidence", False),
        F("size", "Size", "evidence", False)]},
    "shirt": {"label": "Shirt", "family": "Apparel", "views": ["front", "back", "label"], "fields": [
        F("category", "Category", "visual", True, ["shirt", "overshirt"]),
        F("primary_colour", "Primary colour", "visual", True, COLOUR_NAMES),
        F("pattern", "Pattern", "visual", True, ["solid", "stripes", "checks", "printed"]),
        F("collar", "Collar", "visual", True, ["spread collar", "button-down collar", "mandarin collar", "cutaway collar"]),
        F("sleeve_length", "Sleeve length", "visual", True, ["short sleeves", "full sleeves"]),
        F("pocket", "Pocket", "visual", False, ["chest pocket", "no pocket"]),
        F("fit", "Fit", "visual", False, ["slim fit", "regular fit", "relaxed fit"]),
        F("material_composition", "Material composition", "evidence", True),
        F("care_instructions", "Care instructions", "evidence", True),
        F("country_of_origin", "Country of origin", "evidence", False),
        F("size", "Size", "evidence", False)]},
    "sneakers": {"label": "Sneakers", "family": "Footwear", "views": ["side", "top", "label"], "fields": [
        F("category", "Category", "visual", True, ["sneakers", "running shoes", "trainers"]),
        F("primary_colour", "Primary colour", "visual", True, COLOUR_NAMES),
        F("fastening", "Fastening", "visual", True, ["lace-up", "velcro", "slip-on"]),
        F("ankle_height", "Ankle height", "visual", True, ["low-top", "mid-top", "high-top"]),
        F("sole_colour", "Sole colour", "visual", False, COLOUR_NAMES),
        F("toe_shape", "Toe shape", "visual", False, ["round toe", "pointed toe", "square toe"]),
        F("upper_material", "Upper material", "evidence", True),
        F("sole_material", "Sole material", "evidence", True),
        F("country_of_origin", "Country of origin", "evidence", False),
        F("size", "Size", "evidence", False)]},
    "handbag": {"label": "Handbag", "family": "Accessories", "views": ["front", "side", "label"], "fields": [
        F("category", "Category", "visual", True, ["handbag"]),
        F("bag_type", "Bag type", "visual", True, ["tote bag", "sling bag", "satchel", "clutch", "backpack"]),
        F("primary_colour", "Primary colour", "visual", True, COLOUR_NAMES),
        F("closure", "Closure", "visual", True, ["zip closure", "magnetic snap", "flap", "open top"]),
        F("strap", "Strap", "visual", True, ["double handles", "single strap", "detachable strap", "chain strap"]),
        F("hardware_colour", "Hardware colour", "visual", False, ["gold-tone", "silver-tone", "none visible"]),
        F("material", "Outer material", "evidence", True),
        F("lining", "Lining", "evidence", False),
        F("country_of_origin", "Country of origin", "evidence", False),
        F("dimensions", "Dimensions", "evidence", False)]},
}

TITLE_FN: dict[str, Callable[[dict], str]] = {
    "kurta": _kurta_title, "shirt": _shirt_title, "sneakers": _sneaker_title, "handbag": _bag_title,
}

CHANNELS: dict[str, dict] = {
    "marketplace": {"label": "Fashion marketplace", "min_edge": 1000, "aspect": 0.75, "plain_bg": True, "min_cover": 0.20, "title_max": 100, "bullets": 5},
    "webstore": {"label": "Brand webstore", "min_edge": 800, "aspect": None, "plain_bg": False, "min_cover": 0.15, "title_max": 120, "bullets": 4},
    "b2b": {"label": "B2B wholesale feed", "min_edge": 600, "aspect": None, "plain_bg": False, "min_cover": 0.10, "title_max": 150, "bullets": 3},
}

SUPPLIER_KEY_MAP = {"colour": "primary_colour", "color": "primary_colour", "care": "care_instructions",
                    "origin": "country_of_origin", "size_range": "size"}


def visual_fields(category: str) -> list[dict]:
    return [f for f in CATEGORIES[category]["fields"] if f["source"] == "visual"]


def evidence_fields(category: str) -> list[dict]:
    return [f for f in CATEGORIES[category]["fields"] if f["source"] == "evidence"]


def title_for(category: str, facts: dict) -> str:
    return TITLE_FN[category](facts) or CATEGORIES[category]["label"]
