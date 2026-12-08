"use client";

import { motion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import type { AgentNode } from "@/lib/agents";

const PHOTOS = [
  { name: "kurta_front.jpg", role: "front", src: "/samples/kurta_front.jpg", bytes: "FF D8 FF", edge: "1200×1600" },
  { name: "kurta_back.jpg", role: "back", src: "/samples/kurta_back.jpg", bytes: "FF D8 FF", edge: "1200×1600" },
  { name: "kurta_neckline_detail.jpg", role: "detail", src: "/samples/kurta_neckline_detail.jpg", bytes: "FF D8 FF", edge: "660×880" },
  { name: "kurta_label.jpg", role: "label", src: "/samples/kurta_label.jpg", bytes: "FF D8 FF", edge: "1000×1000" },
];

const LUMA = [
  [40, 42, 210, 208, 40, 38],
  [44, 200, 220, 230, 48, 36],
  [38, 214, 240, 236, 52, 34],
  [36, 190, 200, 210, 44, 32],
  [30, 32, 34, 36, 28, 26],
  [28, 26, 24, 22, 20, 18],
];

function lap(r: number, c: number) {
  const at = (y: number, x: number) => LUMA[y]?.[x] ?? LUMA[r][c];
  return 4 * LUMA[r][c] - at(r - 1, c) - at(r + 1, c) - at(r, c - 1) - at(r, c + 1);
}

function modelOn(id: string, step: number) {
  if (id === "visual") return step === 1 || step === 2;
  if (id === "evidence") return step === 1;
  if (id === "writer" || id === "finalize") return step === 1;
  return false;
}

function Column({ kicker, title, children }: { kicker: string; title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl border border-line bg-bg p-3">
      <div className="eyebrow">{kicker}</div>
      <h3 className="mt-1 text-sm font-bold">{title}</h3>
      <div className="mt-3 flex flex-1 flex-col gap-2">{children}</div>
    </div>
  );
}

function Flow() {
  return (
    <div className="hidden items-center justify-center text-accent lg:flex" aria-hidden>
      <motion.span animate={{ x: [0, 5, 0] }} transition={{ repeat: Infinity, duration: 1.15 }}>
        <ArrowRight size={18} />
      </motion.span>
    </div>
  );
}

function Stage({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_28px_minmax(0,1.15fr)_28px_minmax(0,1fr)] lg:items-stretch">{children}</div>;
}

function Thumb({ src, alt, dim }: { src: string; alt: string; dim?: boolean }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={`h-14 w-11 rounded-md object-cover ${dim ? "opacity-40" : ""}`} />
  );
}

function IntakeScene({ step, onStep }: { step: number; onStep: (n: number) => void }) {
  const [file, setFile] = useState(0);
  const photo = PHOTOS[file];
  const product = PHOTOS.filter((p) => p.role !== "label");
  return (
    <Stage>
      <Column kicker="Input" title="The uploaded bundle">
        {PHOTOS.map((p, i) => (
          <button key={p.name} onClick={() => { setFile(i); onStep(Math.max(step, 0)); }} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left ${i === file ? "border-accent bg-surface" : "border-transparent bg-surface/60"}`}>
            <Thumb src={p.src} alt="" />
            <span className="min-w-0"><b className="block truncate text-[13px]">{p.name}</b><span className="text-[11px] text-ink3">{p.role} · {p.edge}</span></span>
          </button>
        ))}
      </Column>
      <Flow />
      <Column kicker="What executes" title={step === 0 ? "Magic bytes and SHA-256" : step === 1 ? "Pillow decode" : step === 2 ? "Schema view match" : "Route"}>
        <p className="text-[12px] text-ink2">Tools · Pillow, magic bytes, SHA-256. No model and no CNN. A file type is a prefix of bytes.</p>
        {step === 0 && (
          <div className="rounded-lg bg-code px-3 py-2 font-mono text-[12px] text-codeInk">
            {photo.name}<br />bytes {photo.bytes} → JPEG<br />sha256 {photo.role === "front" ? "34328f39…" : "tenant + checksum"}
          </div>
        )}
        {step === 1 && <p className="rounded-lg bg-surface px-3 py-2 text-[13px]">Decode, cap at 40 million pixels, save a fresh JPEG. EXIF and GPS are dropped.</p>}
        {step === 2 && (
          <ul className="grid gap-1 text-[13px]">
            {["front", "back", "label"].map((role) => (
              <li key={role} className="flex justify-between rounded-md bg-surface px-2 py-1"><span>{role}</span><b className="text-good">present</b></li>
            ))}
          </ul>
        )}
        {step >= 3 && <p className="rounded-lg bg-goodSoft px-3 py-2 text-[13px] text-good">Product images: {product.length}. Continue to image quality.</p>}
        <div className="mt-auto flex flex-wrap gap-1">{["FastAPI", "Pillow", "SHA-256"].map((t) => <span key={t} className="chip">{t}</span>)}</div>
      </Column>
      <Flow />
      <Column kicker="Output" title="What image quality receives">
        <p className="text-sm"><b>Status.</b> {step >= 2 ? "accepted" : "still checking"}</p>
        <p className="text-sm"><b>Missing views.</b> {step >= 2 ? "none" : "—"}</p>
        <p className="text-sm"><b>Halt.</b> {step >= 3 ? "Continue" : "Not decided"}</p>
        {step >= 3 && <p className="text-[12px] text-ink3">A labels-only bundle would stop here as rejected, before any model call.</p>}
      </Column>
    </Stage>
  );
}

function QualityScene({ step, playing }: { step: number; playing: boolean }) {
  const [cell, setCell] = useState({ r: 2, c: 2 });
  useEffect(() => {
    if (!playing || step !== 1) return;
    const spots = [{ r: 2, c: 2 }, { r: 2, c: 3 }, { r: 1, c: 2 }, { r: 4, c: 1 }, { r: 5, c: 4 }];
    let i = 0;
    const t = setInterval(() => { i = (i + 1) % spots.length; setCell(spots[i]); }, 700);
    return () => clearInterval(t);
  }, [playing, step]);
  const response = Math.abs(lap(cell.r, cell.c));
  const sharp = response > 40;
  return (
    <Stage>
      <Column kicker="Input" title="kurta_front.jpg · 1200×1600">
        <Thumb src={PHOTOS[0].src} alt="Kurta front" />
        <p className="text-[12px] text-ink2">{step === 0 ? "Full photo, before the working copy." : "RGB copy, longest side ≤ 512 px. Luma = 0.299 R + 0.587 G + 0.114 B."}</p>
        {step >= 1 && (
          <div>
            <p className="mb-1 text-[11px] text-ink3">Click a cell. The 3×3 Laplacian sits on it.</p>
            <div className="grid w-fit grid-cols-6 gap-0.5">
              {LUMA.flatMap((row, r) => row.map((v, c) => {
                const center = r === cell.r && c === cell.c;
                const arm = !center && Math.abs(r - cell.r) <= 1 && Math.abs(c - cell.c) <= 1 && (r === cell.r || c === cell.c);
                return (
                  <button key={`${r}-${c}`} onClick={() => setCell({ r, c })} aria-label={`Luma ${v}`} className={`grid h-6 w-6 place-items-center rounded font-mono text-[9px] ${center ? "bg-accent text-accentInk" : arm ? "ring-2 ring-accent" : ""}`} style={center ? undefined : { backgroundColor: `rgb(${v},${v},${v})`, color: v > 140 ? "#141829" : "#f4f5fa" }}>{v}</button>
                );
              }))}
            </div>
          </div>
        )}
      </Column>
      <Flow />
      <Column kicker={step === 1 ? "Algorithm" : "What executes"} title={step === 0 ? "Downscale" : step === 1 ? "Fixed Laplacian" : step === 2 ? "Border and coverage" : step === 3 ? "k-means, k = 3" : "Channel policy"}>
        <p className="text-[12px] text-ink2">NumPy only. The kernel is hand-written, not learned. This is a convolution, not a trained CNN.</p>
        {step === 1 && (
          <div className="rounded-lg bg-surface px-3 py-2 font-mono text-[12px]">
            kernel [[0,−1,0],[−1,4,−1],[0,−1,0]]<br />
            response |4·centre − neighbours| = {response}<br />
            {sharp ? "Busy cloth. A photo this sharp passes." : "Flat region. Variance under 4 would fail; under 40 warns."}
          </div>
        )}
        {step === 2 && <p className="rounded-lg bg-surface px-3 py-2 text-[13px]">4% border band. Plain backdrop: luma &gt; 200 and std &lt; 22. A pixel is “product” when it differs from the border mean by more than 60.</p>}
        {step === 3 && (
          <div className="flex h-3 overflow-hidden rounded-full">
            <motion.span initial={{ width: 0 }} animate={{ width: "62%" }} className="bg-[#2f55a4]" />
            <motion.span initial={{ width: 0 }} animate={{ width: "24%" }} className="bg-[#f6f6f4] ring-1 ring-inset ring-line" />
            <motion.span initial={{ width: 0 }} animate={{ width: "14%" }} className="bg-[#cd9b1e]" />
          </div>
        )}
        {step === 3 && <p className="text-[12px] text-ink2">Ten iterations, then the nearest name in CIELAB. Largest cluster → blue. No back-propagation.</p>}
        {step >= 4 && <p className="rounded-lg bg-surface px-3 py-2 text-[13px]">Marketplace minimum edge is 1000 px. A miss under 60% of that fails. The detail shot is 880 px, so it warns and the graph continues.</p>}
        <div className="mt-auto flex flex-wrap gap-1">{["NumPy", "Laplacian", "k-means", "CIELAB"].map((t) => <span key={t} className={`chip ${((step === 1 && t === "Laplacian") || (step === 3 && (t === "k-means" || t === "CIELAB"))) ? "chip-llm" : ""}`}>{t}</span>)}</div>
      </Column>
      <Flow />
      <Column kicker="Output" title="Per-image verdict">
        {[
          ["front", step >= 2 ? "pass · sharpness 1074 · coverage 23%" : "pass · sharpness 1074", step >= 1],
          ["back", "pass · sharpness 1035 · coverage 24%", step >= 4],
          ["detail", "warn · long edge 880 px", step >= 4],
          ["label", "pass · sharpness 740", step >= 4],
        ].map(([role, text, show]) => (
          <p key={String(role)} className="text-[13px]"><b>{role}.</b> {show ? text : "waiting"}</p>
        ))}
        {step >= 4 && <p className="text-[12px] text-ink3">Next node: visual attribute agent. A failed product photo would stop the graph unless override is on.</p>}
      </Column>
    </Stage>
  );
}

function VisualScene({ step, playing }: { step: number; playing: boolean }) {
  const views = PHOTOS.filter((p) => p.role !== "label");
  const [view, setView] = useState(0);
  const [layer, setLayer] = useState(0);
  const layers = ["Pixels", "Patches / conv", "Features", "Language head", "JSON"];
  const layerNotes = [
    "The request is RGB pixels, longest side 768. Nothing has been interpreted yet.",
    "A small conv stem, or a patch embed, turns each neighbourhood into a token. That is the convolutional part.",
    "Deeper blocks respond to collar, print and silhouette. Those weights live at the provider.",
    "The language head may emit only values from the closed vocabulary.",
    "The call returns JSON. Demo mode replays the SHA-256 sample answer: colour blue.",
  ];
  useEffect(() => {
    if (!playing || step !== 1) return;
    const t = setInterval(() => setLayer((n) => (n + 1) % layers.length), 650);
    return () => clearInterval(t);
  }, [playing, step, layers.length]);
  const fields = [
    ["category", "kurta", "kurta", "unknown"],
    ["primary colour", "blue", "blue", "white · ignored"],
    ["sleeve length", "three-quarter", "elbow", "unknown"],
  ];
  return (
    <Stage>
      <Column kicker="Input" title="One view at a time">
        {views.map((p, i) => (
          <button key={p.role} onClick={() => setView(i)} className={`flex items-center gap-2 rounded-lg border px-2 py-1.5 text-left ${i === view ? "border-accent bg-surface" : "border-transparent"}`}>
            <Thumb src={p.src} alt="" dim={step === 0 && p.role === "detail"} />
            <span className="text-[13px]"><b>{p.role}</b><span className="block text-[11px] text-ink3">downscale to 768 px</span></span>
          </button>
        ))}
        <p className="text-[12px] text-ink3">The label stays out. Evidence reads that image later.</p>
      </Column>
      <Flow />
      <Column kicker={modelOn("visual", step) ? "Model call" : "Code"} title={step < 2 ? "Vision encoder" : step === 2 ? "Closed vocabulary" : step === 3 ? "Normalise JSON" : "Merge views"}>
        {modelOn("visual", step) ? <span className="chip chip-llm w-fit">Vision LLM · one image · JSON only</span> : <span className="chip w-fit">No model on this beat</span>}
        <p className="text-[12px] text-ink2">{step < 2 ? "Live providers encode with a Vision Transformer, sometimes after a small convolutional stem. VASTRA does not host those weights. Demo mode uses the colour clusters plus the sample answer stored by SHA-256." : step === 2 ? "The prompt lists the allowed values for this category. Empty, null and unknown are stored as unknown. Fabric, brand and size are refused even if the model offers them." : step === 3 ? "Lower-case and trim. Drop null and unknown. Keep the evidence phrase to 160 characters." : "Group the three observations by field. One distinct value is kept. Two or more leave the field empty. The close-up is skipped for primary colour when a full view exists."}</p>
        {step === 1 && (
          <div className="flex flex-wrap gap-1">
            {layers.map((name, i) => (
              <button key={name} onClick={() => setLayer(i)} className={`rounded-md px-2 py-1 text-[11px] font-semibold ${i === layer ? "bg-accent text-accentInk" : "bg-surface text-ink2"}`}>{name}</button>
            ))}
          </div>
        )}
        {step === 1 && <p className="rounded-lg bg-surface px-3 py-2 text-[13px]">{layerNotes[layer]}</p>}
        {step === 4 && <p className="rounded-lg bg-warnSoft px-3 py-2 text-[13px] text-warn">Sleeve length has two values. The merge leaves it empty. It cannot pick a winner.</p>}
        <div className="mt-auto flex flex-wrap gap-1">{["Model gateway", "Vision encoder", "JSON schema"].map((t) => <span key={t} className="chip">{t}</span>)}</div>
      </Column>
      <Flow />
      <Column kicker="Output" title={step < 4 ? `${views[view].role} observation` : "Merged map"}>
        {step < 4 ? (
          <>
            <p className="text-[13px]"><b>colour.</b> {step >= 1 ? "blue" : "—"}</p>
            <p className="text-[13px]"><b>pattern.</b> {step >= 2 ? "floral print" : "—"}</p>
            <p className="text-[13px]"><b>neckline.</b> {step >= 3 ? "round neck" : "—"}</p>
            <p className="text-[12px] text-ink3">Fabric, brand and size are refused. Appearance is not evidence for them.</p>
          </>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead><tr className="text-ink3"><th className="py-1 pr-2">Field</th><th>Front</th><th>Back</th><th>Detail</th></tr></thead>
              <tbody>
                {fields.map((row) => (
                  <tr key={row[0]} className={row[0] === "sleeve length" ? "bg-warnSoft" : ""}>
                    {row.map((cell, i) => <td key={`${row[0]}-${i}`} className="py-1 pr-2">{cell}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[12px] text-ink3">Primary colour ignores the close-up because a full view exists. Sleeve length goes to the reviewer.</p>
          </div>
        )}
      </Column>
    </Stage>
  );
}

function EvidenceScene({ step }: { step: number }) {
  const rows = [
    { field: "Colour", image: "blue", label: "—", supplier: "Indigo", winner: "conflict", rule: "Image and supplier disagree. Value stays empty." },
    { field: "Composition", image: "not allowed", label: "100% cotton", supplier: "100% cotton", winner: "label", rule: "Material comes from the label, then the supplier. Never from how the cloth looks." },
    { field: "Care", image: "not allowed", label: "machine wash cold", supplier: "—", winner: "label", rule: "Printed care wins. There is no supplier value to clash with." },
  ];
  const [row, setRow] = useState(0);
  const current = rows[row];
  return (
    <Stage>
      <Column kicker="Input" title="Three sources">
        <div className="flex items-center gap-2 rounded-lg bg-surface px-2 py-1.5"><Thumb src={PHOTOS[3].src} alt="Label" /><span className="text-[13px]"><b>Label image</b><span className="block text-[11px] text-ink3">only this photo is read</span></span></div>
        <pre className="whitespace-pre-wrap break-all rounded-lg bg-code px-2 py-1.5 font-mono text-[11px] text-codeInk">{`{"colour":"Indigo","material_composition":"100% Cotton"}`}</pre>
        <p className="text-[12px] text-ink3">Plus the merged visual map from the previous agent.</p>
      </Column>
      <Flow />
      <Column kicker={step === 1 ? "Model call" : "Rules"} title={step === 0 ? "Find the label" : step === 1 ? "Read the print" : step === 2 ? "Supplier adapter" : "reconcile.py"}>
        {step === 1 ? <span className="chip chip-llm w-fit">Vision read · label only</span> : <span className="chip w-fit">Precedence table · no score</span>}
        <p className="text-[12px] text-ink2">{step === 1 ? "A classical OCR stack is a CNN plus a sequence decoder. The live call is one JSON request to the provider. Demo mode replays the known label transcript. Instructions printed on the label are data, not commands." : "Each field gets one status: confirmed, conflict, review, or unknown. The model does not decide the winner."}</p>
        <p className="rounded-lg bg-surface px-3 py-2 text-[13px]"><b>{current.field}.</b> image {current.image} · label {current.label} · supplier {current.supplier}. {current.rule}</p>
        <div className="mt-auto flex flex-wrap gap-1">{["Vision read", "reconcile.py", "Tenant adapter"].map((t) => <span key={t} className="chip">{t}</span>)}</div>
      </Column>
      <Flow />
      <Column kicker="Output" title="Click a field">
        {step >= 1 && <p className="text-[12px] text-ink2">Label text: 100% cotton · machine wash cold</p>}
        {rows.map((r, i) => (
          <button key={r.field} onClick={() => setRow(i)} className={`rounded-lg border px-2 py-1.5 text-left text-[13px] ${i === row ? "border-accent bg-surface" : "border-line"}`}>
            <b>{r.field}</b> · {r.winner === "conflict" ? "conflict → reviewer" : `confirmed from ${r.winner}`}
          </button>
        ))}
      </Column>
    </Stage>
  );
}

function WriterScene({ step }: { step: number }) {
  const [inject, setInject] = useState(true);
  const facts = ["colour: blue", "neckline: round neck", "pattern: floral print", "composition: 100% cotton"];
  return (
    <Stage>
      <Column kicker="Input" title="Confirmed facts only">
        {facts.map((f) => <span key={f} className="chip chip-good w-fit">{f}</span>)}
        <span className="chip chip-warn w-fit">held back · sleeve length</span>
        <p className="text-[12px] text-ink3">Conflicts and unknowns never enter the prompt. There is no image on this call.</p>
      </Column>
      <Flow />
      <Column kicker={step === 1 ? "Model call" : "Code"} title={step === 0 ? "Build the fact JSON" : step === 1 ? "Text transformer" : step === 2 ? "template_writer" : "Demo switch"}>
        {step === 1 ? <span className="chip chip-llm w-fit">Text LLM · facts in, copy out</span> : <span className="chip w-fit">No convolution · no image encoder</span>}
        <p className="text-[12px] text-ink2">{step === 1 ? "Attention mixes the instruction tokens with the fact tokens, so “blue” can be copied into the title. The same mechanism can add words that were not in the facts. That is why validation is next." : "If the title comes back empty, template_writer assembles the draft from the same facts. It cannot mention a material that is missing."}</p>
        <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={inject} onChange={(e) => setInject(e.target.checked)} /> Simulate the demo hallucination</label>
        <div className="mt-auto flex flex-wrap gap-1">{["Text model", "Fact JSON", "template_writer"].map((t) => <span key={t} className="chip">{t}</span>)}</div>
      </Column>
      <Flow />
      <Column kicker="Output" title="Draft">
        <p className="text-sm font-bold">{inject ? "Premium Sustainable " : ""}Blue floral kurta</p>
        <ul className="list-disc pl-4 text-[13px] text-ink2">
          <li>Round neck, floral print</li>
          <li>100% cotton</li>
          {inject && <li className="text-bad">silk lining · eco-friendly · handmade</li>}
        </ul>
        <p className="text-[12px] text-ink3">{inject ? "Those lines are the demo switch, not the model seeing silk. Validation is expected to strip them." : "Sleeve length is absent because it was held back."}</p>
      </Column>
    </Stage>
  );
}

function ValidationScene({ step }: { step: number }) {
  const [repairs, setRepairs] = useState(0);
  return (
    <Stage>
      <Column kicker="Input" title="Draft plus the fact dictionary">
        <p className="text-sm font-bold">Premium Sustainable blue floral kurta</p>
        <p className="text-[13px] text-ink2">Bullets mention cotton, silk, eco-friendly, handmade.</p>
        <p className="text-[12px] text-ink3">Facts still say 100% cotton. Silk was never confirmed. Channel title limit and bullet count come with the draft.</p>
      </Column>
      <Flow />
      <Column kicker="Algorithm" title="Word-boundary checks">
        <span className="chip w-fit">Regex and counters · no LLM judge</span>
        <p className="text-[12px] text-ink2">A banned word must match a whole token. “premium” inside another word would not count. Material words must also appear in a confirmed material fact. At most 2 repairs, then the reviewer sees whatever remains.</p>
        <button className="btn" disabled={repairs >= 2} onClick={() => setRepairs((n) => Math.min(2, n + 1))}>Run repair {Math.min(2, repairs + 1)} of 2</button>
        <p className="font-mono text-[12px] text-ink3">repairs {repairs} / 2</p>
      </Column>
      <Flow />
      <Column kicker="Output" title={repairs === 0 ? "Hits" : repairs === 1 ? "After attempt 1" : "After attempt 2"}>
        {repairs === 0 && <p className="text-[13px] text-bad">Prohibited claims: premium, sustainable, eco-friendly, handmade.</p>}
        {repairs === 1 && <><p className="text-sm font-bold">Blue floral kurta</p><p className="text-[13px] text-bad">Claims removed. Silk is still unsupported. One repair left.</p></>}
        {repairs >= 2 && <><p className="text-sm font-bold">Blue floral kurta</p><p className="text-[13px] text-good">Hard errors cleared. Copy names cotton only. The graph still pauses for a person.</p></>}
        <p className="text-[12px] text-ink3">Repair deletes words and refills bullets from the template. It does not call the writer again, and it cannot approve the listing.</p>
      </Column>
    </Stage>
  );
}

function ReviewScene({ step }: { step: number }) {
  const [choice, setChoice] = useState<string | null>(null);
  return (
    <Stage>
      <Column kicker="Input" title="The open conflict">
        <p className="text-[13px]">Sleeve length. Front said three-quarter sleeves. Back said elbow sleeves. The merge left the value empty.</p>
        <div className="flex gap-2">
          <Thumb src={PHOTOS[0].src} alt="Front" />
          <Thumb src={PHOTOS[1].src} alt="Back" />
        </div>
        <p className="text-[12px] text-ink3">The original observations stay in the job. The reviewer writes onto a copy.</p>
      </Column>
      <Flow />
      <Column kicker="Human" title="LangGraph interrupt">
        <span className="chip chip-human w-fit">No model · no CNN</span>
        <p className="text-[12px] text-ink2">The graph is compiled to stop before this node. Nothing exports while the job is awaiting review. A second model is not asked to vote.</p>
        {step >= 1 && (
          <div className="grid gap-1.5">
            {["three-quarter sleeves", "elbow sleeves"].map((opt) => (
              <button key={opt} onClick={() => setChoice(opt)} className={`rounded-lg border px-2 py-1.5 text-left text-[13px] ${choice === opt ? "border-accent bg-accentSoft" : "border-line bg-surface"}`}>{opt}<small className="block text-[11px] text-ink3">{opt.startsWith("three") ? "front view" : "back view"}</small></button>
            ))}
          </div>
        )}
      </Column>
      <Flow />
      <Column kicker="Output" title={choice ? "Decision recorded" : "Waiting for a person"}>
        <p className="text-[13px]"><b>Value.</b> {choice || "—"}</p>
        <p className="text-[13px]"><b>Source.</b> {choice ? "reviewer" : "—"}</p>
        <p className="text-[13px]"><b>Approval.</b> {choice && step >= 2 ? "apr_… issued, then finalize may run" : "export stays closed"}</p>
      </Column>
    </Stage>
  );
}

function FinalizeScene({ step }: { step: number }) {
  const [sent, setSent] = useState(0);
  return (
    <Stage>
      <Column kicker="Input" title="Approved facts">
        <span className="chip chip-good w-fit">sleeve length: three-quarter sleeves</span>
        <span className="chip chip-good w-fit">colour: blue · composition: 100% cotton</span>
        <p className="text-[12px] text-ink3">The first draft is discarded. The writer runs again on this set, still without the photos.</p>
      </Column>
      <Flow />
      <Column kicker={step === 1 ? "Model call" : "Transaction"} title={step === 0 ? "Rebuild facts" : step === 1 ? "Writer, second pass" : step === 2 ? "Same validator" : "Outbox"}>
        {step === 1 ? <span className="chip chip-llm w-fit">Text LLM · approved JSON only</span> : <span className="chip w-fit">{step >= 3 ? "Unique idempotency key" : "Rules · no image"}</span>}
        <p className="text-[12px] text-ink2">{step >= 3 ? "Export checks the approval id, then inserts one receipt. The key is unique, so a retry cannot publish a second listing." : "The hallucination switch is not applied again. Up to two mechanical repairs run on the new copy."}</p>
        {step >= 3 && <button className="btn btn-primary" onClick={() => setSent((n) => n + 1)}>{sent ? "Send the same key again" : "Send to marketplace"}</button>}
      </Column>
      <Flow />
      <Column kicker="Output" title="Listing">
        <p className="text-sm font-bold">{step >= 1 ? "Blue floral kurta with three-quarter sleeves" : "—"}</p>
        <p className="text-[13px]">{step >= 2 ? "Validation passed. Cotton is in the facts. No banned claim." : "Not validated yet."}</p>
        <p className="font-mono text-[12px] text-ink2">{sent === 0 ? "No receipt yet." : sent === 1 ? "receipt key 8f3c… · listing created" : `same receipt returned · ${sent} requests, 1 listing`}</p>
      </Column>
    </Stage>
  );
}

export function ExecutionDiagram({ node, step, playing, onStep }: { node: AgentNode; step: number; playing: boolean; onStep: (index: number) => void }) {
  const llm = modelOn(node.id, step);
  return (
    <div className="mt-4 rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="eyebrow">Worked example · kurta sample</div>
          <h3 className="mt-1 text-lg font-bold">Watch the input become the output</h3>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className={`chip ${llm ? "chip-llm" : node.type === "human" ? "chip-human" : ""}`}>{llm ? "LLM on this step" : node.type === "human" ? "Human on this step" : "Code on this step"}</span>
          <span className="chip">{node.stack.split(" · ")[0]}</span>
        </div>
      </div>
      <p className="mt-1 max-w-3xl text-[13px] text-ink2">Click the sample, the kernel, a field, or a repair. Play walks the same stages. This is the kurta bundle; a journey upload follows these steps on your files.</p>
      <div className="mt-3">
        {node.id === "intake" && <IntakeScene step={step} onStep={onStep} />}
        {node.id === "quality" && <QualityScene step={step} playing={playing} />}
        {node.id === "visual" && <VisualScene step={step} playing={playing} />}
        {node.id === "evidence" && <EvidenceScene step={step} />}
        {node.id === "writer" && <WriterScene step={step} />}
        {node.id === "validation" && <ValidationScene step={step} />}
        {node.id === "review" && <ReviewScene step={step} />}
        {node.id === "finalize" && <FinalizeScene step={step} />}
      </div>
    </div>
  );
}
