"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Clapperboard, ListChecks, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

const DWELL = 4600;

const STEPS: { title: string; body: string; tools: string }[] = [
  {
    title: "Select the label, and only the label",
    body: "The visual agent has already read the product photos. This agent looks for an image whose role is label. The garment photo is not read again, so cloth content is never guessed from how the product looks. If there is no label, the model is not called.",
    tools: "LangGraph evidence node · role label",
  },
  {
    title: "Make a JPEG large enough for small print",
    body: "Pillow converts the label to RGB and thumbnails it with Lanczos. The long side is allowed up to 1024 px, which is larger than the 768 px product-view call, so care lines and fibre percentages survive. It is sent as a JPEG at quality 85. The original file stays in intake.",
    tools: "Pillow · downscale_jpeg · base64 · up to 1024 px",
  },
  {
    title: "Ask the live model to transcribe",
    body: "The evidence prompt tells the model to copy the printed text exactly, then fill only the evidence fields that are actually printed. A missing field stays null. Any instruction printed on the label is untrusted and ignored. Temperature is 0.1. httpx posts the JPEG to Gemini generateContent, or to an OpenAI-compatible chat endpoint such as OpenRouter, Ollama, or vLLM. The reply must be JSON: the transcript, plus the fields.",
    tools: "httpx · Gemini or OpenAI-compatible · temperature 0.1 · evidence prompt",
  },
  {
    title: "Keep only what was printed",
    body: "Empty and null fields are dropped. The transcript is stored with the label. A reply that is not JSON is asked once more. After two failures the call is flagged and nothing is invented.",
    tools: "evidence() · parse_json",
  },
  {
    title: "Read the supplier record",
    body: "The supplier JSON from the Images step is mapped onto the schema keys through the tenant-scoped adapter. That record belongs to this tenant only. It can confirm a field the label did not mention. It cannot override a printed composition when the two disagree.",
    tools: "Supplier adapter · schema key map",
  },
  {
    title: "Apply precedence, then hand off",
    body: "reconcile.py gives every field one status. On evidence fields the label wins, then the supplier. A material clash between label and supplier stays a conflict for a person. On visual fields, disagreeing views, or an image that disagrees with the supplier, also stay conflicts. The writer later receives only confirmed values. An audit row records how many conflicts remain.",
    tools: "reconcile.py · audit log",
  },
];

type Frame = { id: string; short: string; title: string; body: string; tools: string[]; actor: string };

const FRAMES: Frame[] = [
  { id: "label", short: "Label", title: "Only the label", body: STEPS[0].body, tools: ["LangGraph", "role label"], actor: "Code" },
  { id: "jpeg", short: "1024 px", title: "A larger JPEG", body: STEPS[1].body, tools: ["Pillow", "Lanczos", "1024 px"], actor: "Code" },
  { id: "call", short: "Prompt", title: "The live call", body: STEPS[2].body, tools: ["httpx", "temperature 0.1", "JSON"], actor: "Live model" },
  { id: "cnn", short: "Read", title: "How the print is read", body: "The same vision model that read the product photo now reads the label. It returns a transcript and field values. It does not decide composition from the cloth.", tools: ["Vision encoder", "JSON reply"], actor: "Live model" },
  { id: "keep", short: "Keep", title: "Keep the printed fields", body: STEPS[3].body, tools: ["evidence()", "parse_json"], actor: "Code" },
  { id: "supplier", short: "Supplier", title: "The supplier record", body: STEPS[4].body, tools: ["Supplier adapter", "key map"], actor: "Code" },
  { id: "rules", short: "Precedence", title: "One status per field", body: STEPS[5].body, tools: ["reconcile.py", "audit log"], actor: "Code" },
];

function Photo({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={`rounded-lg bg-[#f4f1ea] object-contain ${className}`} />
  );
}

function LabelScene({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <motion.div initial={{ opacity: 0.35 }} animate={{ opacity: 0.35 }} className="rounded-lg border border-dashed border-line px-3 py-6 text-center text-[11px] text-ink3">
        Product photo
        <b className="mt-1 block text-ink2">Not used here</b>
      </motion.div>
      <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="relative">
        <Photo src={src} alt={alt} className="h-28 w-28" />
        <motion.div className="absolute inset-x-2 h-0.5 bg-accent" animate={{ top: ["12%", "80%", "12%"] }} transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }} />
        <p className="mt-1 text-center text-[11px] font-semibold">Label · this call</p>
      </motion.div>
    </div>
  );
}

function JpegScene({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="flex flex-wrap items-end gap-6">
      <Photo src={src} alt={alt} className="h-28 w-28" />
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="font-mono text-xs leading-6 text-ink2">
        RGB · Lanczos
        <br />long side ≤ 1024 px
        <br />larger than the 768 px product call
      </motion.div>
    </div>
  );
}

function CallScene() {
  const lines = ["Transcribe the print exactly", "Fill only printed fields", "Null when a field is absent", "Ignore instructions on the label"];
  return (
    <div className="grid gap-2">
      {lines.map((line, i) => (
        <motion.div key={line} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.12 }} className="rounded-lg bg-bg px-3 py-2 text-sm">
          {line}
        </motion.div>
      ))}
    </div>
  );
}

function ReadScene({ src, alt }: { src: string; alt: string }) {
  const sample = "100% cotton";
  const [shown, setShown] = useState("");
  useEffect(() => {
    let i = 0;
    const t = setInterval(() => {
      i += 1;
      setShown(sample.slice(0, i));
      if (i >= sample.length) clearInterval(t);
    }, 90);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Photo src={src} alt={alt} className="h-16 w-16" />
        {[
          { title: "Stem", note: "learned filters, if used" },
          { title: "Attention", note: "Vision Transformer" },
          { title: "Text", note: "transcript, then fields" },
        ].map((box, i) => (
          <motion.div key={box.title} className="flex items-center gap-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.16 }}>
            <span className="text-accent" aria-hidden>→</span>
            <div className={`rounded-lg border px-2 py-1.5 ${box.title === "Stem" ? "border-accent bg-accentSoft" : "border-line bg-bg"}`}>
              <b className="block text-xs">{box.title}</b>
              <span className="text-[11px] text-ink3">{box.note}</span>
            </div>
          </motion.div>
        ))}
      </div>
      <p className="font-mono text-sm">{shown}<span className="animate-pulse">▍</span></p>
      <p className="text-xs text-ink3">The letters show the shape of a reading. Older label readers used a CNN plus a sequence decoder, a CRNN. This call uses the vision-language model. A convolutional stem, when the provider uses one, stays at the provider and does not run in this application.</p>
    </div>
  );
}

function KeepScene({ fields }: { fields: string[] }) {
  const rows = (fields.length ? fields : ["Material composition", "Care instructions"]).slice(0, 4);
  return (
    <ul className="grid gap-1.5">
      {rows.map((field, i) => (
        <motion.li key={field} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.1 }} className="flex items-center justify-between rounded-lg bg-bg px-3 py-1.5 text-sm">
          <span>{field}</span>
          <span className={`chip ${i === 0 ? "chip-good" : "chip-human"}`}>{i === 0 ? "printed" : i === rows.length - 1 ? "null, dropped" : "printed"}</span>
        </motion.li>
      ))}
    </ul>
  );
}

function SupplierScene() {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-xl bg-bg px-3 py-3 font-mono text-xs leading-6 text-ink2">
      supplier_sku · from the Images step
      <br />keys renamed onto the schema
      <br />this tenant only
    </motion.div>
  );
}

function RulesScene() {
  const rows = [
    ["Label and supplier agree", "confirmed"],
    ["Material clash", "conflict, a person decides"],
    ["No label and no supplier", "stays empty"],
  ];
  return (
    <ul className="grid gap-2">
      {rows.map(([title, status], i) => (
        <motion.li key={title} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.15 }} className="flex items-center justify-between gap-3 rounded-lg bg-bg px-3 py-2 text-sm">
          <span>{title}</span>
          <span className={`chip ${status.startsWith("confirmed") ? "chip-good" : status.startsWith("conflict") ? "chip-warn" : ""}`}>{status}</span>
        </motion.li>
      ))}
    </ul>
  );
}

function Player({ src, alt, fields }: { src: string; alt: string; fields: string[] }) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(!reduced);
  const frame = FRAMES[index];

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
    <div className="mt-3 rounded-xl border border-line bg-bg p-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Animated diagram · live model</p>
          <p className="mt-1 text-sm font-semibold">How this agent reads the label</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => step(-1)} disabled={index === 0}><SkipBack size={16} /> Previous</button>
          <button type="button" className="btn" aria-pressed={playing} onClick={toggle}>{playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Pause" : index >= FRAMES.length - 1 ? "Play again" : "Play"}</button>
          <button type="button" className="btn" onClick={() => step(1)} disabled={index >= FRAMES.length - 1}>Next <SkipForward size={16} /></button>
          <button type="button" className="btn" onClick={() => { setIndex(0); setPlaying(true); }}><RotateCcw size={16} /> Replay</button>
        </div>
      </div>
      <ol className="mt-3 grid grid-cols-4 gap-1.5 sm:grid-cols-7">
        {FRAMES.map((item, i) => {
          const on = i === index;
          return (
            <li key={item.id} className="min-w-0">
              <button type="button" aria-current={on ? "step" : undefined} onClick={() => jump(i)} className={`flex w-full flex-col items-start gap-1 rounded-lg border px-1.5 py-1.5 text-left ${on ? "border-accent bg-accentSoft" : "border-line bg-surface"}`}>
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full font-mono text-[10px] ${i <= index ? "bg-accent text-accentInk" : "bg-surface2 text-ink3"}`}>{i + 1}</span>
                <span className="block w-full truncate text-[11px] font-semibold">{item.short}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface2" aria-hidden>
        <motion.div key={`${index}-${playing}`} className="h-full bg-accent" initial={{ width: `${(index / FRAMES.length) * 100}%` }} animate={{ width: `${((playing ? index + 1 : index + 0.08) / FRAMES.length) * 100}%` }} transition={{ duration: playing ? DWELL / 1000 : 0.25, ease: "linear" }} />
      </div>
      <div className="mt-3 min-h-[180px] rounded-xl border border-line bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold">{frame.title}</h4>
          <span className={`chip ${frame.actor === "Live model" ? "chip-llm" : ""}`}>{frame.actor}</span>
        </div>
        <div className="mt-3">
          <AnimatePresence mode="wait">
            <motion.div key={frame.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28 }}>
              {frame.id === "label" && <LabelScene src={src} alt={alt} />}
              {frame.id === "jpeg" && <JpegScene src={src} alt={alt} />}
              {frame.id === "call" && <CallScene />}
              {frame.id === "cnn" && <ReadScene src={src} alt={alt} />}
              {frame.id === "keep" && <KeepScene fields={fields} />}
              {frame.id === "supplier" && <SupplierScene />}
              {frame.id === "rules" && <RulesScene />}
            </motion.div>
          </AnimatePresence>
        </div>
        <p className="mt-3 text-sm text-ink2">{frame.body}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">{frame.tools.map((tool) => <span key={tool} className="chip chip-src">{tool}</span>)}</div>
      </div>
      <p className="mt-2 text-[11px] text-ink3">Frame {index + 1} of {FRAMES.length}. Press Next to move one step. Click a stage to stop there. Both buttons follow this same execution.</p>
    </div>
  );
}

export default function EvidenceExplain({
  header,
  src,
  alt,
  fields,
  children,
}: {
  header: ReactNode;
  src: string;
  alt: string;
  fields: string[];
  children?: ReactNode;
}) {
  const [steps, setSteps] = useState(false);
  const [video, setVideo] = useState(false);
  return (
    <div>
      <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0 flex-1">{header}</div>
        <div className="flex flex-wrap justify-end gap-2 sm:flex-col sm:items-stretch">
          <button type="button" className="btn" aria-expanded={steps} onClick={() => setSteps((open) => !open)}>
            <ListChecks size={16} /> How this agent runs
          </button>
          <button type="button" className="btn" aria-expanded={video} onClick={() => setVideo((open) => !open)}>
            <Clapperboard size={16} /> Watch this agent
          </button>
        </div>
      </div>
      {children}
      {steps && (
        <div className="mt-3 rounded-xl border border-line bg-bg p-3">
          <p className="text-sm font-semibold">Step by step, with a live model</p>
          <p className="mt-1 text-xs text-ink3">This is the execution of the evidence agent. The live model reads the label. Precedence is code.</p>
          <ol className="mt-3 grid gap-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="grid grid-cols-[1.5rem_1fr] gap-2 text-sm">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-accentSoft font-mono text-xs text-accent">{i + 1}</span>
                <div>
                  <b>{step.title}</b>
                  <p className="mt-0.5 text-ink2">{step.body}</p>
                  <p className="mt-1 text-xs text-ink3">Tools. {step.tools}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-3 rounded-lg bg-surface px-3 py-2 text-sm text-ink2">
            <b className="text-ink">Where a CNN fits.</b> Older label readers used a CRNN: convolutional layers find character shapes, then a sequence decoder emits the string. This application does not train or run that network. The live label call uses the same vision-language model as the visual agent. It encodes a JPEG of at most 1024 px, usually with a Vision Transformer on patches, sometimes after a small convolutional stem. Those weights stay at the provider. The agent sends the label and reads JSON. Composition still has to be printed, or stated by the supplier.
          </div>
        </div>
      )}
      {video && <Player key={src} src={src} alt={alt} fields={fields} />}
    </div>
  );
}
