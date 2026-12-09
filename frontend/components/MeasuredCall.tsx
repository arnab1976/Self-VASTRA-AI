"use client";

import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import {
  MEAN, N, STD, TITLE_VECTOR,
  type Cell, type Grid, type RGB,
  colourName, colourShares, cosine, factVector, luma, normalizeChannel, SAMPLE_LABEL,
  patchCells, patchIndexOf, patchVector, project, round3, shareLine, tokenOf, wordId, wordScore,
} from "@/lib/pixelMath";

const PLACES = ["top left", "top right", "bottom left", "bottom right"];

const DEMO_EVIDENCE = {
  ocr: "SIZE M\n100% COTTON\nMADE IN INDIA\nMachine wash cold. Do not bleach. Dry in shade.",
  fields: [
    { label: "Material composition", value: "100% Cotton" },
    { label: "Care instructions", value: "Machine wash cold. Do not bleach. Dry in shade." },
    { label: "Country of origin", value: "India" },
    { label: "Size", value: "M" },
  ],
};

function loadGrid(src: string, onGrid: (grid: Grid) => void, onError: (message: string) => void) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = N;
    canvas.height = N;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
      onError("The sample grid could not be drawn.");
      return;
    }
    ctx.drawImage(img, 0, 0, N, N);
    try {
      const data = ctx.getImageData(0, 0, N, N).data;
      const grid: Grid = [];
      for (let r = 0; r < N; r++) {
        const row: RGB[] = [];
        for (let c = 0; c < N; c++) {
          const i = (r * N + c) * 4;
          row.push([data[i], data[i + 1], data[i + 2]]);
        }
        grid.push(row);
      }
      onGrid(grid);
    } catch {
      onError("The browser would not read the pixels of this file.");
    }
  };
  img.onerror = () => onError("This photograph could not be opened for the pixel sample.");
  img.src = src;
}

function GridView({ grid, cell, onPick, showPatch }: { grid: Grid; cell: Cell; onPick: (cell: Cell) => void; showPatch: boolean }) {
  const patch = patchIndexOf(cell);
  return (
    <div>
      <div className="grid w-full max-w-[280px] grid-cols-8 gap-0.5" role="grid" aria-label="8 by 8 sample of this photograph">
        {grid.map((row, r) => row.map((rgb, c) => {
          const on = cell.r === r && cell.c === c;
          const inPatch = showPatch && patchIndexOf({ r, c }) === patch;
          return (
            <button
              key={`${r}-${c}`}
              type="button"
              role="gridcell"
              aria-label={`Row ${r + 1}, column ${c + 1}, red ${rgb[0]}, green ${rgb[1]}, blue ${rgb[2]}`}
              onClick={() => onPick({ r, c })}
              className={`aspect-square rounded-[2px] ${on ? "ring-2 ring-accent ring-offset-1" : inPatch ? "ring-1 ring-ink/40" : ""}`}
              style={{ background: `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})` }}
            />
          );
        }))}
      </div>
      <p className="mt-2 text-[11px] text-ink3">Each square is one region of the loaded photograph. Click one to pin its numbers.</p>
    </div>
  );
}

function ChannelCards({ rgb, normalized }: { rgb: RGB; normalized?: number[] }) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {(["R", "G", "B"] as const).map((name, index) => (
        <div key={name} className="rounded-lg border border-line bg-bg p-2">
          <div className="text-[11px] text-ink3">{name}</div>
          <div className="font-mono text-base font-semibold">{rgb[index]}</div>
          {normalized && <div className="font-mono text-[11px] text-accent">{normalized[index].toFixed(3)}</div>}
        </div>
      ))}
    </div>
  );
}

export function MeasuredVision({
  stage, agent, imageSrc, imageAlt, fieldLabel, printed = [], ocrText = "",
}: {
  stage: string;
  agent: "visual" | "evidence";
  imageSrc?: string;
  imageAlt: string;
  fieldLabel: string;
  printed?: { label: string; value: string }[];
  ocrText?: string;
}) {
  const [grid, setGrid] = useState<Grid | null>(agent === "evidence" && !imageSrc ? SAMPLE_LABEL : null);
  const [error, setError] = useState<string | null>(null);
  const [cell, setCell] = useState<Cell>({ r: 0, c: 0 });

  useEffect(() => {
    setError(null);
    setCell({ r: 0, c: 0 });
    if (!imageSrc) {
      if (agent === "evidence") {
        setGrid(SAMPLE_LABEL);
      } else {
        setGrid(null);
        setError("No photograph is attached to this call yet.");
      }
      return;
    }
    setGrid(null);
    let alive = true;
    loadGrid(imageSrc, (next) => { if (alive) setGrid(next); }, (message) => { if (alive) setError(message); });
    return () => { alive = false; };
  }, [imageSrc, agent]);

  const math = useMemo(() => {
    if (!grid) return null;
    const rgb = grid[cell.r][cell.c];
    const normalized = rgb.map((value, channel) => normalizeChannel(value, channel));
    const patch = patchIndexOf(cell);
    const flat = patchVector(grid, patch);
    const token = project(flat);
    const tokens = Array.from({ length: 16 }, (_, index) => tokenOf(grid, index));
    const weights = tokens.map((other) => cosine(token, other));
    const colours = colourShares(grid);
    return { rgb, normalized, patch, flat, token, weights, colours, luma: luma(rgb) };
  }, [grid, cell]);

  const usingSample = agent === "evidence" && !imageSrc;
  if (error) return <p className="text-sm text-ink2">{error} The formulas stay hidden until the pixels can be read.</p>;
  if (!grid || !math) return <p className="text-sm text-ink2">Reading {imageAlt} into 64 pixels…</p>;

  const showPatch = agent === "evidence"
    ? stage === "matrix" || stage === "token" || stage === "score" || stage === "letters"
    : stage !== "pixels" && stage !== "normalize";
  const ranked = math.colours.shares
    .map((share) => ({ ...share, score: wordScore(math.colours.hidden, share.vector) }))
    .sort((a, b) => b.score - a.score);
  const colourWinner = ranked[0];
  const replyRows = (() => {
    const rows = printed.length ? printed : DEMO_EVIDENCE.fields;
    const filled = rows.some((row) => row.value);
    return filled ? rows : DEMO_EVIDENCE.fields.map((row, index) => ({ label: rows[index]?.label || row.label, value: row.value }));
  })();
  const replyOcr = ocrText.trim() || (imageSrc || usingSample ? DEMO_EVIDENCE.ocr : "");
  const liveReply = !!ocrText.trim() || printed.some((row) => row.value);
  const transcript = replyOcr.split(/\s+/).filter(Boolean)[0];
  const transcriptId = transcript ? wordId(transcript) : null;

  if (agent === "evidence") {
    return (
      <div className="space-y-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-lg border border-dashed border-line bg-bg px-3 py-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink3">Garment photograph</p>
            <p className="mt-1 text-sm text-ink2">Not sent on this call. The visual agent already read it.</p>
          </div>
          <motion.div
            key={stage}
            initial={{ opacity: 0.4, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-lg border border-accent bg-accentSoft px-3 py-2"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Label photograph</p>
            <p className="mt-1 text-sm font-semibold text-ink">{imageAlt}</p>
            <p className="text-xs text-ink2">{usingSample ? "Sample tag, because no label file is attached." : "This is the only image gemini-2.5-flash-lite receives here."}</p>
          </motion.div>
        </div>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,280px)_1fr]">
          <div>
            {imageSrc && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imageSrc} alt={imageAlt} className="mb-2 aspect-[4/5] w-full max-w-[280px] rounded-lg border border-line bg-[#f4f1ea] object-contain" />
            )}
            {stage !== "pixels" && <GridView grid={grid} cell={cell} onPick={setCell} showPatch={showPatch} />}
            {stage === "pixels" && (
              <p className="text-xs text-ink2">Play moves from this split into the label pixels, then into the printed reply.</p>
            )}
          </div>
          <div className="min-w-0 space-y-3 text-sm">
            {stage !== "pixels" && (
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink3">
                Pixel row {cell.r + 1}, column {cell.c + 1} · patch T{math.patch + 1} · luma {math.luma}
              </p>
            )}
            {stage === "pixels" && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-2">
                <p className="text-ink2">One bundle, two jobs. Colour, pattern, neck and sleeve stay with the garment. Cloth, care, origin and size wait for this label.</p>
                <p className="rounded-lg bg-bg px-3 py-2 font-mono text-xs text-ink2">request.image = label only · garment = excluded</p>
              </motion.div>
            )}
            {stage === "normalize" && (
              <>
                <ChannelCards rgb={math.rgb} />
                <p className="text-ink2">Red {math.rgb[0]}, green {math.rgb[1]}, blue {math.rgb[2]}. This region of {imageAlt} is still unnamed print or paper.</p>
              </>
            )}
            {stage === "patch" && (
              <>
                <ChannelCards rgb={math.rgb} normalized={math.normalized} />
                <p className="font-mono text-[11px] leading-5 text-ink2">
                  {(["R", "G", "B"] as const).map((name, index) => (
                    <span key={name} className="block">
                      {name}: ({math.rgb[index]} / 255 − {MEAN[index]}) / {STD[index]} = {math.normalized[index].toFixed(3)}
                    </span>
                  ))}
                </p>
              </>
            )}
            {stage === "matrix" && (
              <ul className="grid gap-1">
                {patchCells(grid, math.patch).map((item, index) => (
                  <li key={PLACES[index]} className="font-mono text-xs text-ink2">
                    {PLACES[index]} · R {item.rgb[0]} G {item.rgb[1]} B {item.rgb[2]} → {item.rgb.map((value, channel) => normalizeChannel(value, channel).toFixed(3)).join(", ")}
                  </li>
                ))}
              </ul>
            )}
            {stage === "token" && (
              <div>
                <p className="grid grid-cols-4 gap-1">
                  {["mean R", "mean G", "mean B", "brightness"].map((label, index) => (
                    <span key={label} className="rounded-lg bg-bg px-1 py-1 text-center">
                      <span className="block text-[10px] text-ink3">{label}</span>
                      <span className="font-mono text-sm">{math.token[index].toFixed(3)}</span>
                    </span>
                  ))}
                </p>
                <p className="mt-2 text-ink2">These four numbers describe the patch. The reply is still not text.</p>
              </div>
            )}
            {stage === "score" && (
              <div className="space-y-2">
                <p className="font-mono text-xs text-ink2">luma = 0.299×{math.rgb[0]} + 0.587×{math.rgb[1]} + 0.114×{math.rgb[2]} = {math.luma}</p>
                <p className={`rounded-lg px-3 py-2 text-sm ${math.luma < 140 ? "bg-ink text-surface" : "bg-bg text-ink2"}`}>
                  {math.luma < 140 ? "Dark enough to be print on the tag." : "Label ground. The ink sits on the darker squares."}
                </p>
                <p className="text-ink2">The model reads the whole label, not one square. The next step is the printed reply.</p>
              </div>
            )}
            {stage === "letters" && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-accent">Evidence reply</p>
                {!liveReply && <p className="text-xs text-ink3">Demo reply for this label. When Evidence finishes on the journey, these values come from that run.</p>}
                <pre className="overflow-x-auto rounded-xl border border-line bg-code p-3 font-mono text-[11px] leading-5 text-codeInk">{JSON.stringify({
                  ocr_text: replyOcr.replace(/\n/g, " · "),
                  fields: Object.fromEntries(replyRows.map((row) => [row.label, row.value || null])),
                }, null, 2)}</pre>
                <div className="grid gap-1">
                  {replyRows.map((row, index) => (
                    <motion.p
                      key={row.label}
                      initial={{ opacity: 0, x: -6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.08 * index }}
                      className="flex justify-between gap-3 rounded-lg bg-bg px-3 py-1.5 font-mono text-xs"
                    >
                      <span className="text-ink2">{row.label}</span>
                      <span className="font-semibold text-ink">{row.value || "null"}</span>
                    </motion.p>
                  ))}
                </div>
                {transcriptId && <p className="font-mono text-xs text-ink2">{transcript} = {transcriptId.codes.join(" + ")} = {transcriptId.id}</p>}
                <p className="text-xs text-ink2">Reconcile then compares these values with the supplier sheet in code. That comparison does not call the model.</p>
              </motion.div>
            )}
            <p className="text-[11px] leading-relaxed text-ink3">{usingSample ? "Sample label, not your photograph. Click a square and the formula follows it." : "Teaching scale on the loaded label. The live call sends this JPEG only."}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,280px)_1fr]">
      <div>
        <GridView grid={grid} cell={cell} onPick={setCell} showPatch={showPatch} />
      </div>
      <div className="min-w-0 space-y-3 text-sm">
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink3">
          Pixel row {cell.r + 1}, column {cell.c + 1} · patch T{math.patch + 1} · {colourName(math.rgb)}
        </p>
        {(stage === "pixels" || stage === "normalize") && <ChannelCards rgb={math.rgb} normalized={stage === "normalize" ? math.normalized : undefined} />}
        {stage === "pixels" && (
          <p className="text-ink2">Red {math.rgb[0]}, green {math.rgb[1]}, blue {math.rgb[2]}. These three integers are this region of {imageAlt}. Nothing has been named yet.</p>
        )}
        {stage === "normalize" && (
          <p className="font-mono text-[11px] leading-5 text-ink2">
            {(["R", "G", "B"] as const).map((name, index) => (
              <span key={name} className="block">
                {name}: ({math.rgb[index]} / 255 − {MEAN[index]}) / {STD[index]} = {math.normalized[index].toFixed(3)}
              </span>
            ))}
          </p>
        )}
        {stage === "patch" && (
          <ul className="grid gap-1">
            {patchCells(grid, math.patch).map((item, index) => (
              <li key={PLACES[index]} className="font-mono text-xs text-ink2">
                {PLACES[index]} · R {item.rgb[0]} G {item.rgb[1]} B {item.rgb[2]} → {item.rgb.map((value, channel) => normalizeChannel(value, channel).toFixed(3)).join(", ")}
              </li>
            ))}
          </ul>
        )}
        {stage === "matrix" && (
          <div className="space-y-1 font-mono text-[11px] leading-5 text-ink2">
            <p>12 numbers: [{math.flat.map((value) => value.toFixed(3)).join(", ")}]</p>
            <p>mean R = ({[0, 3, 6, 9].map((i) => math.flat[i].toFixed(3)).join(" + ")}) / 4 = {math.token[0].toFixed(3)}</p>
            <p>mean G = ({[1, 4, 7, 10].map((i) => math.flat[i].toFixed(3)).join(" + ")}) / 4 = {math.token[1].toFixed(3)}</p>
            <p>mean B = ({[2, 5, 8, 11].map((i) => math.flat[i].toFixed(3)).join(" + ")}) / 4 = {math.token[2].toFixed(3)}</p>
            <p>brightness = (sum of 12) / 12 = {math.token[3].toFixed(3)}</p>
          </div>
        )}
        {stage === "token" && (
          <div>
            <p className="grid grid-cols-4 gap-1">
              {["mean R", "mean G", "mean B", "brightness"].map((label, index) => (
                <span key={label} className="rounded-lg bg-bg px-1 py-1 text-center">
                  <span className="block text-[10px] text-ink3">{label}</span>
                  <span className="font-mono text-sm">{math.token[index].toFixed(3)}</span>
                </span>
              ))}
            </p>
            <p className="mt-2 text-ink2">
              The closest other patch is T{math.weights.reduce((best, weight, index, all) => (index !== math.patch && weight > all[best] ? index : best), math.patch === 0 ? 1 : 0) + 1}, cosine {Math.max(...math.weights.filter((_, index) => index !== math.patch)).toFixed(3)}. These are still numbers.
            </p>
          </div>
        )}
        {stage === "score" && (
          <div className="space-y-1">
            {math.colours.shares.filter((share) => share.count > 0).map((share) => (
              <p key={share.name} className="font-mono text-xs text-ink2">{share.name}: {shareLine(share.count, 64)}</p>
            ))}
            <p className="font-mono text-xs">h = [{math.colours.hidden.map((share) => share.toFixed(3)).join(", ")}]</p>
            {ranked.map((share) => (
              <p key={share.name} className={`font-mono text-xs ${share.name === colourWinner.name ? "text-accent" : "text-ink2"}`}>
                score({share.name}) = {math.colours.hidden.map((shareValue, index) => `${shareValue.toFixed(3)}×${share.vector[index].toFixed(2)}`).join(" + ")} = {share.score.toFixed(3)} · id {share.id}
              </p>
            ))}
          </div>
        )}
        {stage === "letters" && colourWinner && (
          <div className="space-y-2">
            <p className="text-xs text-ink2">This square, row {cell.r + 1} column {cell.c + 1}, is {colourName(math.rgb)}. The word in the JSON is the largest share of all 64 squares, counted separately from this one square.</p>
            {math.colours.shares.filter((share) => share.count > 0).map((share) => (
              <p key={share.name} className={`font-mono text-xs ${share.name === colourWinner.name ? "text-accent" : "text-ink2"}`}>{share.name}: {shareLine(share.count, 64)}</p>
            ))}
            <p className="font-mono text-sm">{`{ "${fieldLabel}": "${colourWinner.name}" }`}</p>
            <p className="text-xs text-ink2">Id {colourWinner.id} spells {colourWinner.name}. {fieldLabel} is the colour field. Category is the garment type, and this count does not fill it.</p>
          </div>
        )}
        <p className="text-[11px] leading-relaxed text-ink3">Teaching scale on the loaded file, not Gemini’s weights. The live call sends the JPEG. These 64 numbers are the arithmetic of this photograph.</p>
      </div>
    </div>
  );
}

const DEMO_WRITER_FACTS: { label: string; value: string; source: "image" | "label" }[] = [
  { label: "Category", value: "kurta", source: "image" },
  { label: "Pattern", value: "floral print", source: "image" },
  { label: "Neckline", value: "round neck", source: "image" },
  { label: "Sleeve length", value: "three-quarter sleeves", source: "image" },
  { label: "Silhouette", value: "straight", source: "image" },
  { label: "Length", value: "knee length", source: "image" },
  { label: "Material composition", value: "100% Cotton", source: "label" },
  { label: "Care instructions", value: "Machine wash cold. Do not bleach. Dry in shade.", source: "label" },
  { label: "Country of origin", value: "India", source: "label" },
  { label: "Size", value: "M", source: "label" },
];

function listingFromFacts(facts: { label: string; value: string; source?: "image" | "label" }[]) {
  const image = facts.filter((fact) => (fact.source || "image") === "image");
  const label = facts.filter((fact) => fact.source === "label");
  const pattern = image.find((fact) => /pattern/i.test(fact.label))?.value;
  const neck = image.find((fact) => /neck|collar/i.test(fact.label))?.value;
  const sleeve = image.find((fact) => /sleeve/i.test(fact.label))?.value;
  const material = label.find((fact) => /material|composition|upper/i.test(fact.label))?.value;
  const care = label.find((fact) => /care/i.test(fact.label))?.value;
  const title = [pattern, neck, "Kurta", sleeve ? `with ${sleeve}` : ""].filter(Boolean).join(" ").replace(/\s+/g, " ").trim()
    || "Blue floral kurta";
  const bullets = [
    ...image.filter((fact) => !/^category$/i.test(fact.label)).slice(0, 3).map((fact) => `${fact.label}: ${fact.value}`),
    ...label.slice(0, 2).map((fact) => `${fact.label}: ${fact.value}`),
  ].slice(0, 5);
  while (bullets.length < 5) bullets.push("Ready for everyday wear");
  const description = [
    `This kurta ${pattern ? `comes in a ${pattern}` : "is ready for everyday wear"}.`,
    neck || sleeve ? `Details include ${[neck, sleeve].filter(Boolean).join(" and ")}.` : "",
    material ? `As stated on the label: material composition ${material}.` : "",
    care ? `Care: ${care}` : "",
    "Check the size chart before ordering and compare with a similar item you own.",
  ].filter(Boolean).join(" ");
  const tags = Array.from(new Set([
    "kurta", "apparel",
    ...image.map((fact) => fact.value.toLowerCase()),
    ...label.map((fact) => fact.value.toLowerCase().split(/\s+/)[0]),
  ])).slice(0, 8);
  return { title, bullets, description, tags };
}

export function MeasuredWriter({
  stage, facts, again, sample, draft,
}: {
  stage: string;
  facts: { label: string; value: string; source?: "image" | "label" }[];
  again: boolean;
  sample?: boolean;
  draft?: { title?: string; bullets?: string[]; description?: string; tags?: string[] } | null;
}) {
  const live = facts.length > 0;
  const used = live
    ? facts.map((fact) => ({
      ...fact,
      source: fact.source || (/material|care|origin|size|composition|upper|sole/i.test(fact.label) ? "label" as const : "image" as const),
    }))
    : DEMO_WRITER_FACTS;
  const imageFacts = used.filter((fact) => fact.source === "image");
  const labelFacts = used.filter((fact) => fact.source === "label");
  const words = used.flatMap((fact) => fact.value.split(/\s+/).filter(Boolean).map((word) => ({ label: fact.label, word, source: fact.source })));
  const rows = words.map((item) => {
    const id = wordId(item.word);
    const vector = factVector(item.word);
    const products = vector.map((value, index) => round3(value * TITLE_VECTOR[index]));
    const score = round3(products.reduce((sum, value) => sum + value, 0));
    return { ...item, ...id, vector, products, score };
  });
  const winner = rows.reduce<(typeof rows)[number] | null>((best, row) => (!best || row.score > best.score ? row : best), null);
  const listing = draft?.title
    ? {
      title: draft.title,
      bullets: draft.bullets || [],
      description: draft.description || "",
      tags: draft.tags || [],
    }
    : listingFromFacts(used);

  return (
    <div className="space-y-3 text-sm">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-line bg-bg px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-ink3">Image text</p>
          <p className="mt-1 text-xs text-ink2">Confirmed by the visual agent from the garment photograph.</p>
          <ul className="mt-2 space-y-1">
            {imageFacts.map((fact) => (
              <li key={`image-${fact.label}`} className="font-mono text-xs text-ink"><b>{fact.label}.</b> {fact.value}</li>
            ))}
            {!imageFacts.length && <li className="text-xs text-ink3">None confirmed yet.</li>}
          </ul>
        </div>
        <div className="rounded-lg border border-accent bg-accentSoft px-3 py-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-accent">Label text</p>
          <p className="mt-1 text-xs text-ink2">Confirmed by the evidence agent from the wash-care label.</p>
          <ul className="mt-2 space-y-1">
            {labelFacts.map((fact) => (
              <li key={`label-${fact.label}`} className="font-mono text-xs text-ink"><b>{fact.label}.</b> {fact.value}</li>
            ))}
            {!labelFacts.length && <li className="text-xs text-ink3">None confirmed yet.</li>}
          </ul>
        </div>
      </div>
      {!live && <p className="text-xs text-ink3">{sample || again ? "Worked example." : "Demo facts."} On a journey these are the confirmed image and label values from the earlier agents.</p>}
      {stage === "facts" && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="rounded-lg bg-bg px-3 py-2 font-mono text-xs text-ink2">
          request = confirmed image facts + confirmed label facts · photographs = none
        </motion.p>
      )}
      {stage === "ids" && rows.map((row) => (
        <p key={`${row.source}-${row.label}-${row.word}`} className="font-mono text-xs text-ink2">
          <span className="text-ink3">{row.source === "label" ? "label" : "image"} · </span>
          {row.word} = {row.codes.join(" + ")} = {row.id}
        </p>
      ))}
      {stage === "vectors" && rows.map((row) => (
        <p key={`${row.source}-${row.label}-${row.word}`} className="font-mono text-xs text-ink2">
          <span className="text-ink3">{row.source === "label" ? "label" : "image"} · </span>
          {row.word} → [{row.vector.map((value) => value.toFixed(3)).join(", ")}]
        </p>
      ))}
      {(stage === "multiply" || stage === "choose") && rows.map((row) => (
        <p key={`${row.source}-${row.label}-${row.word}`} className={`font-mono text-xs ${winner?.word === row.word && winner?.label === row.label ? "text-accent" : "text-ink2"}`}>
          <span className="text-ink3">{row.source === "label" ? "label" : "image"} · </span>
          score({row.word}) = {row.vector.map((value, index) => `${value.toFixed(3)}×${TITLE_VECTOR[index]}`).join(" + ")} = {row.score.toFixed(3)}
        </p>
      ))}
      {stage === "letters" && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-accent">Writer reply</p>
          {draft?.title ? <p className="text-xs text-ink3">Listing from this run.</p> : <p className="text-xs text-ink3">Listing built from the image facts and the label facts on this page.</p>}
          <pre className="overflow-x-auto rounded-xl border border-line bg-code p-3 font-mono text-[11px] leading-5 text-codeInk">{JSON.stringify(listing, null, 2)}</pre>
          <p className="font-mono text-sm text-ink"><b>Title.</b> {listing.title}</p>
          <ul className="list-disc space-y-1 pl-5 text-xs text-ink2">
            {listing.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
          </ul>
          {winner && <p className="font-mono text-xs text-ink2">Leading word id: {winner.word} = {winner.id}. {again ? "Finalize repeats this text call after approval." : "No photograph is in this request."}</p>}
        </motion.div>
      )}
      <p className="text-[11px] leading-relaxed text-ink3">These ids are teaching sums of the letters in the confirmed facts. Gemini’s tokenizer uses its own ids. The listing still names only what image text and label text already confirmed.</p>
    </div>
  );
}
