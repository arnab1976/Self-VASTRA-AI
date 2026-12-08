"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useState } from "react";

const DWELL = 4200;

type Frame = {
  id: string;
  short: string;
  title: string;
  body: string;
  tools: string[];
  actor: "Code" | "Live model";
};

const FRAMES: Frame[] = [
  {
    id: "schema",
    short: "Schema",
    title: "The table is the schema",
    body: "The live model is given only these rows. An image row may be answered from the photo. An evidence row may not.",
    tools: ["Category schema", "vastra-prompts@1.0"],
    actor: "Code",
  },
  {
    id: "intake",
    short: "Intake",
    title: "Prepare the file",
    body: "FastAPI accepts PNG, JPEG, and WebP. Pillow decodes the pixels, drops EXIF, and keeps a SHA-256. The model never sees the original file.",
    tools: ["FastAPI", "Pillow", "magic bytes", "SHA-256"],
    actor: "Code",
  },
  {
    id: "quality",
    short: "Quality",
    title: "Measure the pixels",
    body: "A copy of at most 512 px is scored in code. One fixed Laplacian kernel scores blur. k-means, with k = 3, names colours in CIELAB. Those numbers do not fill the attribute table.",
    tools: ["NumPy", "Laplacian kernel", "k-means", "CIELAB"],
    actor: "Code",
  },
  {
    id: "model",
    short: "Live call",
    title: "Send one view",
    body: "The gateway sends a JPEG of at most 768 px with the prompt. One request per view, temperature 0.1. The reply is JSON: one allowed value, or empty, plus a short evidence phrase.",
    tools: ["httpx", "Gemini or OpenAI-compatible", "temperature 0.1", "JSON"],
    actor: "Live model",
  },
  {
    id: "norm",
    short: "Normalise",
    title: "Clean the JSON",
    body: "Values are lower-cased and trimmed. Empty, null, and unknown are dropped. Evidence is cut to 160 characters. A category mismatch stays, with a reviewer warning.",
    tools: ["visual()", "closed vocabulary"],
    actor: "Code",
  },
  {
    id: "merge",
    short: "Agree",
    title: "Agree across views",
    body: "Front, back, and detail are compared field by field. One agreed value is kept. Two different values leave the field empty for a reviewer.",
    tools: ["reconcile.py", "merge_views"],
    actor: "Code",
  },
  {
    id: "label",
    short: "Label",
    title: "Read the label",
    body: "A second live call sends only the label image, at up to 1024 px. Material, care, and the other evidence rows come from that text or the supplier record.",
    tools: ["Same vision model", "supplier adapter", "reconcile.py"],
    actor: "Live model",
  },
];

function signature(src: string) {
  const path = src.split("?")[0].toLowerCase();
  if (path.endsWith(".png")) return { bytes: "89 50 4E 47", kind: "PNG" };
  if (path.endsWith(".webp")) return { bytes: "52 49 46 46", kind: "WebP" };
  if (path.endsWith(".svg")) return { bytes: "rasterised", kind: "PNG copy" };
  return { bytes: "FF D8 FF", kind: "JPEG" };
}

function Photo({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={`rounded-lg bg-[#f4f1ea] object-contain ${className}`} />
  );
}

function SchemaScene({ src, alt, visual, evidence }: { src: string; alt: string; visual: string[]; evidence: string[] }) {
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[140px_1fr]">
      <Photo src={src} alt={alt} className="aspect-[4/3] w-full" />
      <div>
        <p className="text-xs text-ink3">Rows the prompt is allowed to fill</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {visual.map((field, i) => (
            <motion.span key={field} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12 + i * 0.07 }} className="chip chip-llm">
              {field}
            </motion.span>
          ))}
          {evidence.map((field, i) => (
            <motion.span key={field} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + visual.length * 0.07 + i * 0.07 }} className="chip chip-human">
              {field}
            </motion.span>
          ))}
        </div>
        <p className="mt-3 text-xs text-ink3">Blue chips may be read from the photo. Warm chips wait for a label or the supplier.</p>
      </div>
    </div>
  );
}

function IntakeScene({ src, alt }: { src: string; alt: string }) {
  const sig = signature(src);
  const [hash, setHash] = useState("");
  useEffect(() => {
    const full = "a7c3e91b4d20f6";
    let i = 0;
    const t = setInterval(() => {
      i += 1;
      setHash(full.slice(0, i));
      if (i >= full.length) clearInterval(t);
    }, 90);
    return () => clearInterval(t);
  }, [src]);
  return (
    <div className="grid items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
      <div>
        <Photo src={src} alt={alt} className="mx-auto h-28 w-36" />
        <p className="mt-2 text-center font-mono text-[11px] text-ink3">{sig.bytes} → {sig.kind}</p>
      </div>
      <motion.span className="hidden text-accent sm:block" animate={{ x: [0, 6, 0] }} transition={{ repeat: Infinity, duration: 1.2 }} aria-hidden>→</motion.span>
      <div className="rounded-xl bg-bg px-3 py-3 font-mono text-[12px] leading-6 text-ink2">
        <div>Pillow · decode pixels</div>
        <div>EXIF and GPS · dropped</div>
        <div>sha256 · {hash || "…"}</div>
        <p className="mt-2 font-sans text-xs text-ink3">The original bytes stay in intake. The next stages use a cleaned copy.</p>
      </div>
    </div>
  );
}

const LUMA = [
  [40, 42, 210, 208, 40, 38],
  [44, 200, 220, 230, 48, 36],
  [38, 214, 240, 236, 52, 34],
  [36, 190, 200, 210, 44, 32],
  [30, 32, 34, 36, 28, 26],
  [28, 26, 24, 22, 20, 18],
];

const SCAN = [
  { r: 2, c: 2 },
  { r: 2, c: 3 },
  { r: 1, c: 2 },
  { r: 3, c: 2 },
  { r: 4, c: 4 },
];

function QualityScene() {
  const [spot, setSpot] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSpot((n) => (n + 1) % SCAN.length), 700);
    return () => clearInterval(t);
  }, []);
  const cell = SCAN[spot];
  const score = Math.abs(4 * LUMA[cell.r][cell.c] - LUMA[cell.r - 1][cell.c] - LUMA[cell.r + 1][cell.c] - LUMA[cell.r][cell.c - 1] - LUMA[cell.r][cell.c + 1]);
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[auto_1fr]">
      <div className="grid grid-cols-6 gap-1" aria-hidden>
        {LUMA.flatMap((row, r) => row.map((value, c) => {
          const on = r === cell.r && c === cell.c;
          return <span key={`${r}-${c}`} className={`h-5 w-5 rounded-sm ${on ? "ring-2 ring-accent" : ""}`} style={{ background: `rgb(${value},${value},${value})` }} />;
        }))}
      </div>
      <div>
        <p className="font-mono text-sm">Laplacian response · {score}</p>
        <p className="mt-1 text-xs text-ink3">One fixed 3×3 blur kernel. It is not a trained network.</p>
        <div className="mt-3 flex gap-2">
          {["#1d4e89", "#d7e4c8", "#f4f1ea"].map((colour, i) => (
            <motion.span key={colour} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.2 + i * 0.15 }} className="grid h-10 w-10 place-items-center rounded-full border border-line text-[10px] font-semibold text-ink" style={{ background: colour, color: i === 0 ? "#f6f1ea" : "#241c17" }}>
              {i + 1}
            </motion.span>
          ))}
        </div>
        <p className="mt-2 text-xs text-ink3">k = 3 dominant colours in CIELAB. This is the quality verdict, not a filled attribute.</p>
      </div>
    </div>
  );
}

function ModelScene({ src, alt, field, value }: { src: string; alt: string; field: string; value: string }) {
  const payload = `{ "${field}": "${value}", "evidence": "visible in this view" }`;
  const [shown, setShown] = useState("");
  useEffect(() => {
    let i = 0;
    const t = setInterval(() => {
      i += 2;
      setShown(payload.slice(0, i));
      if (i >= payload.length) clearInterval(t);
    }, 28);
    return () => clearInterval(t);
  }, [payload]);
  return (
    <div className="grid gap-3">
      <div className="grid items-center gap-2 sm:grid-cols-[88px_1fr_1fr_1.3fr]">
        <motion.div initial={{ scale: 1 }} animate={{ scale: 0.92 }} transition={{ duration: 0.6 }}>
          <Photo src={src} alt={alt} className="h-16 w-full" />
          <p className="mt-1 text-center text-[10px] text-ink3">≤ 768 px</p>
        </motion.div>
        {[
          { title: "Patches", note: "JPEG cut into tiles" },
          { title: "Stem", note: "learned filters, if the provider uses them" },
          { title: "Attention", note: "Vision Transformer at the provider" },
        ].map((box, i) => (
          <motion.div key={box.title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.18 }} className="rounded-lg border border-line bg-bg px-2 py-2">
            <b className="block text-xs">{box.title}</b>
            <span className="text-[11px] text-ink3">{box.note}</span>
          </motion.div>
        ))}
      </div>
      <pre className="overflow-x-auto rounded-lg bg-bg px-3 py-2 font-mono text-[12px] text-ink2">{shown}<span className="animate-pulse">▍</span></pre>
      <p className="text-xs text-ink3">A convolutional stem is the only CNN-shaped piece, and it runs at the provider. This application sends the JPEG and reads the JSON. Fabric, brand, size, and certifications are refused.</p>
    </div>
  );
}

function NormaliseScene({ field, value }: { field: string; value: string }) {
  const messy = `  ${value.toUpperCase()}  `;
  const clean = value.toLowerCase();
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-xl border border-line bg-bg p-3">
        <p className="text-[11px] uppercase tracking-wider text-ink3">Reply</p>
        <p className="mt-2 font-mono text-sm">"{messy}"</p>
        <p className="mt-1 font-mono text-sm text-ink3">unknown</p>
      </div>
      <div className="rounded-xl border border-accent bg-accentSoft p-3">
        <p className="text-[11px] uppercase tracking-wider text-accent">Kept</p>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="mt-2 font-mono text-sm">{field}: {clean}</motion.p>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-1 text-xs text-ink3">unknown dropped · evidence ≤ 160 characters</motion.p>
      </div>
    </div>
  );
}

function MergeScene({ src, alt, field, kept, other }: { src: string; alt: string; field: string; kept: string; other: string }) {
  const views = [
    { role: "Front", value: kept, agree: true },
    { role: "Back", value: kept, agree: true },
    { role: "Detail", value: other, agree: false },
  ];
  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-3">
        {views.map((view, i) => (
          <motion.div key={view.role} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.15 }} className={`rounded-xl border p-2 ${view.agree ? "border-line bg-bg" : "border-line bg-surface opacity-70"}`}>
            <Photo src={src} alt={`${alt}, ${view.role}`} className="h-16 w-full" />
            <b className="mt-1 block text-xs">{view.role}</b>
            <span className="text-[12px] text-ink2">{field}: {view.value}</span>
          </motion.div>
        ))}
      </div>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.55 }} className="mt-3 text-sm">
        Kept <b>{kept}</b>. The detail disagrees, so that view does not overwrite a full view.
      </motion.p>
    </div>
  );
}

function LabelScene({ evidence }: { evidence: string[] }) {
  const rows = evidence.length ? evidence : ["Evidence rows"];
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[140px_1fr]">
      <div className="rounded-xl border border-dashed border-line bg-bg p-3 text-center">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-md border border-line bg-surface font-mono text-[10px] text-ink3">LABEL</div>
        <p className="mt-2 text-[11px] text-ink3">second call · ≤ 1024 px</p>
      </div>
      <div>
        <p className="text-xs text-ink3">The product photo is not used for these rows.</p>
        <ul className="mt-2 grid gap-1.5">
          {rows.map((field, i) => (
            <motion.li key={field} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.08 }} className="flex items-center justify-between gap-2 rounded-lg bg-bg px-2 py-1.5 text-sm">
              <span>{field}</span>
              <span className="chip chip-human">label or supplier</span>
            </motion.li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function ExtractDiagram({
  src,
  alt,
  visual,
  evidence,
  examples,
}: {
  src: string;
  alt: string;
  visual: string[];
  evidence: string[];
  examples: string[];
}) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(!reduced);
  const frame = FRAMES[index];
  const field = visual.find((name) => /colour|color/i.test(name)) || visual[0] || "Field";
  const value = examples.find((name) => /blue|red|green|black|white|navy|gold|silver|brown|pink|grey|gray|beige|ivory/i.test(name)) || examples[0] || "value from the closed list";
  const other = examples.find((name) => name !== value) || "a different value";

  useEffect(() => {
    if (!playing || index >= FRAMES.length - 1) return;
    const t = setTimeout(() => setIndex((current) => current + 1), DWELL);
    return () => clearTimeout(t);
  }, [playing, index]);

  useEffect(() => {
    if (!playing || index < FRAMES.length - 1) return;
    const t = setTimeout(() => setPlaying(false), DWELL);
    return () => clearTimeout(t);
  }, [playing, index]);

  const jump = (next: number) => {
    setPlaying(false);
    setIndex(next);
  };

  const step = (delta: number) => {
    setPlaying(false);
    setIndex((current) => Math.min(FRAMES.length - 1, Math.max(0, current + delta)));
  };

  const toggle = () => {
    if (!playing && index >= FRAMES.length - 1) {
      setIndex(0);
      setPlaying(true);
      return;
    }
    setPlaying((on) => !on);
  };

  return (
    <div className="rounded-xl border border-line bg-surface p-3 sm:col-span-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Animated diagram · live model</p>
          <p className="mt-1 text-sm font-semibold text-ink">How a field value leaves this photo</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => step(-1)} disabled={index === 0}>
            <SkipBack size={16} /> Previous
          </button>
          <button type="button" className="btn" aria-pressed={playing} onClick={toggle}>
            {playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Pause" : index >= FRAMES.length - 1 ? "Play again" : "Play"}
          </button>
          <button type="button" className="btn" onClick={() => step(1)} disabled={index >= FRAMES.length - 1}>
            Next <SkipForward size={16} />
          </button>
          <button type="button" className="btn" onClick={() => { setIndex(0); setPlaying(true); }}>
            <RotateCcw size={16} /> Replay
          </button>
        </div>
      </div>

      <ol className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-7">
        {FRAMES.map((item, i) => {
          const on = i === index;
          const done = i < index;
          return (
            <li key={item.id} className="min-w-0">
              <button
                type="button"
                aria-current={on ? "step" : undefined}
                onClick={() => jump(i)}
                className={`flex w-full flex-col items-start gap-1 rounded-lg border px-1.5 py-1.5 text-left ${on ? "border-accent bg-accentSoft" : "border-line bg-bg"}`}
              >
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full font-mono text-[10px] ${done || on ? "bg-accent text-accentInk" : "bg-surface2 text-ink3"}`}>{i + 1}</span>
                <span className="block w-full truncate text-[11px] font-semibold">{item.short}</span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface2" aria-hidden>
        <motion.div
          key={`${index}-${playing}`}
          className="h-full bg-accent"
          initial={{ width: `${(index / FRAMES.length) * 100}%` }}
          animate={{ width: `${((playing ? index + 1 : index + 0.08) / FRAMES.length) * 100}%` }}
          transition={{ duration: playing ? DWELL / 1000 : 0.25, ease: "linear" }}
        />
      </div>

      <div className="mt-3 rounded-xl border border-line bg-bg/40 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold">{frame.title}</h3>
          <span className={`chip ${frame.actor === "Live model" ? "chip-llm" : ""}`}>{frame.actor}</span>
        </div>
        <div className="mt-3 min-h-[168px]">
          <AnimatePresence mode="wait">
            <motion.div key={frame.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28 }}>
              {frame.id === "schema" && <SchemaScene src={src} alt={alt} visual={visual} evidence={evidence} />}
              {frame.id === "intake" && <IntakeScene src={src} alt={alt} />}
              {frame.id === "quality" && <QualityScene />}
              {frame.id === "model" && <ModelScene src={src} alt={alt} field={field} value={value} />}
              {frame.id === "norm" && <NormaliseScene field={field} value={value} />}
              {frame.id === "merge" && <MergeScene src={src} alt={alt} field={field} kept={value} other={other} />}
              {frame.id === "label" && <LabelScene evidence={evidence} />}
            </motion.div>
          </AnimatePresence>
        </div>
        <p className="mt-3 text-sm text-ink2">{frame.body}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {frame.tools.map((tool) => <span key={tool} className="chip chip-src">{tool}</span>)}
        </div>
      </div>
      <p className="mt-2 text-[11px] text-ink3">Frame {index + 1} of {FRAMES.length}. Press Next to move one step. Click a stage to stop there. Play walks the live path for this photo.</p>
    </div>
  );
}
