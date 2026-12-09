"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useState } from "react";

type Fact = { label: string; value: string; source: "image" | "label" | "reviewer" };
type Draft = { title: string; bullets: string[]; description: string; tags: string[] };
type Stage = { id: string; short: string; title: string; body: string };

const APPROVED: Fact[] = [
  { label: "Category", value: "kurta", source: "image" },
  { label: "Primary colour", value: "blue", source: "reviewer" },
  { label: "Pattern", value: "floral print", source: "image" },
  { label: "Neckline", value: "round neck", source: "image" },
  { label: "Sleeve length", value: "three-quarter sleeves", source: "image" },
  { label: "Silhouette", value: "straight", source: "image" },
  { label: "Length", value: "knee length", source: "image" },
  { label: "Material composition", value: "100% Cotton", source: "label" },
  { label: "Care instructions", value: "Machine wash cold. Do not bleach. Dry in shade.", source: "label" },
  { label: "Country of origin", value: "India", source: "label" },
  { label: "Size", value: "M", source: "label" },
];

const FINAL_LISTING: Draft = {
  title: "Blue Floral Print Round Neck Kurta with Three-Quarter Sleeves",
  bullets: [
    "Primary colour: Blue",
    "Pattern: Floral Print",
    "Neckline: Round Neck",
    "Sleeve length: Three-Quarter Sleeves",
    "Material composition: 100% Cotton",
  ],
  description:
    "This blue kurta comes in a floral print. Details include round neck, three-quarter sleeves, straight silhouette and knee length. As stated on the label: material composition 100% Cotton. Care: Machine wash cold. Do not bleach. Dry in shade. Check the size chart before ordering and compare with a similar item you own.",
  tags: ["kurta", "apparel", "blue", "floral print", "round neck", "three-quarter sleeves"],
};

const STAGES: Stage[] = [
  {
    id: "approved",
    short: "Approved",
    title: "Start from the post-review fact set",
    body: "Human review resolved the colour conflict. Finalize rebuilds facts from Image text, Label text, and reviewer decisions. The pre-review draft is discarded. No photograph is opened.",
  },
  {
    id: "rewrite",
    short: "Rewrite",
    title: "Writer runs again on approved facts only",
    body: "Same text-only writer path as before. Demo answers in code; live would call gemini-2.5-flash-lite. The hallucination switch is not applied again.",
  },
  {
    id: "validate",
    short: "Validate",
    title: "The same validator scores the final copy",
    body: "Title length, bullet count, banned claims, and material words vs Label text. Up to two mechanical repairs. Hard errors keep export closed.",
  },
  {
    id: "listing",
    short: "Listing",
    title: "Stored catalogue copy for the product",
    body: "Title, bullets, description and tags now include the reviewer colour and keep Label text (cotton, care). This is what shoppers will see.",
  },
  {
    id: "export",
    short: "Export",
    title: "Publish needs the approval id",
    body: "Export is a separate request. It checks product status and approval_id, then writes one receipt with a unique idempotency key.",
  },
  {
    id: "receipt",
    short: "Receipt",
    title: "Retry returns the same receipt",
    body: "Sending the same key again does not create a second listing. That unique key is the only publish guard.",
  },
];

function sourceChip(source: Fact["source"]) {
  if (source === "label") return "chip chip-llm";
  if (source === "reviewer") return "chip chip-human";
  return "chip chip-good";
}

function FactBoard() {
  const image = APPROVED.filter((f) => f.source === "image");
  const label = APPROVED.filter((f) => f.source === "label");
  const reviewer = APPROVED.filter((f) => f.source === "reviewer");
  return (
    <div className="grid gap-2 lg:grid-cols-3">
      <div className="rounded-lg border border-line bg-bg px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink3">Image text</p>
        <ul className="mt-2 space-y-1">
          {image.map((f) => <li key={f.label} className="font-mono text-xs text-ink"><b>{f.label}.</b> {f.value}</li>)}
        </ul>
      </div>
      <div className="rounded-lg border border-accent bg-accentSoft px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Label text</p>
        <ul className="mt-2 space-y-1">
          {label.map((f) => <li key={f.label} className="font-mono text-xs text-ink"><b>{f.label}.</b> {f.value}</li>)}
        </ul>
      </div>
      <div className="rounded-lg border border-line bg-saffronSoft/40 px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-saffron">Reviewer</p>
        <ul className="mt-2 space-y-1">
          {reviewer.map((f) => <li key={f.label} className="font-mono text-xs text-ink"><b>{f.label}.</b> {f.value}</li>)}
        </ul>
        <p className="mt-2 text-[11px] text-ink3">Was conflict: blue (image) vs indigo (supplier).</p>
      </div>
    </div>
  );
}

function Check({ ok, label, detail }: { ok: boolean; label: string; detail: string }) {
  return (
    <div className={`rounded-lg border px-3 py-2 ${ok ? "border-good/40 bg-goodSoft/40" : "border-bad/30 bg-[#fde8e8]/60"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`chip ${ok ? "chip-good" : "chip-llm"}`}>{ok ? "pass" : "fail"}</span>
        <b className="text-sm">{label}</b>
      </div>
      <p className="mt-1 text-xs text-ink2">{detail}</p>
    </div>
  );
}

function ListingCard({ draft }: { draft: Draft }) {
  return (
    <div className="space-y-2 rounded-xl border border-line bg-code p-3 font-mono text-[11px] leading-5 text-codeInk">
      <p><span className="text-ink3">title · </span>{draft.title}</p>
      <ul className="space-y-1">
        {draft.bullets.map((b) => <li key={b}><span className="text-ink3">bullet · </span>{b}</li>)}
      </ul>
      <p><span className="text-ink3">description · </span>{draft.description}</p>
    </div>
  );
}

function StageBody({ stageId, sent, onSend }: { stageId: string; sent: number; onSend: () => void }) {
  if (stageId === "approved") {
    return (
      <div className="space-y-3">
        <FactBoard />
        <p className="rounded-lg bg-bg px-3 py-2 font-mono text-xs text-ink2">
          facts = confirmed(image text + label text + reviewer) · photographs = none · first draft discarded
        </p>
        <div className="flex flex-wrap gap-1.5">
          {APPROVED.map((f) => (
            <span key={f.label} className={sourceChip(f.source)}>{f.source} · {f.label}</span>
          ))}
        </div>
      </div>
    );
  }

  if (stageId === "rewrite") {
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-line bg-bg px-3 py-2">
          <span className="chip chip-llm">Text LLM · second pass</span>
          <p className="mt-2 text-sm text-ink2">Request body is approved JSON only. Image text and Label text stay. Reviewer colour enters the title this time.</p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-code p-2 font-mono text-[11px] text-codeInk">{`{\n  "primary_colour": "blue",\n  "pattern": "floral print",\n  "material_composition": "100% Cotton",\n  ...\n}`}</pre>
        </div>
        <p className="text-xs text-ink3">Demo provider answers with template_writer. Live provider would call gemini-2.5-flash-lite once.</p>
      </div>
    );
  }

  if (stageId === "validate") {
    return (
      <div className="grid gap-2 sm:grid-cols-2">
        <Check ok label="Title length" detail="61 / 100" />
        <Check ok label="Bullets" detail="5 of 5" />
        <Check ok label="Claims" detail="No prohibited claims · hallucination switch off" />
        <Check ok label="Material" detail="Cotton evidenced by Label text" />
      </div>
    );
  }

  if (stageId === "listing") {
    return (
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-good">Final content · stored on the product</p>
        <ListingCard draft={FINAL_LISTING} />
      </div>
    );
  }

  if (stageId === "export") {
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-line bg-bg px-3 py-2 font-mono text-xs text-ink2">
          POST /products/…/exports<br />
          approval_id = apr_e332…<br />
          idempotency_key = sha256(job + approval)[:24]
        </div>
        <button type="button" className="btn btn-primary" onClick={onSend}>
          {sent ? "Send the same key again" : "Send to marketplace sandbox"}
        </button>
        <p className="text-xs text-ink3">Without a matching approval id the API refuses. This is the only publish path.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className={`rounded-xl border border-dashed p-3 font-mono text-xs ${sent > 1 ? "border-warn bg-warnSoft" : "border-line bg-bg"}`}>
        <b>{sent > 1 ? "Duplicate prevented: same idempotency key" : "Export receipt"}</b>
        <p className="mt-1">export_id: exp_8f3c… · remote_listing_id: mkt_kurta_0423</p>
        <p>idempotency_key: a1b2c3d4e5f60718293a4b5c</p>
        <p className="mt-1 text-ink3">{sent <= 1 ? "1 request → 1 listing" : `${sent} requests → still 1 listing`}</p>
      </div>
      <p className="text-sm text-ink2">Retry is safe. The unique key is what stops a double publish.</p>
    </div>
  );
}

export default function FinalizePath({
  fromAgent = "Human review",
  toAgent = "Export outbox",
  model = "gemini-2.5-flash-lite",
}: {
  fromAgent?: string;
  toAgent?: string;
  model?: string;
}) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [sent, setSent] = useState(0);
  const place = index >= 0 && index < STAGES.length ? index : 0;
  const stage = STAGES[place];

  useEffect(() => {
    if (!playing || reduced || place >= STAGES.length - 1) return;
    const timer = setTimeout(() => setIndex((current) => Math.min(current + 1, STAGES.length - 1)), 4800);
    return () => clearTimeout(timer);
  }, [playing, place, reduced]);

  useEffect(() => {
    if (!playing || place < STAGES.length - 1) return;
    const timer = setTimeout(() => setPlaying(false), 4800);
    return () => clearTimeout(timer);
  }, [playing, place]);

  const jump = (next: number) => {
    setPlaying(false);
    setIndex(next);
  };
  const step = (delta: number) => {
    setPlaying(false);
    setIndex((current) => Math.min(STAGES.length - 1, Math.max(0, current + delta)));
  };

  return (
    <section className="card" aria-label={`How finalize acts between ${fromAgent} and ${toAgent}`}>
      <div className="eyebrow">Between {fromAgent} and {toAgent}</div>
      <h3 className="mt-1 text-lg font-bold">How finalize rebuilds, validates, and exports</h3>
      <p className="mt-1 text-sm text-ink2">
        This node is not a second tokenizer walk. It rewrites from approved Image text, Label text, and reviewer decisions
        {model ? ` (text-only ${model} when live)` : ""}, validates again, then publishes once through the outbox.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => step(-1)} disabled={place === 0}><SkipBack size={16} /> Previous</button>
        <button
          type="button"
          className="btn"
          aria-pressed={playing}
          onClick={() => {
            if (!playing && place >= STAGES.length - 1) {
              setIndex(0);
              setSent(0);
              setPlaying(true);
              return;
            }
            setPlaying((on) => !on);
          }}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Pause" : place >= STAGES.length - 1 ? "Play again" : "Play"}
        </button>
        <button type="button" className="btn" onClick={() => step(1)} disabled={place >= STAGES.length - 1}>Next <SkipForward size={16} /></button>
        <button type="button" className="btn" onClick={() => { setIndex(0); setSent(0); setPlaying(false); }}><RotateCcw size={16} /> Replay</button>
      </div>
      <ol className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
        {STAGES.map((item, i) => {
          const on = i === place;
          return (
            <li key={item.id}>
              <button type="button" aria-current={on ? "step" : undefined} onClick={() => jump(i)} className={`flex w-full flex-col items-start gap-1 rounded-lg border px-1.5 py-1.5 text-left ${on ? "border-accent bg-accentSoft" : "border-line bg-surface"}`}>
                <span className={`grid h-5 w-5 place-items-center rounded-full font-mono text-[10px] ${i <= place ? "bg-accent text-accentInk" : "bg-surface2 text-ink3"}`}>{i + 1}</span>
                <span className="block w-full truncate text-[11px] font-semibold">{item.short}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface2" aria-hidden>
        <motion.div className="h-full bg-accent" animate={{ width: `${((place + 1) / STAGES.length) * 100}%` }} />
      </div>
      <div className="mt-3 rounded-xl border border-line bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold">{stage.title}</h4>
          <span className="chip">Step {place + 1} of {STAGES.length}</span>
        </div>
        <div className="mt-3">
          <AnimatePresence mode="wait">
            <motion.div key={stage.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: reduced ? 0 : 0.22 }}>
              <StageBody stageId={stage.id} sent={sent} onSend={() => setSent((n) => n + 1)} />
            </motion.div>
          </AnimatePresence>
        </div>
        <p className="mt-3 text-sm text-ink2">{stage.body}</p>
      </div>
      <p className="mt-2 text-[11px] text-ink3">Approved facts only. Validate again. One receipt per idempotency key. Finalize cannot invent materials or skip review.</p>
    </section>
  );
}
