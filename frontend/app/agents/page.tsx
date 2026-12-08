import type { Metadata } from "next";
import Link from "next/link";
import { NODES } from "@/lib/agents";
import { AGENT_DETAIL } from "@/lib/agentDetail";

export const metadata: Metadata = {
  title: "Agent Run · VASTRA AI",
  description: "Execution architecture, guardrails and step-by-step run for every VASTRA AI agent.",
};

const KIND: Record<string, string> = { det: "Rule-based", llm: "Model call", human: "Human" };

export default function AgentsIndex() {
  return (
    <main className="wrap py-10">
      <div className="eyebrow">Agent Run</div>
      <h1 className="mt-2 max-w-3xl text-4xl font-extrabold">One page for every node in the graph</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink2">
        Intake through export. Each page shows the role, the guardrails, and a step-by-step execution you can play. Model calls are marked. The rest stay code, including the Laplacian sharpness check.
      </p>
      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {NODES.map((n, i) => {
          const d = AGENT_DETAIL[n.id];
          return (
            <Link key={n.id} href={`/agents/${n.id}`} className={`block rounded-xl border bg-surface p-4 no-underline transition hover:-translate-y-0.5 ${n.type === "llm" ? "border-accent" : n.type === "human" ? "border-saffron" : "border-line"}`}>
              <div className="flex items-center justify-between">
                <span className="eyebrow">{String(i + 1).padStart(2, "0")}</span>
                <span className={`chip ${n.type === "llm" ? "chip-llm" : n.type === "human" ? "chip-human" : ""}`}>{KIND[n.type]}</span>
              </div>
              <h2 className="mt-2 text-[15px] font-bold text-ink">{n.name}</h2>
              <p className="mt-1 text-[13px] text-ink2">{d.role}</p>
              <p className="mt-3 text-xs font-semibold text-accent">{d.steps.length} execution steps</p>
            </Link>
          );
        })}
      </div>
    </main>
  );
}
