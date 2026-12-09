"""Bounded LangGraph workflow with a persisted human-review pause.

intake -> quality -> visual -> evidence -> writer -> validation -> [interrupt] review -> finalize
Routing: failed intake -> END(rejected) · failed image quality -> END(needs_images) unless overridden.
Agents are role-specific nodes, not autonomous processes. Only `visual`, `evidence` and `writer` call a model.
"""
from __future__ import annotations

import time
from functools import lru_cache
from typing import Callable

from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph import END, START, StateGraph
from PIL import Image

from ..domain import samples
from ..domain.categories import CATEGORIES, CHANNELS, visual_fields
from ..domain.quality import analyse, assess
from ..domain.reconcile import apply_review, confirmed_facts, merge_views, reconcile
from ..domain.validation import template_writer, validate_with_repair
from ..llm.gateway import ModelGateway
from ..llm.prompts import evidence_prompt, visual_prompt, writer_prompt
from ..services.events import Emitter
from .state import CatalogueState

NODE_ORDER = ["intake", "quality", "visual", "evidence", "writer", "validation", "review", "finalize"]


def _products(state: CatalogueState) -> list[dict]:
    return [a for a in state["assets"] if a["role"] != "label"]


def _node(name: str, fn: Callable[[CatalogueState, Emitter, ModelGateway], dict]):
    """Wrap a node: status updates, timing, and failure capture."""
    def run(state: CatalogueState) -> dict:
        em = Emitter(state["job_id"], state["tenant_id"])
        em.status(name, "running")
        t0 = time.time()
        try:
            out = fn(state, em, ModelGateway())
        except Exception as e:
            em.status(name, "fail")
            em.log(name, f"Node failed: {type(e).__name__}: {e}", "error")
            raise
        final = out.pop("_status", "done")
        em.status(name, final)
        em.log(name, f"Finished in {int((time.time() - t0) * 1000)} ms", "debug")
        return out
    return run


# ---------------- nodes ----------------
def intake(state, em: Emitter, gw) -> dict:
    cat = CATEGORIES[state["category"]]
    roles = [a["role"] for a in state["assets"]]
    missing = [v for v in cat["views"] if v not in roles]
    has_label = "label" in roles
    em.log("intake", f"Validating {len(state['assets'])} asset(s) against required views: {', '.join(cat['views'])}")
    if not _products(state) and not has_label:
        em.log("intake", "Routing: failed intake -> reject (no product image)", "error")
        return {"intake": {"status": "rejected", "missing": missing, "reason": "No product image in the bundle"},
                "halt": "rejected", "_status": "fail"}
    if not _products(state) and has_label:
        em.log("intake", "Label photograph only. The visual agent has no product view. The evidence agent reads this label.", "warn")
    if missing:
        em.log("intake", f"Missing required view(s): {', '.join(missing)}. Dependent fields go to review.", "warn")
    em.audit("system", f"Intake accepted ({len(state['assets'])} assets)")
    return {"intake": {"status": "accepted_with_gaps" if missing else "accepted", "missing": missing}, "halt": None,
            "_status": "warn" if missing else "done"}


def quality(state, em: Emitter, gw) -> dict:
    ch = CHANNELS[state["channel"]]
    out: dict[str, dict] = {}
    for a in state["assets"]:
        with Image.open(a["path"]) as im:
            q = assess(a, analyse(im), ch)
        out[a["id"]] = q
        lvl = {"fail": "error", "warn": "warn"}.get(q["status"], "ok")
        em.log("quality", f"{a['name']}: {q['status'].upper()} · {a['width']}x{a['height']} · sharpness {q['blur']} · "
                          f"coverage {q['coverage'] * 100:.0f}%" + (f" · {q['reasons'][0]}" if q["reasons"] else ""), lvl)
    fails = [a for a in _products(state) if out[a["id"]]["status"] == "fail"]
    warns = [a for a in state["assets"] if out[a["id"]]["status"] == "warn"]
    em.audit("system", f"Quality: {len(state['assets']) - len(fails) - len(warns)} pass, {len(warns)} warn, {len(fails)} fail")
    if fails and not state.get("allow_quality_override"):
        em.log("quality", f"Routing: poor image quality -> request another image ({', '.join(f['name'] for f in fails)})", "error")
        return {"quality": out, "halt": "needs_images", "_status": "fail"}
    if fails:
        em.log("quality", "Reviewer override in effect; continuing with flagged images", "warn")
        em.audit("reviewer", "Overrode failed image quality")
    return {"quality": out, "_status": "warn" if (warns or fails) else "done"}


def _demo_visual(state, asset: dict) -> dict:
    q = state["quality"][asset["id"]]
    truth = samples.truth_for(asset["checksum"])
    top = q["colours"][0] if q["colours"] else None
    attrs = {}
    for f in visual_fields(state["category"]):
        k, v, ev = f["key"], None, "needs a live vision model"
        if k == "primary_colour" and top:
            v, ev = top["name"], f"largest colour cluster, {top['share'] * 100:.0f}% of product pixels"
        elif truth and truth["view"] is not None and k in truth["view"]:
            v = truth["view"][k]
            ev = f"visible in {truth['role']} view" if v else f"not visible from the {truth['role']} view"
        elif k == "pattern" and top and top["share"] > 0.86:
            v, ev = "solid", f"one colour covers {top['share'] * 100:.0f}% of product"
        attrs[k] = {"value": v, "evidence": ev}
    return {"detected_category": truth["category"] if truth else None, "category_matches": True, "attributes": attrs}


def visual(state, em: Emitter, gw: ModelGateway) -> dict:
    cat = state["category"]
    obs: dict[str, dict] = {}
    views = _products(state)
    em.log("visual", f"{gw.s.llm_model} · {'live request' if gw.live else 'demo, request not sent'} · {len(views)} view(s), one image per request, "
                     f"downscaled to {gw.s.llm_image_max_px}px")
    warning = None
    for a in views:
        r = gw.json_call(visual_prompt(cat, a["role"]), a["path"], lambda a=a: _demo_visual(state, a))
        em.usage("visual", r)
        raw = (r.data or {}).get("attributes") or {}
        clean = {}
        for f in visual_fields(cat):
            item = raw.get(f["key"]) or {}
            v = item.get("value") if isinstance(item, dict) else item
            v = None if v in (None, "", "null", "unknown") else str(v).lower().strip()
            clean[f["key"]] = {"value": v, "evidence": (item.get("evidence", "") if isinstance(item, dict) else "")[:160]}
        if r.data.get("category_matches") is False:
            warning = f"Model sees '{r.data.get('detected_category')}' in {a['name']}, tenant chose {CATEGORIES[cat]['label']}"
            em.log("visual", f"Routing: ambiguous category -> reviewer ({warning})", "warn")
        obs[a["id"]] = {"role": a["role"], "name": a["name"], "attrs": clean, "live": r.live}
        found = sum(1 for x in clean.values() if x["value"])
        em.log("visual", f"{a['name']}: {found} attribute(s) observed, {len(clean) - found} unknown" + ("" if r.live else " · demo output"), "ok")
    merged = merge_views(cat, obs)
    for k, m in merged.items():
        if m["status"] == "conflict":
            em.log("visual", f"Views disagree on {k}: {' vs '.join(sorted({c['value'] for c in m['cands']}))} -> reviewer", "warn")
    em.audit("visual agent", f"Extracted attributes from {len(views)} view(s)")
    return {"observations": obs, "merged": merged, "category_warning": warning, "_status": "warn" if warning else "done"}


def evidence(state, em: Emitter, gw: ModelGateway) -> dict:
    cat = state["category"]
    label_asset = next((a for a in state["assets"] if a["role"] == "label"), None)
    label = {"ocr_text": "", "fields": {}, "live": False}
    if label_asset:
        def demo():
            t = samples.truth_for(label_asset["checksum"])
            return {"ocr_text": t["label"]["text"], "fields": dict(t["label"]["fields"])} if t else {"ocr_text": "", "fields": {}}
        em.log("evidence", f"{gw.s.llm_model} · {'live request' if gw.live else 'demo, request not sent'} · label image, long side at least 1024 px")
        r = gw.json_call(evidence_prompt(cat), label_asset["path"], demo, max_px=max(gw.s.llm_image_max_px, 1024))
        em.usage("evidence", r)
        label = {"ocr_text": str(r.data.get("ocr_text") or ""), "fields": {k: v for k, v in (r.data.get("fields") or {}).items() if v}, "live": r.live}
        em.log("evidence", f"Label text: {label['ocr_text'][:140].replace(chr(10), ' · ') or '(none)'}", "ok" if label["ocr_text"] else "warn")
    else:
        em.log("evidence", "No label image; composition must come from the supplier record or the reviewer", "warn")
    sup = state.get("supplier_record") or {}
    em.log("evidence", f"Supplier record {sup.get('supplier_sku', '(none)')} via tenant-scoped adapter · {len(sup)} field(s)")
    recon = reconcile(cat, state["merged"], label["fields"], sup)
    conflicts = [r for r in recon.values() if r["status"] == "conflict"]
    for c in conflicts:
        em.log("evidence", f"Conflict on {c['label']}: {' vs '.join(o['value'] + ' (' + o['source'] + ')' for o in c['options'])}", "warn")
    n_ok = sum(r["status"] == "confirmed" for r in recon.values())
    n_rev = sum(r["status"] in ("review", "unknown") for r in recon.values())
    em.log("evidence", f"{n_ok} confirmed · {len(conflicts)} conflict(s) · {n_rev} for review", "ok")
    em.audit("evidence agent", f"Reconciled {len(recon)} fields, {len(conflicts)} conflict(s)")
    return {"label": label, "recon": recon, "_status": "warn" if conflicts else "done"}


def _inject_hallucination(d: dict) -> dict:
    return {**d, "title": "Premium Sustainable " + d["title"],
            "bullets": d["bullets"][:-1] + ["Made from luxurious silk for all-day comfort"],
            "description": d["description"] + " Eco-friendly and handmade by artisans."}


def _write(state, em: Emitter, gw: ModelGateway, facts: dict, tag: str) -> tuple[dict, bool]:
    cat, ch = state["category"], state["channel"]
    em.log("writer", f"{tag}: {gw.s.llm_model} · {'live request' if gw.live else 'demo, request not sent'} · text only, {len(facts)} confirmed fact(s), no image")
    r = gw.json_call(writer_prompt(cat, ch, facts, state["claims"]), None, lambda: template_writer(cat, ch, facts))
    em.usage("writer", r)
    d = r.data or {}
    draft = {"title": str(d.get("title", "")), "bullets": [str(b) for b in d.get("bullets", []) or []],
             "description": str(d.get("description", "")), "tags": [str(t) for t in d.get("tags", []) or []]}
    if not draft["title"]:
        draft = template_writer(cat, ch, facts)
    return draft, r.live


def writer(state, em: Emitter, gw: ModelGateway) -> dict:
    facts = confirmed_facts(state["recon"])
    draft, live = _write(state, em, gw, facts, "Draft")
    if state.get("simulate_hallucination"):
        draft = _inject_hallucination(draft)
        em.log("writer", 'Simulated hallucination injected: "premium", "sustainable", "silk", "eco-friendly", "handmade"', "warn")
    held = [r["label"] for r in state["recon"].values() if r["status"] != "confirmed"]
    if held:
        em.log("writer", f"Held back until review: {', '.join(held)}", "info")
    em.audit("writer agent", "Draft generated")
    return {"draft": {"raw": draft, "facts": facts, "live": live}}


def validation(state, em: Emitter, gw) -> dict:
    d = state["draft"]
    res = validate_with_repair(state["category"], state["channel"], d["raw"], d["facts"], state["claims"])
    for rp in res["repairs"]:
        em.log("validation", f"Attempt {rp['attempt']}/2: {'; '.join(rp['fixed'])} -> schema repair", "warn")
    if res["validation"]["errors"]:
        em.log("validation", "Repair limit reached; draft goes to reviewer with open errors", "error")
        st = "fail"
    else:
        em.log("validation", f"Passed after {len(res['repairs'])} repair(s)" if res["repairs"] else "All checks passed", "ok")
        st = "warn" if res["repairs"] else "done"
    em.log("review", "Workflow paused for human review (state persisted)", "warn")
    return {"draft": {**d, **res}, "_status": st}


def review(state, em: Emitter, gw) -> dict:
    dec = state.get("review_decision") or {}
    final_recon, edits, errors = apply_review(state["category"], state["recon"], dec.get("values", {}))
    for e in edits:
        em.audit(dec.get("reviewer", "reviewer"), f"{e['field']}: {e['from'] or '∅'} -> {e['to']} ({e['reason']})")
    em.audit(dec.get("reviewer", "reviewer"), f"Approved {dec.get('approval_id')}")
    em.log("review", f"Approved with {len(edits)} reviewer decision(s)", "ok")
    return {"final": {"recon": final_recon, "edits": edits, "errors": errors, "approval_id": dec.get("approval_id"),
                      "reviewer": dec.get("reviewer"), "decided_at": dec.get("decided_at")}}


def finalize(state, em: Emitter, gw: ModelGateway) -> dict:
    fin = dict(state["final"])
    facts = confirmed_facts(fin["recon"])
    draft, live = _write(state, em, gw, facts, "Final")
    res = validate_with_repair(state["category"], state["channel"], draft, facts, state["claims"])
    for rp in res["repairs"]:
        em.log("validation", f"Final attempt {rp['attempt']}/2: {'; '.join(rp['fixed'])}", "warn")
    em.log("finalize", "Final copy regenerated from confirmed facts and re-validated", "ok")
    fin.update(facts=facts, content=res["draft"], validation=res["validation"], repairs=len(res["repairs"]), live=live)
    return {"final": fin, "_status": "fail" if res["validation"]["errors"] else "done"}


# ---------------- graph ----------------
def _after(name: str):
    def route(state: CatalogueState) -> str:
        return END if state.get("halt") else name
    return route


@lru_cache
def checkpointer():
    # Swap for langgraph-checkpoint-postgres (PostgresSaver) in production so pauses survive restarts.
    return InMemorySaver()


@lru_cache
def build_graph(stepwise: bool = False):
    """stepwise pauses after every node so the UI can run one agent at a time.

    The default graph still runs straight through to the human-review interrupt.
    """
    g = StateGraph(CatalogueState)
    for name, fn in [("intake", intake), ("quality", quality), ("visual", visual), ("evidence", evidence),
                     ("writer", writer), ("validation", validation), ("review", review), ("finalize", finalize)]:
        g.add_node(name, _node(name, fn))
    g.add_edge(START, "intake")
    g.add_conditional_edges("intake", _after("quality"), ["quality", END])
    g.add_conditional_edges("quality", _after("visual"), ["visual", END])
    g.add_edge("visual", "evidence")
    g.add_edge("evidence", "writer")
    g.add_edge("writer", "validation")
    g.add_edge("validation", "review")
    g.add_edge("review", "finalize")
    g.add_edge("finalize", END)
    if stepwise:
        return g.compile(checkpointer=checkpointer(), interrupt_after=["intake", "quality", "visual", "evidence", "writer", "validation", "review"])
    return g.compile(checkpointer=checkpointer(), interrupt_before=["review"])


# Plain functions for resuming from a database snapshot when no checkpoint exists (e.g. after a restart).
RESUME_NODES = [("review", review), ("finalize", finalize)]
