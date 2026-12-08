"""REST API v1."""
from __future__ import annotations

import csv
import hashlib
import io
import json
import re
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse, Response
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..config import get_settings
from ..db import Asset, AuditEvent, ExportReceipt, Job, JobEvent, Product, Tenant, get_db
from ..domain import samples
from ..domain.categories import CATEGORIES, CHANNELS, DEFAULT_CLAIMS, ROLES
from ..domain.reconcile import apply_review
from ..llm.gateway import ModelGateway
from ..schemas import AssetOut, AssetPatch, ExportIn, JobAccepted, JobIn, ReviewIn, TenantIn, TenantOut
from ..services import jobs as jobsvc
from .sellers import consume_allowance
from ..services.events import Emitter
from ..services.storage import UploadRejected, store_upload

router = APIRouter(prefix="/v1")


def _tenant(db: Session, tenant_id: str) -> Tenant:
    t = db.get(Tenant, tenant_id)
    if not t:
        raise HTTPException(404, "Tenant not found")
    return t


def _asset_out(a: Asset, duplicate: bool = False) -> AssetOut:
    return AssetOut(id=a.id, filename=a.filename, role=a.role, checksum=a.checksum, mime=a.mime, size=a.size,
                    width=a.width, height=a.height, url=f"/v1/assets/{a.id}/file", duplicate=duplicate)


# ---------- configuration ----------
@router.get("/config")
def get_config():
    s = get_settings()
    return {"categories": CATEGORIES, "channels": CHANNELS, "default_claims": DEFAULT_CLAIMS, "roles": ROLES,
            "llm": {"provider": s.llm_provider, "model": s.llm_model if s.llm_provider != "demo" else "demo-agent",
                    "named_model": s.llm_model,
                    "price_in_per_m": s.llm_price_in_per_m, "price_out_per_m": s.llm_price_out_per_m, "image_max_px": s.llm_image_max_px}}


@router.get("/config/llm/ping")
def ping_llm():
    return ModelGateway().ping()


@router.get("/samples/{category}/supplier")
def sample_supplier(category: str):
    if category not in CATEGORIES:
        raise HTTPException(404, "Unknown category")
    return samples.supplier_for(category)


@router.post("/tenants", response_model=TenantOut, status_code=201)
def create_tenant(body: TenantIn, db: Session = Depends(get_db)):
    slug = re.sub(r"[^a-z0-9]+", "", body.name.lower())[:16] or "tenant"
    t = Tenant(id=f"tn_{slug}_{jobsvc.new_id('')[1:7]}", name=body.name, category=body.category, channel=body.channel,
               claims=[c.strip().lower() for c in (body.claims or DEFAULT_CLAIMS) if c.strip()], config_version=1)
    db.add(t)
    db.add(AuditEvent(tenant_id=t.id, actor="admin", action="Config v1.0 created"))
    db.commit()
    return TenantOut(id=t.id, name=t.name, category=t.category, channel=t.channel, claims=t.claims, config_version=t.config_version)


@router.put("/tenants/{tenant_id}", response_model=TenantOut)
def update_tenant(tenant_id: str, body: TenantIn, db: Session = Depends(get_db)):
    t = _tenant(db, tenant_id)
    t.name, t.category, t.channel = body.name, body.category, body.channel
    t.claims = [c.strip().lower() for c in body.claims if c.strip()]
    t.config_version += 1
    db.add(AuditEvent(tenant_id=t.id, actor="admin", action=f"Config v1.{t.config_version - 1} saved"))
    db.commit()
    return TenantOut(id=t.id, name=t.name, category=t.category, channel=t.channel, claims=t.claims, config_version=t.config_version)


# ---------- assets ----------
@router.post("/assets/uploads", response_model=AssetOut)
async def upload_asset(tenant_id: str = Form(...), role: str | None = Form(None), seller_id: str | None = Form(None), file: UploadFile = File(...),
                       db: Session = Depends(get_db)):
    _tenant(db, tenant_id)
    raw = await file.read()
    try:
        stored = store_upload(raw, tenant_id)
    except UploadRejected as e:
        raise HTTPException(422, str(e))
    existing = db.scalar(select(Asset).where(Asset.tenant_id == tenant_id, Asset.checksum == stored.checksum))
    if existing:
        return _asset_out(existing, duplicate=True)
    name = file.filename or "upload"
    if seller_id:
        consume_allowance(db, seller_id, photographs=1, note=name)
    guessed = next((r for r in ROLES if r in name.lower()), None)
    # Id includes the tenant. The same sample bytes are uploaded again after a new
    # configuration, and a checksum-only id collides with the other tenant's row.
    asset_id = "img_" + hashlib.sha256(f"{tenant_id}:{stored.checksum}".encode()).hexdigest()[:16]
    a = Asset(id=asset_id, tenant_id=tenant_id, checksum=stored.checksum, filename=name, mime=stored.mime,
              size=stored.size, width=stored.width, height=stored.height, role=(role if role in ROLES else guessed) or "front",
              storage_uri=stored.path)
    db.add(a)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(select(Asset).where(Asset.tenant_id == tenant_id, Asset.checksum == stored.checksum))
        if existing:
            return _asset_out(existing, duplicate=True)
        raise HTTPException(409, "This image could not be stored. Try the upload again.")
    return _asset_out(a)


@router.patch("/assets/{asset_id}", response_model=AssetOut)
def patch_asset(asset_id: str, body: AssetPatch, db: Session = Depends(get_db)):
    a = db.get(Asset, asset_id)
    if not a:
        raise HTTPException(404, "Asset not found")
    a.role = body.role
    db.commit()
    return _asset_out(a)


@router.get("/assets/{asset_id}/file")
def asset_file(asset_id: str, db: Session = Depends(get_db)):
    a = db.get(Asset, asset_id)
    if not a:
        raise HTTPException(404, "Asset not found")
    return FileResponse(a.storage_uri, media_type="image/png" if a.storage_uri.endswith(".png") else "image/jpeg")


# ---------- jobs ----------
@router.post("/catalogue/jobs", response_model=JobAccepted, status_code=202)
def create_job(body: JobIn, db: Session = Depends(get_db)):
    t = _tenant(db, body.tenant_id)
    assets = [db.get(Asset, i) for i in body.asset_ids]
    if any(a is None or a.tenant_id != t.id for a in assets):
        raise HTTPException(404, "One or more assets not found for this tenant")
    job_id = jobsvc.new_id("job")
    if body.seller_id:
        consume_allowance(db, body.seller_id, executions=1, note=f"{t.name} · {t.category} · {job_id}")
    job = Job(id=job_id, tenant_id=t.id, status="queued", config_version=t.config_version,
              asset_ids=body.asset_ids, supplier_record=body.supplier_record, allow_quality_override=int(body.allow_quality_override),
              node_status={}, usage={"calls": 0, "tokens_in": 0, "tokens_out": 0, "cost_usd": 0.0, "estimated": True, "stepwise": body.stepwise})
    db.add(job)
    db.commit()
    jobsvc.submit(job.id, jobsvc.initial_state(job, t, assets, body.simulate_hallucination, body.stepwise))
    return JobAccepted(job_id=job.id, status="queued")


@router.get("/jobs/{job_id}")
def get_job(job_id: str, after: int = Query(0, ge=0), db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    events = db.scalars(select(JobEvent).where(JobEvent.job_id == job_id, JobEvent.id > after).order_by(JobEvent.id)).all()
    st = job.state or {}
    product = db.get(Product, job.product_id) if job.product_id else None
    return {
        "job_id": job.id, "tenant_id": job.tenant_id, "status": job.status, "current_node": job.current_node,
        "next_node": st.get("_next"), "stepwise": bool((job.usage or {}).get("stepwise")),
        "node_status": job.node_status, "usage": job.usage, "error": job.error, "product_id": job.product_id,
        "product_version": product.version if product else None,
        "events": [{"id": e.id, "ts": e.ts.isoformat(), "node": e.node, "level": e.level, "message": e.message} for e in events],
        "result": {k: st.get(k) for k in ("category", "channel", "intake", "quality", "observations", "merged", "category_warning",
                                         "label", "recon", "draft", "final", "halt", "assets")},
    }


@router.post("/jobs/{job_id}/advance", status_code=202)
def advance_job(job_id: str, db: Session = Depends(get_db)):
    job = db.get(Job, job_id)
    if not job:
        raise HTTPException(404, "Job not found")
    if not (job.usage or {}).get("stepwise"):
        raise HTTPException(409, "This job runs the whole graph in one pass")
    if job.status != "awaiting_step":
        raise HTTPException(409, f"Job is {job.status}, not waiting for the next agent")
    nxt = (job.state or {}).get("_next")
    if nxt == "review":
        raise HTTPException(409, "Human review is next. Approve the record to continue.")
    job.status = "running"
    db.commit()
    jobsvc.submit_advance(job.id)
    return {"job_id": job.id, "status": "running", "next_node": nxt}


@router.get("/jobs/{job_id}/audit")
def job_audit(job_id: str, db: Session = Depends(get_db)):
    rows = db.scalars(select(AuditEvent).where(AuditEvent.job_id == job_id).order_by(AuditEvent.id)).all()
    return [{"ts": r.ts.isoformat(), "actor": r.actor, "action": r.action} for r in rows]


# ---------- review + products ----------
@router.patch("/products/{product_id}/review", status_code=202)
def review_product(product_id: str, body: ReviewIn, db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "Product not found")
    if p.version != body.expected_version:
        raise HTTPException(409, f"Product changed (version {p.version}); reload and review again")
    job = db.get(Job, p.job_id)
    if job.status != "awaiting_review":
        raise HTTPException(409, f"Job is {job.status}, not awaiting review")
    _, _, errors = apply_review(p.category_id, job.state["recon"], body.values)
    if errors:
        raise HTTPException(422, {"errors": errors})
    decided_at = datetime.now(timezone.utc).isoformat()
    decision = {"values": body.values, "reviewer": body.reviewer, "decided_at": decided_at,
                "approval_id": "apr_" + jobsvc.idempotency_key(job.id, decided_at)[:12]}
    job.status = "finalizing"
    db.commit()
    Emitter(job.id, job.tenant_id).status("review", "running")
    jobsvc.submit_resume(job.id, decision)
    return {"job_id": job.id, "approval_id": decision["approval_id"], "status": "finalizing"}


@router.get("/products/{product_id}")
def get_product(product_id: str, db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "Product not found")
    receipts = db.scalars(select(ExportReceipt).where(ExportReceipt.product_id == p.id).order_by(ExportReceipt.created_at)).all()
    return {"id": p.id, "status": p.status, "version": p.version, "approval_id": p.approval_id, "record": p.record,
            "receipts": [_receipt(r) for r in receipts]}


def _to_csv(rec: dict) -> str:
    row = {"tenant_id": rec["tenant_id"], "product_id": rec["product_id"], "supplier_sku": rec["supplier_sku"],
           "category": rec["category_id"], "channel": rec["channel"], "title": rec["content"]["title"],
           "bullets": " | ".join(rec["content"]["bullets"]), "description": rec["content"]["description"],
           "tags": ";".join(rec["content"]["tags"])}
    for a in rec["attributes"]:
        row[f"attr_{a['field']}"] = a["value"]
    row["approval_id"] = rec["approval"]["approval_id"]
    buf = io.StringIO()
    w = csv.DictWriter(buf, fieldnames=list(row), quoting=csv.QUOTE_ALL)
    w.writeheader()
    w.writerow(row)
    return buf.getvalue()


@router.get("/products/{product_id}/export")
def download_export(product_id: str, format: str = Query("json", pattern="^(json|csv)$"), db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p or p.status != "approved":
        raise HTTPException(409, "Only approved products can be exported")
    if format == "csv":
        return Response(_to_csv(p.record), media_type="text/csv",
                        headers={"Content-Disposition": f'attachment; filename="vastra_{p.id}.csv"'})
    return Response(json.dumps(p.record, indent=2), media_type="application/json",
                    headers={"Content-Disposition": f'attachment; filename="vastra_{p.id}.json"'})


def _receipt(r: ExportReceipt, duplicate: bool = False) -> dict:
    return {"export_id": r.id, "remote_listing_id": r.remote_listing_id, "destination": r.destination, "status": r.status,
            "mapping_version": r.mapping_version, "idempotency_key": r.idempotency_key, "approval_id": r.approval_id,
            "created_at": r.created_at.isoformat(), "duplicate": duplicate}


@router.post("/products/{product_id}/exports")
def export_product(product_id: str, body: ExportIn, idempotency_key: str | None = Header(None, alias="Idempotency-Key"),
                   db: Session = Depends(get_db)):
    p = db.get(Product, product_id)
    if not p:
        raise HTTPException(404, "Product not found")
    if p.status != "approved" or p.approval_id != body.approval_id:
        raise HTTPException(403, "Export requires the product's current approval_id")
    key = idempotency_key or jobsvc.idempotency_key(p.tenant_id, p.id, p.schema_version, p.model_revision,
                                                     json.dumps(p.record.get("content")), body.destination)
    existing = db.scalar(select(ExportReceipt).where(ExportReceipt.idempotency_key == key))
    if existing:
        return _receipt(existing, duplicate=True)
    # Outbox row written in the same transaction as the export decision; a sandbox adapter "publishes" it.
    r = ExportReceipt(id="exp_" + key[:10], tenant_id=p.tenant_id, product_id=p.id, idempotency_key=key, destination=body.destination,
                      mapping_version=f"{p.record.get('channel')}-map@1.0", approval_id=body.approval_id, payload=p.record,
                      status="published", remote_listing_id="LST-" + key[:6].upper())
    db.add(r)
    db.add(AuditEvent(tenant_id=p.tenant_id, job_id=p.job_id, actor="export worker", action=f"Exported {r.remote_listing_id} (key {key})"))
    db.commit()
    return _receipt(r)
