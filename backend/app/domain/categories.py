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
MATERIAL_FIELDS = ["material_composition", "upper_material", "sole_material", "material", "lining", "fibre", "strap_material"]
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


def _book_title(f: dict) -> str:
    base = " ".join(_t(v) for v in [f.get("binding"), f.get("format"), "book"] if v)
    return base + (f" · {f['primary_colour']}" if f.get("primary_colour") else "")


def _bag_title(f: dict) -> str:
    base = " ".join(_t(v) for v in [f.get("primary_colour"), f.get("bag_type")] if v)
    if f.get("strap"):
        base += f" with {_t(f['strap'])}"
    if f.get("closure"):
        base += f" and {_t(f['closure'])}"
    return base


def _jewellery_title(f: dict) -> str:
    return " ".join(_t(v) for v in [f.get("primary_colour"), f.get("category")] if v) or "Jewellery"


def _watch_title(f: dict) -> str:
    return " ".join(_t(v) for v in [f.get("strap_colour"), f.get("case"), f.get("category")] if v) or "Watch"


def _scarf_title(f: dict) -> str:
    return " ".join(_t(v) for v in [f.get("primary_colour"), f.get("pattern"), f.get("category")] if v) or "Scarf"


def _sandal_title(f: dict) -> str:
    return " ".join(_t(v) for v in [f.get("primary_colour"), f.get("heel"), f.get("category")] if v) or "Sandal"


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
    "book": {"label": "Book", "family": "Books", "views": ["front", "back", "label"], "fields": [
        F("category", "Category", "visual", True, ["book"]),
        F("binding", "Binding", "visual", True, ["hardcover", "paperback"]),
        F("format", "Format", "visual", True, ["novel", "children's book", "textbook"]),
        F("primary_colour", "Cover colour", "visual", True, COLOUR_NAMES),
        F("isbn", "ISBN", "evidence", True),
        F("author", "Author", "evidence", True),
        F("publisher", "Publisher", "evidence", False),
        F("language", "Language", "evidence", False)]},
    "jewellery": {"label": "Jewellery", "family": "Jewellery", "views": ["front", "label"], "fields": [
        F("category", "Category", "visual", True, ["beaded bracelet", "link necklace", "hoop earrings"]),
        F("primary_colour", "Primary colour", "visual", True, COLOUR_NAMES),
        F("beads", "Beads", "visual", False, ["round beads", "faceted beads", "mixed beads"]),
        F("cord", "Cord", "visual", False, ["cord", "chain"]),
        F("strands", "Strands", "visual", False, ["single strand", "multi strand"]),
        F("chain", "Chain", "visual", False, ["link chain", "trace chain", "curb chain"]),
        F("clasp", "Clasp", "visual", False, ["lobster clasp", "spring ring"]),
        F("form", "Form", "visual", False, ["hoops", "huggies"]),
        F("finish", "Finish", "visual", False, ["polished", "matte"]),
        F("sold_as", "Sold as", "visual", False, ["pair", "single"]),
        F("length", "Length", "visual", False, ["choker", "princess", "matinee"]),
        F("metal_purity", "Metal purity", "evidence", False),
        F("hallmark", "Hallmark", "evidence", False),
        F("stone_name", "Stone name", "evidence", False),
        F("country_of_origin", "Country of origin", "evidence", False)]},
    "watch": {"label": "Watch", "family": "Watches", "views": ["front", "label"], "fields": [
        F("category", "Category", "visual", True, ["strap watch", "field watch", "dress watch"]),
        F("case", "Case", "visual", True, ["round case", "square case", "slim case"]),
        F("dial", "Dial", "visual", True, ["analogue dial", "plain dial", "dress dial"]),
        F("strap_colour", "Strap colour", "visual", True, ["dark", "brown", "black", "metal"]),
        F("hands", "Hands", "visual", False, ["simple hands", "visible"]),
        F("lugs", "Lugs", "visual", False, ["fixed lugs"]),
        F("second_hand", "Second hand", "visual", False, ["visible", "not visible"]),
        F("strap_material", "Strap material", "evidence", True),
        F("movement", "Movement", "evidence", False),
        F("water_resistance", "Water resistance", "evidence", False),
        F("country_of_origin", "Country of origin", "evidence", False)]},
    "scarf": {"label": "Scarf", "family": "Apparel", "views": ["front", "label"], "fields": [
        F("category", "Category", "visual", True, ["printed scarf"]),
        F("pattern", "Pattern", "visual", True, ["floral print", "geometric print", "paisley", "solid"]),
        F("shape", "Shape", "visual", True, ["rectangle", "square"]),
        F("primary_colour", "Primary colour", "visual", True, COLOUR_NAMES),
        F("fibre", "Fibre", "evidence", True),
        F("care_instructions", "Care instructions", "evidence", False),
        F("country_of_origin", "Country of origin", "evidence", False)]},
    "sandal": {"label": "Sandal", "family": "Footwear", "views": ["side", "label"], "fields": [
        F("category", "Category", "visual", True, ["block-heel sandal"]),
        F("heel", "Heel", "visual", True, ["block heel", "kitten heel", "flat"]),
        F("fastening", "Fastening", "visual", True, ["ankle strap", "toe loop", "slide"]),
        F("toe", "Toe", "visual", True, ["open toe", "closed toe"]),
        F("primary_colour", "Primary colour", "visual", True, COLOUR_NAMES),
        F("upper_material", "Upper material", "evidence", True),
        F("country_of_origin", "Country of origin", "evidence", False)]},
}

TITLE_FN: dict[str, Callable[[dict], str]] = {
    "kurta": _kurta_title, "shirt": _shirt_title, "sneakers": _sneaker_title, "handbag": _bag_title, "book": _book_title,
    "jewellery": _jewellery_title, "watch": _watch_title, "scarf": _scarf_title, "sandal": _sandal_title,
}

CHANNELS: dict[str, dict] = {
    "marketplace": {
        "label": "Fashion marketplace",
        "definition": "A multi-brand storefront where shoppers compare many sellers. Needs a plain background, a tall 3:4 crop, and five factual bullets.",
        "min_edge": 1000, "aspect": 0.75, "plain_bg": True, "min_cover": 0.20, "title_max": 100, "bullets": 5,
    },
    "webstore": {
        "label": "Brand webstore",
        "definition": "The retailer's own website. Lifestyle backgrounds are allowed, the crop is free, and the title can run a little longer.",
        "min_edge": 800, "aspect": None, "plain_bg": False, "min_cover": 0.15, "title_max": 120, "bullets": 4,
    },
    "app": {
        "label": "Brand mobile app",
        "definition": "The product page inside the brand's shopping app. The photo should stay sharp on a phone, with a short title for a small header.",
        "min_edge": 900, "aspect": 0.8, "plain_bg": False, "min_cover": 0.25, "title_max": 70, "bullets": 4,
    },
    "social": {
        "label": "Social shop",
        "definition": "A shoppable post on a social network. Prefer a square frame and a title short enough to sit in a caption.",
        "min_edge": 1080, "aspect": 1.0, "plain_bg": False, "min_cover": 0.30, "title_max": 60, "bullets": 3,
    },
    "live": {
        "label": "Live shopping",
        "definition": "A product card shown during a live stream. Lifestyle photos are fine, and the title must be readable at a glance.",
        "min_edge": 720, "aspect": None, "plain_bg": False, "min_cover": 0.20, "title_max": 50, "bullets": 3,
    },
    "lookbook": {
        "label": "Lookbook",
        "definition": "An editorial campaign page. High-resolution images and styled backgrounds are expected. Copy stays shorter than a marketplace listing.",
        "min_edge": 1600, "aspect": None, "plain_bg": False, "min_cover": 0.15, "title_max": 80, "bullets": 3,
    },
    "boutique": {
        "label": "Reseller boutique",
        "definition": "A multi-brand boutique that resells this line. Needs a clean product shot and four bullets a shop assistant can read aloud.",
        "min_edge": 1000, "aspect": 0.75, "plain_bg": True, "min_cover": 0.20, "title_max": 90, "bullets": 4,
    },
    "printcat": {
        "label": "Print catalogue",
        "definition": "A printed lookbook or line sheet. The photo must be large and on a plain background so it stays sharp on paper.",
        "min_edge": 2000, "aspect": 0.75, "plain_bg": True, "min_cover": 0.25, "title_max": 80, "bullets": 4,
    },
    "b2b": {
        "label": "B2B wholesale feed",
        "definition": "A data feed for wholesale buyers. Resolution can be lower, backgrounds can vary, and the title carries more specification.",
        "min_edge": 600, "aspect": None, "plain_bg": False, "min_cover": 0.10, "title_max": 150, "bullets": 3,
    },
}

SUPPLIER_KEY_MAP = {"colour": "primary_colour", "color": "primary_colour", "care": "care_instructions",
                    "origin": "country_of_origin", "size_range": "size"}


def visual_fields(category: str) -> list[dict]:
    return [f for f in CATEGORIES[category]["fields"] if f["source"] == "visual"]


def evidence_fields(category: str) -> list[dict]:
    return [f for f in CATEGORIES[category]["fields"] if f["source"] == "evidence"]


def title_for(category: str, facts: dict) -> str:
    return TITLE_FN[category](facts) or CATEGORIES[category]["label"]
