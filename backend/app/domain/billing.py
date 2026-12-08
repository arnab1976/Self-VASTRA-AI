"""Provider rate card.

The prepaid total is one duration for the house, plus executions and photographs
for every catalogue the house opens. Each catalogue is one department from the
journey. A jewellery execution includes a hallmark read, so it costs more than
a book execution.

Vision reads and listing writes sit inside an execution. They are shown so a
house can see what a run contains, and they are not added a second time.
"""
from __future__ import annotations

DURATIONS = (30, 90, 180)
PRICE_PER_DAY_INR = 15
MIN_EXECUTIONS = 10
MIN_PHOTOGRAPHS = 40
VISION_READS_PER_EXECUTION = 4
LISTING_WRITES_PER_EXECUTION = 2

# One catalogue per journey department. departments is the shelf that lights up after payment.
CATALOGUES: dict[str, dict] = {
    "fashion": {
        "label": "Fashion",
        "detail": "The fashion storefront: apparel, shoes and bags sold as outfits. A run uses the kurta, shirt and sneaker schemas.",
        "execution_inr": 12,
        "photograph_inr": 2,
        "departments": ["fashion"],
    },
    "clothing": {
        "label": "Clothing & Accessories",
        "detail": "Garments and worn accessories. Colour, cut and pattern come from the photo. Fibre comes from the label.",
        "execution_inr": 12,
        "photograph_inr": 2,
        "departments": ["clothing"],
    },
    "shoes-handbags": {
        "label": "Shoes & Handbags",
        "detail": "Footwear and carried bags. Sole, fastening, closure and strap are visual. Upper material is read from the label.",
        "execution_inr": 14,
        "photograph_inr": 2,
        "departments": ["shoes-handbags"],
    },
    "jewellery": {
        "label": "Jewellery",
        "detail": "Necklaces, earrings and bracelets. Metal colour is visual. Purity and the hallmark sit inside each execution.",
        "execution_inr": 18,
        "photograph_inr": 3,
        "departments": ["jewellery"],
    },
    "watches": {
        "label": "Watches",
        "detail": "Case shape and strap colour are visual. Movement, water resistance and strap fibre sit inside each execution.",
        "execution_inr": 16,
        "photograph_inr": 3,
        "departments": ["watches"],
    },
    "luggage": {
        "label": "Luggage & Bags",
        "detail": "Bags and soft luggage. Handles, straps and closures are visual. Shell fibre and capacity come from the spec.",
        "execution_inr": 12,
        "photograph_inr": 2,
        "departments": ["luggage"],
    },
    "books": {
        "label": "Books",
        "detail": "Cover, spine and the ISBN page. The title is read from the cover. The ISBN is read from the barcode.",
        "execution_inr": 10,
        "photograph_inr": 2,
        "departments": ["books"],
    },
}


def normalise_catalogues(catalogues: list[str]) -> list[str]:
    chosen: list[str] = []
    for raw in catalogues:
        key = str(raw).strip().lower()
        if key not in CATALOGUES:
            raise ValueError(f"Choose catalogues from {', '.join(CATALOGUES)}.")
        if key not in chosen:
            chosen.append(key)
    if not chosen:
        raise ValueError("Choose at least one catalogue. Any mix of the journey departments can be opened together.")
    return chosen


def quote(days: int, executions: int, photographs: int, catalogues: list[str]) -> dict:
    if days not in DURATIONS:
        raise ValueError("Book 30, 90 or 180 days.")
    if executions < MIN_EXECUTIONS:
        raise ValueError(f"Book at least {MIN_EXECUTIONS} end-to-end executions.")
    if photographs < MIN_PHOTOGRAPHS:
        raise ValueError(f"Book at least {MIN_PHOTOGRAPHS} photographs.")
    if photographs < executions:
        raise ValueError("Book at least one photograph for each execution.")
    chosen = normalise_catalogues(catalogues)
    lines = [
        {
            "parameter": "Booked duration",
            "detail": f"{days} days of portal access for the house, starting when the prepaid payment is recorded",
            "quantity": days,
            "unit_inr": PRICE_PER_DAY_INR,
            "amount_inr": days * PRICE_PER_DAY_INR,
        }
    ]
    for key in chosen:
        cat = CATALOGUES[key]
        lines.append({
            "parameter": f"{cat['label']} · executions",
            "detail": cat["detail"],
            "quantity": executions,
            "unit_inr": cat["execution_inr"],
            "amount_inr": executions * cat["execution_inr"],
        })
        lines.append({
            "parameter": f"{cat['label']} · photographs",
            "detail": "Each stored file for this catalogue, such as front, back, detail or the label",
            "quantity": photographs,
            "unit_inr": cat["photograph_inr"],
            "amount_inr": photographs * cat["photograph_inr"],
        })
    opened = [
        {
            "id": key,
            "label": CATALOGUES[key]["label"],
            "detail": CATALOGUES[key]["detail"],
            "execution_inr": CATALOGUES[key]["execution_inr"],
            "photograph_inr": CATALOGUES[key]["photograph_inr"],
            "departments": list(CATALOGUES[key]["departments"]),
        }
        for key in chosen
    ]
    return {
        "days": days,
        "executions": executions,
        "photographs": photographs,
        "catalogues": opened,
        "lines": lines,
        "amount_inr": sum(line["amount_inr"] for line in lines),
        "included_in_each_execution": {
            "vision_reads": VISION_READS_PER_EXECUTION,
            "listing_writes": LISTING_WRITES_PER_EXECUTION,
            "note": "A vision read is one product view or the label. A listing write is the draft, and the rewrite after approval. Both are included in the execution price of the catalogue.",
        },
        "rates": {
            "day_inr": PRICE_PER_DAY_INR,
            "durations": list(DURATIONS),
            "min_executions": MIN_EXECUTIONS,
            "min_photographs": MIN_PHOTOGRAPHS,
        },
    }


def rate_card() -> dict:
    sample = quote(90, 100, 400, ["fashion", "jewellery"])
    return {
        "currency": "INR",
        "catalogues": [
            {"id": key, **{k: v for k, v in cat.items() if k != "departments"}, "departments": list(cat["departments"])}
            for key, cat in CATALOGUES.items()
        ],
        "parameters": [
            {"name": "Booked duration", "unit": "day", "rate_inr": PRICE_PER_DAY_INR, "choices": list(DURATIONS), "billed": "On the prepaid invoice, once for the house"},
            {"name": "Catalogues", "unit": "department opened", "rate_inr": 0, "billed": "Sets the execution and photograph rate for each catalogue the house opens"},
            {"name": "End-to-end executions", "unit": "style run", "rate_inr": CATALOGUES["fashion"]["execution_inr"], "minimum": MIN_EXECUTIONS, "billed": "On the prepaid invoice, at each catalogue's own rate"},
            {"name": "Photographs", "unit": "stored file", "rate_inr": CATALOGUES["fashion"]["photograph_inr"], "minimum": MIN_PHOTOGRAPHS, "billed": "On the prepaid invoice, at each catalogue's own rate"},
            {"name": "Vision reads", "unit": "image sent to the model", "rate_inr": 0, "included": VISION_READS_PER_EXECUTION, "billed": "Included in each execution"},
            {"name": "Listing writes", "unit": "draft or final rewrite", "rate_inr": 0, "included": LISTING_WRITES_PER_EXECUTION, "billed": "Included in each execution"},
        ],
        "example": sample,
    }
