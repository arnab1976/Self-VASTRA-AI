"""Job progress emitter: node status, log lines, token usage and audit events, written to the database."""
from __future__ import annotations

from ..config import get_settings
from ..db import AuditEvent, Job, JobEvent, SessionLocal
from ..llm.gateway import LLMResult


class Emitter:
    def __init__(self, job_id: str, tenant_id: str = ""):
        self.job_id = job_id
        self.tenant_id = tenant_id

    def log(self, node: str, message: str, level: str = "info") -> None:
        with SessionLocal() as db:
            db.add(JobEvent(job_id=self.job_id, node=node, level=level, message=message))
            db.commit()

    def status(self, node: str, status: str) -> None:
        with SessionLocal() as db:
            job = db.get(Job, self.job_id)
            if job:
                ns = dict(job.node_status or {})
                ns[node] = status
                job.node_status = ns
                if status == "running":
                    job.current_node = node
                db.commit()

    def usage(self, node: str, r: LLMResult) -> None:
        with SessionLocal() as db:
            job = db.get(Job, self.job_id)
            if not job:
                return
            u = dict(job.usage or {})
            u["calls"] = u.get("calls", 0) + 1
            u["tokens_in"] = u.get("tokens_in", 0) + r.tokens_in
            u["tokens_out"] = u.get("tokens_out", 0) + r.tokens_out
            u["cost_usd"] = round(u.get("cost_usd", 0.0) + r.cost_usd, 8)
            u["estimated"] = u.get("estimated", True) and r.estimated
            model = get_settings().llm_model
            u["model"] = model
            by = dict(u.get("by_node", {}))
            prev = by.get(node)
            calls = (prev.get("calls", 0) if isinstance(prev, dict) else 0) + 1
            tokens = (prev.get("tokens", 0) if isinstance(prev, dict) else (prev or 0)) + r.tokens_in + r.tokens_out
            by[node] = {"calls": calls, "tokens": tokens, "model": model}
            u["by_node"] = by
            job.usage = u
            db.commit()
        for n in r.notes:
            self.log(node, n, "warn")
        if r.error:
            self.log(node, f"Model call failed ({r.error}); deterministic fallback used, record flagged for review", "error")

    def audit(self, actor: str, action: str) -> None:
        with SessionLocal() as db:
            db.add(AuditEvent(tenant_id=self.tenant_id, job_id=self.job_id, actor=actor, action=action))
            db.commit()
