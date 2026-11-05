"use client";
import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, FileCheck2, ImageUp, ScanEye, Settings2, Tags, Workflow } from "lucide-react";
import { useEffect, useState } from "react";

const ITEMS = [
  { icon: Settings2, title: "Configure", text: "Pick the category schema, channel rules and banned claims for this retailer.", demo: ["Kurta schema · 11 fields", "Marketplace · 3:4 · ≥1000px", "10 prohibited claims"] },
  { icon: ImageUp, title: "Upload", text: "Drop the front, back and label photos. Checksums catch duplicates on arrival.", demo: ["kurta_front.jpg ✓", "kurta_back.jpg ✓", "kurta_label.jpg ✓"] },
  { icon: Workflow, title: "Agents run", text: "A bounded graph runs nine nodes in order and pauses for a human before anything is published.", demo: ["intake → quality", "visual → evidence", "writer → validation → pause"] },
  { icon: ScanEye, title: "Image quality", text: "Code, not the LLM, measures resolution, blur, background and how much of the frame the product fills.", demo: ["front · pass · sharpness 1747", "detail · warn · soft focus", "label · pass"] },
  { icon: Tags, title: "Attributes & evidence", text: "The vision model reads each view separately; the label and supplier feed are reconciled field by field.", demo: ["Pattern · floral print ✓", "Sleeves · front ≠ back ⚠", "Colour · blue vs supplier indigo ⚠"] },
  { icon: FileCheck2, title: "Draft & validation", text: "The writer uses confirmed facts only. Unsupported claims like “premium” or “silk” are removed.", demo: ["“Premium” removed", "“silk” blocked: no evidence", "Passed after 1 repair"] },
  { icon: BadgeCheck, title: "Review & export", text: "A reviewer resolves conflicts with evidence side by side, approves, and exports once.", demo: ["2 conflicts resolved", "approval apr_3f2…", "Duplicate export prevented"] },
];

export default function JourneyPreview() {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setI((v) => (v + 1) % ITEMS.length), 2600);
    return () => clearInterval(t);
  }, [paused]);
  const it = ITEMS[i];
  const Icon = it.icon;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <ol className="relative flex flex-col gap-1">
        <div className="absolute bottom-4 left-[19px] top-4 w-[2px] bg-line" />
        <motion.div className="absolute left-[19px] top-4 w-[2px] bg-accent" animate={{ height: `${(i / (ITEMS.length - 1)) * 92}%` }} transition={{ type: "spring", stiffness: 60 }} />
        {ITEMS.map((s, k) => {
          const I = s.icon;
          const on = k === i;
          return (
            <li key={s.title}>
              <button type="button" onClick={() => setI(k)} className={`relative flex w-full items-center gap-3 rounded-xl px-1.5 py-2 text-left transition ${on ? "bg-surface shadow-sm" : "hover:bg-surface/60"}`}>
                <motion.span
                  className={`relative z-10 grid h-[30px] w-[30px] place-items-center rounded-full border-2 ${k <= i ? "border-accent bg-accent text-accentInk" : "border-line bg-surface text-ink3"}`}
                  animate={on ? { scale: [1, 1.15, 1] } : { scale: 1 }}
                  transition={{ duration: 0.6 }}
                >
                  <I size={15} />
                </motion.span>
                <span>
                  <span className="block text-sm font-semibold">{k + 1}. {s.title}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="relative min-h-[300px] overflow-hidden rounded-2xl border border-line bg-surface p-6">
        <AnimatePresence mode="wait">
          <motion.div key={i} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -24 }} transition={{ duration: 0.35 }}>
            <div className="flex items-center gap-3">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-accentSoft text-accent"><Icon size={22} /></span>
              <div>
                <div className="eyebrow">Step {i + 1} of 7</div>
                <h3 className="text-2xl font-bold">{it.title}</h3>
              </div>
            </div>
            <p className="mt-4 max-w-[52ch] text-ink2">{it.text}</p>
            <div className="mt-5 grid gap-2">
              {it.demo.map((d, k) => (
                <motion.div key={d} className="rounded-lg bg-code px-3 py-2 font-mono text-[12.5px] text-codeInk" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + k * 0.18 }}>
                  <span className="text-saffron">›</span> {d}
                </motion.div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
        <motion.div key={`bar-${i}-${paused}`} className="absolute bottom-0 left-0 h-1 bg-saffron" initial={{ width: "0%" }} animate={{ width: paused ? "0%" : "100%" }} transition={{ duration: 2.6, ease: "linear" }} />
      </div>
    </div>
  );
}
