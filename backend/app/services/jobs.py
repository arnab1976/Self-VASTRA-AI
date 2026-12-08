"""Job runner. The API returns a job id immediately; a worker thread executes the graph.

For scale, replace the ThreadPoolExecutor with Celery/Redis or a managed queue; the graph code is unchanged.
"""
from __future__ import annotations

import hashlib
import logging
import uuid
from concurrent.futures import ThreadPoolExecutor

from ..agents.graph import RESUME_NODES, build_graph
from ..config import get_settings
from ..db import Asset, Job, Product, SessionLocal, Tenant
from ..domain.categories import CATEGORIES
from ..llm.prompts import PROMPT_VERSION
from .events import Emitter

log = logging.getLogger("vastra.jobs")
_pool = ThreadPoolExecutor(max_workers=get_settings().worker_threads, thread_name_prefix="vastra-worker")


def new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


def _cfg(job_id: str) -> dict:
    return {"configurable": {"thread_id": job_id}}


def initial_state(job: Job, tenant: Tenant, assets: list[Asset], simulate_hallucination: bool, stepwise: bool = False) -> dict:
    return {
        "tenant_id": tenant.id, "job_id": job.id, "category": tenant.category, "channel": tenant.channel,
        "claims": list(tenant.claims or []), "config_version": tenant.config_version,
        "allow_quality_override": bool(job.allow_quality_override), "simulate_hallucination": simulate_hallucination,
        "stepwise": stepwise,
        "supplier_record": dict(job.supplier_record or {}),
        "assets": [{"id": a.id, "name": a.filename, "role": a.role, "checksum": a.checksum, "path": a.storage_uri,
                    "width": a.width, "height": a.height, "size": a.size, "mime": a.mime} for a in assets],
        "review_decision": None, "final": None, "halt": None,
    }


def _save_state(job_id: str, values: dict, status: str | None = None, error: str | None = None, next_node: str | None = None) -> None:
    with SessionLocal() as db:
        job = db.get(Job, job_id)
        stored = {k: v for k, v in dict(values).items() if k != "stepwise"}
        if next_node:
            stored["_next"] = next_node
        job.state = stored
        if status:
            job.status = status
        if error:
            job.error = error
        db.commit()


def _ensure_product(job_id: str, values: dict) -> str:
    s = get_settings()
    with SessionLocal() as db:
        job = db.get(Job, job_id)
        if job.product_id:
            return job.product_id
        pid = new_id("prd")
        cat = values["category"]
        db.add(Product(id=pid, tenant_id=job.tenant_id, job_id=job.id, supplier_sku=(values.get("supplier_record") or {}).get("supplier_sku"),
                       category_id=cat, status="in_review", version=1, schema_version=f"{cat}@1.{values['config_version'] - 1}",
                       model_revision=s.model_revision, prompt_version=PROMPT_VERSION, record={}))
        job.product_id = pid
        db.commit()
        return pid


def _graph_input(initial: dict) -> dict:
    return {k: v for k, v in initial.items() if k != "stepwise"}


def _settle(job_id: str, graph, em: Emitter) -> None:
    """Write the pause, halt, or approval that the graph stopped on."""
    snap = graph.get_state(_cfg(job_id))
    values = dict(snap.values)
    nxt = snap.next[0] if snap.next else None
    if values.get("halt"):
        _save_state(job_id, values, status=values["halt"], next_node=None)
        return
    if nxt == "review":
        _ensure_product(job_id, values)
        em.status("review", "paused")
        _save_state(job_id, values, status="awaiting_review", next_node="review")
        return
    if nxt:
        _save_state(job_id, values, status="awaiting_step", next_node=nxt)
        return
    _save_state(job_id, values, status="approved" if values.get("final") else "done", next_node=None)
    if values.get("final"):
        _mark_approved(job_id, values)


def _mark_approved(job_id: str, values: dict) -> None:
    with SessionLocal() as db:
        job = db.get(Job, job_id)
        if not job or not job.product_id:
            return
        p = db.get(Product, job.product_id)
        fin = values.get("final") or {}
        if not p or not fin.get("approval_id") or p.approval_id == fin["approval_id"]:
            return
        p.status, p.approval_id, p.version = "approved", fin["approval_id"], p.version + 1
        p.record = build_record(job, p, values)
        db.commit()


def _fail(job_id: str, e: Exception) -> None:
    log.exception("job %s failed", job_id)
    with SessionLocal() as db:
        job = db.get(Job, job_id)
        job.status, job.error = "failed", f"{type(e).__name__}: {e}"
        db.commit()


def run_job(job_id: str, initial: dict) -> None:
    stepwise = bool(initial.get("stepwise"))
    graph = build_graph(stepwise)
    payload = _graph_input(initial)
    em = Emitter(job_id, initial["tenant_id"])
    try:
        _save_state(job_id, payload, status="running")
        em.log("intake", f"Job {job_id} started · {CATEGORIES[initial['category']]['label']} · {initial['channel']}")
        for _ in graph.stream(payload, _cfg(job_id), stream_mode="updates"):
            _save_state(job_id, graph.get_state(_cfg(job_id)).values)
        _settle(job_id, graph, em)
    except Exception as e:  # pragma: no cover - surfaced to the client
        _fail(job_id, e)


def advance_job(job_id: str) -> None:
    """Run exactly the next node of a stepwise job."""
    with SessionLocal() as db:
        job = db.get(Job, job_id)
        tenant_id = job.tenant_id if job else ""
    graph = build_graph(True)
    em = Emitter(job_id, tenant_id)
    try:
        _save_state_status(job_id, "running")
        for _ in graph.stream(None, _cfg(job_id), stream_mode="updates"):
            _save_state(job_id, graph.get_state(_cfg(job_id)).values)
        _settle(job_id, graph, em)
    except Exception as e:  # pragma: no cover
        _fail(job_id, e)


def resume_job(job_id: str, decision: dict) -> None:
    with SessionLocal() as db:
        row = db.get(Job, job_id)
        stepwise = bool((row.usage or {}).get("stepwise")) if row else False
        tenant_id = row.tenant_id if row else ""
    graph = build_graph(stepwise)
    em = Emitter(job_id, tenant_id)
    try:
        _save_state_status(job_id, "finalizing")
        snap = graph.get_state(_cfg(job_id))
        if snap.next and snap.next[0] == "review":
            graph.update_state(_cfg(job_id), {"review_decision": decision})
            for _ in graph.stream(None, _cfg(job_id), stream_mode="updates"):
                _save_state(job_id, graph.get_state(_cfg(job_id)).values)
            _settle(job_id, graph, em)
            return
        # No checkpoint in memory (process restarted): replay the remaining nodes from the DB snapshot.
        em.log("review", "Checkpoint not in memory; resuming from the persisted job state", "warn")
        with SessionLocal() as db:
            values = dict(db.get(Job, job_id).state)
        values["review_decision"] = decision
        from ..agents.graph import _node
        for name, fn in RESUME_NODES:
            values.update(_node(name, fn)(values))
        _save_state(job_id, values, status="approved", next_node=None)
        _mark_approved(job_id, values)
    except Exception as e:  # pragma: no cover
        _fail(job_id, e)


def _save_state_status(job_id: str, status: str) -> None:
    with SessionLocal() as db:
        db.get(Job, job_id).status = status
        db.commit()


def build_record(job: Job, product: Product, values: dict) -> dict:
    fin = values["final"]
    return {
        "tenant_id": job.tenant_id, "product_id": product.id, "supplier_sku": product.supplier_sku,
        "category_id": product.category_id, "schema_version": product.schema_version, "model_revision": product.model_revision,
        "prompt_version": product.prompt_version, "channel": values["channel"], "status": "approved",
        "content": fin["content"],
        "attributes": [{"field": r["field"], "value": r["value"], "source_type": "+".join(r["sources"]) or "reviewer",
                        "evidence": r["rule"], "reviewer_id": fin.get("reviewer") if "reviewer" in r["sources"] else None,
                        "verified_at": fin.get("decided_at")} for r in fin["recon"].values() if r["value"]],
        "assets": [{"asset_id": a["id"], "role": a["role"], "checksum": "sha256:" + a["checksum"], "width": a["width"],
                    "height": a["height"], "quality": (values.get("quality") or {}).get(a["id"], {}).get("status")} for a in values["assets"]],
        "approval": {"approval_id": fin["approval_id"], "decided_at": fin.get("decided_at"), "reviewer_edits": len(fin["edits"])},
    }


def submit(job_id: str, initial: dict) -> None:
    _pool.submit(run_job, job_id, initial)


def submit_resume(job_id: str, decision: dict) -> None:
    _pool.submit(resume_job, job_id, decision)


def submit_advance(job_id: str) -> None:
    _pool.submit(advance_job, job_id)


def idempotency_key(*parts: str) -> str:
    return hashlib.sha256("|".join(parts).encode()).hexdigest()[:24]
