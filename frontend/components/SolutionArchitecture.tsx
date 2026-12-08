"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck,
  Cpu,
  Database,
  Workflow,
  Sparkles,
  ScanSearch,
  Layers,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  Lock,
  RefreshCw,
  FileText,
  UserCheck,
  Terminal,
  Server,
  Key,
  Eye,
  Activity,
  Check,
  ChevronRight,
  XCircle,
  Share2,
  Boxes,
  Scale,
  GitBranch,
  ExternalLink,
  Sliders,
  UploadCloud,
  FileCheck,
  Palette,
  FileSpreadsheet
} from "lucide-react";
import Link from "next/link";
import VisionEncoderLab from "@/components/VisionEncoderLab";

type TabId = "overview" | "encoder" | "agents" | "guardrails" | "lifecycle" | "stack" | "sequence";

export default function SolutionArchitecture() {
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [selectedAgent, setSelectedAgent] = useState<string>("visual");
  const [selectedGuardrail, setSelectedGuardrail] = useState<string>("claims");

  const TABS = [
    { id: "overview", label: "Purpose & Objectives", icon: Scale },
    { id: "encoder", label: "Vision encoder", icon: Eye },
    { id: "agents", label: "Agent Roles (In Detail)", icon: Workflow },
    { id: "guardrails", label: "Guardrails & Safety", icon: ShieldCheck },
    { id: "lifecycle", label: "Step-by-Step Execution", icon: Activity },
    { id: "stack", label: "Tools & Tech Stack", icon: Cpu },
    { id: "sequence", label: "Architecture Flow", icon: GitBranch },
  ] as const;

  const AGENTS_DETAIL = [
    {
      id: "intake",
      name: "Intake Node",
      role: "Asset Ingestion Validator & Gateway Guard",
      type: "Deterministic Rule Engine",
      color: "border-line text-ink",
      chip: "Rule-based",
      chipColor: "bg-surface2 text-ink2",
      description:
        "Acts as the front gate of the processing pipeline. Validates uploaded files, classifies views against required category policies, and eliminates duplicates before costly downstream stages.",
      responsibilities: [
        "Calculates cryptographic SHA-256 file checksums to detect duplicate assets instantly.",
        "Inspects file magic bytes (signatures) to ensure genuine JPEG/PNG files and prevent extension-spoofing.",
        "Guards against decompression bombs (PIL MAX_IMAGE_PIXELS) and isolates images in a quarantine directory.",
        "Evaluates view angles (front, back, detail, label) against mandatory category taxonomy rules."
      ],
      routingLogic:
        "If no product view is detected in the bundle -> hard halt with 'rejected' status. If optional views are absent -> pipeline accepts with flagged gaps for human review.",
      permissions: "Quarantine filesystem access only. Read asset metadata; write initial job state. No LLM access.",
      toolsTech: "Python hashlib (SHA-256), Pillow magic-byte inspection, OS quarantine storage."
    },
    {
      id: "quality",
      name: "Image Quality Node",
      role: "Pre-Flight Computer Vision Auditor",
      type: "Deterministic Computer Vision",
      color: "border-line text-ink",
      chip: "Rule-based CV",
      chipColor: "bg-surface2 text-ink2",
      description:
        "Analyzes pixel arrays using local mathematical algorithms without invoking an LLM. Assesses visual fidelity, sharpness, and color distributions against marketplace channel specifications.",
      responsibilities: [
        "Computes Laplacian variance to measure sharpness and flag camera blur or soft-focus images.",
        "Measures bounding-box object coverage to verify garment/product fills required frame proportions (e.g., >65%).",
        "Checks background uniformity and luminosity to ensure compliant studio white/neutral backgrounds.",
        "Performs k-means color clustering in CIELAB perceptual color space to calculate exact dominant palette shares."
      ],
      routingLogic:
        "If an image fails minimum resolution or sharpness -> halts with 'needs_images' state, preventing wasted AI tokens unless tenant provides 'allow_quality_override'.",
      permissions: "Read-only image pixel data. Writes quality metrics dictionary to job state. No external network.",
      toolsTech: "NumPy arrays, PIL image filters, CIELAB Delta-E color distance formulas."
    },
    {
      id: "visual",
      name: "Visual Attribute Agent",
      role: "Multi-Angle Visual Feature Extractor",
      type: "Multimodal Vision LLM",
      color: "border-accent text-accent",
      chip: "Vision LLM",
      chipColor: "bg-accentSoft text-accent",
      description:
        "Extracts structured visual characteristics from product angles. Uses single-image downscaled requests with strict JSON schemas to extract silhouette, cuts, patterns, and fastenings with evidence citations.",
      responsibilities: [
        "Processes downscaled images (max 768px, ~258 tokens per view) to minimize latency and inference expenditure.",
        "Extracts category-specific visual attributes (neckline, sleeve type, pattern, closure, fit, hardware finish).",
        "Provides an exact visual evidence string for every detected attribute (e.g., 'mandarin collar visible in front view').",
        "Executes cross-view consensus reconciliation: compares multiple angles (front, back, detail) and flags disagreements."
      ],
      routingLogic:
        "If visual angles contradict each other on an attribute (e.g. front looks black, detail looks dark navy) -> marks attribute as a 'conflict' for human reviewer arbitration.",
      permissions: "Read-only access to downscaled derivatives. Output restricted to observations schema. No database or publishing write access.",
      toolsTech: "Gemini 2.5 Flash-Lite / Llama 3.2 Vision, ModelGateway, Pydantic JSON schema parser."
    },
    {
      id: "evidence",
      name: "Evidence Agent",
      role: "Multimodal Label Auditor & Supplier Reconciler",
      type: "Multimodal Vision LLM + Deterministic Logic",
      color: "border-accent text-accent",
      chip: "Vision LLM + Logic",
      chipColor: "bg-accentSoft text-accent",
      description:
        "Performs high-resolution optical character extraction on physical care/wash tags and reconciles them against tenant supplier feeds using a strict evidentiary precedence matrix.",
      responsibilities: [
        "Executes targeted OCR on clothing labels to extract exact fiber ratios (e.g. '100% Cotton'), origin, and wash symbols.",
        "Queries tenant-scoped supplier product catalogs through secure adapters.",
        "Applies the Evidentiary Precedence Matrix: Fabric/material can NEVER be declared by visual appearance.",
        "Prioritizes physical label evidence over supplier feeds for care and composition, flagging discrepancies."
      ],
      routingLogic:
        "If the care label states '100% Cotton' but the supplier feed claims 'Silk Blend' -> raises a critical conflict flag.",
      permissions: "Tenant-scoped database read access for supplier feeds. Read access to high-res label asset. Writes to reconciled fact sheet ('recon').",
      toolsTech: "ModelGateway high-res vision OCR, Reconcile rule engine, Supplier adapter interface."
    },
    {
      id: "writer",
      name: "Catalogue Writer Agent",
      role: "Channel-Optimized Copywriter",
      type: "Text LLM",
      color: "border-accent text-accent",
      chip: "Text LLM",
      chipColor: "bg-accentSoft text-accent",
      description:
        "Transforms confirmed facts into compelling, channel-compliant marketing listings including title, bullet points, narrative product description, and search tags.",
      responsibilities: [
        "Operates under an architectural air-gap: receives ONLY confirmed JSON facts, NEVER raw images.",
        "Prevents visual hallucinations by strictly constraining the creative vocabulary to proven attributes.",
        "Adapts output format to marketplace specifications (e.g., Amazon 5-bullet format, character length boundaries).",
        "Integrates mandatory brand tone and styling requirements while omitting unverified claims."
      ],
      routingLogic:
        "Outputs candidate draft with provenance metadata. If facts are missing, defaults to structured templates.",
      permissions: "No database write access. No publishing authority. Produces draft dictionary in memory.",
      toolsTech: "Gemini / Llama text inference, Jinja-style prompt templates, Channel formatting rules."
    },
    {
      id: "validation",
      name: "Validation Node",
      role: "Guardrail Enforcer & Self-Healing Repair Agent",
      type: "Deterministic Rule Engine",
      color: "border-line text-ink",
      chip: "Rule-based Guardrail",
      chipColor: "bg-surface2 text-ink2",
      description:
        "Audits every word in the drafted listing against character limits, controlled taxonomies, and prohibited greenwashing/marketing claim registries. Performs automatic self-healing repairs.",
      responsibilities: [
        "Verifies compliance with channel title length limits and exact required bullet count.",
        "Scans for prohibited claims using regex (e.g., 'sustainable', 'eco-friendly', 'luxurious', 'artisan').",
        "Cross-checks every material word in the text against evidenced fiber fields (blocks unproven 'silk', 'linen').",
        "Runs bounded self-repair (up to 2 iterations): scrubs unauthorized words and replaces them with verified filler."
      ],
      routingLogic:
        "If repairs succeed -> marks validation clean. If prohibited errors persist after 2 repair loops -> escalates draft to human reviewer with highlighted warnings.",
      permissions: "Read-only access to draft and facts. Outputs repaired draft and validation report.",
      toolsTech: "Compiled regex word-boundary matchers, Category schema validators, Channel constraints."
    },
    {
      id: "review",
      name: "Human Review Node",
      role: "Human-in-the-Loop Decision & Approval Authority",
      type: "Human-in-the-Loop",
      color: "border-saffron text-saffron",
      chip: "Human Review",
      chipColor: "bg-saffronSoft text-saffron",
      description:
        "Provides an interactive review interface where human merchandising specialists audit evidence, resolve flagged conflicts, and sign off on catalogue listings before publication.",
      responsibilities: [
        "Workflow automatically pauses via LangGraph 'interrupt_before' primitive; state is persisted in SQL.",
        "Displays side-by-side evidence: crop views, OCR text snippets, supplier feed values, and agent confidence.",
        "Allows reviewer to override any field, pick conflict resolutions, or confirm missing attributes.",
        "Issues a cryptographically tracked approval_id and generates an immutable audit log entry."
      ],
      routingLogic:
        "Resumes graph execution only when a valid reviewer decision payload and expected state version are supplied.",
      permissions: "Reviewer authorization role. Generates approval_id. Required gate to reach Finalize node.",
      toolsTech: "LangGraph state checkpointing (InMemory/PostgreSQL), Reviewer REST endpoint, Audit logging."
    },
    {
      id: "finalize",
      name: "Finalize & Export Node",
      role: "Publishing Outbox & Idempotent Export Engine",
      type: "Deterministic Rule Engine",
      color: "border-line text-ink",
      chip: "Publishing Engine",
      chipColor: "bg-surface2 text-ink2",
      description:
        "The sole authoritative publishing path. Re-generates final copy from human-confirmed facts, conducts final validation checks, and records exports with idempotency protection.",
      responsibilities: [
        "Regenerates final copy strictly using reviewer-approved facts, ensuring human edits are reflected.",
        "Applies final validation pass to guarantee zero regressions or unauthorized claims in the final text.",
        "Enforces Idempotency-Key HTTP headers: duplicate export requests return original receipts without re-exporting.",
        "Creates signed JSON/CSV export artifacts ready for downstream PIM/marketplace ingestion."
      ],
      routingLogic:
        "Transitions job status to 'approved' or 'exported'. Rejects any export attempt lacking a valid approval_id.",
      permissions: "Sole node authorized to write to the product outbox table and emit approved catalogue records.",
      toolsTech: "SQLAlchemy Outbox pattern, Idempotency-Key hash checking, CSV/JSON serialization."
    }
  ];

  const GUARDRAILS_DETAIL = [
    {
      id: "claims",
      title: "Anti-Greenwashing & Unsupported Claims Blocker",
      badge: "Zero Tolerance",
      desc: "Prevents legal and regulatory liabilities by ensuring promotional or environmental claims cannot be published without verifiable documentary proof.",
      mechanisms: [
        "Hardcoded & Configurable Prohibited Words: Blocks 'sustainable', 'eco-friendly', 'green', 'ethical', 'artisan', 'pure', 'luxurious'.",
        "Material Verification Gate: Every textile mention in title or description must match physical label OCR or supplier confirmation.",
        "Bounded 2-Step Self-Healing: The validation engine automatically removes unauthorized buzzwords and adjusts grammar up to 2 times.",
        "Unresolved Escalation: If a claim cannot be safely repaired, the SKU is held back with highlighted warnings for human sign-off."
      ],
      codeSnippet: `def validate(category, channel, draft, facts, claims):\n    # Scans title, bullets, description against prohibited claims\n    hits = [w for w in claims if _word_re(w).search(text)]\n    # Cross-references material terms against verified facts\n    mats = [m for m in MATERIAL_WORDS if _word_re(m).search(text) and not _word_re(m).search(evidenced)]\n    return {"ok": not (hits or mats), "hits": hits + mats}`
    },
    {
      id: "precedence",
      title: "Evidentiary Precedence Hierarchy",
      badge: "Core Determinism",
      desc: "Guarantees that subjective visual appearance never overrides scientific or physical documentation.",
      mechanisms: [
        "Visual Inability Rule: Visual models are barred from determining chemical fiber content (e.g. distinguishing rayon from silk).",
        "Label Dominance: Physical care label OCR supersedes supplier PIM descriptions in cases of discrepancy.",
        "Contradiction Traps: Multi-view disagreements (e.g., collar type differing between front and side angles) trigger automatic conflict states.",
        "Human Confirmation: Unverified required attributes cannot be published until confirmed by an audited reviewer."
      ],
      codeSnippet: `# Evidence Precedence Table:\n# 1. Visible attribute (views agree)   -> Confirmed\n# 2. Visible attribute (views disagree)-> Conflict -> Reviewer\n# 3. Material/composition (label != sup)-> Conflict -> Reviewer\n# 4. Care/origin (label != sup)        -> Label preferred\n# 5. No physical evidence              -> Unknown -> Reviewer`
    },
    {
      id: "airgap",
      title: "Architectural Writer Air-Gap",
      badge: "Anti-Hallucination",
      desc: "Completely eliminates the primary cause of LLM cataloging hallucinations by isolating creative generation from raw image interpretation.",
      mechanisms: [
        "Image Blindness: The Catalogue Writer Agent is strictly fed compact, validated JSON facts. It never sees the raw image files.",
        "Eliminates Visual Over-Interpretation: Because the text model cannot see the pixels, it cannot hallucinate unobserved pockets, buttons, or embellishments.",
        "Token Efficiency: Transmitting structured JSON facts requires <150 tokens compared to multi-thousand token multi-image payloads.",
        "Fallback Redundancy: If the LLM writer fails or times out, a deterministic template writer seamlessly produces 100% accurate copy."
      ],
      codeSnippet: `def writer(state, em, gw):\n    # Writer receives ONLY confirmed facts from reconciliation sheet\n    facts = confirmed_facts(state["recon"])\n    # Raw image files are physically excluded from the prompt payload\n    draft = gw.json_call(writer_prompt(facts), images=None)`
    },
    {
      id: "ingestion",
      title: "Quarantine & Asset Sanitization Guardrail",
      badge: "Infrastructure Security",
      desc: "Shields internal services from malicious payloads, decompression bombs, and privacy leaks.",
      mechanisms: [
        "File Magic-Byte Sniffing: Validates true MIME signatures (e.g., \\xFF\\xD8\\xFF for JPEG) instead of trusting file extensions.",
        "Decompression Bomb Safeguards: Imposes PIL MAX_IMAGE_PIXELS limits to thwart memory exhaustion and DoS attacks.",
        "Automated EXIF Metadata Stripping: Strips all GPS coordinates, camera serials, and creator timestamps before derivatives are saved.",
        "SHA-256 Checksum Deduplication: Identical images are caught upon upload, preventing redundant storage and agent compute costs."
      ],
      codeSnippet: `def sanitize_upload(file_bytes):\n    # 1. Verify magic bytes\n    assert is_valid_image_header(file_bytes)\n    # 2. Strip EXIF by re-saving clean derivative\n    with Image.open(BytesIO(file_bytes)) as im:\n        im.verify()\n        clean = Image.new(im.mode, im.size)\n        clean.putdata(list(im.getdata()))\n        clean.save(sanitized_path, format="JPEG")`
    },
    {
      id: "human",
      title: "Stateful Human-in-the-Loop Interrupt",
      badge: "Governance Gate",
      desc: "Architecturally guarantees that no SKU can be exported or pushed to live channels without human sign-off.",
      mechanisms: [
        "Stateful Checkpoint Pause: LangGraph interrupts the execution graph immediately prior to the 'review' node.",
        "Resilient Persistence: Checkpoints are serialized to database storage; pauses survive server reboots and worker restarts.",
        "Audit Trail: Every override or acceptance records the reviewer identity, timestamp, original value, and rationale.",
        "Approval ID Token: The Finalize and Export endpoints enforce possession of an active, matching approval_id."
      ],
      codeSnippet: `graph = StateGraph(CatalogueState)\n# Build bounded DAG\ngraph.compile(\n    checkpointer=PostgresSaver(db),\n    interrupt_before=["review"]  # Execution halts here automatically\n)`
    },
    {
      id: "idempotency",
      title: "Outbox Pattern & Export Idempotency",
      badge: "Reliability Gate",
      desc: "Guarantees reliable delivery to downstream ERPs and marketplaces without duplicate creations or racing updates.",
      mechanisms: [
        "Idempotency-Key Header: Every export call requires an Idempotency-Key; repeated submissions return the cached receipt.",
        "Transaction-Bound Outbox: Product status and export receipts are written within an atomic database transaction.",
        "Version Optimistic Locking: Review submissions check expected_version to prevent concurrent overwrite collisions.",
        "Tenant Data Isolation: Every table and query is bound to tenant_id, preventing cross-tenant data leaks."
      ],
      codeSnippet: `POST /v1/products/{id}/exports\nHeader: Idempotency-Key: c9a4f8... \n# Returns 200 { receipt_id: "...", duplicate: false }\n# Second attempt with same key returns:\n# Returns 200 { receipt_id: "...", duplicate: true }`
    }
  ];

  const STEPS_EXECUTION = [
    {
      step: 1,
      title: "Tenant Configuration & Policy Definition",
      agent: "Tenant API Gateway",
      type: "Rule",
      time: "< 10 ms",
      input: "Tenant ID, category schema, channel rules, prohibited claims list",
      action: "Loads brand-specific controlled vocabularies, mandatory camera views, and marketplace constraints (e.g., title max length, bullet point counts).",
      output: "Active validated configuration context attached to the job state."
    },
    {
      step: 2,
      title: "Asset Quarantine & Deduplication",
      agent: "Intake Node",
      type: "Rule",
      time: "40 - 80 ms",
      input: "Multi-angle product photos (Front, Back, Detail, Label)",
      action: "Sniffs magic bytes, validates decode integrity, computes SHA-256 checksums, strips EXIF metadata, and saves clean derivatives in quarantine storage.",
      output: "Deduplicated, sanitized asset records assigned view roles."
    },
    {
      step: 3,
      title: "Computer Vision Quality Assessment",
      agent: "Image Quality Node",
      type: "CV Rule",
      time: "80 - 150 ms",
      input: "Sanitized image pixel arrays",
      action: "Calculates Laplacian blur variance, object bounding coverage %, background luminance uniformity, and CIELAB k-means color clusters.",
      output: "Quality report card per asset; halts if quality is below channel threshold."
    },
    {
      step: 4,
      title: "Visual Attribute Extraction & View Merging",
      agent: "Visual Attribute Agent",
      type: "Vision LLM",
      time: "800 - 1400 ms",
      input: "Downscaled (768px) views, category schema",
      action: "Queries low-cost vision model per view with strict JSON schema. Cross-references multi-angle observations, identifies consensus, and flags conflicts.",
      output: "Merged visual attribute matrix with per-attribute image evidence citations."
    },
    {
      step: 5,
      title: "Label OCR & Multimodal Reconciliation",
      agent: "Evidence Agent",
      type: "Vision LLM + Rule",
      time: "600 - 1100 ms",
      input: "High-resolution label crop, supplier catalogue record",
      action: "Performs OCR on garment care tag to extract fiber composition and care symbols. Applies precedence rules against supplier feed.",
      output: "Reconciliation sheet ('recon') with confirmed facts and flagged conflicts."
    },
    {
      step: 6,
      title: "Copywriting & Guardrail Self-Repair",
      agent: "Writer Agent + Validation Node",
      type: "Text LLM + Rule",
      time: "700 - 1300 ms",
      input: "Confirmed JSON facts (no raw images), channel template",
      action: "Generates title, bullets, description, and tags. Validation node scans for prohibited marketing claims and unevidenced fibers, running up to 2 self-repair cycles.",
      output: "Channel-compliant draft listing and validation audit report."
    },
    {
      step: 7,
      title: "Human-in-the-Loop Review & Idempotent Export",
      agent: "Human Review Node + Finalize",
      type: "Human + Outbox",
      time: "Interactive (Reviewer)",
      input: "Reviewer conflict resolutions, expected_version, approval_id",
      action: "Graph pauses before review; resumes upon reviewer approval. Final copy is regenerated from approved facts and published via idempotent outbox.",
      output: "Approved catalogue record and cryptographically verified export receipt (JSON/CSV)."
    }
  ];

  const TECH_STACK = [
    {
      category: "Frontend Application",
      tech: "Next.js 14 & React 18",
      role: "User Interface & Experience",
      contribution: "App Router architecture providing high-performance server rendering, instant client-side transitions, interactive 7-step journey stepper, and real-time state polling."
    },
    {
      category: "Styling & Motion",
      tech: "Tailwind CSS & Framer Motion",
      role: "Design System & Visualizations",
      contribution: "Bespoke indigo/saffron atelier styling, accessible semantic dark/light themes, and fluid layout animations for DAG agent states and review diff cards."
    },
    {
      category: "API & Orchestration Backend",
      tech: "FastAPI & Python 3.12",
      role: "High-Throughput Asynchronous Server",
      contribution: "Sub-millisecond route dispatch, automatic OpenAPI/Swagger interactive docs, Pydantic v2 data contract validation, and asynchronous background worker threads."
    },
    {
      category: "Agent Workflow Engine",
      tech: "LangGraph (StateGraph)",
      role: "Bounded Agent Pipeline Orchestrator",
      contribution: "Deterministic DAG pipeline execution, state checkpointing (InMemory/PostgresSaver), conditional error routing, and human-in-the-loop interrupt_before primitives."
    },
    {
      category: "Multimodal Intelligence",
      tech: "Gemini 2.5 Flash-Lite / Llama 3.2 Vision",
      role: "Low-Cost Vision & Text Inference",
      contribution: "Ultra-low-cost multimodal intelligence (~$0.0009 per SKU). Extracts visual attributes, executes label OCR, and authors compliant copy via strict JSON mode."
    },
    {
      category: "Local Computer Vision",
      tech: "Pillow (PIL) & NumPy",
      role: "Deterministic Image Processing",
      contribution: "Calculates Laplacian blur variance, aspect ratios, object bounding box coverage, background brightness, and CIELAB k-means color clustering without external API costs."
    },
    {
      category: "Database & Persistence",
      tech: "SQLAlchemy 2.0 & PostgreSQL 16",
      role: "Relational Persistence & Audit Store",
      contribution: "ACID transactions for job states, row-level tenant isolation, complete event audit logs, export receipts outbox, and durable graph checkpoint snapshots."
    },
    {
      category: "Infrastructure & Deployment",
      tech: "Docker & Docker Compose",
      role: "Hermetic Container Orchestration",
      contribution: "Multi-container composition (db, api, web) with automated PostgreSQL health checks, internal networking, volume persistence, and cloud-ready Dockerfiles."
    }
  ];

  return (
    <div className="w-full">
      {/* HEADER BANNER */}
      <div className="relative overflow-hidden border-b border-line bg-surface py-12">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(700px_350px_at_80%_-20%,var(--accent-soft),transparent_70%)]" />
        <div className="wrap relative">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="eyebrow flex items-center gap-2">
                <Workflow size={14} className="text-accent" />
                <span>Enterprise Solution Architecture</span>
              </div>
              <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">
                VASTRA AI Solution Architecture
              </h1>
              <p className="mt-2 max-w-[70ch] text-base text-ink2">
                A bounded, evidence-first multi-agent system for automated fashion catalogue intelligence.
                Combines local computer vision, cost-frugal vision LLMs, deterministic safety guardrails,
                and an air-gapped human review gate.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/journey" className="btn btn-primary">
                Launch Live Journey <ArrowRight size={16} />
              </Link>
            </div>
          </div>

          {/* KEY METRICS BAR */}
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-line bg-bg p-3.5">
              <div className="text-xs text-ink3">Execution Paradigm</div>
              <div className="mt-1 font-display text-lg font-bold text-ink">Bounded DAG (LangGraph)</div>
              <div className="text-[11px] text-accent">Non-autonomous, deterministic routing</div>
            </div>
            <div className="rounded-xl border border-line bg-bg p-3.5">
              <div className="text-xs text-ink3">LLM Cost Per SKU</div>
              <div className="mt-1 font-display text-lg font-bold text-good">≈ $0.0009</div>
              <div className="text-[11px] text-ink2">Only 3 of 8 nodes call a model</div>
            </div>
            <div className="rounded-xl border border-line bg-bg p-3.5">
              <div className="text-xs text-ink3">Evidentiary Traceability</div>
              <div className="mt-1 font-display text-lg font-bold text-ink">100% Provenance</div>
              <div className="text-[11px] text-ink2">Zero claims without image/label citations</div>
            </div>
            <div className="rounded-xl border border-line bg-bg p-3.5">
              <div className="text-xs text-ink3">Human-in-the-Loop</div>
              <div className="mt-1 font-display text-lg font-bold text-saffron">Air-Gapped Approval</div>
              <div className="text-[11px] text-ink2">Stateful interrupt before publishing</div>
            </div>
          </div>

          {/* NAVIGATION SUB-TABS */}
          <div className="mt-8 flex flex-wrap gap-2 border-b border-line pb-0">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as TabId)}
                  className={`flex items-center gap-2 rounded-t-lg border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                    isActive
                      ? "border-accent bg-surface2 text-accent"
                      : "border-transparent text-ink2 hover:bg-surface2 hover:text-ink"
                  }`}
                >
                  <Icon size={16} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TAB CONTENT PANELS */}
      <div className="wrap py-12">
        <AnimatePresence mode="wait">
          {/* TAB 1: PURPOSE & OBJECTIVES */}
          {activeTab === "overview" && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-12"
            >
              {/* PURPOSE SECTION */}
              <div className="grid gap-8 lg:grid-cols-2">
                <div className="card space-y-4">
                  <div className="eyebrow flex items-center gap-2 text-accent">
                    <Scale size={16} />
                    <span>The Business Problem &amp; Core Purpose</span>
                  </div>
                  <h2 className="text-2xl font-bold">Why VASTRA AI Was Created</h2>
                  <p className="text-sm leading-relaxed text-ink2">
                    E-commerce fashion retailers, brands, and marketplace sellers process thousands of product photos
                    each season. Traditional cataloging is bottlenecked by manual tagger fatigue, inconsistent attribute
                    tagging across divergent sales channels, high return rates (up to 30%) caused by erroneous fit/fabric details,
                    and rising legal risks from greenwashing or unsupported marketing claims.
                  </p>
                  <div className="space-y-3 pt-2">
                    <div className="flex items-start gap-3 rounded-lg border border-line bg-bg p-3">
                      <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-good" />
                      <div>
                        <div className="text-sm font-bold">Evidence-First Tagging</div>
                        <div className="text-xs text-ink2">Every single attribute (silhouette, collar, weave, color) carries an exact visual evidence trace tied to an image crop or view angle.</div>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 rounded-lg border border-line bg-bg p-3">
                      <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-good" />
                      <div>
                        <div className="text-sm font-bold">Tri-Partite Output Decoupling</div>
                        <div className="text-xs text-ink2">Independently generates and stores (1) Image Quality Specification, (2) Product Attributes Sheet, and (3) Channel-ready Copy.</div>
                      </div>
                    </div>
                    <div className="flex items-start gap-3 rounded-lg border border-line bg-bg p-3">
                      <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-good" />
                      <div>
                        <div className="text-sm font-bold">Multi-Category, Multi-Tenant Architecture</div>
                        <div className="text-xs text-ink2">Configurable per retailer with custom taxonomy rules, channel constraints, and brand-specific claim prohibition policies.</div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* OBJECTIVES SECTION */}
                <div className="card space-y-4">
                  <div className="eyebrow flex items-center gap-2 text-good">
                    <CheckCircle2 size={16} />
                    <span>Key Strategic &amp; Technical Objectives</span>
                  </div>
                  <h2 className="text-2xl font-bold">Measurable System Objectives</h2>
                  <p className="text-sm leading-relaxed text-ink2">
                    The architecture enforces strict mathematical, regulatory, and cost objectives to ensure enterprise viability
                    and high auditability:
                  </p>
                  <div className="grid gap-3 pt-2 sm:grid-cols-2">
                    <div className="rounded-lg border border-line bg-bg p-3.5">
                      <div className="text-xs text-ink3">Precision Target</div>
                      <div className="mt-1 font-display text-xl font-bold text-accent">≥ 95% Precision</div>
                      <div className="mt-1 text-xs text-ink2">On auto-accepted visual attributes verified against ground-truth benchmarks.</div>
                    </div>
                    <div className="rounded-lg border border-line bg-bg p-3.5">
                      <div className="text-xs text-ink3">Hallucination Threshold</div>
                      <div className="mt-1 font-display text-xl font-bold text-good">0% Tolerance</div>
                      <div className="mt-1 text-xs text-ink2">100% of unverified material, sustainability, or certification claims blocked.</div>
                    </div>
                    <div className="rounded-lg border border-line bg-bg p-3.5">
                      <div className="text-xs text-ink3">Cost Efficiency</div>
                      <div className="mt-1 font-display text-xl font-bold text-saffron">&lt; $0.001 / SKU</div>
                      <div className="mt-1 text-xs text-ink2">Downscaled 768px images, deterministic CV rules, and single-pass prompts.</div>
                    </div>
                    <div className="rounded-lg border border-line bg-bg p-3.5">
                      <div className="text-xs text-ink3">Turnaround Time</div>
                      <div className="mt-1 font-display text-xl font-bold text-ink">&lt; 3 Seconds</div>
                      <div className="mt-1 text-xs text-ink2">Full 8-node pipeline execution before human review pause.</div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-accentSoft bg-accentSoft/30 p-3.5 text-xs text-ink2">
                    <strong className="text-accent">Architectural Philosophy:</strong> Never delegate to an AI model what can be proven
                    deterministically by code. Math handles blur, color, and file safety; LLMs only reason about semantics and synthesis.
                  </div>
                </div>
              </div>

              <div className="card flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="eyebrow flex items-center gap-2 text-accent">
                    <Eye size={14} />
                    <span>Vision encoder</span>
                  </div>
                  <h2 className="mt-1 text-xl font-bold">Watch a picture become text</h2>
                  <p className="mt-1 max-w-[62ch] text-sm text-ink2">
                    Step through the encoder. The photo splits into RGB pixels and each channel is rescaled. Neighbouring pixels are then cut into 2×2 patches: four pixels, twelve normalized numbers. A matrix with four rows multiplies those twelve numbers into a four-number token — mean red, mean green, mean blue, and brightness. Attention mixes the tokens, and a language model writes the colour as text.
                  </p>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => setActiveTab("encoder")}>
                  Open the vision encoder <ArrowRight size={16} />
                </button>
              </div>
            </motion.div>
          )}

          {activeTab === "encoder" && (
            <motion.div
              key="encoder"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
            >
              <VisionEncoderLab />
            </motion.div>
          )}

          {/* TAB 2: AGENT ROLES & DETAILED DESCRIPTIONS */}
          {activeTab === "agents" && (
            <motion.div
              key="agents"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              <div>
                <div className="eyebrow">Pipeline Nodes &amp; Agents</div>
                <h2 className="mt-1 text-2xl font-bold">Detailed Role Specifications</h2>
                <p className="mt-1 text-sm text-ink2">
                  VASTRA AI avoids unpredictable autonomous agent swarms in favor of a strictly bounded, ordered LangGraph StateGraph.
                  Select any node below to inspect its exact responsibilities, routing logic, permissions, and toolchain:
                </p>
              </div>

              {/* AGENT SELECTOR BUTTONS */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
                {AGENTS_DETAIL.map((agent, i) => (
                  <button
                    key={agent.id}
                    onClick={() => setSelectedAgent(agent.id)}
                    className={`rounded-xl border p-3 text-left transition ${
                      selectedAgent === agent.id
                        ? "border-accent bg-accentSoft/30 shadow-sm ring-2 ring-accent"
                        : "border-line bg-surface hover:bg-surface2"
                    }`}
                  >
                    <div className="text-[10px] font-mono uppercase text-ink3">0{i + 1}</div>
                    <div className="mt-1 text-xs font-bold leading-tight">{agent.name}</div>
                    <span className={`mt-2 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${agent.chipColor}`}>
                      {agent.chip}
                    </span>
                  </button>
                ))}
              </div>

              {/* SELECTED AGENT DETAIL CARD */}
              {(() => {
                const cur = AGENTS_DETAIL.find((a) => a.id === selectedAgent) || AGENTS_DETAIL[0];
                return (
                  <div className="card space-y-6 border-l-4 border-l-accent p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="eyebrow">{cur.type}</span>
                          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${cur.chipColor}`}>{cur.chip}</span>
                        </div>
                        <h3 className="mt-1 text-2xl font-bold">{cur.name}</h3>
                        <div className="text-sm font-semibold text-accent">{cur.role}</div>
                      </div>
                      <div className="rounded-lg border border-line bg-bg px-3 py-2 text-right">
                        <div className="text-[11px] text-ink3">Execution Environment</div>
                        <div className="font-mono text-xs font-semibold">{cur.toolsTech.split(",")[0]}</div>
                      </div>
                    </div>

                    <p className="text-sm leading-relaxed text-ink2">{cur.description}</p>

                    <div className="grid gap-6 md:grid-cols-2">
                      <div>
                        <div className="text-xs font-bold uppercase tracking-wider text-ink3">Key Technical Responsibilities</div>
                        <ul className="mt-3 space-y-2">
                          {cur.responsibilities.map((r, idx) => (
                            <li key={idx} className="flex items-start gap-2 text-xs text-ink2">
                              <CheckCircle2 size={14} className="mt-0.5 shrink-0 text-good" />
                              <span>{r}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <div className="space-y-4">
                        <div>
                          <div className="text-xs font-bold uppercase tracking-wider text-ink3">Conditional Routing &amp; Halt Logic</div>
                          <div className="mt-2 rounded-lg border border-line bg-bg p-3 text-xs leading-relaxed text-ink2">
                            {cur.routingLogic}
                          </div>
                        </div>

                        <div>
                          <div className="text-xs font-bold uppercase tracking-wider text-ink3">Security Boundaries &amp; Permissions</div>
                          <div className="mt-2 rounded-lg border border-line bg-bg p-3 text-xs leading-relaxed text-ink2">
                            {cur.permissions}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-line pt-4 text-xs text-ink3">
                      <strong>Toolchain &amp; Libraries:</strong> {cur.toolsTech}
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          )}

          {/* TAB 3: GUARDRAILS & SAFETY FRAMEWORK */}
          {activeTab === "guardrails" && (
            <motion.div
              key="guardrails"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              <div>
                <div className="eyebrow">Enterprise Trust &amp; Safety</div>
                <h2 className="mt-1 text-2xl font-bold">Six Architectural Guardrails</h2>
                <p className="mt-1 text-sm text-ink2">
                  VASTRA AI deploys defense-in-depth safety boundaries across ingestion, multimodal inference, copywriting,
                  and channel delivery. Explore each guardrail below:
                </p>
              </div>

              {/* GUARDRAIL CARDS GRID */}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {GUARDRAILS_DETAIL.map((g) => (
                  <div
                    key={g.id}
                    onClick={() => setSelectedGuardrail(g.id)}
                    className={`cursor-pointer rounded-xl border p-5 transition ${
                      selectedGuardrail === g.id
                        ? "border-accent bg-accentSoft/30 shadow-md ring-2 ring-accent"
                        : "border-line bg-surface hover:bg-surface2"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="eyebrow">{g.badge}</span>
                      <ShieldCheck size={16} className={selectedGuardrail === g.id ? "text-accent" : "text-ink3"} />
                    </div>
                    <h3 className="mt-2 text-base font-bold">{g.title}</h3>
                    <p className="mt-1.5 line-clamp-2 text-xs text-ink2">{g.desc}</p>
                  </div>
                ))}
              </div>

              {/* SELECTED GUARDRAIL EXPANDED VIEW */}
              {(() => {
                const g = GUARDRAILS_DETAIL.find((x) => x.id === selectedGuardrail) || GUARDRAILS_DETAIL[0];
                return (
                  <div className="card space-y-5 border-l-4 border-l-good p-6">
                    <div className="flex items-center justify-between border-b border-line pb-3">
                      <div>
                        <span className="chip chip-good text-xs">{g.badge}</span>
                        <h3 className="mt-1 text-xl font-bold">{g.title}</h3>
                      </div>
                      <Lock size={20} className="text-good" />
                    </div>
                    <p className="text-sm text-ink2">{g.desc}</p>

                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-ink3">Enforcement Mechanisms</div>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        {g.mechanisms.map((m, idx) => (
                          <div key={idx} className="flex items-start gap-2 rounded-lg border border-line bg-bg p-2.5 text-xs text-ink2">
                            <Check size={14} className="mt-0.5 shrink-0 text-good" />
                            <span>{m}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider text-ink3">Implementation Blueprint</div>
                      <pre className="mt-2 overflow-x-auto rounded-lg bg-surface2 p-3 font-mono text-[11px] text-ink">
                        <code>{g.codeSnippet}</code>
                      </pre>
                    </div>
                  </div>
                );
              })()}
            </motion.div>
          )}

          {/* TAB 4: STEP-BY-STEP PROCESS EXECUTION */}
          {activeTab === "lifecycle" && (
            <motion.div
              key="lifecycle"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              <div>
                <div className="eyebrow">Journey Lifecycle</div>
                <h2 className="mt-1 text-2xl font-bold">Step-by-Step Execution Journey</h2>
                <p className="mt-1 text-sm text-ink2">
                  Follow a product SKU from initial raw photo upload through the 7 distinct execution stages to final verified channel publishing:
                </p>
              </div>

              <div className="space-y-4">
                {STEPS_EXECUTION.map((s) => (
                  <div key={s.step} className="card relative overflow-hidden p-5 transition hover:border-accent">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-7 w-7 place-items-center rounded-full bg-accent font-mono text-xs font-bold text-accentInk">
                          {s.step}
                        </span>
                        <div>
                          <h3 className="text-base font-bold">{s.title}</h3>
                          <div className="text-xs text-ink3">Executed by: <span className="font-semibold text-accent">{s.agent}</span></div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="chip text-[11px]">{s.type}</span>
                        <span className="rounded bg-surface2 px-2 py-0.5 font-mono text-[11px] text-ink2">⏱ {s.time}</span>
                      </div>
                    </div>

                    <div className="mt-4 grid gap-4 text-xs sm:grid-cols-3">
                      <div className="rounded-lg border border-line bg-bg p-3">
                        <div className="font-semibold uppercase tracking-wider text-ink3">Input Assets / Data</div>
                        <div className="mt-1 text-ink2">{s.input}</div>
                      </div>
                      <div className="rounded-lg border border-line bg-bg p-3 sm:col-span-2">
                        <div className="font-semibold uppercase tracking-wider text-ink3">Internal Action &amp; Logic</div>
                        <div className="mt-1 text-ink2">{s.action}</div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center gap-2 rounded-lg border border-goodSoft bg-goodSoft/30 px-3 py-2 text-xs text-ink2">
                      <CheckCircle2 size={14} className="shrink-0 text-good" />
                      <span><strong>Output Artifact:</strong> {s.output}</span>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* TAB 5: TOOLS & TECH STACK */}
          {activeTab === "stack" && (
            <motion.div
              key="stack"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              <div>
                <div className="eyebrow">Technology Foundation</div>
                <h2 className="mt-1 text-2xl font-bold">Tools &amp; Tech Stack Contribution Matrix</h2>
                <p className="mt-1 text-sm text-ink2">
                  Every framework and library was selected for specific operational characteristics: speed, safety, cost-efficiency, and determinism.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {TECH_STACK.map((item, idx) => (
                  <div key={idx} className="card flex flex-col justify-between p-5">
                    <div>
                      <div className="eyebrow text-accent">{item.category}</div>
                      <h3 className="mt-1.5 text-base font-bold">{item.tech}</h3>
                      <div className="mt-0.5 text-xs font-semibold text-ink3">{item.role}</div>
                      <p className="mt-3 text-xs leading-relaxed text-ink2">{item.contribution}</p>
                    </div>
                    <div className="mt-4 border-t border-line pt-2 text-[11px] text-ink3">
                      Production Ready · Tested
                    </div>
                  </div>
                ))}
              </div>

              <div className="card space-y-4 bg-surface2/50 p-6">
                <h3 className="text-base font-bold">Model Gateway Architectural Abstraction</h3>
                <p className="text-xs leading-relaxed text-ink2">
                  The model gateway (<code className="font-mono text-accent">backend/app/llm/gateway.py</code>) provides a provider-agnostic
                  abstraction. By changing a single environment variable (<code className="font-mono">VASTRA_LLM_PROVIDER</code>), the entire system switches
                  between <strong>Google Gemini</strong>, <strong>OpenRouter</strong>, local <strong>Ollama / vLLM</strong>, or an offline <strong>Demo Provider</strong> without modifying any workflow graph code.
                </p>
              </div>
            </motion.div>
          )}

          {/* TAB 6: ARCHITECTURE FLOW & SEQUENCE */}
          {activeTab === "sequence" && (
            <motion.div
              key="sequence"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="space-y-8"
            >
              <div>
                <div className="eyebrow">System Topology</div>
                <h2 className="mt-1 text-2xl font-bold">End-to-End System Flow &amp; Sequence</h2>
                <p className="mt-1 text-sm text-ink2">
                  The comprehensive interaction sequence across the Next.js client, FastAPI orchestrator, asynchronous worker pool, LangGraph engine, and model gateway:
                </p>
              </div>

              {/* FLOW DIAGRAM VISUAL */}
              <div className="card space-y-6 overflow-x-auto p-6 font-mono text-xs">
                <div className="min-w-[700px] space-y-4">
                  <div className="flex items-center justify-between border-b border-line pb-3 text-sm font-bold font-sans">
                    <span>Client Layer</span>
                    <span>API &amp; Ingestion</span>
                    <span>Stateful Workflow</span>
                    <span>AI &amp; Inference</span>
                    <span>Persistence &amp; Outbox</span>
                  </div>

                  <div className="grid grid-cols-5 gap-3 text-center">
                    <div className="rounded-lg border border-accent bg-accentSoft/30 p-3 font-semibold text-accent">
                      Next.js 14 Frontend<br />
                      <span className="text-[10px] font-normal text-ink2">Journey Stepper &amp; Review UI</span>
                    </div>
                    <div className="rounded-lg border border-line bg-surface p-3 font-semibold">
                      FastAPI Gateway<br />
                      <span className="text-[10px] font-normal text-ink2">Quarantine &amp; Worker Pool</span>
                    </div>
                    <div className="rounded-lg border border-saffron bg-saffronSoft/30 p-3 font-semibold text-saffron">
                      LangGraph Engine<br />
                      <span className="text-[10px] font-normal text-ink2">8 Bounded Nodes</span>
                    </div>
                    <div className="rounded-lg border border-accent bg-surface p-3 font-semibold">
                      Model Gateway<br />
                      <span className="text-[10px] font-normal text-ink2">Gemini / Llama Vision</span>
                    </div>
                    <div className="rounded-lg border border-good bg-goodSoft/30 p-3 font-semibold text-good">
                      PostgreSQL 16<br />
                      <span className="text-[10px] font-normal text-ink2">State, Audit &amp; Outbox</span>
                    </div>
                  </div>

                  {/* STEP FLOW ARROWS */}
                  <div className="space-y-2 rounded-lg bg-surface2 p-4 text-[11px] leading-relaxed">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-accent px-1.5 py-0.5 text-accentInk">1</span>
                      <span><strong>POST /v1/assets/uploads</strong> &rarr; Ingestion isolates files in quarantine; computes SHA-256; checks decompression limits.</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-accent px-1.5 py-0.5 text-accentInk">2</span>
                      <span><strong>POST /v1/catalogue/jobs</strong> &rarr; FastAPI returns 202 Accepted with job_id and submits execution to background worker.</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-accent px-1.5 py-0.5 text-accentInk">3</span>
                      <span><strong>LangGraph stream()</strong> &rarr; Executes Intake &rarr; Image Quality &rarr; Visual Agent &rarr; Evidence Agent &rarr; Writer &rarr; Validation.</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-saffron px-1.5 py-0.5 text-accentInk">4</span>
                      <span><strong>interrupt_before=["review"]</strong> &rarr; Graph pauses execution, serializes state to PostgreSQL, and transitions job to 'awaiting_review'.</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-accent px-1.5 py-0.5 text-accentInk">5</span>
                      <span><strong>PATCH /v1/products/{`{id}`}/review</strong> &rarr; Reviewer approves or overrides attributes with expected_version.</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-good px-1.5 py-0.5 text-accentInk">6</span>
                      <span><strong>Resume &amp; Finalize</strong> &rarr; Regenerates final copy, re-validates, issues approval_id, and sets status to 'approved'.</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-good px-1.5 py-0.5 text-accentInk">7</span>
                      <span><strong>POST /v1/products/{`{id}`}/exports</strong> &rarr; Enforces Idempotency-Key header; produces verifiable JSON/CSV receipt.</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
