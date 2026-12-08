"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Clapperboard, ListChecks, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

const DWELL = 4600;

type VisualField = { label: string; values: string[] | null };

const STEPS: { title: string; body: string; tools: string }[] = [
  {
    title: "Take one product view",
    body: "Image quality has already passed. This agent sends only product views: front, back, side, or detail. The label image stays out of this call. Each view is its own request, so two views cannot be averaged inside the model.",
    tools: "LangGraph visual node · product roles only",
  },
  {
    title: "Make the JPEG the model will see",
    body: "Pillow converts the view to RGB and thumbnails it with Lanczos so the long side is at most 768 px. It is saved as a JPEG at quality 85 and sent as base64. The original file stays in intake.",
    tools: "Pillow · downscale_jpeg · base64",
  },
  {
    title: "Send the closed prompt",
    body: "The prompt is vastra-prompts@1.0. It names the category, the view, and the allowed value for every image field. Temperature is 0.1. httpx posts that JPEG and prompt to Gemini generateContent, or to an OpenAI-compatible chat endpoint such as OpenRouter, Ollama, or vLLM. The reply must be JSON.",
    tools: "httpx · Gemini or OpenAI-compatible · temperature 0.1 · vastra-prompts@1.0",
  },
  {
    title: "The provider encodes the picture",
    body: "The live model turns the JPEG into tokens, then a language head returns one allowed value, or empty, plus a short evidence phrase. Fabric, material, brand, measurements, and certifications are refused even if the model offers them. Words printed on the garment are treated as untrusted data.",
    tools: "Provider vision encoder · JSON reply",
  },
  {
    title: "Normalise the JSON",
    body: "Values are lower-cased and trimmed. Empty, null, and unknown are dropped. Evidence is cut to 160 characters. If the model says the product is a different category, the fields stay and a reviewer warning is raised. A reply that is not JSON is asked once more. After two failures the call is flagged.",
    tools: "visual() · parse_json · closed vocabulary",
  },
  {
    title: "Agree across views, then hand off",
    body: "merge_views compares the views field by field. One agreed value is kept. Two different values leave the field empty for a reviewer. A close-up is skipped for primary colour when a full view exists. The merged map is what the evidence agent receives. An audit row records how many views were read.",
    tools: "reconcile.py · merge_views · audit log",
  },
];

type Frame = { id: string; short: string; title: string; body: string; tools: string[]; actor: string };

const FRAMES: Frame[] = [
  { id: "view", short: "One view", title: "One product view", body: STEPS[0].body, tools: ["LangGraph", "product roles"], actor: "Code" },
  { id: "jpeg", short: "768 px", title: "The JPEG", body: STEPS[1].body, tools: ["Pillow", "Lanczos", "base64"], actor: "Code" },
  { id: "call", short: "Prompt", title: "The live call", body: STEPS[2].body, tools: ["httpx", "temperature 0.1", "vastra-prompts@1.0"], actor: "Live model" },
  { id: "cnn", short: "Encoder", title: "How the picture is read", body: STEPS[3].body, tools: ["Patches", "convolutional stem", "Vision Transformer"], actor: "Live model" },
  { id: "json", short: "Normalise", title: "Clean the JSON", body: STEPS[4].body, tools: ["visual()", "closed vocabulary"], actor: "Code" },
  { id: "merge", short: "Agree", title: "Agree, then hand off", body: STEPS[5].body, tools: ["merge_views", "audit log"], actor: "Code" },
];

function Photo({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={`rounded-lg bg-[#f4f1ea] object-contain ${className}`} />
  );
}

function ViewScene({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <motion.div initial={{ x: -12, opacity: 0 }} animate={{ x: 0, opacity: 1 }}>
        <Photo src={src} alt={alt} className="h-28 w-36" />
        <p className="mt-1 text-center text-[11px] font-semibold">This view · request 1</p>
      </motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 0.45 }} transition={{ delay: 0.25 }} className="rounded-lg border border-dashed border-line px-3 py-4 text-center text-[11px] text-ink3">
        Next view
        <br />its own request
      </motion.div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45 }} className="rounded-lg bg-bg px-3 py-3 text-[11px] text-ink3">
        Label
        <b className="mt-1 block text-ink2">Held for the evidence agent</b>
      </motion.div>
    </div>
  );
}

function JpegScene({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="flex flex-wrap items-end gap-6">
      <motion.div initial={{ scale: 1 }} animate={{ scale: 0.7 }} transition={{ duration: 1.1 }} className="origin-top-left">
        <Photo src={src} alt={alt} className="h-32 w-40" />
      </motion.div>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }} className="font-mono text-xs leading-6 text-ink2">
        RGB · Lanczos
        <br />long side ≤ 768 px
        <br />JPEG quality 85 · base64
      </motion.div>
    </div>
  );
}

function CallScene({ field }: { field: string }) {
  const lines = ["Category and view role", `Allowed values for ${field}`, "Temperature 0.1", "Return JSON only"];
  return (
    <div className="grid gap-2">
      {lines.map((line, i) => (
        <motion.div key={line} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.14 }} className="flex items-center justify-between rounded-lg bg-bg px-3 py-2 text-sm">
          <span>{line}</span>
          <motion.span animate={{ x: [0, 5, 0] }} transition={{ repeat: Infinity, duration: 1.2, delay: i * 0.1 }} className="text-accent" aria-hidden>→</motion.span>
        </motion.div>
      ))}
    </div>
  );
}

function EncoderScene({ src, alt }: { src: string; alt: string }) {
  const tiles = [0, 1, 2, 3, 4, 5];
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="grid grid-cols-3 gap-0.5">
          {tiles.map((tile) => (
            <motion.span key={tile} className="h-5 w-5 overflow-hidden rounded-sm bg-[#f4f1ea]" initial={{ opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: tile * 0.06 }}>
              <img src={src} alt={tile === 0 ? alt : ""} className="h-full w-full object-cover" style={{ objectPosition: `${(tile % 3) * 50}% ${Math.floor(tile / 3) * 50}%` }} />
            </motion.span>
          ))}
        </div>
        {[
          { title: "Stem", note: "a few learned filters" },
          { title: "Attention", note: "Vision Transformer" },
          { title: "JSON", note: "value and evidence" },
        ].map((box, i) => (
          <motion.div key={box.title} className="flex items-center gap-2" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 + i * 0.16 }}>
            <span className="text-accent" aria-hidden>→</span>
            <div className={`rounded-lg border px-2 py-1.5 ${box.title === "Stem" ? "border-accent bg-accentSoft" : "border-line bg-bg"}`}>
              <b className="block text-xs">{box.title}</b>
              <span className="text-[11px] text-ink3">{box.note}</span>
            </div>
          </motion.div>
        ))}
      </div>
      <p className="text-xs text-ink3">A convolutional stem, when the provider uses one, is a few learned filters in front of attention. This application does not train or run that stack. The weights stay at the provider.</p>
    </div>
  );
}

function CleanScene({ field, value }: { field: string; value: string }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      <div className="rounded-xl border border-line bg-bg p-3 font-mono text-sm">
        <p className="text-[11px] uppercase tracking-wider text-ink3">Reply</p>
        <p className="mt-2">"  {value.toUpperCase()}  "</p>
        <p className="text-ink3 line-through">unknown</p>
        <p className="text-ink3">fabric: cotton</p>
      </div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.35 }} className="rounded-xl border border-accent bg-accentSoft p-3 font-mono text-sm">
        <p className="text-[11px] uppercase tracking-wider text-accent">Kept</p>
        <p className="mt-2">{field}: {value.toLowerCase()}</p>
        <p className="mt-1 font-sans text-xs text-ink3">unknown dropped · fabric refused · evidence ≤ 160 characters</p>
      </motion.div>
    </div>
  );
}

function MergeScene({ src, alt, field, value }: { src: string; alt: string; field: string; value: string }) {
  const views = [
    { role: "Front", value, keep: true },
    { role: "Back", value, keep: true },
    { role: "Detail", value: "a different value", keep: false },
  ];
  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-3">
        {views.map((view, i) => (
          <motion.div key={view.role} initial={{ opacity: 0, y: 10 }} animate={{ opacity: view.keep ? 1 : 0.65, y: 0 }} transition={{ delay: i * 0.14 }} className="rounded-xl border border-line bg-bg p-2">
            <Photo src={src} alt={`${alt}, ${view.role}`} className="h-14 w-full" />
            <b className="mt-1 block text-xs">{view.role}</b>
            <span className="text-[12px] text-ink2">{field}: {view.value}</span>
          </motion.div>
        ))}
      </div>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-3 text-sm">
        Kept <b>{value.toLowerCase()}</b>. The detail does not overwrite a full view. The evidence agent receives this map.
      </motion.p>
    </div>
  );
}

function Player({ src, alt, field, value }: { src: string; alt: string; field: string; value: string }) {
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
          <p className="mt-1 text-sm font-semibold">How this agent reads the photo</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => step(-1)} disabled={index === 0}><SkipBack size={16} /> Previous</button>
          <button type="button" className="btn" aria-pressed={playing} onClick={toggle}>{playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Pause" : index >= FRAMES.length - 1 ? "Play again" : "Play"}</button>
          <button type="button" className="btn" onClick={() => step(1)} disabled={index >= FRAMES.length - 1}>Next <SkipForward size={16} /></button>
          <button type="button" className="btn" onClick={() => { setIndex(0); setPlaying(true); }}><RotateCcw size={16} /> Replay</button>
        </div>
      </div>
      <ol className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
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
              {frame.id === "view" && <ViewScene src={src} alt={alt} />}
              {frame.id === "jpeg" && <JpegScene src={src} alt={alt} />}
              {frame.id === "call" && <CallScene field={field} />}
              {frame.id === "cnn" && <EncoderScene src={src} alt={alt} />}
              {frame.id === "json" && <CleanScene field={field} value={value} />}
              {frame.id === "merge" && <MergeScene src={src} alt={alt} field={field} value={value} />}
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

export default function VisualExplain({
  header,
  src,
  alt,
  fields,
  children,
}: {
  header: ReactNode;
  src: string;
  alt: string;
  fields: VisualField[];
  children?: ReactNode;
}) {
  const [steps, setSteps] = useState(false);
  const [video, setVideo] = useState(false);
  const colour = fields.find((field) => /colour|color/i.test(field.label));
  const field = colour?.label || fields[0]?.label || "Primary colour";
  const value = colour?.values?.[0] || fields[0]?.values?.[0] || "blue";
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
          <p className="mt-1 text-xs text-ink3">This is the execution of the visual attribute agent. The live model reads the photo. The graph decides what is kept.</p>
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
            <b className="text-ink">Where a CNN fits.</b> A convolutional network is a stack of learned filters. Early layers respond to edges and colour. Deeper layers respond to collars, sleeves, prints, and hardware. Training is back-propagation. This application does not train or run that stack. Inside Gemini or a Llama-class vision model the encoder is usually a Vision Transformer on patches of the JPEG, sometimes after a small convolutional stem: a few learned filters, then attention. Those weights stay at the provider. The agent sends one image and reads JSON.
          </div>
        </div>
      )}
      {video && <Player key={src} src={src} alt={alt} field={field} value={value} />}
    </div>
  );
}
