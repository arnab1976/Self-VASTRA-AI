# VASTRA AI

**Visual Attribute & Specification Tagging for Retail Assets.** VASTRA AI turns fashion product photos into evidence-backed catalogue records. It checks image quality, extracts visible attributes with a low-cost vision LLM, reconciles them against labels and supplier feeds, drafts channel-ready copy, blocks unsupported claims, and pauses for a human reviewer before anything is exported.

![Home page](docs/screenshots/home.png)

| Agents running | Review with evidence | Export with idempotency |
|---|---|---|
| ![](docs/screenshots/agents.png) | ![](docs/screenshots/review.png) | ![](docs/screenshots/export.png) |

---

## Quick start

### Option A — local (no Docker)

Requirements: Python 3.11+, Node 20+.

```bash
# 1. Backend
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env                                    # demo mode works with no key
uvicorn app.main:app --reload --port 8000               # API docs: http://localhost:8000/docs

# 2. Frontend (new terminal)
cd frontend
cp .env.example .env.local
npm install
npm run dev                                             # http://localhost:3000
```

Open http://localhost:3000, click **Start the journey**, save the config, then **Load kurta sample bundle** and **Run the agents**.

### Option B — Docker (PostgreSQL included)

```bash
cp backend/.env.example backend/.env    # optional: add your LLM key here
docker compose up --build
```

Web: http://localhost:3000 · API: http://localhost:8000/docs

### Tests

```bash
cd backend && pytest -q
```

`tests/test_api_e2e.py` runs the full journey through the API: upload, duplicate detection, the agent graph, conflict routing, hallucination repair, review, approval and idempotent export.

---

## Using a low-cost LLM

The model gateway (`backend/app/llm/gateway.py`) has one interface and four providers. Set them in `backend/.env`:

| Provider | `VASTRA_LLM_PROVIDER` | Example `VASTRA_LLM_MODEL` | Notes |
|---|---|---|---|
| Demo (default) | `demo` | — | Offline, no key. Image quality, colour, validation and routing still run for real. |
| Google Gemini | `gemini` | `gemini-2.5-flash-lite` | Listed at about $0.10 / $0.40 per 1M input / output tokens (May 2026). |
| OpenRouter | `openrouter` | `meta-llama/llama-3.2-11b-vision-instruct` | Same family as the blueprint's 90B model, much smaller. Check that the model is still offered. |
| Self-hosted | `openai_compatible` | `llama3.2-vision` | Ollama or vLLM. Base URL defaults to `http://localhost:11434/v1`. No token fee; you pay for the GPU. |

Example for Gemini:

```env
VASTRA_LLM_PROVIDER=gemini
VASTRA_LLM_MODEL=gemini-2.5-flash-lite
VASTRA_LLM_API_KEY=your-key
VASTRA_LLM_PRICE_IN_PER_M=0.10
VASTRA_LLM_PRICE_OUT_PER_M=0.40
```

Restart the API after changing `.env`. Check connectivity at `GET /v1/config/llm/ping`.

Why it stays cheap:
- Only 3 of 8 graph nodes call a model. Intake, quality, validation and export are code.
- Images are downscaled to 768 px before sending, which keeps each view near one image tile (about 258 tokens).
- One image per call with a strict JSON schema; at most 2 repair attempts, then a deterministic fallback.
- The writer receives compact JSON facts, never the images.
- Every call records tokens and cost; the journey shows a live cost meter.

Prices are third-party listings at the time of writing. Confirm with your provider before budgeting.

---

## How it works

```mermaid
flowchart LR
  U[Browser · Next.js] -->|multipart upload| A[FastAPI]
  A -->|quarantine → signature, size, pixels → EXIF-free derivative| S[(Storage)]
  A -->|202 + job_id| U
  A -->|submit| W[Worker thread]
  W --> G{{LangGraph}}
  G --> I[intake] --> Q[quality] --> V[visual agent · LLM] --> E[evidence agent · LLM] --> WR[writer agent · LLM] --> VA[validation]
  VA -->|interrupt_before| R[human review] --> F[finalize]
  V & E & WR -->|one image per call| M[Model gateway]
  F --> P[(Product · approved)]
  P -->|Idempotency-Key| X[Export outbox → channel sandbox]
```

Routing rules:
- Failed intake (no product image) → job ends as `rejected`.
- A product photo that fails the channel's image policy → `needs_images`, unless the request sets `allow_quality_override`.
- Views that disagree, or an image that disagrees with the supplier → **conflict**, resolved by the reviewer.
- Composition, material and care come only from the label or supplier record, never from appearance. A label/supplier disagreement on a material field is a conflict.
- The writer only sees confirmed facts. Validation removes prohibited claims and unsupported material words, repairing at most twice.
- Only an approved product with its current `approval_id` can be exported; a repeated export with the same idempotency key returns the original receipt.

More detail: [docs/architecture.md](docs/architecture.md).

---

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/v1/config` | Category schemas, channels, default claims, active model |
| POST | `/v1/tenants` · PUT `/v1/tenants/{id}` | Create / version tenant configuration |
| POST | `/v1/assets/uploads` | Multipart upload (`tenant_id`, `role`, `file`); returns `duplicate: true` on a checksum match |
| PATCH | `/v1/assets/{id}` | Change an image's view role |
| POST | `/v1/catalogue/jobs` | Start the agent graph → `202 {job_id}` |
| GET | `/v1/jobs/{id}?after=<event_id>` | Status, node status, usage, new events, results |
| PATCH | `/v1/products/{id}/review` | Reviewer values + `expected_version` → resumes the graph |
| GET | `/v1/products/{id}` | Approved record + export receipts |
| POST | `/v1/products/{id}/exports` | Requires `approval_id`; honours `Idempotency-Key` header |
| GET | `/v1/products/{id}/export?format=json\|csv` | Download the approved record |
| GET | `/v1/jobs/{id}/audit` | Audit trail |

Interactive docs at `/docs` (Swagger) when the API is running.

---

## Repository layout

```
backend/
  app/
    main.py                FastAPI app, CORS, lifespan
    config.py              VASTRA_* settings (pydantic-settings)
    db.py                  SQLAlchemy models: tenants, assets, jobs, events, products, audit, export receipts
    schemas.py             API contracts
    api/routes.py          REST endpoints
    agents/graph.py        LangGraph nodes, routing, review interrupt
    agents/state.py        Persisted graph state
    domain/categories.py   Category schemas, channel policies, claim rules
    domain/quality.py      Pixel metrics, blur, coverage, k-means colour (NumPy)
    domain/reconcile.py    Cross-view merge, evidence precedence, reviewer application
    domain/validation.py   Template writer, validation, bounded repair
    domain/samples.py      Demo-mode ground truth for bundled sample images
    llm/gateway.py         Gemini / OpenRouter / OpenAI-compatible adapters, JSON repair, cost accounting
    llm/prompts.py         Versioned prompts
    services/storage.py    Quarantine, signature sniffing, EXIF stripping
    services/jobs.py       Worker pool, resume, record building
    services/events.py     Node status, logs, usage and audit writes
  tests/                   Domain tests + full API journey
frontend/
  app/page.tsx             Animated home: hero picture, objective, purpose, journey preview, agents, stack
  app/journey/page.tsx     7-step interactive journey wired to the API
  components/              HeroArt, JourneyPreview, AgentGraph, shared UI
  lib/api.ts               Typed API client
  public/samples/          Sample bundles (kurta, shirt, sneakers, handbag; fictional brands)
docker-compose.yml         PostgreSQL + API + web
```

---

## Demo mode, honestly

With `VASTRA_LLM_PROVIDER=demo`:
- Image quality, colour clustering, reconciliation, validation, repair, review and export all run for real.
- For the **bundled sample images only**, the visual and label agents replay a scripted response keyed by each file's SHA-256 (`backend/app/domain/sample_truth.json`).
- For **your own photos**, demo mode reports colour (and "solid" when one colour dominates) and leaves other attributes unknown. Connect a live model to extract the rest.

---

## Taking it to production

- **Checkpointer:** the graph uses LangGraph's in-memory saver; the job state is also persisted, so a restart can still resume from the database. For multi-instance deployments, switch to `langgraph-checkpoint-postgres` in `agents/graph.py`.
- **Queue:** replace the thread pool in `services/jobs.py` with Celery/Redis or Cloud Tasks; the graph code is unchanged.
- **Auth:** add OIDC (e.g. Auth0, Cognito, Google Identity) and derive `tenant_id` from the token, not the request body. Add PostgreSQL row-level security on `tenant_id`.
- **Uploads:** wire `services/storage.malware_scan` to ClamAV or a cloud scanner; move storage to GCS/S3 with separate quarantine and approved buckets.
- **Evaluation:** before relying on auto-acceptance, label 300+ products and measure per-field precision/recall. The blur and coverage thresholds in `domain/quality.py` are starting values.
- **Licences:** review the model licence (e.g. Llama Community Licence) and your provider's data-use terms before commercial use.

Sample brands (Indigo Loom, Coastline & Co., Stride Works, Meridian Bags) are fictional.
