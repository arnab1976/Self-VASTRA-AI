"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Clapperboard, ListChecks, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

const DWELL = 4600;

const STEPS: { title: string; body: string; tools: string }[] = [
  {
    title: "Open the file intake accepted",
    body: "Intake already checked the signature, decoded the pixels with Pillow, and dropped EXIF. This node opens that cleaned file. A live model is not called for the quality verdict.",
    tools: "Pillow · cleaned file from intake",
  },
  {
    title: "Make a 512 px working copy",
    body: "The picture is converted to RGB and thumbnailed so the long side is at most 512 px, with bilinear resampling. The score does not depend on how large the original file was.",
    tools: "Pillow thumbnail · NumPy array",
  },
  {
    title: "Score sharpness with one fixed kernel",
    body: "Luma is 0.299 R + 0.587 G + 0.114 B. A 3×3 kernel, centre 4 and the four neighbours −1, slides over every pixel. Sharpness is the variance of that response. Under 4 fails. Under 40 warns. These four weights never change.",
    tools: "NumPy · one fixed Laplacian convolution",
  },
  {
    title: "Measure the background and the product",
    body: "A border band, 4% of the short side, estimates the backdrop. Plain and light means border luma above 200 and a standard deviation under 22. A pixel counts as product when its colour differs from the border mean by more than 60. Coverage is that share of the frame.",
    tools: "NumPy · channel coverage rule",
  },
  {
    title: "Name the dominant colours",
    body: "Product pixels, at most 6,000 of them, are clustered with k-means, k = 3, for 10 iterations. Each centroid is named by the nearest colour in a fixed CIELAB palette. With a live model these names stay on the quality record. They do not fill Primary colour. The vision model does that on the next node.",
    tools: "k-means · CIELAB · fixed palette",
  },
  {
    title: "Apply the channel policy",
    body: "Long edge, aspect, plain background, coverage and brightness are compared with the destination channel. A long edge under 60% of the channel minimum fails. A failed product photo stops the graph before any live call, unless a reviewer override is on. That override is written to the audit log.",
    tools: "Channel policy · LangGraph route · audit log",
  },
];

type Frame = { id: string; short: string; title: string; body: string; tools: string[]; actor: string };

const FRAMES: Frame[] = [
  { id: "open", short: "File", title: "Open the intake file", body: STEPS[0].body, tools: ["Pillow", "cleaned file"], actor: "Code" },
  { id: "copy", short: "512 px", title: "Working copy", body: STEPS[1].body, tools: ["Pillow", "NumPy"], actor: "Code" },
  { id: "sharp", short: "Sharpness", title: "One fixed Laplacian", body: STEPS[2].body, tools: ["NumPy", "Laplacian kernel"], actor: "Code" },
  { id: "frame", short: "Frame", title: "Background and coverage", body: STEPS[3].body, tools: ["NumPy", "coverage rule"], actor: "Code" },
  { id: "colour", short: "Colour", title: "k-means, k = 3", body: STEPS[4].body, tools: ["k-means", "CIELAB"], actor: "Code" },
  { id: "policy", short: "Policy", title: "Channel verdict", body: STEPS[5].body, tools: ["Channel policy", "LangGraph"], actor: "Code" },
  {
    id: "cnn",
    short: "Live model",
    title: "Where a CNN fits",
    body: "This node still does not run a network. After a pass, the visual agent sends a JPEG of at most 768 px to the live model. The provider encodes it, usually with a Vision Transformer on patches, sometimes after a small convolutional stem. That stem is the CNN-shaped part. Its weights stay at the provider, and it does not rescore sharpness.",
    tools: ["Gemini or OpenAI-compatible", "convolutional stem", "Vision Transformer"],
    actor: "Live model, next node",
  },
];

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
  { r: 4, c: 1 },
];

const DOTS = [
  { colour: "#1d4e89", from: [8, 18], to: [28, 36] },
  { colour: "#1d4e89", from: [70, 8], to: [40, 28] },
  { colour: "#1d4e89", from: [24, 70], to: [34, 48] },
  { colour: "#e7e1d6", from: [120, 20], to: [108, 40] },
  { colour: "#e7e1d6", from: [150, 78], to: [118, 52] },
  { colour: "#c4a15a", from: [90, 90], to: [78, 78] },
  { colour: "#c4a15a", from: [40, 100], to: [70, 86] },
];

function Photo({ src, alt, className = "" }: { src: string; alt: string; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={`rounded-lg bg-[#f4f1ea] object-contain ${className}`} />
  );
}

function responseAt(r: number, c: number) {
  const at = (y: number, x: number) => LUMA[y]?.[x] ?? LUMA[r][c];
  return Math.abs(4 * LUMA[r][c] - at(r - 1, c) - at(r + 1, c) - at(r, c - 1) - at(r, c + 1));
}

function OpenScene({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[160px_1fr]">
      <div className="relative overflow-hidden rounded-lg">
        <Photo src={src} alt={alt} className="aspect-[4/3] w-full" />
        <motion.div className="absolute inset-x-0 h-0.5 bg-accent" animate={{ top: ["0%", "100%", "0%"] }} transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }} />
      </div>
      <div className="font-mono text-xs leading-6 text-ink2">
        <div>Pillow · open RGB</div>
        <div>EXIF already dropped</div>
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>live model · not called</motion.div>
      </div>
    </div>
  );
}

function CopyScene({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="flex flex-wrap items-end gap-6">
      <motion.div initial={{ scale: 1 }} animate={{ scale: 0.72 }} transition={{ duration: 1.1 }} className="origin-top-left">
        <Photo src={src} alt={alt} className="h-32 w-40" />
      </motion.div>
      <motion.div initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 }} className="rounded-xl bg-bg px-3 py-2 font-mono text-xs text-ink2">
        long side ≤ 512 px
        <br />bilinear resample
        <br />NumPy float array
      </motion.div>
    </div>
  );
}

function SharpScene() {
  const [spot, setSpot] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setSpot((n) => (n + 1) % SCAN.length), 650);
    return () => clearInterval(t);
  }, []);
  const cell = SCAN[spot];
  const score = responseAt(cell.r, cell.c);
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[auto_1fr]">
      <div className="grid grid-cols-6 gap-1" aria-hidden>
        {LUMA.flatMap((row, r) => row.map((value, c) => {
          const center = r === cell.r && c === cell.c;
          const arm = !center && Math.abs(r - cell.r) + Math.abs(c - cell.c) === 1;
          return (
            <motion.span
              key={`${r}-${c}`}
              animate={{ scale: center ? 1.12 : 1 }}
              className={`grid h-5 w-5 place-items-center rounded-sm text-[8px] ${center ? "ring-2 ring-accent" : ""} ${arm ? "ring-1 ring-accent/70" : ""}`}
              style={{ background: `rgb(${value},${value},${value})`, color: value > 140 ? "#241c17" : "#f6f1ea" }}
            >
              {center ? "4" : arm ? "−1" : ""}
            </motion.span>
          );
        }))}
      </div>
      <div>
        <p className="font-mono text-sm">variance sample · {score}</p>
        <motion.div className="mt-2 h-2 overflow-hidden rounded-full bg-surface2" aria-hidden>
          <motion.div className="h-full bg-accent" animate={{ width: `${Math.min(100, score)}%` }} />
        </motion.div>
        <p className="mt-2 text-xs text-ink3">The window keeps moving. Under 4 fails, under 40 warns. One kernel, not a trained stack.</p>
      </div>
    </div>
  );
}

function FrameScene({ src, alt }: { src: string; alt: string }) {
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[160px_1fr]">
      <div className="relative">
        <Photo src={src} alt={alt} className="aspect-[4/3] w-full" />
        <motion.div className="pointer-events-none absolute inset-[8%] rounded-md border-2 border-accent" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} />
        <motion.div className="pointer-events-none absolute inset-0 rounded-lg ring-8 ring-accent/40" initial={{ opacity: 0 }} animate={{ opacity: [0, 1, 0.7] }} transition={{ duration: 1.2 }} />
      </div>
      <div className="text-sm text-ink2">
        <p>Border band · 4%</p>
        <p className="mt-1">Plain backdrop · luma &gt; 200 and std &lt; 22</p>
        <p className="mt-1">Product pixel · RGB distance &gt; 60</p>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-surface2">
          <motion.div className="h-full bg-accent" initial={{ width: 0 }} animate={{ width: "62%" }} transition={{ duration: 1.1 }} />
        </div>
        <p className="mt-1 text-xs text-ink3">The bar shows the method. Your file’s coverage is written when the node runs.</p>
      </div>
    </div>
  );
}

function ColourScene() {
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[220px_1fr]">
      <div className="relative h-36 rounded-xl bg-bg">
        {DOTS.map((dot, i) => (
          <motion.span
            key={i}
            className="absolute h-3.5 w-3.5 rounded-full border border-black/10"
            style={{ background: dot.colour }}
            initial={{ x: dot.from[0], y: dot.from[1] }}
            animate={{ x: dot.to[0], y: dot.to[1] }}
            transition={{ duration: 1.15, delay: i * 0.05 }}
          />
        ))}
      </div>
      <div>
        <p className="text-sm text-ink2">Three centroids move toward dense colours for ten iterations, then take the nearest palette name in CIELAB.</p>
        <div className="mt-3 flex gap-2">
          {["Blue", "Ivory", "Gold"].map((name, i) => (
            <motion.span key={name} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.7 + i * 0.12 }} className="chip">{name}</motion.span>
          ))}
        </div>
      </div>
    </div>
  );
}

function PolicyScene() {
  const rows = [
    ["Long edge", "against the channel minimum"],
    ["Sharpness", "fail under 4 · warn under 40"],
    ["Aspect, background, coverage", "channel rules, skipped for a label"],
    ["Route", "pass continues · a failed product photo stops before the model"],
  ];
  return (
    <ul className="grid gap-2">
      {rows.map(([title, detail], i) => (
        <motion.li key={title} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.16 }} className="flex items-center justify-between gap-3 rounded-lg bg-bg px-3 py-2 text-sm">
          <span><b>{title}.</b> <span className="text-ink2">{detail}</span></span>
          <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2 + i * 0.16 }} className="chip chip-good">checked</motion.span>
        </motion.li>
      ))}
    </ul>
  );
}

function CnnScene({ src, alt }: { src: string; alt: string }) {
  const boxes = [
    { title: "Patches", note: "JPEG ≤ 768 px" },
    { title: "Stem", note: "a few learned filters" },
    { title: "Attention", note: "Vision Transformer" },
    { title: "JSON", note: "attributes, not sharpness" },
  ];
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Photo src={src} alt={alt} className="h-16 w-20" />
        {boxes.map((box, i) => (
          <motion.div key={box.title} className="flex items-center gap-2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.18 }}>
            <motion.span className="text-accent" animate={{ x: [0, 4, 0] }} transition={{ repeat: Infinity, duration: 1.1, delay: i * 0.1 }} aria-hidden>→</motion.span>
            <div className={`rounded-lg border px-2 py-1.5 ${box.title === "Stem" ? "border-accent bg-accentSoft" : "border-line bg-bg"}`}>
              <b className="block text-xs">{box.title}</b>
              <span className="text-[11px] text-ink3">{box.note}</span>
            </div>
          </motion.div>
        ))}
      </div>
      <p className="text-xs text-ink3">The convolutional stem is the only CNN-shaped piece, and it runs at the provider on the next node. The sharpness number from this node stays as written.</p>
    </div>
  );
}

function Player({ src, alt }: { src: string; alt: string }) {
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
          <p className="eyebrow">Animated diagram · live model on</p>
          <p className="mt-1 text-sm font-semibold">How this photo is judged</p>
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
          <span className={`chip ${frame.actor.startsWith("Live") ? "chip-llm" : ""}`}>{frame.actor}</span>
        </div>
        <div className="mt-3">
          <AnimatePresence mode="wait">
            <motion.div key={frame.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.28 }}>
              {frame.id === "open" && <OpenScene src={src} alt={alt} />}
              {frame.id === "copy" && <CopyScene src={src} alt={alt} />}
              {frame.id === "sharp" && <SharpScene />}
              {frame.id === "frame" && <FrameScene src={src} alt={alt} />}
              {frame.id === "colour" && <ColourScene />}
              {frame.id === "policy" && <PolicyScene />}
              {frame.id === "cnn" && <CnnScene src={src} alt={alt} />}
            </motion.div>
          </AnimatePresence>
        </div>
        <p className="mt-3 text-sm text-ink2">{frame.body}</p>
        <div className="mt-2 flex flex-wrap gap-1.5">{frame.tools.map((tool) => <span key={tool} className="chip chip-src">{tool}</span>)}</div>
      </div>
      <p className="mt-2 text-[11px] text-ink3">Frame {index + 1} of {FRAMES.length}. Press Next to move one step. Click a stage to stop there. The numbers for this file are written when you run the node.</p>
    </div>
  );
}

export default function QualityExplain({ header, src, alt, children }: { header: ReactNode; src: string; alt: string; children?: ReactNode }) {
  const [steps, setSteps] = useState(false);
  const [video, setVideo] = useState(false);
  return (
    <div>
      <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="min-w-0 flex-1">{header}</div>
        <div className="flex flex-wrap justify-end gap-2 sm:flex-col sm:items-stretch">
          <button type="button" className="btn" aria-expanded={steps} onClick={() => setSteps((v) => !v)}>
            <ListChecks size={16} /> How image quality is measured
          </button>
          <button type="button" className="btn" aria-expanded={video} onClick={() => setVideo((v) => !v)}>
            <Clapperboard size={16} /> Watch quality
          </button>
        </div>
      </div>
      {children}
      {steps && (
        <div className="mt-3 rounded-xl border border-line bg-bg p-3">
          <p className="text-sm font-semibold">Step by step, with a live model running</p>
          <p className="mt-1 text-xs text-ink3">The live model is on for attribute extraction. It does not measure this photo. These numbers are computed in code, then the graph decides whether a model call is allowed.</p>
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
            <b className="text-ink">Where a CNN fits.</b> A convolutional network is a stack of learned filters: early layers respond to edges, later layers to collars, sleeves and prints, trained by back-propagation. This node does not train or run that stack. Its Laplacian is one fixed blur filter. When the live model runs, it runs on the next node, after a pass. Gemini or an OpenAI-compatible vision model encodes a JPEG of at most 768 px, usually with a Vision Transformer, sometimes after a small convolutional stem. Those weights stay at the provider. The stem does not replace the sharpness score, and the model is not asked whether the photo is sharp.
          </div>
        </div>
      )}
      {video && <Player key={src} src={src} alt={alt} />}
    </div>
  );
}
