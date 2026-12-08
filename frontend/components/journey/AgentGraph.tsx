"use client";
import { motion } from "framer-motion";
import { Bot, Cog, UserCheck } from "lucide-react";
import Link from "next/link";
import { NODES } from "@/lib/agents";

const DOT: Record<string, string> = {
  idle: "border-line bg-surface", running: "border-accent bg-accent", done: "border-good bg-good",
  warn: "border-warn bg-warn", paused: "border-saffron bg-saffron", fail: "border-bad bg-bad",
};
const LABEL: Record<string, string> = { idle: "idle", running: "running", done: "done", warn: "attention", paused: "paused for you", fail: "stopped" };

export function AgentRail({ status, viewing, nextId, model }: { status: Record<string, string>; viewing?: string | null; nextId?: string | null; model?: string }) {
  return (
    <ol className="flex flex-col">
      {NODES.map((n, i) => {
        const st = status[n.id] || "idle";
        const here = viewing === n.id;
        const ready = nextId === n.id && st === "idle";
        return (
          <li key={n.id} className={`relative flex items-center gap-3 rounded-lg px-1.5 py-1.5 ${here ? "bg-accentSoft" : ""}`}>
            {i < NODES.length - 1 && <span className="absolute left-[14px] top-[26px] h-[calc(100%-14px)] w-[2px] bg-line" />}
            <motion.span
              className={`relative z-10 h-[18px] w-[18px] shrink-0 rounded-full border-2 ${DOT[st]} ${ready ? "animate-pulse border-accent" : ""}`}
              animate={st === "running" ? { boxShadow: ["0 0 0 0 var(--accent-soft)", "0 0 0 7px var(--accent-soft)", "0 0 0 0 var(--accent-soft)"] } : { boxShadow: "0 0 0 0 transparent" }}
              transition={{ repeat: st === "running" ? Infinity : 0, duration: 1.1 }}
            />
            <span className="min-w-0">
              <b className="block text-[13px] font-semibold leading-tight">{n.short}</b>
              <small className="text-[11px] text-ink3">{here ? "On this page · " : ready ? "Ready next · " : ""}{n.type === "llm" || n.id === "finalize" ? (model || "LLM") : n.type === "human" ? "No LLM" : "No LLM"} · {LABEL[st]}</small>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Large animated graph used on the "Agents run" step. */
export function AgentStage({ status, current }: { status: Record<string, string>; current: string | null }) {
  return (
    <div className="overflow-x-auto pb-2">
      <div className="grid min-w-[560px] grid-cols-4 gap-x-4 gap-y-6">
        {NODES.map((n, i) => {
          const st = status[n.id] || "idle";
          const Icon = n.type === "llm" ? Bot : n.type === "human" ? UserCheck : Cog;
          const active = current === n.id && st === "running";
          return (
            <motion.div
              key={n.id}
              className={`relative min-w-0 rounded-xl border-2 bg-surface p-3 ${st === "idle" ? "border-line" : st === "running" ? "border-accent" : st === "fail" ? "border-bad" : st === "warn" ? "border-warn" : st === "paused" ? "border-saffron" : "border-good"}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0, scale: active ? 1.04 : 1 }}
              transition={{ delay: i * 0.05, type: "spring", stiffness: 160, damping: 16 }}
            >
              {i % 4 !== 3 && i < NODES.length - 1 && (
                <span className="absolute -right-4 top-1/2 h-[2px] w-4 overflow-hidden bg-line">
                  {st !== "idle" && <motion.span className="block h-full w-full bg-accent" initial={{ x: "-100%" }} animate={{ x: "0%" }} transition={{ duration: 0.5 }} />}
                </span>
              )}
              <div className="flex items-center justify-between">
                <span className={`grid h-8 w-8 place-items-center rounded-lg ${n.type === "llm" ? "bg-accentSoft text-accent" : n.type === "human" ? "bg-saffronSoft text-saffron" : "bg-surface2 text-ink2"}`}>
                  <Icon size={16} />
                </span>
                <span className={`chip px-2 text-[11px] ${st === "done" ? "chip-good" : st === "warn" ? "chip-warn" : st === "fail" ? "chip-bad" : st === "paused" ? "chip-human" : st === "running" ? "chip-llm" : ""}`}>
                  {st === "running" && <motion.span className="h-2 w-2 rounded-full bg-accent" animate={{ opacity: [1, 0.2, 1] }} transition={{ repeat: Infinity, duration: 0.8 }} />}
                  {LABEL[st]}
                </span>
              </div>
              <div className="mt-2 text-[13px] font-bold leading-tight">{n.name}</div>
              <div className="text-[11.5px] text-ink3">{n.tools}</div>
              <Link href={`/agents/${n.id}`} className="mt-1 inline-block text-[11px] font-semibold text-accent">Execution architecture</Link>
              {active && <motion.div className="absolute inset-x-3 bottom-1.5 h-[3px] overflow-hidden rounded bg-accentSoft"><motion.div className="h-full w-1/3 rounded bg-accent" animate={{ x: ["-100%", "300%"] }} transition={{ repeat: Infinity, duration: 1.1 }} /></motion.div>}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
