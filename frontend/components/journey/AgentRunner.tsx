"use client";

import { ArrowRight, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { NODES } from "@/lib/agents";
import { AGENT_DETAIL } from "@/lib/agentDetail";
import { api, type Asset, type Field, type Job, type JobEvent, type Product, type Receipt } from "@/lib/api";
import { callOnPage, LLM_TASKS, modelName, type LlmInfo } from "@/lib/llmCall";
import ModelPath from "@/components/ModelPath";
import ValidationPath from "@/components/ValidationPath";
import FinalizePath from "@/components/FinalizePath";
import { Log, StatusChip, Val } from "@/components/journey/ui";
import QualityExplain from "@/components/QualityExplain";
import VisualExplain from "@/components/VisualExplain";
import EvidenceExplain from "@/components/EvidenceExplain";
import WriterExplain from "@/components/WriterExplain";

const FINISHED = new Set(["done", "warn", "fail"]);

function done(job: Job | null, id: string) {
  const s = job?.node_status?.[id];
  if (id === "review") return s === "done";
  return !!s && FINISHED.has(s);
}

export function agentFinished(job: Job | null, id: string) {
  return done(job, id);
}

export function agentReached(job: Job | null, index: number, status?: string) {
  if (index <= 0) return true;
  const id = NODES[index]?.id;
  const prev = NODES[index - 1]?.id;
  if (!id || !prev) return false;
  return done(job, prev) || (id === "review" && status === "awaiting_review") || job?.next_node === id;
}

function Lines({ rows }: { rows: [string, string][] }) {
  if (!rows.length) return <p className="text-sm text-ink3">Nothing for this agent yet.</p>;
  return (
    <dl className="grid gap-1.5 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-1 border-b border-line/70 py-1.5 sm:grid-cols-[150px_1fr]">
          <dt className="text-ink3">{k}</dt>
          <dd className="min-w-0 break-words">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function inputRows(id: string, job: Job | null, assets: Asset[], supplier: string, views: string[], prior?: { page: string; chosen: string }): [string, string][] {
  const res = job?.result;
  const files = res?.assets
    ? res.assets.map((a) => `${a.name} · ${a.role} · ${a.width}×${a.height}`)
    : assets.map((a) => `${a.filename} · ${a.role} · ${a.width}×${a.height}`);
  if (id === "intake") return [
    ["From the previous page", prior?.page || "Step 2 · Images"],
    ["Picture", files.join(" · ") || "No picture was loaded on the Images step"],
    ["Chosen as", prior?.chosen || "—"],
    ["Supplier record", supplier.trim() ? "JSON written on the Images step" : "None on the Images step"],
    ["Views this category asks for", views.join(", ") || "—"],
  ];
  if (id === "quality") return [["Intake", res?.intake ? `${res.intake.status}${res.intake.missing?.length ? ` · missing ${res.intake.missing.join(", ")}` : ""}` : "Waiting for intake"], ["Images", files.join(" · ") || "—"]];
  if (id === "visual") {
    const q = res?.quality || {};
    return [["Quality", Object.keys(q).length ? Object.entries(q).map(([k, v]) => `${(res?.assets || []).find((a) => a.id === k)?.name || k}: ${v.status}`).join(" · ") : "Waiting for image quality"]];
  }
  if (id === "evidence") {
    const merged = Object.entries(res?.merged || {}).map(([k, v]) => `${k}: ${v.value || v.status}`);
    return [["Merged views", merged.join(" · ") || "Waiting for the visual agent"], ["Label", res?.label ? (res.label.ocr_text || "(no text yet)") : "Not read yet"], ["Supplier", supplier.trim() ? "JSON attached" : "Empty"]];
  }
  if (id === "writer") {
    const facts = Object.values(res?.recon || {}).filter((r) => r.status === "confirmed" && r.value);
    return [["Confirmed facts", facts.length ? facts.map((r) => `${r.label}: ${r.value}`).join(" · ") : "Waiting for evidence"]];
  }
  if (id === "validation") {
    const d = res?.draft?.raw || res?.draft?.draft;
    return [["Draft title", d?.title || "Waiting for the writer"], ["Bullets", d ? `${d.bullets.length}` : "—"]];
  }
  if (id === "review") {
    const rows = Object.values(res?.recon || {});
    const conflicts = rows.filter((r) => r.status === "conflict");
    return [["Open conflicts", conflicts.length ? conflicts.map((r) => r.label).join(", ") : rows.length ? "None" : "Waiting for validation"], ["Checks", res?.draft?.validation ? res.draft.validation.checks.map((c) => `${c.ok ? "pass" : "fail"} ${c.message}`).join(" · ") : "—"]];
  }
  const fin = res?.final;
  return [["Approval", fin?.approval_id || "Waiting for review"], ["Reviewer edits", fin ? String(fin.edits?.length ?? 0) : "—"]];
}

function outputRows(id: string, job: Job | null): [string, string][] {
  const res = job?.result;
  if (!res || (!done(job, id) && id !== "review")) return [];
  if (id === "intake" && res.intake) return [["Status", res.intake.status], ["Missing views", res.intake.missing?.length ? res.intake.missing.join(", ") : "None"], ["Halt", res.halt || "Continue"]];
  if (id === "quality" && res.quality) return Object.entries(res.quality).map(([k, q]) => [(res.assets || []).find((a) => a.id === k)?.role || k, `${q.status} · sharpness ${q.blur} · coverage ${(q.coverage * 100).toFixed(0)}%${q.reasons[0] ? ` · ${q.reasons[0]}` : ""}`]);
  if (id === "visual" && res.merged) return Object.entries(res.merged).map(([k, v]) => [k, `${v.value || "—"} (${v.status})`]);
  if (id === "evidence" && res.recon) return Object.values(res.recon).map((r) => [r.label, `${r.value || "—"} · ${r.status}`]);
  if (id === "writer" && res.draft) return [["Title", (res.draft.raw || res.draft.draft).title], ["Description", (res.draft.raw || res.draft.draft).description]];
  if (id === "validation" && res.draft?.validation) return res.draft.validation.checks.map((c) => [c.id, c.message]);
  if (id === "review" && res.final) return [["Approval", res.final.approval_id || "Recorded"], ["Edits", String(res.final.edits?.length ?? 0)]];
  if (id === "finalize" && res.final?.content) return [["Title", res.final.content.title], ["Bullets", res.final.content.bullets.join(" · ")]];
  return [];
}

export default function AgentRunner({
  job, events, assets, supplier, views, fields, values, setValues, busy, status, prior,
  ix, onIndex,
  onRunIntake, onAdvance, onApprove, onOverride, product, receipts, onExport, exportLinks, llm,
}: {
  job: Job | null;
  events: JobEvent[];
  assets: Asset[];
  supplier: string;
  views: string[];
  fields: Field[];
  values: Record<string, string>;
  setValues: (v: Record<string, string>) => void;
  busy: string | null;
  status?: string;
  prior?: { page: string; chosen: string };
  ix: number;
  onIndex: (index: number) => void;
  onRunIntake: () => void;
  onAdvance: () => void;
  onApprove: () => void;
  onOverride: () => void;
  product: Product | null;
  receipts: Receipt[];
  onExport: () => void;
  exportLinks?: { json: string; csv: string; channel?: string };
  llm: LlmInfo;
}) {
  const panelRef = useRef<HTMLElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const prevIx = useRef(-1);
  const prevStatus = useRef(status);
  const [note, setNote] = useState<string | null>(null);
  const node = NODES[ix];
  const detail = AGENT_DETAIL[node.id];
  const reached = (i: number) => {
    if (i === 0) return true;
    return done(job, NODES[i - 1].id) || (NODES[i].id === "review" && status === "awaiting_review") || job?.next_node === NODES[i].id;
  };
  const running = status === "running" || status === "queued" || status === "finalizing";
  const isNext = !job ? node.id === "intake" : job.next_node === node.id;
  const showRun = node.id === "intake" && !job;
  const showAdvance = !!job && isNext && status === "awaiting_step" && node.id !== "review";
  const showReview = node.id === "review" && status === "awaiting_review";
  const nodeEvents = events.filter((e) => e.node === node.id);
  const observations = job?.result.observations;
  const out = outputRows(node.id, job);
  const next = NODES[ix + 1];
  const labelShot = assets.find((asset) => asset.role === "label");
  const named = modelName(llm);
  const task = LLM_TASKS.find((item) => item.id === node.id);
  const usageRow = job?.usage?.by_node?.[node.id];
  const usage = usageRow && typeof usageRow === "object" ? usageRow : null;
  const productShot = assets.find((asset) => asset.role !== "label") || assets[0];
  const imageSrc = node.id === "evidence" ? (labelShot ? api.fileUrl(labelShot) : undefined) : (productShot ? api.fileUrl(productShot) : "/samples/scarf.svg");
  const imageAlt = node.id === "evidence" ? (labelShot?.filename || "No label image") : (productShot?.filename || "Product photograph");
  const printed = fields.filter((field) => field.source === "evidence").map((field) => ({ label: field.label, value: job?.result.label?.fields?.[field.key] || "" }));
  const execHeader = (
    <>
      <div className="eyebrow">Execution</div>
      <h3 className="mt-1 text-lg font-bold">{done(job, node.id) ? "How it ran" : running && job?.current_node === node.id ? "Running" : "Waiting for you"}</h3>
      <p className="mt-1 text-sm text-ink2">{callOnPage(node.id, llm)}</p>
    </>
  );
  const runRow = (
    <div className="mt-3 flex flex-wrap gap-2">
      {showRun && <button className="btn btn-primary" disabled={!!busy} onClick={onRunIntake}>{busy === "job" && <Loader2 className="animate-spin" size={16} />} Run {node.name}</button>}
      {showAdvance && <button className="btn btn-primary" disabled={!!busy} onClick={onAdvance}>{busy === "advance" && <Loader2 className="animate-spin" size={16} />} Run {node.name}</button>}
      {running && (job?.current_node === node.id || (!job?.current_node && node.id === "intake")) && <span className="chip chip-llm"><Loader2 className="animate-spin" size={12} /> Executing</span>}
      {status === "needs_images" && node.id === "quality" && <button className="btn" onClick={onOverride}>Re-run with override</button>}
    </div>
  );

  useEffect(() => {
    let alive = true;
    const previous = prevIx.current;
    const timer = window.setTimeout(() => {
      if (!alive || prevIx.current === ix) return;
      prevIx.current = ix;
      const from = NODES[previous];
      if (previous >= 0 && from) {
        setNote(ix > previous
          ? `Moved forward. ${from.short} → ${node.short}. Agent ${ix + 1} of ${NODES.length}.`
          : `Now on ${node.name}. Agent ${ix + 1} of ${NODES.length}.`);
      }
      const runButton = panelRef.current?.querySelector("button.btn-primary");
      (runButton ?? nextRef.current)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [ix, node.name, node.short]);

  useEffect(() => {
    const wasRunning = prevStatus.current === "running" || prevStatus.current === "queued" || prevStatus.current === "finalizing";
    const settled = !!status && status !== "running" && status !== "queued" && status !== "finalizing";
    if (wasRunning && settled && job?.current_node === node.id && done(job, node.id)) {
      setNote(next ? `${node.name} finished. ${next.name} is ready.` : `${node.name} finished.`);
    }
    prevStatus.current = status;
  }, [status, job, node.id, node.name, next]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5">
        {NODES.map((n, i) => (
          <button key={n.id} disabled={!reached(i)} onClick={() => onIndex(i)} aria-current={i === ix ? "step" : undefined} className={`chip ${i === ix ? "chip-llm" : ""} disabled:opacity-40`}>{i < ix && done(job, n.id) ? "✓ " : ""}{n.short}</button>
        ))}
      </div>
      {task && node.id !== "finalize" && (
        <ModelPath
          model={named}
          demo={llm.provider === "demo"}
          fromAgent={NODES[ix - 1]?.name || "Upload"}
          toAgent={node.name}
          imageSrc={imageSrc}
          imageAlt={imageAlt}
          calls={usage?.calls ?? 0}
          tokens={usage?.tokens ?? 0}
          how={task.how}
          agent={node.id === "evidence" || node.id === "writer" ? node.id : "visual"}
          facts={Object.values(job?.result.recon || {}).filter((row) => row.status === "confirmed" && row.value).map((row) => ({
            label: row.label,
            value: row.value as string,
            source: row.source === "evidence" ? "label" as const : "image" as const,
          }))}
          fieldLabel={fields.find((field) => /colour|color/i.test(field.label))?.label || "Primary colour"}
          printed={printed}
          ocrText={job?.result.label?.ocr_text || ""}
          draft={job?.result.draft?.raw || null}
        />
      )}
      {node.id === "validation" && (
        <ValidationPath fromAgent={NODES[ix - 1]?.name || "Catalogue writer"} toAgent={next?.name || "Human review"} />
      )}
      {node.id === "finalize" && (
        <FinalizePath fromAgent={NODES[ix - 1]?.name || "Human review"} toAgent="Export outbox" model={named} />
      )}
      {note && (
        <div role="status" aria-live="polite" className="flex items-center gap-2 rounded-xl border border-accent/30 bg-accentSoft px-3 py-2 text-sm font-semibold text-accent">
          <ArrowRight size={16} className="shrink-0" />
          <span>{note}</span>
        </div>
      )}

      <section className="card">
        <div className="eyebrow">Agent {ix + 1} of {NODES.length} · {node.type === "llm" ? "Model call" : node.type === "human" ? "Human" : "Rule-based"}</div>
        <h2 className="mt-1 text-2xl font-extrabold">{node.name}</h2>
        <h3 className="mt-4 text-sm font-bold">Role</h3>
        <p className="mt-1 text-sm text-ink2">{detail.role}</p>
        <h3 className="mt-4 text-sm font-bold">Description</h3>
        <p className="mt-1 text-sm text-ink2">{detail.description}</p>
        <h3 className="mt-4 text-sm font-bold">Guardrails</h3>
        <ul className="mt-1 grid gap-1.5 sm:grid-cols-2">
          {detail.guardrails.map((g) => <li key={g.title} className="rounded-lg bg-bg px-3 py-2 text-sm"><b>{g.title}.</b> <span className="text-ink2">{g.detail}</span></li>)}
        </ul>
        <h3 className="mt-4 text-sm font-bold">Execution architecture</h3>
        <ol className="mt-2 flex flex-wrap items-center gap-1.5">
          {[detail.wires.from, ...detail.steps.map((s) => s.title), detail.wires.to].map((label, i, arr) => (
            <li key={`${i}-${label}`} className="inline-flex max-w-full items-center gap-1.5">
              {i > 0 && <span className="text-ink3" aria-hidden="true">→</span>}
              <span className={`rounded-lg px-2.5 py-1 text-sm leading-snug ${i === 0 || i === arr.length - 1 ? "bg-accentSoft font-semibold text-accent" : "bg-bg text-ink2"}`}>{label}</span>
            </li>
          ))}
        </ol>
        {detail.wires.halt && (
          <p className="mt-2 rounded-lg border border-line bg-bg px-3 py-2 text-sm text-ink2">
            <b className="text-ink">Stops the graph only when.</b> {detail.wires.halt}
          </p>
        )}
        <h3 className="mt-4 text-sm font-bold">Tools and tech stack</h3>
        <p className="mt-1 text-sm text-ink2"><b className="text-ink">Tools.</b> {node.tools}</p>
        <p className="mt-1 text-sm text-ink2"><b className="text-ink">Stack.</b> {node.stack}</p>
        <Link href={`/agents/${node.id}`} className="mt-3 inline-block text-sm font-semibold text-accent">Open the full architecture</Link>
      </section>

      <section className="card">
        <div className="eyebrow">Input from the previous page</div>
        <h3 className="mt-1 text-lg font-bold">What this agent receives</h3>
        {node.id === "intake" && (
          <p className="mt-1 text-sm text-ink2">Taken from Step 2 · Images. {prior?.chosen || "The picture loaded there"} is the file this run uses.</p>
        )}
        {node.id === "intake" && assets.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-3">
            {assets.map((a) => (
              <figure key={a.id} className="w-28">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={api.fileUrl(a)} alt={a.filename} className="aspect-[4/3] w-full rounded-lg bg-[#f4f1ea] object-contain" />
                <figcaption className="mt-1 truncate text-xs text-ink2">{a.filename}</figcaption>
              </figure>
            ))}
          </div>
        )}
        <div className="mt-2"><Lines rows={inputRows(node.id, job, assets, supplier, views, prior)} /></div>
      </section>

      <section ref={panelRef} className="card">
        {node.id === "quality" ? (
          <QualityExplain
            src={assets[0] ? api.fileUrl(assets[0]) : "/samples/kurta_front.jpg"}
            alt={assets[0]?.filename || "Product photo"}
            header={execHeader}
          >
            {runRow}
          </QualityExplain>
        ) : node.id === "visual" ? (
          <VisualExplain
            src={assets[0] ? api.fileUrl(assets[0]) : "/samples/kurta_front.jpg"}
            alt={assets[0]?.filename || "Product photo"}
            fields={fields.filter((field) => field.source === "visual").map((field) => ({ label: field.label, values: field.values }))}
            header={execHeader}
          >
            {runRow}
          </VisualExplain>
        ) : node.id === "evidence" ? (
          <EvidenceExplain
            src={labelShot ? api.fileUrl(labelShot) : "/samples/kurta_label.jpg"}
            alt={labelShot?.filename || "Label photo"}
            fields={fields.filter((field) => field.source !== "visual").map((field) => field.label)}
            header={execHeader}
          >
            {runRow}
          </EvidenceExplain>
        ) : node.id === "writer" ? (
          <WriterExplain header={execHeader} model={named}>
            {runRow}
          </WriterExplain>
        ) : (
          <>
            {execHeader}
            {runRow}
          </>
        )}
        {showReview && (
          <div className="mt-4 grid gap-3">
            {fields.map((f) => {
              const r = job?.result.recon?.[f.key];
              if (!r) return null;
              return (
                <div key={f.key} className={`rounded-lg border border-line p-3 ${r.status === "conflict" ? "bg-warnSoft/50" : ""}`}>
                  <div className="flex items-center justify-between gap-2 text-sm font-semibold">{f.label}{f.required ? " *" : ""} <StatusChip s={r.status} /></div>
                  {f.values ? (
                    <select className="input mt-2" value={values[f.key] || ""} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                      <option value="">— choose —</option>
                      {f.values.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input className="input mt-2" value={values[f.key] || ""} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />
                  )}
                  {r.status === "conflict" && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {r.options.map((o) => (
                        <button key={o.value + o.source} className={`rounded-lg border px-2 py-1 text-left text-xs ${values[f.key] === o.value ? "border-accent bg-accentSoft" : "border-line"}`} onClick={() => setValues({ ...values, [f.key]: o.value })}>
                          {o.value}<small className="block text-ink3">{o.source}</small>
                        </button>
                      ))}
                    </div>
                  )}
                  <p className="mt-1 text-[11px] text-ink3">{r.rule}</p>
                </div>
              );
            })}
            <button className="btn btn-primary" disabled={!!busy} onClick={onApprove}>
              {busy === "approve" && <Loader2 className="animate-spin" size={16} />} Approve and run review
            </button>
          </div>
        )}
        <div className="mt-3"><Log events={nodeEvents} /></div>
      </section>

      <section className="card">
        <div className="eyebrow">Output</div>
        <h3 className="mt-1 text-lg font-bold">What the next agent will see</h3>
        <div className="mt-2">
          {out.length ? <Lines rows={out} /> : <p className="text-sm text-ink3">The output appears here after this agent finishes.</p>}
          {node.id === "visual" && observations && (
            <div className="mt-3 overflow-x-auto">
              <table className="tbl"><thead><tr><th>Field</th>{Object.values(observations).map((o) => <th key={o.name}>{o.role}</th>)}</tr></thead>
                <tbody>{fields.filter((f) => f.source === "visual").map((f) => (
                  <tr key={f.key}><td className="font-semibold">{f.label}</td>{Object.values(observations).map((o) => <td key={o.name}><Val v={o.attrs[f.key]?.value} /></td>)}</tr>
                ))}</tbody></table>
            </div>
          )}
        </div>
        {node.id === "finalize" && product?.record?.content && (
          <div className="mt-4 rounded-xl bg-goodSoft p-4 text-sm">
            <b>{product.record.content.title}</b>
            <ul className="mt-2 list-disc pl-5">{product.record.content.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="btn btn-primary" onClick={onExport} disabled={!!busy}>Send to {exportLinks?.channel || "channel"}</button>
              {exportLinks && <a className="btn" href={exportLinks.json}>JSON</a>}
              {exportLinks && <a className="btn" href={exportLinks.csv}>CSV</a>}
            </div>
            {!!receipts.length && <p className="mt-2 font-mono text-xs">{receipts.length} export receipt(s). The latest key is {receipts[receipts.length - 1].idempotency_key}.</p>}
          </div>
        )}
      </section>

      <div className="flex justify-between">
        <button className="btn" disabled={ix === 0} onClick={() => onIndex(ix - 1)}>Previous agent</button>
        <button ref={nextRef} className="btn btn-primary" disabled={ix === NODES.length - 1 || !reached(ix + 1)} onClick={() => onIndex(ix + 1)}>
          {next && reached(ix + 1) ? <>Next · {next.short} <ArrowRight size={16} /></> : "Next agent"}
        </button>
      </div>
    </div>
  );
}
