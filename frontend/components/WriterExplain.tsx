"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Clapperboard, ListChecks, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

const DWELL = 4600;

const STEPS: { title: string; body: string; tools: string }[] = [
  {
    title: "Take only confirmed facts",
    body: "The evidence agent has already given every field a status. This agent copies rows that are confirmed and have a value. Conflicts, review rows, and unknowns stay out of the prompt and are named in the log. A fibre the label and the supplier disagree on cannot appear in the title as if it were settled.",
    tools: "confirmed_facts · reconcile rows",
  },
  {
    title: "Build the channel prompt",
    body: "The prompt names the category, the destination channel, the title limit, the exact bullet count, a description of 40 to 80 words, and 6 to 10 tags. The tenant's prohibited claims are listed and forbidden. The facts travel as JSON. No photograph is attached.",
    tools: "writer prompt · vastra-prompts@1.0 · channel policy",
  },
  {
    title: "Call the text model",
    body: "httpx posts that prompt, with no image, at temperature 0.1. The same gateway used for vision calls Gemini generateContent, or an OpenAI-compatible chat endpoint such as OpenRouter, Ollama, or vLLM. The reply must be JSON: title, bullets, description, and tags. A reply that is not JSON is asked once more.",
    tools: "httpx · temperature 0.1 · text model",
  },
  {
    title: "Replace an empty title in code",
    body: "If the model returns no title, template_writer discards that reply. It builds the title, bullets, description, and tags by placing the confirmed facts into the channel shape, then pads with neutral lines. It cannot mention a material that is not in the facts.",
    tools: "template_writer · validation.py",
  },
  {
    title: "Hand the draft to validation",
    body: "The writer does not publish. Validation scores the draft next, and can repair it at most twice. An audit row records that a draft was generated. On the finalize page this same text call runs again, on the facts a person approved.",
    tools: "LangGraph · audit log",
  },
];

type Frame = { id: string; short: string; title: string; body: string; tools: string[]; actor: string };

const FRAMES: Frame[] = [
  { id: "facts", short: "Facts", title: "Confirmed facts only", body: STEPS[0].body, tools: ["confirmed_facts"], actor: "Code" },
  { id: "prompt", short: "Prompt", title: "The channel prompt", body: STEPS[1].body, tools: ["vastra-prompts@1.0", "channel policy"], actor: "Code" },
  { id: "model", short: "Model", title: "The text call", body: STEPS[2].body, tools: ["httpx", "temperature 0.1"], actor: "Live model" },
  { id: "fallback", short: "Fallback", title: "Empty title, then code", body: STEPS[3].body, tools: ["template_writer"], actor: "Code" },
  { id: "hand", short: "Hand off", title: "Validation receives the draft", body: STEPS[4].body, tools: ["LangGraph", "audit log"], actor: "Code" },
];

function FactsScene() {
  const kept = ["Primary colour: blue", "Pattern: floral print", "Neckline: round neck"];
  const held = ["Sleeve length", "Material"];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <p className="text-[11px] uppercase tracking-wider text-ink3">Into the prompt</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {kept.map((fact, i) => (
            <motion.span key={fact} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.12 }} className="chip chip-good">{fact}</motion.span>
          ))}
        </div>
      </div>
      <div>
        <p className="text-[11px] uppercase tracking-wider text-ink3">Held back</p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {held.map((fact, i) => (
            <motion.span key={fact} initial={{ opacity: 0 }} animate={{ opacity: 0.7 }} transition={{ delay: 0.3 + i * 0.1 }} className="chip chip-warn">{fact}</motion.span>
          ))}
        </div>
      </div>
    </div>
  );
}

function PromptScene() {
  const lines = ["Title within the channel limit", "Exact bullet count", "Prohibited claims forbidden", "Facts as JSON · no photo"];
  return (
    <div className="grid gap-2">
      {lines.map((line, i) => (
        <motion.div key={line} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.12 }} className="rounded-lg bg-bg px-3 py-2 text-sm">{line}</motion.div>
      ))}
    </div>
  );
}

function ModelScene({ model }: { model: string }) {
  const title = "Blue floral kurta";
  const [shown, setShown] = useState("");
  useEffect(() => {
    let i = 0;
    const t = setInterval(() => {
      i += 1;
      setShown(title.slice(0, i));
      if (i >= title.length) clearInterval(t);
    }, 70);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="rounded-lg border border-dashed border-line px-3 py-3 text-center text-[11px] text-ink3 line-through">Photo</div>
        <motion.span className="text-accent" animate={{ x: [0, 4, 0] }} transition={{ repeat: Infinity, duration: 1.2 }} aria-hidden>→</motion.span>
        <div className="rounded-lg border border-accent bg-accentSoft px-3 py-2">
          <b className="block text-xs">{model}</b>
          <span className="text-[11px] text-ink3">text tokens only</span>
        </div>
        <motion.span className="text-accent" animate={{ x: [0, 4, 0] }} transition={{ repeat: Infinity, duration: 1.2, delay: 0.2 }} aria-hidden>→</motion.span>
        <div className="font-mono text-sm">{shown}<span className="animate-pulse">▍</span></div>
      </div>
      <p className="text-xs text-ink3">A CNN needs pixels. This request has none, so no convolutional stem runs. The live writer is a language model: attention over the instructions and the facts. The weights stay at the provider.</p>
    </div>
  );
}

function FallbackScene() {
  const lines = ["Title from the confirmed colour and category", "Bullets from confirmed fields", "Neutral lines pad the channel count"];
  return (
    <ul className="grid gap-2">
      {lines.map((line, i) => (
        <motion.li key={line} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.16 }} className="rounded-lg bg-bg px-3 py-2 text-sm">{line}</motion.li>
      ))}
    </ul>
  );
}

function HandScene({ model }: { model: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-lg bg-bg px-3 py-2">Draft from {model}</motion.div>
      <span className="text-accent" aria-hidden>→</span>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }} className="rounded-lg border border-line px-3 py-2">Validation · no new model call</motion.div>
    </div>
  );
}

function Player({ model }: { model: string }) {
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
          <p className="mt-1 text-sm font-semibold">How this agent writes the listing</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn" onClick={() => step(-1)} disabled={index === 0}><SkipBack size={16} /> Previous</button>
          <button type="button" className="btn" aria-pressed={playing} onClick={toggle}>{playing ? <Pause size={16} /> : <Play size={16} />} {playing ? "Pause" : index >= FRAMES.length - 1 ? "Play again" : "Play"}</button>
          <button type="button" className="btn" onClick={() => step(1)} disabled={index >= FRAMES.length - 1}>Next <SkipForward size={16} /></button>
          <button type="button" className="btn" onClick={() => { setIndex(0); setPlaying(true); }}><RotateCcw size={16} /> Replay</button>
        </div>
      </div>
      <ol className="mt-3 grid grid-cols-3 gap-1.5 sm:grid-cols-5">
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
      <div className="mt-3 min-h-[168px] rounded-xl border border-line bg-surface p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-bold">{frame.title}</h4>
          <span className={`chip ${frame.actor === "Live model" ? "chip-llm" : ""}`}>{frame.actor === "Live model" ? model : frame.actor}</span>
        </div>
        <div className="mt-3">
          <AnimatePresence mode="wait">
            <motion.div key={frame.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28 }}>
              {frame.id === "facts" && <FactsScene />}
              {frame.id === "prompt" && <PromptScene />}
              {frame.id === "model" && <ModelScene model={model} />}
              {frame.id === "fallback" && <FallbackScene />}
              {frame.id === "hand" && <HandScene model={model} />}
            </motion.div>
          </AnimatePresence>
        </div>
        <p className="mt-3 text-sm text-ink2">{frame.body}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">{frame.tools.map((tool) => <span key={tool} className="chip chip-src">{tool}</span>)}</div>
      </div>
      <p className="mt-2 text-[11px] text-ink3">Frame {index + 1} of {FRAMES.length}. Press Next to move one step. Click a stage to stop there. The model on this page is {model}.</p>
    </div>
  );
}

export default function WriterExplain({ header, model, children }: { header: ReactNode; model: string; children?: ReactNode }) {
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
          <p className="mt-1 text-xs text-ink3">This is the execution of the catalogue writer. The live model is {model}. It receives facts, not the photograph.</p>
          <ol className="mt-3 grid gap-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="grid grid-cols-[1.5rem_1fr] gap-2 text-sm">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-accentSoft font-mono text-xs text-accent">{i + 1}</span>
                <div>
                  <b>{step.title}</b>
                  <p className="mt-0.5 text-ink2">{step.body}{i === 2 ? ` The model is ${model}.` : ""}</p>
                  <p className="mt-1 text-xs text-ink3">Tools. {step.tools}</p>
                </div>
              </li>
            ))}
          </ol>
          <div className="mt-3 rounded-lg bg-surface px-3 py-2 text-sm text-ink2">
            <b className="text-ink">Where a CNN fits.</b> A convolutional network reads pixels with learned filters. This call sends no image, so no CNN and no convolutional stem run. {model} is used as a language model: attention mixes the instruction tokens with the fact tokens and writes the listing. Those weights stay at the provider. This application reads the JSON.
          </div>
        </div>
      )}
      {video && <Player model={model} />}
    </div>
  );
}
