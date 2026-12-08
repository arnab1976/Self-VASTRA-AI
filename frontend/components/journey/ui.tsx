"use client";
import { motion } from "framer-motion";
import { useEffect, useRef } from "react";
import type { JobEvent, ReconRow } from "@/lib/api";

const COLOURS: Record<string, string> = {
  black: "rgb(22,22,24)", white: "rgb(246,246,244)", grey: "rgb(128,128,132)", navy: "rgb(30,40,80)", blue: "rgb(47,85,164)",
  "light blue": "rgb(156,194,232)", teal: "rgb(0,128,128)", green: "rgb(46,125,50)", olive: "rgb(110,115,50)", yellow: "rgb(240,204,40)",
  mustard: "rgb(205,155,30)", orange: "rgb(235,120,30)", red: "rgb(200,35,40)", maroon: "rgb(120,25,40)", pink: "rgb(235,130,170)",
  purple: "rgb(110,50,140)", beige: "rgb(222,203,170)", tan: "rgb(196,150,100)", brown: "rgb(110,70,40)", cream: "rgb(245,236,215)",
};

export function Val({ v }: { v: string | null | undefined }) {
  if (!v) return <span className="italic text-ink3">unknown</span>;
  return (
    <span className="font-semibold">
      {COLOURS[v] && <span className="mr-1.5 inline-block h-3 w-3 rounded-[3px] border border-line align-[-1px]" style={{ background: COLOURS[v] }} />}
      {v}
    </span>
  );
}

export function StatusChip({ s }: { s: ReconRow["status"] | string }) {
  const map: Record<string, [string, string]> = {
    confirmed: ["chip-good", "confirmed"], observed: ["chip-good", "observed"], conflict: ["chip-warn", "conflict → reviewer"],
    review: ["chip-human", "reviewer confirms"], unknown: ["", "unknown"], pass: ["chip-good", "pass"], warn: ["chip-warn", "warn"], fail: ["chip-bad", "fail"],
  };
  const [c, t] = map[s] || ["", s];
  return <span className={`chip ${c}`}>{t}</span>;
}

export function Log({ events }: { events: JobEvent[] }) {
  const tone: Record<string, string> = { warn: "log-warn", error: "log-error", ok: "log-ok", debug: "log-muted" };
  const ref = useRef<HTMLDivElement>(null);
  const rows: JobEvent[] = [];
  const seen = new Set<number>();
  for (const e of events) { if (!seen.has(e.id)) { seen.add(e.id); rows.push(e); } }
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; }, [rows.length]);
  return (
    <div ref={ref} className="max-h-[300px] overflow-auto rounded-lg bg-code p-3 font-mono text-[11.5px] leading-relaxed text-codeInk" aria-live="polite">
      {rows.length === 0 && <div className="log-muted">Agent activity appears here.</div>}
      {rows.slice(-150).map((e) => (
        <motion.div key={e.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} className={`border-b border-white/10 py-0.5 ${tone[e.level] || ""}`}>
          <span className="log-muted">{e.ts.slice(11, 19)}</span> <span className="log-node">[{e.node}]</span> {e.message}
        </motion.div>
      ))}
    </div>
  );
}

export function Panel({ eyebrow, title, right, children }: { eyebrow?: string; title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="card min-w-0">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h3 className="text-xl font-bold">{title}</h3></div>
        {right}
      </div>
      {children}
    </div>
  );
}

export function Bar({ value, max, tone }: { value: number; max: number; tone: "good" | "warn" | "bad" }) {
  const bg = { good: "bg-good", warn: "bg-warn", bad: "bg-bad" }[tone];
  return (
    <div className="mt-1 h-1.5 overflow-hidden rounded bg-surface2">
      <motion.div className={`h-full rounded ${bg}`} initial={{ width: 0 }} animate={{ width: `${Math.min(100, (value / max) * 100)}%` }} transition={{ duration: 0.8 }} />
    </div>
  );
}
