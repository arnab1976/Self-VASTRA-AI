from fastapi.testclient import TestClient

from app.main import app

from .conftest import SAMPLES


def test_seller_must_be_approved_and_prepaid_before_upload():
    with TestClient(app) as c:
        card = c.get("/v1/billing/rate-card")
        assert card.status_code == 200
        assert {p["name"] for p in card.json()["parameters"]} == {
            "Booked duration", "Catalogues", "End-to-end executions", "Photographs", "Vision reads", "Listing writes",
        }
        seller = c.post("/v1/sellers", json={
            "business_name": "Loom House", "contact_name": "Asha Rao", "email": "asha@loomhouse.example",
            "phone": "9810098100", "city": "Jaipur", "catalogues": ["fashion", "books"],
        })
        assert seller.status_code == 201, seller.text
        sid = seller.json()["id"]
        assert seller.json()["status"] == "pending"

        early = c.post(f"/v1/sellers/{sid}/bookings", json={
            "days": 30, "executions": 10, "photographs": 40, "agreed": True, "payer_name": "Asha Rao",
        })
        assert early.status_code == 403

        declined = c.post(f"/v1/sellers/{sid}/decision", json={"approve": False, "note": "Need a GST note"})
        assert declined.status_code == 409 or declined.json()["status"] == "rejected"
        # The first decision rejects. A second decision is refused.
        again = c.post(f"/v1/sellers/{sid}/decision", json={"approve": True, "note": ""})
        assert again.status_code == 409

        other = c.post("/v1/sellers", json={
            "business_name": "Second Loom", "contact_name": "Asha Rao", "email": "second@loomhouse.example",
            "phone": "9810098101", "city": "Jaipur", "catalogues": ["fashion"],
        }).json()
        ok = c.post(f"/v1/sellers/{other['id']}/decision", json={"approve": True, "note": "Catalogue looks genuine"})
        assert ok.status_code == 200 and ok.json()["status"] == "approved"

        disagree = c.post(f"/v1/sellers/{other['id']}/bookings", json={
            "days": 90, "executions": 20, "photographs": 80, "agreed": False, "payer_name": "Asha Rao",
        })
        assert disagree.status_code == 422

        paid = c.post(f"/v1/sellers/{other['id']}/bookings", json={
            "days": 90, "executions": 20, "photographs": 80, "agreed": True, "payer_name": "Asha Rao",
        })
        assert paid.status_code == 201, paid.text
        booking = paid.json()["booking"]
        assert booking["amount_inr"] == 90 * 15 + 20 * 12 + 80 * 2
        assert booking["status"] == "active"
        assert booking["payment_ref"].startswith("pay_")
        assert booking["catalogues"] == ["fashion"]

        wrong = c.post("/v1/sellers/login", json={"business_name": "second loom", "password": "second loom"})
        assert wrong.status_code == 401
        signed = c.post("/v1/sellers/login", json={"business_name": "SECOND LOOM", "password": "second loom123"})
        assert signed.status_code == 200, signed.text
        assert signed.json()["id"] == other["id"]

        both = c.post(f"/v1/sellers/{sid}/quote", json={
            "days": 90, "executions": 20, "photographs": 80, "catalogues": ["fashion", "books"],
        })
        # Loom House was rejected, but a quote can still be priced for the catalogues it registered.
        assert both.status_code == 200, both.text
        assert both.json()["amount_inr"] == 90 * 15 + 20 * 12 + 80 * 2 + 20 * 10 + 80 * 2
        # A house can add a department it did not choose at registration.
        changed = c.post(f"/v1/sellers/{other['id']}/quote", json={
            "days": 30, "executions": 10, "photographs": 40, "catalogues": ["watches"],
        })
        assert changed.status_code == 200, changed.text
        assert changed.json()["amount_inr"] == 30 * 15 + 10 * 16 + 40 * 3

        cfg = c.get("/v1/config").json()
        tenant = c.post("/v1/tenants", json={"name": "Second Loom", "category": "kurta", "channel": "marketplace", "claims": cfg["default_claims"]}).json()
        up = c.post("/v1/assets/uploads", data={"tenant_id": tenant["id"], "role": "front", "seller_id": other["id"]},
                    files={"file": ("kurta_front.jpg", (SAMPLES / "kurta_front.jpg").read_bytes(), "image/jpeg")})
        assert up.status_code == 200, up.text
        house = c.get(f"/v1/sellers/{other['id']}").json()
        after = house["booking"]
        assert after["photographs_used"] == 1
        assert after["utilization"]["photographs_used"] == 1
        assert after["utilization"]["money_left_inr"] == after["amount_inr"] - 2
        assert any("Photograph counted" in row["action"] and "kurta_front.jpg" in row["action"] for row in house["log"])

        dup = c.post("/v1/assets/uploads", data={"tenant_id": tenant["id"], "role": "front", "seller_id": other["id"]},
                     files={"file": ("kurta_front.jpg", (SAMPLES / "kurta_front.jpg").read_bytes(), "image/jpeg")})
        assert dup.json()["duplicate"] is True
        assert c.get(f"/v1/sellers/{other['id']}").json()["booking"]["photographs_used"] == 1

        job = c.post("/v1/catalogue/jobs", json={"tenant_id": tenant["id"], "asset_ids": [up.json()["id"]], "seller_id": other["id"], "stepwise": True})
        assert job.status_code == 202, job.text
        assert c.get(f"/v1/sellers/{other['id']}").json()["booking"]["executions_used"] == 1
