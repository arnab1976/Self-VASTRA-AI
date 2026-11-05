import time

from fastapi.testclient import TestClient

from app.main import app

from .conftest import SAMPLES


def _wait(c, job_id, statuses, timeout=30):
    t0 = time.time()
    while time.time() - t0 < timeout:
        j = c.get(f"/v1/jobs/{job_id}").json()
        if j["status"] in statuses:
            return j
        time.sleep(0.2)
    raise AssertionError(f"job stuck in {j['status']}: {j.get('error')}")


def test_full_journey_demo_mode():
    with TestClient(app) as c:
        cfg = c.get("/v1/config").json()
        assert "kurta" in cfg["categories"]
        t = c.post("/v1/tenants", json={"name": "Indigo Loom Apparel", "category": "kurta", "channel": "marketplace",
                                        "claims": cfg["default_claims"]}).json()
        ids = []
        for name, role in [("kurta_front.jpg", "front"), ("kurta_back.jpg", "back"), ("kurta_neckline_detail.jpg", "detail"), ("kurta_label.jpg", "label")]:
            r = c.post("/v1/assets/uploads", data={"tenant_id": t["id"], "role": role},
                       files={"file": (name, (SAMPLES / name).read_bytes(), "image/jpeg")})
            assert r.status_code == 200, r.text
            ids.append(r.json()["id"])
        dup = c.post("/v1/assets/uploads", data={"tenant_id": t["id"]},
                     files={"file": ("again.jpg", (SAMPLES / "kurta_front.jpg").read_bytes(), "image/jpeg")}).json()
        assert dup["duplicate"] is True
        bad = c.post("/v1/assets/uploads", data={"tenant_id": t["id"]}, files={"file": ("x.txt", b"hello world", "text/plain")})
        assert bad.status_code == 422

        supplier = c.get("/v1/samples/kurta/supplier").json()
        r = c.post("/v1/catalogue/jobs", json={"tenant_id": t["id"], "asset_ids": ids, "supplier_record": supplier,
                                               "simulate_hallucination": True})
        assert r.status_code == 202
        job = _wait(c, r.json()["job_id"], {"awaiting_review", "failed", "needs_images", "rejected"})
        assert job["status"] == "awaiting_review", job["error"]
        recon = job["result"]["recon"]
        assert recon["primary_colour"]["status"] == "conflict"
        assert recon["sleeve_length"]["status"] == "conflict"
        assert recon["material_composition"]["value"] == "100% Cotton"
        assert job["result"]["draft"]["repairs"], "hallucination should have been repaired"
        assert job["node_status"]["review"] == "paused"

        # reviewer must resolve conflicts
        r = c.patch(f"/v1/products/{job['product_id']}/review", json={"values": {}, "expected_version": 1})
        assert r.status_code == 422
        values = {k: (v["value"] or "") for k, v in recon.items()}
        values.update(primary_colour="blue", sleeve_length="three-quarter sleeves")
        r = c.patch(f"/v1/products/{job['product_id']}/review", json={"values": values, "expected_version": 1})
        assert r.status_code == 202, r.text
        approval = r.json()["approval_id"]
        job = _wait(c, job["job_id"], {"approved", "failed"})
        assert job["status"] == "approved", job["error"]
        p = c.get(f"/v1/products/{job['product_id']}").json()
        assert p["record"]["content"]["title"] == "Blue Floral Print Round Neck Kurta with Three-Quarter Sleeves"

        e1 = c.post(f"/v1/products/{p['id']}/exports", json={"approval_id": approval}).json()
        e2 = c.post(f"/v1/products/{p['id']}/exports", json={"approval_id": approval}).json()
        assert e1["duplicate"] is False and e2["duplicate"] is True and e1["export_id"] == e2["export_id"]
        assert c.get(f"/v1/products/{p['id']}/export?format=csv").text.startswith('"tenant_id"')
        assert len(c.get(f"/v1/jobs/{job['job_id']}/audit").json()) >= 6
