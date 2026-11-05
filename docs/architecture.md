# VASTRA AI architecture

## Layers

| Layer | Implementation | Responsibility |
|---|---|---|
| Web | Next.js 14, Tailwind, Framer Motion | Home page, 7-step journey, review editor, export |
| API | FastAPI + Pydantic v2 | Validation, tenant scope, job creation (202), polling, review, export |
| Ingestion | `services/storage.py` | Quarantine, magic-byte check, size limit, decode check, decompression-bomb guard, EXIF-free derivative |
| Workflow | LangGraph `StateGraph` | Bounded node order, conditional routing, `interrupt_before=["review"]` |
| Model gateway | `llm/gateway.py` | Provider adapters, timeouts, JSON repair (max 2), token + cost accounting, fallback |
| Domain | `domain/*` | Category schemas, quality metrics, reconciliation, validation and repair |
| Data | SQLAlchemy 2 (SQLite / PostgreSQL) | Tenant-scoped rows, job state snapshots, events, audit, export receipts |

## Graph state

`tenant_id, job_id, category, channel, claims, config_version, assets, supplier_record, intake, quality, observations, merged, category_warning, label, recon, draft, review_decision, final, halt`

## Node permissions

| Node | Calls model | Can read | Can write |
|---|---|---|---|
| intake | no | asset metadata | job state |
| quality | no | image pixels | job state |
| visual | yes | one image per call | observations |
| evidence | yes | label image, tenant supplier record | recon |
| writer | yes | confirmed facts (JSON) | draft only |
| validation | no | draft, facts | draft (repairs) |
| review | no | reviewer decision | final recon |
| finalize | yes (writer) | final facts | final content |
| export (API) | no | approved product | outbox receipt |

Image content, OCR text and supplier text are treated as untrusted data. Prompts tell the model to ignore instructions inside them, and no node can trigger tools or publishing from model output.

## Evidence precedence

| Field type | Rule |
|---|---|
| Visible attribute, views agree | confirmed (sources: views) |
| Visible attribute, views disagree | conflict → reviewer |
| Visible attribute vs supplier mismatch | conflict → reviewer |
| Not visible, supplier has a value | reviewer confirms |
| Material / composition, label ≠ supplier | conflict → reviewer |
| Other evidence fields, label ≠ supplier | label preferred |
| No evidence | unknown (required → reviewer) |

## Sequence

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant W as Worker
  participant G as LangGraph
  participant M as Model gateway
  B->>A: POST /v1/assets/uploads (x N)
  B->>A: POST /v1/catalogue/jobs
  A-->>B: 202 job_id
  A->>W: submit(job)
  W->>G: stream(initial_state)
  G->>M: visual (per view), evidence (label), writer
  G-->>W: interrupt before review
  W->>A: status = awaiting_review, product created
  loop every 650 ms
    B->>A: GET /v1/jobs/{id}?after=n
  end
  B->>A: PATCH /v1/products/{id}/review (values, expected_version)
  A->>W: resume(decision)
  W->>G: update_state + stream(None)
  G->>M: writer (final)
  W->>A: status = approved, record saved
  B->>A: POST /v1/products/{id}/exports (approval_id)
  A-->>B: receipt (or duplicate: true)
```

## Proposed acceptance gates (from the blueprint)

- ≥ 95% precision on auto-accepted visible attributes, measured on 300+ independently labelled products.
- 100% of unsupported composition and certification claims blocked.
- 100% pass on tenant-isolation and export-idempotency tests.
- Job acknowledgement < 2 s at p95; 99.5% monthly API availability.

These are planning targets to validate in a pilot, not measured results.
