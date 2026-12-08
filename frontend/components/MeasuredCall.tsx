"use client";

import { useEffect, useMemo, useState } from "react";
import {
  MEAN, N, STD, TITLE_VECTOR,
  type Cell, type Grid, type RGB,
  colourName, colourShares, cosine, factVector, luma, normalizeChannel, SAMPLE_LABEL,
  patchCells, patchIndexOf, patchVector, project, round3, shareLine, tokenOf, wordId, wordScore,
} from "@/lib/pixelMath";

const PLACES = ["top left", "top right", "bottom left", "bottom right"];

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

  const showPatch = stage !== "pixels" && stage !== "normalize";
  const ranked = math.colours.shares
    .map((share) => ({ ...share, score: wordScore(math.colours.hidden, share.vector) }))
    .sort((a, b) => b.score - a.score);
  const colourWinner = ranked[0];
  const transcript = ocrText.trim().split(/\s+/).filter(Boolean)[0];
  const transcriptId = transcript ? wordId(transcript) : null;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,280px)_1fr]">
      <div>
        {usingSample && <p className="mb-2 text-xs text-ink2">No label is on this run, so the model is not called. Click this sample label. Your garment is not in the grid.</p>}
        <GridView grid={grid} cell={cell} onPick={setCell} showPatch={showPatch} />
      </div>
      <div className="min-w-0 space-y-3 text-sm">
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink3">
          Pixel row {cell.r + 1}, column {cell.c + 1} · patch T{math.patch + 1} · {agent === "evidence" ? `luma ${math.luma}` : colourName(math.rgb)}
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
        {stage === "score" && agent === "visual" && (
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
        {stage === "score" && agent === "evidence" && (
          <div className="space-y-1">
            <p className="font-mono text-xs text-ink2">This square luma = 0.299×{math.rgb[0]} + 0.587×{math.rgb[1]} + 0.114×{math.rgb[2]} = {math.luma}</p>
            <p className="text-ink2">Ink on a label is darker than the ground, so a luma under 140 can be print. The evidence agent does not return paper or ink.</p>
            <p className="text-ink2">It transcribes the label, then fills only these fields from the printed words: {(printed.length ? printed : [{ label: "Material composition", value: "" }]).map((row) => row.label).join(", ")}.</p>
          </div>
        )}
        {stage === "letters" && agent === "visual" && colourWinner && (
          <div className="space-y-2">
            <p className="text-xs text-ink2">This square, row {cell.r + 1} column {cell.c + 1}, is {colourName(math.rgb)}. The word in the JSON is the largest share of all 64 squares, counted separately from this one square.</p>
            {math.colours.shares.filter((share) => share.count > 0).map((share) => (
              <p key={share.name} className={`font-mono text-xs ${share.name === colourWinner.name ? "text-accent" : "text-ink2"}`}>{share.name}: {shareLine(share.count, 64)}</p>
            ))}
            <p className="font-mono text-sm">{`{ "${fieldLabel}": "${colourWinner.name}" }`}</p>
            <p className="text-xs text-ink2">Id {colourWinner.id} spells {colourWinner.name}. {fieldLabel} is the colour field. Category is the garment type, and this count does not fill it.</p>
          </div>
        )}
        {stage === "letters" && agent === "evidence" && (
          <div className="space-y-1">
            <p className="font-mono text-xs text-ink2">This square luma = 0.299×{math.rgb[0]} + 0.587×{math.rgb[1]} + 0.114×{math.rgb[2]} = {math.luma}. {math.luma < 140 ? "Dark enough to be print." : "This is the label ground, not print."}</p>
            <p className="font-mono text-xs text-ink2">ocr_text: {ocrText.trim() || "(empty until the label is read)"}</p>
            {(printed.length ? printed : [{ label: "Material composition", value: "" }, { label: "Care instructions", value: "" }]).map((row) => (
              <p key={row.label} className="font-mono text-xs text-ink2">{row.label}: {row.value || "null"}</p>
            ))}
            {transcriptId && <p className="font-mono text-xs text-ink2">{transcript} = {transcriptId.codes.join(" + ")} = {transcriptId.id}</p>}
            <p className="text-xs text-ink2">That JSON is the evidence reply. A null field was not printed. Reconcile then compares these values with the supplier record in code, and that comparison does not call the model.</p>
          </div>
        )}
        <p className="text-[11px] leading-relaxed text-ink3">{usingSample ? "Sample label, not your photograph. A dark square is print. A light square is the label ground. Click either one and the formula follows that square." : "Teaching scale on the loaded file, not Gemini’s weights. The live call sends the JPEG. These 64 numbers are the arithmetic of this photograph."}</p>
      </div>
    </div>
  );
}

export function MeasuredWriter({
  stage, facts, again, sample,
}: {
  stage: string;
  facts: { label: string; value: string }[];
  again: boolean;
  sample?: boolean;
}) {
  const words = facts.flatMap((fact) => fact.value.split(/\s+/).filter(Boolean).map((word) => ({ label: fact.label, word })));
  const rows = words.map((item) => {
    const id = wordId(item.word);
    const vector = factVector(item.word);
    const products = vector.map((value, index) => round3(value * TITLE_VECTOR[index]));
    const score = round3(products.reduce((sum, value) => sum + value, 0));
    return { ...item, ...id, vector, products, score };
  });
  const winner = rows.reduce<(typeof rows)[number] | null>((best, row) => (!best || row.score > best.score ? row : best), null);

  if (!rows.length) {
    return (
      <p className="text-sm text-ink2">
        {again ? "Finalize runs the writer again on the approved facts." : "The writer sends confirmed facts only."} None are confirmed on this run yet, so there is no character sum to show. A word id is the sum of its character codes, for example n + a + v + y = 110 + 97 + 118 + 121 = 446.
      </p>
    );
  }

  return (
    <div className="space-y-2 text-sm">
      {sample && <p className="text-xs text-ink3">Worked example. On a journey these words are the facts that agent confirmed.</p>}
      {stage === "facts" && rows.map((row) => (
        <p key={row.label + row.word} className="font-mono text-xs text-ink2">{row.label}: {row.word} · {row.word.length} letters</p>
      ))}
      {stage === "ids" && rows.map((row) => (
        <p key={row.label + row.word} className="font-mono text-xs text-ink2">
          {row.word} = {row.codes.join(" + ")} = {row.id}
        </p>
      ))}
      {stage === "vectors" && rows.map((row) => (
        <p key={row.label + row.word} className="font-mono text-xs text-ink2">
          {row.word} → [{row.vector.map((value) => value.toFixed(3)).join(", ")}] · length/10, vowels/letters, id/1000
        </p>
      ))}
      {(stage === "multiply" || stage === "choose") && rows.map((row) => (
        <p key={row.label + row.word} className={`font-mono text-xs ${winner?.word === row.word && winner?.label === row.label ? "text-accent" : "text-ink2"}`}>
          score({row.word}) = {row.vector.map((value, index) => `${value.toFixed(3)}×${TITLE_VECTOR[index]}`).join(" + ")} = {row.score.toFixed(3)}
        </p>
      ))}
      {stage === "letters" && winner && (
        <p className="font-mono text-sm">{`{ "title word": "${winner.word}" }`}<span className="mt-2 block font-sans text-xs text-ink2">Id {winner.id} is the character-code sum of {winner.word}. The title template comes from the instruction. {again ? "Finalize repeats this text call after approval." : "No photograph is in this request."}</span></p>
      )}
      <p className="text-[11px] leading-relaxed text-ink3">These ids are the sums of the letters in the confirmed facts. Gemini’s tokenizer uses its own ids. The arithmetic is the same kind of step: a vector, a multiply, one winning id, then letters.</p>
    </div>
  );
}
