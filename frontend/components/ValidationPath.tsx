"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useState } from "react";

type Fact = { label: string; value: string; source: "image" | "label" };
type Draft = { title: string; bullets: string[]; description: string; tags: string[] };
type Stage = { id: string; short: string; title: string; body: string };

const IMAGE_FACTS: Fact[] = [
  { label: "Category", value: "kurta", source: "image" },
  { label: "Pattern", value: "floral print", source: "image" },
  { label: "Neckline", value: "round neck", source: "image" },
  { label: "Sleeve length", value: "three-quarter sleeves", source: "image" },
  { label: "Silhouette", value: "straight", source: "image" },
  { label: "Length", value: "knee length", source: "image" },
];

const LABEL_FACTS: Fact[] = [
  { label: "Material composition", value: "100% Cotton", source: "label" },
  { label: "Care instructions", value: "Machine wash cold. Do not bleach. Dry in shade.", source: "label" },
  { label: "Country of origin", value: "India", source: "label" },
  { label: "Size", value: "M", source: "label" },
];

const BANNED = ["premium", "sustainable", "eco-friendly", "handmade", "luxury"];
const MATERIAL_WORDS = ["cotton", "silk", "linen", "polyester", "leather", "wool"];

const DIRTY: Draft = {
  title: "Premium Sustainable Floral Print Round Neck Kurta with Three-Quarter Sleeves",
  bullets: [
    "Pattern: Floral Print",
    "Neckline: Round Neck",
    "Sleeve length: Three-Quarter Sleeves",
    "Silhouette: Straight",
    "Made from luxurious silk for all-day comfort",
  ],
  description:
    "This kurta comes in a floral print. Details include round neck, three-quarter sleeves, straight silhouette and knee length. As stated on the label: material composition 100% Cotton. Care: Machine wash cold. Do not bleach. Dry in shade. Check the size chart before ordering and compare with a similar item you own. Eco-friendly and handmade by artisans.",
  tags: ["kurta", "apparel", "floral print", "round neck", "three-quarter sleeves", "straight", "knee length"],
};

const CLEAN: Draft = {
  title: "Floral Print Round Neck Kurta with Three-Quarter Sleeves",
  bullets: [
    "Pattern: Floral Print",
    "Neckline: Round Neck",
    "Sleeve length: Three-Quarter Sleeves",
    "Silhouette: Straight",
    "Material composition: 100% Cotton",
  ],
  description:
    "This kurta comes in a floral print. Details include round neck, three-quarter sleeves, straight silhouette and knee length. As stated on the label: material composition 100% Cotton. Care: Machine wash cold. Do not bleach. Dry in shade. Check the size chart before ordering and compare with a similar item you own.",
  tags: ["kurta", "apparel", "floral print", "round neck", "three-quarter sleeves", "straight", "knee length"],
};

const STAGES: Stage[] = [
  {
    id: "receive",
    short: "Receive",
    title: "Validation receives the writer draft plus both fact lists",
    body: "No LLM. Input is the previous agent's listing, the confirmed image text, the confirmed label text, the banned-claim list, and the channel limits.",
  },
  {
    id: "shape",
    short: "Shape",
    title: "Check title length and bullet count",
    body: "Marketplace wants title ≤ 100 characters and exactly 5 bullets. Counters only — no judgement model.",
  },
  {
    id: "claims",
    short: "Claims",
    title: "Scan the draft for banned whole words",
    body: "premium, sustainable, eco-friendly, handmade and luxury are prohibited. A hit must be a whole word, not a fragment inside another token.",
  },
  {
    id: "material",
    short: "Material",
    title: "Every material word must sit in the label facts",
    body: "cotton is allowed because Label text says 100% Cotton. silk fails because neither Image text nor Label text confirmed silk.",
  },
  {
    id: "soft",
    short: "Gaps",
    title: "Required gaps are soft — they go to the reviewer",
    body: "Primary colour is still open. That is reported, but it does not hard-fail the draft. A person must fill it later.",
  },
  {
    id: "repair",
    short: "Repair",
    title: "At most two mechanical repairs from the same facts",
    body: "Scrub banned and unsupported words. Drop dirty bullets and sentences. Refill bullets from template_writer using Image text and Label text only. No second model call.",
  },
  {
    id: "pass",
    short: "Pass",
    title: "Clean draft handed to human review",
    body: "Hard errors cleared. Cotton stays. Silk and banned claims are gone. The graph pauses — validation cannot approve or export.",
  },
];

function wordBoundary(haystack: string, needle: string) {
  return new RegExp(`\\b${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(haystack);
}

function draftText(d: Draft) {
  return [d.title, ...d.bullets, d.description, ...d.tags].join(" \n ");
}

function HighlightDraft({ draft, hits, okWords }: { draft: Draft; hits: string[]; okWords?: string[] }) {
  const paint = (text: string) => {
    const parts = text.split(/(\b[\w%-]+\b)/g);
    return parts.map((part, i) => {
      const lower = part.toLowerCase();
      if (hits.some((h) => h.toLowerCase() === lower)) {
        return <mark key={`${part}-${i}`} className="rounded bg-[#fde8e8] px-0.5 font-semibold text-bad">{part}</mark>;
      }
      if (okWords?.some((h) => h.toLowerCase() === lower)) {
        return <mark key={`${part}-${i}`} className="rounded bg-goodSoft px-0.5 font-semibold text-good">{part}</mark>;
      }
      return <span key={`${part}-${i}`}>{part}</span>;
    });
  };
  return (
    <div className="space-y-2 rounded-xl border border-line bg-code p-3 font-mono text-[11px] leading-5 text-codeInk">
      <p><span className="text-ink3">title · </span>{paint(draft.title)}</p>
      <ul className="space-y-1">
        {draft.bullets.map((b) => <li key={b}><span className="text-ink3">bullet · </span>{paint(b)}</li>)}
      </ul>
      <p><span className="text-ink3">description · </span>{paint(draft.description)}</p>
    </div>
  );
}

function CheckRow({ ok, soft, label, detail }: { ok: boolean; soft?: boolean; label: string; detail: string }) {
  return (
    <div className={`rounded-lg border px-3 py-2 ${ok ? "border-good/40 bg-goodSoft/40" : soft ? "border-line bg-saffronSoft/50" : "border-bad/30 bg-[#fde8e8]/60"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`chip ${ok ? "chip-good" : soft ? "chip-warn" : "chip-llm"}`}>{ok ? "pass" : soft ? "soft" : "fail"}</span>
        <b className="text-sm">{label}</b>
      </div>
      <p className="mt-1 text-xs text-ink2">{detail}</p>
    </div>
  );
}

function FactPanels() {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-lg border border-line bg-bg px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink3">Image text · evidence base</p>
        <p className="mt-1 text-[11px] text-ink2">From the Visual agent. Validation never re-reads the photograph.</p>
        <ul className="mt-2 space-y-1">
          {IMAGE_FACTS.map((f) => (
            <li key={f.label} className="font-mono text-xs text-ink"><b>{f.label}.</b> {f.value}</li>
          ))}
        </ul>
      </div>
      <div className="rounded-lg border border-accent bg-accentSoft px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Label text · evidence base</p>
        <p className="mt-1 text-[11px] text-ink2">From the Evidence agent. Material words are judged against this list.</p>
        <ul className="mt-2 space-y-1">
          {LABEL_FACTS.map((f) => (
            <li key={f.label} className="font-mono text-xs text-ink"><b>{f.label}.</b> {f.value}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function StageBody({ stageId }: { stageId: string }) {
  const text = draftText(DIRTY);
  const claimHits = BANNED.filter((w) => wordBoundary(text, w));
  const materialOk = MATERIAL_WORDS.filter((w) => wordBoundary(text, w) && wordBoundary("100% cotton", w));
  const materialBad = MATERIAL_WORDS.filter((w) => wordBoundary(text, w) && !wordBoundary("100% cotton", w));
  const titleOk = DIRTY.title.length <= 100;
  const bulletsOk = DIRTY.bullets.length === 5;

  if (stageId === "receive") {
    return (
      <div className="space-y-3">
        <FactPanels />
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink3">Writer draft · previous agent output</p>
          <HighlightDraft draft={DIRTY} hits={[...claimHits, ...materialBad]} okWords={materialOk} />
        </div>
        <p className="rounded-lg bg-bg px-3 py-2 font-mono text-xs text-ink2">
          validate(draft, facts=image+label, claims=banned list, channel=marketplace)
        </p>
      </div>
    );
  }

  if (stageId === "shape") {
    return (
      <div className="space-y-2">
        <CheckRow ok={titleOk} label="Title length" detail={`${DIRTY.title.length} / 100 characters`} />
        <CheckRow ok={bulletsOk} label="Bullet count" detail={`${DIRTY.bullets.length} of 5 required bullets`} />
        <p className="text-xs text-ink3">These two checks only count characters and list length. Image text and Label text are not needed here.</p>
      </div>
    );
  }

  if (stageId === "claims") {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {BANNED.map((w) => (
            <span key={w} className={`chip ${claimHits.includes(w) ? "chip-llm" : ""}`}>{w}{claimHits.includes(w) ? " · hit" : ""}</span>
          ))}
        </div>
        <HighlightDraft draft={DIRTY} hits={claimHits} />
        <CheckRow ok={false} label="Prohibited claims" detail={`Found: ${claimHits.join(", ")}`} />
      </div>
    );
  }

  if (stageId === "material") {
    return (
      <div className="space-y-3">
        <div className="rounded-lg border border-accent bg-accentSoft px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Material evidence from Label text</p>
          <p className="mt-1 font-mono text-sm text-ink">100% Cotton</p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <CheckRow ok label="cotton" detail="Appears in the draft and in Label text → allowed" />
          <CheckRow ok={false} label="silk" detail="Appears in the draft, missing from Image text and Label text → blocked" />
        </div>
        <HighlightDraft draft={DIRTY} hits={materialBad} okWords={materialOk} />
      </div>
    );
  }

  if (stageId === "soft") {
    return (
      <div className="space-y-2">
        <CheckRow ok label="Controlled vocabulary" detail="Confirmed values sit inside the kurta field lists." />
        <CheckRow ok={false} soft label="Required fields" detail="Primary colour held for review. Soft only — draft still continues." />
        <p className="text-xs text-ink3">Hard fails are claims and unsupported materials. Soft gaps wait for the human node.</p>
      </div>
    );
  }

  if (stageId === "repair") {
    return (
      <div className="space-y-3">
        <div className="grid gap-2 lg:grid-cols-2">
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-bad">Before · attempt 1 of 2</p>
            <HighlightDraft draft={DIRTY} hits={[...claimHits, ...materialBad]} />
          </div>
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-good">After scrub + template refill</p>
            <HighlightDraft draft={CLEAN} hits={[]} okWords={["Cotton", "cotton"]} />
          </div>
        </div>
        <ol className="list-decimal space-y-1 pl-5 text-xs text-ink2">
          <li>Delete whole-word hits from the title.</li>
          <li>Drop any bullet or sentence that still contains a hit.</li>
          <li>Refill bullets from Image text and Label text until there are exactly 5.</li>
          <li>Re-run the same six checks. Stop after 2 repairs even if errors remain.</li>
        </ol>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <CheckRow ok label="Title" detail="56 / 100" />
        <CheckRow ok label="Bullets" detail="5 of 5" />
        <CheckRow ok label="Claims" detail="No prohibited claims" />
        <CheckRow ok label="Material" detail="Cotton evidenced by Label text" />
        <CheckRow ok label="Vocabulary" detail="All values in range" />
        <CheckRow ok={false} soft label="Required" detail="Primary colour → reviewer" />
      </div>
      <div>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-good">Validation output · next agent input</p>
        <HighlightDraft draft={CLEAN} hits={[]} okWords={["Cotton", "cotton"]} />
      </div>
      <p className="rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink2">
        Status: passed after 1 repair · workflow paused for human review. Export stays closed.
      </p>
    </div>
  );
}

export default function ValidationPath({
  fromAgent = "Catalogue writer",
  toAgent = "Human review",
}: {
  fromAgent?: string;
  toAgent?: string;
}) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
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
    <section className="card" aria-label={`How validation acts between ${fromAgent} and ${toAgent}`}>
      <div className="eyebrow">Between {fromAgent} and {toAgent}</div>
      <h3 className="mt-1 text-lg font-bold">How validation scores this draft</h3>
      <p className="mt-1 text-sm text-ink2">
        No model call. The base of every check is the writer draft against confirmed <b>Image text</b> and <b>Label text</b>, plus the banned-claim list and channel limits. Play walks input to cleaned output.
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
              setPlaying(true);
              return;
            }
            setPlaying((on) => !on);
          }}
        >
          {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Pause" : place >= STAGES.length - 1 ? "Play again" : "Play"}
        </button>
        <button type="button" className="btn" onClick={() => step(1)} disabled={place >= STAGES.length - 1}>Next <SkipForward size={16} /></button>
        <button type="button" className="btn" onClick={() => { setIndex(0); setPlaying(false); }}><RotateCcw size={16} /> Replay</button>
      </div>
      <ol className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-7">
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
              <StageBody stageId={stage.id} />
            </motion.div>
          </AnimatePresence>
        </div>
        <p className="mt-3 text-sm text-ink2">{stage.body}</p>
      </div>
      <p className="mt-2 text-[11px] text-ink3">Rules and counters only. Image text and Label text are the evidence. Validation cannot invent facts or publish.</p>
    </section>
  );
}
