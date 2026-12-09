"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Pause, Play, Shield } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { NODES, type AgentNode } from "@/lib/agents";
import { ExecutionDiagram } from "@/components/agents/ExecutionDiagram";
import ModelPath from "@/components/ModelPath";
import ValidationPath from "@/components/ValidationPath";
import FinalizePath from "@/components/FinalizePath";
import { AGENT_DETAIL, type AgentDetail } from "@/lib/agentDetail";
import { LLM_TASKS } from "@/lib/llmCall";

const KIND: Record<AgentNode["type"], string> = { det: "Rule-based", llm: "Model call", human: "Human" };

export default function AgentStudio({ node, detail }: { node: AgentNode; detail: AgentDetail }) {
  const index = NODES.findIndex((n) => n.id === node.id);
  const task = LLM_TASKS.find((item) => item.id === node.id);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const current = detail.steps[step];
  const prev = NODES[index - 1];
  const next = NODES[index + 1];

  useEffect(() => { setStep(0); setPlaying(false); }, [node.id]);
  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setStep((s) => {
        if (s >= detail.steps.length - 1) {
          setPlaying(false);
          return s;
        }
        return s + 1;
      });
    }, 1700);
    return () => clearInterval(t);
  }, [playing, detail.steps.length]);

  return (
    <main className="wrap py-8">
      <div className="flex flex-wrap items-center gap-2 text-sm text-ink3">
        <Link href="/agents" className="font-semibold text-accent">Agent Run</Link>
        <span>/</span>
        <span>{node.name}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="eyebrow">Node {String(index + 1).padStart(2, "0")} of {String(NODES.length).padStart(2, "0")} · {KIND[node.type]}</div>
          <h1 className="mt-1 text-4xl font-extrabold">{node.name}</h1>
          <p className="mt-2 max-w-3xl text-lg text-ink2">{detail.role}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`chip ${node.type === "llm" ? "chip-llm" : node.type === "human" ? "chip-human" : ""}`}>{KIND[node.type]}</span>
          <span className="chip">{node.perm}</span>
        </div>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
        <section className="card">
          <div className="eyebrow">Description</div>
          <p className="mt-2 text-[15px] leading-relaxed text-ink2">{detail.description}</p>
          <p className="mt-3 text-sm text-ink2"><b className="text-ink">Tools.</b> {node.tools}</p>
          <p className="mt-1 text-sm text-ink2"><b className="text-ink">Stack.</b> {node.stack}</p>
        </section>
        <section className="card">
          <div className="eyebrow">In the graph</div>
          <ol className="mt-3 flex flex-wrap items-center gap-1.5">
            {[detail.wires.from, ...detail.steps.map((s) => s.title), detail.wires.to].map((label, i, arr) => (
              <li key={`${i}-${label}`} className="inline-flex max-w-full items-center gap-1.5">
                {i > 0 && <span className="text-ink3" aria-hidden="true">→</span>}
                <span className={`rounded-lg px-2.5 py-1 text-sm leading-snug ${i === 0 || i === arr.length - 1 ? "bg-accentSoft font-semibold text-accent" : "bg-bg text-ink2"}`}>{label}</span>
              </li>
            ))}
          </ol>
          {detail.wires.halt && (
            <p className="mt-3 rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink2">
              <b className="text-ink">Stops the graph only when.</b> {detail.wires.halt}
            </p>
          )}
        </section>
      </div>

      {task && node.id !== "finalize" && (
        <div className="mt-4">
          <ModelPath
            model="gemini-2.5-flash-lite"
            demo
            fromAgent={prev?.name || "the previous agent"}
            toAgent={node.name}
            imageSrc={node.id === "evidence" ? "/samples/kurta-label.png" : "/samples/scarf.svg"}
            imageAlt={node.id === "evidence" ? "Wash-care label" : "Sample product photograph"}
            calls={0}
            tokens={0}
            how={task.how}
            agent={node.id === "evidence" || node.id === "writer" ? node.id : "visual"}
            facts={node.id === "writer" ? [
              { label: "Category", value: "kurta", source: "image" as const },
              { label: "Pattern", value: "floral print", source: "image" as const },
              { label: "Neckline", value: "round neck", source: "image" as const },
              { label: "Sleeve length", value: "three-quarter sleeves", source: "image" as const },
              { label: "Material composition", value: "100% Cotton", source: "label" as const },
              { label: "Care instructions", value: "Machine wash cold. Do not bleach. Dry in shade.", source: "label" as const },
              { label: "Country of origin", value: "India", source: "label" as const },
              { label: "Size", value: "M", source: "label" as const },
            ] : []}
            fieldLabel="primary colour"
            sampleFacts={node.id === "writer"}
            printed={node.id === "evidence" ? [
              { label: "Material composition", value: "100% Cotton" },
              { label: "Care instructions", value: "Machine wash cold. Do not bleach. Dry in shade." },
              { label: "Country of origin", value: "India" },
              { label: "Size", value: "M" },
            ] : []}
            ocrText={node.id === "evidence" ? "SIZE M\n100% COTTON\nMADE IN INDIA\nMachine wash cold. Do not bleach. Dry in shade." : ""}
          />
        </div>
      )}

      {node.id === "validation" && (
        <div className="mt-4">
          <ValidationPath fromAgent={prev?.name || "Catalogue writer"} toAgent={next?.name || "Human review"} />
        </div>
      )}

      {node.id === "finalize" && (
        <div className="mt-4">
          <FinalizePath fromAgent={prev?.name || "Human review"} toAgent="Export outbox" />
        </div>
      )}

      <section className="mt-4">
        <div className="mb-3 flex items-center gap-2"><Shield size={16} className="text-accent" /><h2 className="text-xl font-bold">Guardrails</h2></div>
        <div className="grid gap-3 sm:grid-cols-2">
          {detail.guardrails.map((g) => (
            <article key={g.title} className="rounded-xl border border-line bg-surface p-4">
              <h3 className="text-[15px] font-bold">{g.title}</h3>
              <p className="mt-1 text-sm text-ink2">{g.detail}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="eyebrow">Execution architecture</div>
            <h2 className="mt-1 text-xl font-bold">Step through the run</h2>
          </div>
          <button className="btn" onClick={() => { if (step >= detail.steps.length - 1) setStep(0); setPlaying((p) => !p); }}>
            {playing ? <Pause size={15} /> : <Play size={15} />} {playing ? "Pause" : "Play the steps"}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {detail.steps.map((s, i) => (
            <button key={s.title} onClick={() => { setPlaying(false); setStep(i); }}
              className={`w-40 rounded-xl border px-3 py-2 text-left transition ${i === step ? "border-accent bg-accentSoft" : "border-line bg-surface hover:border-ink3"}`}>
              <span className="font-mono text-[11px] text-ink3">{String(i + 1).padStart(2, "0")}</span>
              <span className="mt-0.5 block text-[13px] font-bold leading-tight">{s.title}</span>
            </button>
          ))}
        </div>

        <div className="mt-3 h-1 overflow-hidden rounded bg-surface2">
          <motion.div className="h-full bg-accent" animate={{ width: `${((step + 1) / detail.steps.length) * 100}%` }} />
        </div>

        <ExecutionDiagram node={node} step={step} playing={playing} onStep={(i) => { setPlaying(false); setStep(i); }} />

        <AnimatePresence mode="wait">
          <motion.article key={current.title} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }}
            className="mt-4 rounded-xl border border-line bg-surface p-5">
            <h3 className="text-lg font-bold">{current.title}</h3>
            <p className="mt-1 text-ink2">{current.summary}</p>
            <div className="mt-4 grid gap-3 md:grid-cols-3">
              <div className="rounded-lg bg-bg p-3"><div className="eyebrow">Input</div><p className="mt-1 text-sm">{current.input}</p></div>
              <div className="rounded-lg bg-bg p-3"><div className="eyebrow">What runs</div><p className="mt-1 text-sm">{current.process}</p></div>
              <div className="rounded-lg bg-bg p-3"><div className="eyebrow">Output</div><p className="mt-1 text-sm">{current.output}</p></div>
            </div>
            {current.guardrail && <p className="mt-3 rounded-lg bg-saffronSoft px-3 py-2 text-sm text-saffron"><b>Guardrail. </b>{current.guardrail}</p>}
            <pre className="mt-4 overflow-x-auto rounded-lg bg-code px-3 py-2 font-mono text-[12.5px] text-codeInk">{current.log}</pre>
            <div className="mt-4 flex justify-between">
              <button className="btn" disabled={step === 0} onClick={() => { setPlaying(false); setStep((s) => s - 1); }}><ArrowLeft size={15} /> Previous</button>
              <button className="btn btn-primary" disabled={step === detail.steps.length - 1} onClick={() => { setPlaying(false); setStep((s) => s + 1); }}>Next step <ArrowRight size={15} /></button>
            </div>
          </motion.article>
        </AnimatePresence>
      </section>

      <section className="card mt-8">
        <div className="eyebrow">Model & algorithm</div>
        <h2 className="mt-1 text-xl font-bold">{detail.algorithm.title}</h2>
        <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-ink2">{detail.algorithm.lead}</p>
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {detail.algorithm.points.map((p) => (
            <article key={p.h} className="rounded-xl bg-bg p-4">
              <h3 className="text-[15px] font-bold">{p.h}</h3>
              <p className="mt-1 text-sm text-ink2">{p.p}</p>
            </article>
          ))}
        </div>
      </section>

      <nav className="mt-6 flex flex-wrap justify-between gap-3">
        {prev ? <Link className="btn" href={`/agents/${prev.id}`}><ArrowLeft size={15} /> {prev.name}</Link> : <span />}
        {next ? <Link className="btn" href={`/agents/${next.id}`}>{next.name} <ArrowRight size={15} /></Link> : <Link className="btn" href="/agents">All agents</Link>}
      </nav>

      <p className="mt-8 text-xs text-ink3">Other agents</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {NODES.map((n) => (
          <Link key={n.id} href={`/agents/${n.id}`} className={`chip ${n.id === node.id ? "chip-llm" : ""}`}>{n.name}</Link>
        ))}
      </div>
    </main>
  );
}

export function agentById(id: string) {
  const node = NODES.find((n) => n.id === id);
  const detail = AGENT_DETAIL[id];
  if (!node || !detail) return null;
  return { node, detail };
}
