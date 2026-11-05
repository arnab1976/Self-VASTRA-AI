from PIL import Image

from app.domain.categories import CHANNELS
from app.domain.quality import analyse, assess
from app.domain.reconcile import confirmed_facts, merge_views, reconcile
from app.domain.validation import template_writer, validate, validate_with_repair

from .conftest import SAMPLES


def _q(name, role):
    with Image.open(SAMPLES / name) as im:
        w, h = im.size
        return assess({"width": w, "height": h, "role": role}, analyse(im), CHANNELS["marketplace"])


def test_sharp_front_passes_and_blurry_detail_warns():
    front = _q("kurta_front.jpg", "front")
    assert front["status"] == "pass", front["reasons"]
    assert front["colours"][0]["name"] == "blue"
    detail = _q("kurta_neckline_detail.jpg", "detail")
    assert detail["status"] == "warn"
    assert any("Soft focus" in r or "blurry" in r.lower() for r in detail["reasons"])


def test_landscape_sneaker_flags_aspect():
    side = _q("sneaker_side.jpg", "side")
    assert any("Aspect" in r for r in side["reasons"])


def test_reconcile_routes_conflicts():
    obs = {
        "a": {"role": "front", "name": "f", "attrs": {"primary_colour": {"value": "blue"}, "sleeve_length": {"value": "three-quarter sleeves"}}},
        "b": {"role": "back", "name": "b", "attrs": {"primary_colour": {"value": "blue"}, "sleeve_length": {"value": "elbow sleeves"}}},
    }
    merged = merge_views("kurta", obs)
    assert merged["sleeve_length"]["status"] == "conflict"
    recon = reconcile("kurta", merged, {"material_composition": "100% Cotton"}, {"colour": "Indigo", "material_composition": "Cotton blend"})
    assert recon["primary_colour"]["status"] == "conflict"          # image vs supplier
    assert recon["material_composition"]["status"] == "conflict"    # label vs supplier on a claim-critical field
    assert "material_composition" not in confirmed_facts(recon)


def test_validation_blocks_unsupported_claims_and_repairs():
    facts = {"category": "kurta", "primary_colour": "blue", "pattern": "floral print", "material_composition": "100% Cotton"}
    d = template_writer("kurta", "marketplace", facts)
    assert not validate("kurta", "marketplace", d, facts, ["premium"])["errors"]
    bad = {**d, "title": "Premium " + d["title"], "bullets": d["bullets"][:-1] + ["Luxurious silk feel"]}
    res = validate_with_repair("kurta", "marketplace", bad, facts, ["premium"])
    assert res["repairs"], "expected at least one repair"
    assert not res["validation"]["errors"]
    assert "premium" not in res["draft"]["title"].lower()
    assert all("silk" not in b.lower() for b in res["draft"]["bullets"])
