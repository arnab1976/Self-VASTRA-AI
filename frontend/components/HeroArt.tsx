"use client";
import { motion } from "framer-motion";

/** Hero picture: a real product photo being "read" by the agents. Hotspots appear as each attribute is extracted. */
const SPOTS = [
  { x: 50, y: 18, label: "Round neck", src: "front.jpg", side: "right", delay: 1.0 },
  { x: 24, y: 40, label: "Three-quarter sleeves", src: "reviewer", side: "right", delay: 1.6 },
  { x: 62, y: 58, label: "Floral print", src: "front.jpg", side: "right", delay: 2.2 },
  { x: 36, y: 74, label: "Blue · 64% of pixels", src: "k-means", side: "right", delay: 2.8 },
];

export default function HeroArt() {
  return (
    <div className="relative mx-auto w-full max-w-[460px] select-none" aria-hidden="true">
      {/* soft backdrop rings */}
      <motion.div className="absolute -inset-8 rounded-[40px] bg-accentSoft" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 0.7, scale: 1 }} transition={{ duration: 0.8 }} />
      <motion.div
        className="absolute -right-6 -top-6 h-28 w-28 rounded-full border-2 border-dashed border-saffron/60"
        animate={{ rotate: 360 }}
        transition={{ repeat: Infinity, duration: 30, ease: "linear" }}
      />

      <motion.div
        className="relative overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_30px_60px_-30px_rgba(20,24,41,0.45)]"
        initial={{ y: 30, opacity: 0, rotate: -2 }}
        animate={{ y: 0, opacity: 1, rotate: -1.5 }}
        transition={{ type: "spring", stiffness: 80, damping: 14, delay: 0.2 }}
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
          <span className="eyebrow">kurta_front.jpg · 1200×1600</span>
          <motion.span className="chip chip-llm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
            Visual agent
          </motion.span>
        </div>
        <div className="relative aspect-[3/4] bg-surface2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/samples/kurta_front.jpg" alt="" className="h-full w-full object-cover" />
          {/* scanning beam */}
          <motion.div
            className="absolute inset-x-0 h-24 bg-gradient-to-b from-transparent via-accent/25 to-transparent"
            initial={{ top: "-20%" }}
            animate={{ top: ["-20%", "100%"] }}
            transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 1.4, ease: "easeInOut" }}
          />
          <motion.div
            className="absolute inset-x-0 h-[2px] bg-accent"
            initial={{ top: "-2%" }}
            animate={{ top: ["-2%", "102%"] }}
            transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 1.4, ease: "easeInOut" }}
          />
          {SPOTS.map((s) => (
            <motion.div key={s.label} className="absolute" style={{ left: `${s.x}%`, top: `${s.y}%` }} initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: s.delay, type: "spring", stiffness: 200, damping: 14 }}>
              <span className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-saffron ring-4 ring-saffron/30" />
              <motion.span className="absolute -left-2 -top-2 h-4 w-4 rounded-full bg-saffron" animate={{ scale: [1, 2.4], opacity: [0.6, 0] }} transition={{ repeat: Infinity, duration: 1.8 }} />
              <span
                className={`absolute top-[-14px] whitespace-nowrap rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink shadow-md ${s.side === "right" ? "left-4" : "right-4"}`}
              >
                {s.label} <span className="ml-1 font-mono text-[10px] font-medium text-ink3">{s.src}</span>
              </span>
            </motion.div>
          ))}
        </div>
      </motion.div>

      {/* label OCR card */}
      <motion.div
        className="absolute -bottom-8 -left-6 w-56 rounded-2xl border border-line bg-surface p-3.5 shadow-xl sm:-left-12"
        initial={{ opacity: 0, x: -30, rotate: 4 }}
        animate={{ opacity: 1, x: 0, rotate: 3 }}
        transition={{ delay: 3.3, type: "spring", stiffness: 90 }}
      >
        <div className="eyebrow">Evidence agent · label OCR</div>
        <div className="mt-1.5 font-display text-[15px] font-bold">100% Cotton</div>
        <div className="text-xs text-ink2">Machine wash cold · Made in India</div>
        <div className="mt-2 flex gap-1.5">
          <span className="chip chip-good">confirmed</span>
          <span className="chip chip-warn">1 conflict</span>
        </div>
      </motion.div>

      {/* cost chip */}
      <motion.div
        className="absolute -right-3 bottom-24 rounded-xl border border-line bg-surface px-3 py-2 shadow-lg sm:-right-10"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 3.8 }}
      >
        <div className="eyebrow">LLM cost / SKU</div>
        <div className="font-mono text-sm font-semibold">≈ $0.0009</div>
      </motion.div>
    </div>
  );
}
