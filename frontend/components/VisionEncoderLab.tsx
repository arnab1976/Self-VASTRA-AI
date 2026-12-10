"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

/**
 * A clickable teaching model of a vision encoder.
 * Patch size is 2×2 so a patch is 12 normalized numbers, and each token has 4 numbers,
 * so the matrix multiply fits on screen.
 * A production encoder uses 14×14 or 16×16 patches and a much longer learned vector.
 * The projection here is a readable stand-in (channel means and brightness), not trained weights.
 */

const N = 8;
const PATCH = 2;
const PATCHES = (N / PATCH) * (N / PATCH);
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

type RGB = [number, number, number];
type Cell = { r: number; c: number };

type Where = "Seller" | "VASTRA" | "Gemini";

const STAGES: readonly { id: string; short: string; title: string; where: Where }[] = [
  { id: "image", short: "Image", title: "The photograph", where: "Seller" },
  { id: "ingest", short: "Ingest", title: "Receive and check the upload", where: "VASTRA" },
  { id: "resize", short: "Resize", title: "Shrink to 768 px and save as JPEG", where: "VASTRA" },
  { id: "b64enc", short: "Base64", title: "Turn the JPEG bytes into text", where: "VASTRA" },
  { id: "b64dec", short: "Decode text", title: "Turn the text back into bytes", where: "Gemini" },
  { id: "decode", short: "Decode JPEG", title: "Unpack the JPEG into pixels", where: "Gemini" },
  { id: "pixels", short: "Pixels", title: "Read the RGB numbers", where: "Gemini" },
  { id: "norm", short: "Normalize", title: "Rescale each channel", where: "Gemini" },
  { id: "patches", short: "Patch", title: "Group four neighbouring pixels", where: "Gemini" },
  { id: "flat", short: "12 numbers", title: "Write the patch as 12 numbers", where: "Gemini" },
  { id: "matrix", short: "Matrix", title: "Multiply the 12 numbers by a matrix", where: "Gemini" },
  { id: "tokens", short: "Token", title: "Read the four-number token", where: "Gemini" },
  { id: "attend", short: "Attention", title: "Let every token look at the others", where: "Gemini" },
  { id: "text", short: "Text", title: "The language model writes text tokens", where: "Gemini" },
];

/** Indices match STAGES, so later comparisons stay attached to a step name. */
const S = {
  image: 0,
  ingest: 1,
  resize: 2,
  b64enc: 3,
  b64dec: 4,
  decode: 5,
  pixels: 6,
  norm: 7,
  patch: 8,
  flat: 9,
  matrix: 10,
  tokens: 11,
  attend: 12,
  text: 13,
} as const;

const MAX_UPLOAD_MB = 15;
const MAX_PX = 768;
const JPEG_QUALITY = 0.85;
/** Each lab pixel is drawn as an 8×8 block, which lines up with the JPEG's own 8×8 blocks. */
const BLOCK = 8;
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

const PATCH_PLACES = ["top left", "top right", "bottom left", "bottom right"] as const;
const TOKEN_LABELS = ["mean red", "mean green", "mean blue", "brightness"] as const;
const TOKEN_SHORT = ["R", "G", "B", "bri"] as const;
const CHANNEL = ["R", "G", "B"] as const;

function sample(r: number, c: number): RGB {
  const collar = r === 0 && c >= 2 && c <= 5;
  const gold = c === 0 || c === 7;
  const wobble = ((r * 5 + c * 3) % 7) - 3;
  if (collar) return [232 + wobble, 226 + wobble, 214];
  if (gold) return [188 + wobble, 142, 54];
  return [24 + wobble, 38 + (wobble > 0 ? 4 : 0), 92 + (c % 2) * 6];
}

const GRID: RGB[][] = Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => sample(r, c)));

function colourName(rgb: RGB): "ivory" | "gold" | "navy" {
  const [r, g, b] = rgb;
  if (r > 200 && g > 200 && b > 190) return "ivory";
  if (r > 140 && r > b && g > 90) return "gold";
  return b > r ? "navy" : "gold";
}

function patchOrigin(index: number): Cell {
  return { r: Math.floor(index / (N / PATCH)) * PATCH, c: (index % (N / PATCH)) * PATCH };
}

function patchIndexOf(cell: Cell): number {
  return Math.floor(cell.r / PATCH) * (N / PATCH) + Math.floor(cell.c / PATCH);
}

function patchCells(index: number): { cell: Cell; rgb: RGB }[] {
  const origin = patchOrigin(index);
  const out: { cell: Cell; rgb: RGB }[] = [];
  for (let dr = 0; dr < PATCH; dr++) {
    for (let dc = 0; dc < PATCH; dc++) {
      const cell = { r: origin.r + dr, c: origin.c + dc };
      out.push({ cell, rgb: GRID[cell.r][cell.c] });
    }
  }
  return out;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function normalizeChannel(value: number, channel: number): number {
  return round3((value / 255 - MEAN[channel]) / STD[channel]);
}

function indexInPatch(cell: Cell): number {
  const origin = patchOrigin(patchIndexOf(cell));
  return (cell.r - origin.r) * PATCH + (cell.c - origin.c);
}

/** The patch as one list: four pixels, left to right and top to bottom, each as normalized R, G, B. */
function patchVector(index: number): number[] {
  return patchCells(index).flatMap(({ rgb }) => rgb.map((value, channel) => normalizeChannel(value, channel)));
}

/**
 * 4 rows × 12 columns. Row 0 keeps one quarter of each red, row 1 each green, row 2 each blue.
 * Row 3 weights every number by 1/12, which is the brightness. A trained matrix is larger.
 * Multiplying is four independent sums: token = W × x.
 */
const PROJECTION: number[][] = Array.from({ length: 4 }, (_, row) =>
  Array.from({ length: 12 }, (_, column) => {
    const channel = column % 3;
    if (row < 3) return channel === row ? 0.25 : 0;
    return 1 / 12;
  }),
);

function rowIndexes(rowIndex: number): number[] {
  if (rowIndex < 3) return [0, 1, 2, 3].map((pixel) => pixel * 3 + rowIndex);
  return Array.from({ length: 12 }, (_, index) => index);
}

/** One product per kept patch number. 1/4 = 1÷4 for a colour row. 1/12 = 1÷12 for brightness. */
function rowProducts(x: number[], rowIndex: number): number[] {
  const divisor = rowIndex < 3 ? 4 : 12;
  return rowIndexes(rowIndex).map((index) => round3(x[index] / divisor));
}

function project(x: number[]): number[] {
  return [0, 1, 2, 3].map((row) => round3(rowProducts(x, row).reduce((sum, product) => sum + product, 0)));
}

function tokenOf(index: number): number[] {
  return project(patchVector(index));
}

function weightLabel(weight: number): string {
  if (weight === 0) return "·";
  if (Math.abs(weight - 0.25) < 1e-9) return "1/4";
  if (Math.abs(weight - 1 / 12) < 1e-9) return "1/12";
  return weight.toFixed(2);
}

const TOKENS: number[][] = Array.from({ length: PATCHES }, (_, index) => tokenOf(index));

function dot(a: number[], b: number[]): number {
  return a.reduce((sum, value, i) => sum + value * b[i], 0);
}

function cosine(a: number[], b: number[]): number {
  const denom = Math.sqrt(dot(a, a)) * Math.sqrt(dot(b, b));
  return denom === 0 ? 0 : dot(a, b) / denom;
}

function softmax(scores: number[]): number[] {
  const peak = Math.max(...scores);
  const exps = scores.map((score) => Math.exp(score - peak));
  const total = exps.reduce((sum, value) => sum + value, 0);
  return exps.map((value) => value / total);
}

const ATTENTION_SCALE = 8;

function attentionDetail(query: number) {
  const q = TOKENS[query];
  const qLen = Math.sqrt(dot(q, q));
  const scored = TOKENS.map((token, index) => {
    const products = q.map((value, channel) => value * token[channel]);
    const dotProduct = dot(q, token);
    const len = Math.sqrt(dot(token, token));
    const similarity = cosine(q, token);
    return { index, products, dotProduct, len, similarity, score: similarity * ATTENTION_SCALE };
  });
  const weights = softmax(scored.map((row) => row.score));
  const exps = scored.map((row) => Math.exp(row.score));
  const expTotal = exps.reduce((sum, value) => sum + value, 0);
  return {
    qLen,
    expTotal,
    rows: scored.map((row, index) => ({ ...row, exp: exps[index], weight: weights[index] })),
  };
}

function attentionFrom(query: number): number[] {
  return attentionDetail(query).rows.map((row) => row.weight);
}

const COLOUR_COUNTS = GRID.flat().reduce<Record<string, number>>((acc, rgb) => {
  const name = colourName(rgb);
  acc[name] = (acc[name] || 0) + 1;
  return acc;
}, {});
const WINNER = (Object.entries(COLOUR_COUNTS).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "navy") as string;
const WINNER_SHARE = Math.round(((COLOUR_COUNTS[WINNER] || 0) / (N * N)) * 100);
const PIXEL_COUNT = N * N;

/** Hidden state: the share of pixels in each colour. Still three numbers, not a word. */
const HIDDEN = ["navy", "gold", "ivory"].map((name) => (COLOUR_COUNTS[name] || 0) / PIXEL_COUNT);

function firstPixel(name: string): RGB {
  for (const row of GRID) {
    for (const pixel of row) {
      if (colourName(pixel) === name) return pixel;
    }
  }
  return [0, 0, 0];
}

/** 44/64 is 0.6875 and is written 0.688. An exact three-decimal share stays as it is. */
function shareLine(count: number): string {
  const exact = count / PIXEL_COUNT;
  const written = exact.toFixed(3);
  const precise = exact.toFixed(4);
  if (Number(precise) === Number(written)) return `${count} ÷ ${PIXEL_COUNT} = ${written}`;
  return `${count} ÷ ${PIXEL_COUNT} = ${precise}, written ${written}`;
}

/**
 * Teaching word vectors in the same order as HIDDEN: [navy, gold, ivory].
 * A real model learns these. Silk is in the vocabulary and is unsupported by this image.
 */
const WORD_TABLE: { word: string; id: number; vector: number[]; measured: boolean }[] = [
  { word: "navy", id: 17, vector: [0.92, 0.05, 0.03], measured: true },
  { word: "gold", id: 18, vector: [0.08, 0.88, 0.04], measured: true },
  { word: "ivory", id: 19, vector: [0.06, 0.07, 0.87], measured: true },
  { word: "silk", id: 20, vector: [0.05, 0.05, 0.05], measured: false },
];

function wordScore(vector: number[]): number {
  return HIDDEN.reduce((sum, share, index) => sum + share * vector[index], 0);
}

const WORD_SCORES = WORD_TABLE.map((word) => wordScore(word.vector));
const WORD_PROBS = softmax(WORD_SCORES.map((score) => score * 8));
const WINNING_WORD = WORD_TABLE[WORD_SCORES.indexOf(Math.max(...WORD_SCORES))];

const TEXT_BEATS = [
  { id: "counts", short: "Counts", title: "RGB numbers become three shares" },
  { id: "words", short: "Word vectors", title: "Each word is a vector and an id" },
  { id: "multiply", short: "Multiply", title: "Multiply the shares by each word" },
  { id: "choose", short: "Choose an id", title: "The highest score picks a token id" },
  { id: "write", short: "Write", title: "The id is decoded into letters" },
] as const;

const PIECES: { text: string; source: "image" | "instruction"; why: string }[] = [
  { text: "{", source: "instruction", why: "The prompt said: return JSON." },
  { text: '"value"', source: "instruction", why: "The field name is in the instruction, not in the pixels." },
  { text: ":", source: "instruction", why: "JSON punctuation from the instruction." },
  { text: `"${WINNING_WORD.word}"`, source: "image", why: `Id ${WINNING_WORD.id} won the multiply. The tokenizer spells that id as ${WINNING_WORD.word}.` },
  { text: ",", source: "instruction", why: "JSON punctuation from the instruction." },
  { text: '"evidence"', source: "instruction", why: "The field name is in the instruction." },
  { text: ":", source: "instruction", why: "JSON punctuation from the instruction." },
  { text: `"${WINNING_WORD.word} covers ${WINNER_SHARE}% of the pixels"`, source: "image", why: `The word and the ${WINNER_SHARE}% are the pixel counts, written out.` },
  { text: "}", source: "instruction", why: "The prompt said: return JSON." },
];

function bucketReason(rgb: RGB): string {
  const [r, g, b] = rgb;
  const name = colourName(rgb);
  if (name === "ivory") return `red ${r}, green ${g} and blue ${b} are all high, so this pixel adds 1 to ivory`;
  if (name === "gold") return `red ${r} is above 140 and above blue ${b}, so this pixel adds 1 to gold`;
  return `blue ${b} is above red ${r}, so this pixel adds 1 to navy`;
}

function rgbCss(rgb: RGB): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

function sameCell(a: Cell, b: Cell): boolean {
  return a.r === b.r && a.c === b.c;
}

type RoundTrip = { base64: string; bytes: Uint8Array; decoded: RGB[][] };

/** A real JPEG of the lab grid, made by the browser, so the Base64 and decode steps show real bytes. */
function useJpegRoundTrip(): RoundTrip | null {
  const [trip, setTrip] = useState<RoundTrip | null>(null);
  useEffect(() => {
    const size = N * BLOCK;
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    GRID.forEach((row, r) => row.forEach((rgb, c) => {
      ctx.fillStyle = rgbCss(rgb);
      ctx.fillRect(c * BLOCK, r * BLOCK, BLOCK, BLOCK);
    }));
    const url = canvas.toDataURL("image/jpeg", JPEG_QUALITY);
    const base64 = url.slice(url.indexOf(",") + 1);
    const binary = atob(base64);
    const bytes = Uint8Array.from(binary, (ch) => ch.charCodeAt(0));
    const img = new window.Image();
    let live = true;
    img.onload = () => {
      if (!live) return;
      const out = document.createElement("canvas");
      out.width = size;
      out.height = size;
      const octx = out.getContext("2d");
      if (!octx) return;
      octx.drawImage(img, 0, 0);
      const data = octx.getImageData(0, 0, size, size).data;
      const decoded = GRID.map((row, r) => row.map((_, c) => {
        const at = ((r * BLOCK + BLOCK / 2) * size + c * BLOCK + BLOCK / 2) * 4;
        return [data[at], data[at + 1], data[at + 2]] as RGB;
      }));
      setTrip({ base64, bytes, decoded });
    };
    img.src = url;
    return () => {
      live = false;
    };
  }, []);
  return trip;
}

function hex(byte: number): string {
  return byte.toString(16).toUpperCase().padStart(2, "0");
}

function bits(byte: number): string {
  return byte.toString(2).padStart(8, "0");
}

function kb(n: number): string {
  return n < 1024 ? `${n} bytes` : `${(n / 1024).toFixed(1)} KB`;
}

const FORMATS = [
  { name: "JPEG", head: [0xff, 0xd8, 0xff], ok: true, note: "Starts FF D8 FF. Accepted." },
  { name: "PNG", head: [0x89, 0x50, 0x4e, 0x47], ok: true, note: "Starts 89 50 4E 47 (‰PNG). Accepted." },
  { name: "WebP", head: [0x52, 0x49, 0x46, 0x46], ok: true, note: "Starts RIFF, then WEBP at byte 8. Accepted." },
  { name: "TIFF", head: [0x49, 0x49, 0x2a, 0x00], ok: false, note: "Starts 49 49 2A 00. Rejected: not a PNG, JPEG or WebP file." },
  { name: "PDF", head: [0x25, 0x50, 0x44, 0x46], ok: false, note: "Starts %PDF. Rejected: a PDF is a document, not an image." },
] as const;

function IngestStep({ trip }: { trip: RoundTrip | null }) {
  const [pick, setPick] = useState(0);
  const f = FORMATS[pick];
  const checks = [
    ["File signature", "The first bytes must be PNG, JPEG or WebP. The file name and extension are ignored."],
    ["Size", `At most ${MAX_UPLOAD_MB} MB.`],
    ["Pixels decode", "Pillow verifies the file and loads every pixel. A broken file is rejected here."],
    ["Bomb guard", "At most 40 million pixels, so a tiny file cannot expand into a huge one."],
    ["Metadata removed", "A clean copy is saved with pixels only. EXIF and GPS are dropped."],
    ["Fingerprint", "SHA-256 of the original bytes. It catches duplicates and keeps exports idempotent."],
  ];
  return (
    <div className="grid gap-4">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-ink3">Try a file type</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {FORMATS.map((item, index) => (
            <button key={item.name} type="button" aria-pressed={index === pick} onClick={() => setPick(index)} className={`btn ${index === pick ? "btn-primary" : ""}`}>
              {item.name}
            </button>
          ))}
        </div>
        <div className={`mt-3 rounded-lg border px-3 py-2 ${f.ok ? "border-good bg-goodSoft" : "border-bad bg-badSoft"}`}>
          <p className="font-mono text-sm">{f.head.map(hex).join(" ")} …</p>
          <p className="mt-1 text-xs text-ink2">{f.note}</p>
        </div>
        {trip && (
          <p className="mt-2 font-mono text-[11px] text-ink3">
            This lab&apos;s photo: {kb(trip.bytes.length)}, starts {Array.from(trip.bytes.slice(0, 3)).map(hex).join(" ")}, so it is a JPEG.
          </p>
        )}
      </div>
      <ol className="grid gap-1.5 sm:grid-cols-2">
        {checks.map(([name, body], index) => (
          <li key={name} className="rounded-lg border border-line bg-bg px-3 py-2">
            <p className="text-xs font-semibold"><span className="font-mono text-accent">{index + 1}</span> · {name}</p>
            <p className="mt-0.5 text-[11px] leading-relaxed text-ink2">{body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

const SIZES: [number, number][] = [[3000, 4000], [4000, 3000], [1080, 1440], [480, 640]];

function fit(w: number, h: number): [number, number] {
  const scale = Math.min(1, MAX_PX / w, MAX_PX / h);
  return [Math.round(w * scale), Math.round(h * scale)];
}

function ResizeStep({ trip }: { trip: RoundTrip | null }) {
  const [pick, setPick] = useState(0);
  const [w, h] = SIZES[pick];
  const [nw, nh] = fit(w, h);
  const box = 150;
  const k = box / Math.max(w, h);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {SIZES.map(([sw, sh], index) => (
          <button key={`${sw}x${sh}`} type="button" aria-pressed={index === pick} onClick={() => setPick(index)} className={`btn ${index === pick ? "btn-primary" : ""}`}>
            {sw} × {sh}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-end justify-center gap-8">
        <div className="text-center">
          <div className="mx-auto rounded border border-line bg-surface2" style={{ width: w * k, height: h * k }} />
          <p className="mt-2 font-mono text-[11px] text-ink3">stored {w} × {h}</p>
        </div>
        <span className="pb-8 text-ink3">→</span>
        <div className="text-center">
          <div className="mx-auto rounded border-2 border-accent bg-accentSoft" style={{ width: nw * k, height: nh * k }} />
          <p className="mt-2 font-mono text-[11px] text-accent">sent {nw} × {nh}</p>
        </div>
      </div>
      <div className="rounded-lg border border-line bg-bg p-3 font-mono text-[11px] leading-5 text-ink2">
        <p>scale = min(1, {MAX_PX} ÷ {w}, {MAX_PX} ÷ {h}) = {Math.min(1, MAX_PX / w, MAX_PX / h).toFixed(3)}</p>
        <p>{w} × {h} → {nw} × {nh}{nw === w && nh === h ? " · already small enough, never enlarged" : " · the shape is kept"}</p>
        <p>convert to RGB · save as JPEG, quality {Math.round(JPEG_QUALITY * 100)}</p>
        {trip && <p>this lab&apos;s photo: {N * BLOCK} × {N * BLOCK} → {kb(trip.bytes.length)} JPEG</p>}
      </div>
    </div>
  );
}

function Base64Walk({ trip, reverse }: { trip: RoundTrip | null; reverse: boolean }) {
  if (!trip) return <p className="text-sm text-ink3">Making the JPEG…</p>;
  const three = Array.from(trip.bytes.slice(0, 3));
  const joined = three.map(bits).join("");
  const groups = [0, 1, 2, 3].map((i) => joined.slice(i * 6, i * 6 + 6));
  const values = groups.map((g) => parseInt(g, 2));
  const chars = values.map((v) => B64[v]);
  const byteRow = (
    <div className="grid grid-cols-3 gap-2">
      {three.map((byte, i) => (
        <div key={i} className="rounded-lg border border-line bg-bg p-2 text-center">
          <div className="text-[9px] text-ink3">byte {i + 1}</div>
          <div className="font-mono text-sm font-semibold">{hex(byte)}</div>
          <div className="font-mono text-[10px] text-ink2">{bits(byte)}</div>
        </div>
      ))}
    </div>
  );
  const charRow = (
    <div className="grid grid-cols-4 gap-2">
      {groups.map((g, i) => (
        <div key={i} className="rounded-lg border border-accent bg-accentSoft p-2 text-center">
          <div className="font-mono text-[10px] text-ink2">{g}</div>
          <div className="text-[9px] text-ink3">= {values[i]}</div>
          <div className="font-mono text-lg font-bold">{chars[i]}</div>
        </div>
      ))}
    </div>
  );
  const textLen = trip.base64.length;
  return (
    <div className="grid gap-3">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-ink3">{reverse ? "4 characters in" : "3 bytes in"}</p>
      {reverse ? charRow : byteRow}
      <p className="text-center text-xs text-ink3">
        {reverse ? "each character is 6 bits → join → cut into 8-bit bytes" : "24 bits → cut into four 6-bit groups → look each up in A–Z a–z 0–9 + /"}
      </p>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-ink3">{reverse ? "3 bytes out" : "4 characters out"}</p>
      {reverse ? byteRow : charRow}
      <div className="rounded-lg bg-code px-3 py-2 font-mono text-[11px] leading-5 text-codeInk break-all">
        {reverse ? (
          <>
            <p>&quot;{trip.base64.slice(0, 24)}…&quot; ({textLen} characters)</p>
            <p>→ {Array.from(trip.bytes.slice(0, 8)).map(hex).join(" ")} … ({trip.bytes.length} bytes, identical to what VASTRA encoded)</p>
          </>
        ) : (
          <>
            <p>{`{"inline_data": {"mime_type": "image/jpeg",`}</p>
            <p>{`  "data": "${trip.base64.slice(0, 32)}…"}}`}</p>
          </>
        )}
      </div>
      <p className="font-mono text-[11px] text-ink2">
        {trip.bytes.length} bytes → {textLen} characters · about {Math.round((textLen / trip.bytes.length - 1) * 100)}% larger · every JPEG starts “/9j/”
      </p>
    </div>
  );
}

function DecodeStep({ trip, cell, onPick }: { trip: RoundTrip | null; cell: Cell; onPick: (cell: Cell) => void }) {
  const original = GRID[cell.r][cell.c];
  const decoded = trip?.decoded[cell.r][cell.c];
  return (
    <div className="grid gap-4 lg:grid-cols-[auto_1fr] lg:items-start">
      <div>
        <div className="grid w-fit grid-cols-8 gap-0.5 rounded-lg border border-line bg-bg p-1">
          {GRID.map((row, r) => row.map((rgb, c) => {
            const px = trip?.decoded[r][c] ?? rgb;
            const on = sameCell(cell, { r, c });
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                aria-pressed={on}
                aria-label={`Row ${r + 1}, column ${c + 1}`}
                onClick={() => onPick({ r, c })}
                className="h-6 w-6 rounded-[2px] sm:h-7 sm:w-7"
                style={{ background: rgbCss(px), outline: on ? "2px solid var(--accent)" : undefined, outlineOffset: 1 }}
              />
            );
          }))}
        </div>
        <p className="mt-2 text-[11px] text-ink3">Decoded by this browser from the JPEG bytes. Click a square.</p>
      </div>
      <div className="grid gap-2">
        <div className="rounded-lg border border-line bg-bg px-3 py-2 font-mono text-[11px] leading-5 text-ink2">
          <p>JPEG bytes → undo the compression → a grid of pixels</p>
          <p>{N * BLOCK} × {N * BLOCK} pixels × 3 channels = {(N * BLOCK) ** 2 * 3} numbers</p>
          <p className="text-ink3">In code: PIL Image.open, OpenCV imdecode, or a Hugging Face processor. Gemini does this inside its own servers.</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-line bg-bg p-2">
            <p className="text-[10px] text-ink3">Before JPEG</p>
            <p className="font-mono text-sm">{original.join(", ")}</p>
          </div>
          <div className="rounded-lg border border-accent bg-accentSoft p-2">
            <p className="text-[10px] text-ink3">After decode</p>
            <p className="font-mono text-sm">{decoded ? decoded.join(", ") : "…"}</p>
          </div>
        </div>
        {decoded && (
          <p className="text-[11px] text-ink2">
            Difference {decoded.map((v, i) => Math.abs(v - original[i])).join(", ")}. JPEG is lossy, so values can move by a few units. The colour is the same. The next steps use the grid values.
          </p>
        )}
      </div>
    </div>
  );
}

export default function VisionEncoderLab() {
  const reduced = useReducedMotion();
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [cell, setCell] = useState<Cell>({ r: 3, c: 3 });
  const [pinned, setPinned] = useState(false);
  const [query, setQuery] = useState(5);
  const [queryPinned, setQueryPinned] = useState(false);
  const [textBeat, setTextBeat] = useState(0);
  const [pieceCount, setPieceCount] = useState(0);
  const trip = useJpegRoundTrip();

  useEffect(() => {
    if (reduced === false) setPlaying(true);
  }, [reduced]);

  useEffect(() => {
    if (stage !== S.text) return;
    setTextBeat(0);
    setPieceCount(0);
  }, [stage]);

  useEffect(() => {
    if (!playing || stage !== S.text || textBeat >= TEXT_BEATS.length - 1) return;
    const timer = setTimeout(() => setTextBeat((beat) => beat + 1), 2400);
    return () => clearTimeout(timer);
  }, [playing, stage, textBeat]);

  useEffect(() => {
    if (!playing || stage !== S.text || textBeat !== TEXT_BEATS.length - 1 || pieceCount >= PIECES.length) return;
    const timer = setTimeout(() => setPieceCount((count) => count + 1), 480);
    return () => clearTimeout(timer);
  }, [playing, stage, textBeat, pieceCount]);

  useEffect(() => {
    if (!playing || stage !== S.pixels || pinned) return;
    const timer = setTimeout(() => {
      setCell((current) => {
        const next = (current.r * N + current.c + 1) % (N * N);
        return { r: Math.floor(next / N), c: next % N };
      });
    }, 260);
    return () => clearTimeout(timer);
  }, [playing, stage, pinned, cell]);

  useEffect(() => {
    if (!playing || stage !== S.attend || queryPinned) return;
    const timer = setTimeout(() => setQuery((current) => (current + 1) % PATCHES), 900);
    return () => clearTimeout(timer);
  }, [playing, stage, queryPinned, query]);

  useEffect(() => {
    if (!playing) return;
    if (stage === S.text && (textBeat < TEXT_BEATS.length - 1 || pieceCount < PIECES.length)) return;
    const wait = stage === S.text ? 1800 : stage >= S.patch && stage <= S.tokens ? 7000 : 5600;
    const timer = setTimeout(() => {
      setStage((current) => {
        if (current >= STAGES.length - 1) {
          setPlaying(false);
          return current;
        }
        return current + 1;
      });
    }, wait);
    return () => clearTimeout(timer);
  }, [playing, stage, textBeat, pieceCount]);

  const rgb = GRID[cell.r][cell.c];
  const normalized = rgb.map((value, channel) => normalizeChannel(value, channel));
  const patchId = patchIndexOf(cell);
  const token = TOKENS[patchId];
  const weights = useMemo(() => attentionFrom(query), [query]);
  const activePatch = stage === S.attend ? query : patchId;
  const stageMeta = STAGES[stage];

  const jump = (next: number) => {
    setPlaying(false);
    setStage(next);
  };

  const pickCell = (next: Cell) => {
    setCell(next);
    setPinned(true);
    if (stage >= S.patch) setQuery(patchIndexOf(next));
  };

  const pickPatch = (index: number) => {
    setCell((current) => (patchIndexOf(current) === index ? current : patchOrigin(index)));
    setPinned(true);
    setQuery(index);
    setQueryPinned(true);
  };

  const replay = () => {
    setCell({ r: 3, c: 3 });
    setPinned(false);
    setQuery(5);
    setQueryPinned(false);
    setTextBeat(0);
    setPieceCount(0);
    setStage(0);
    setPlaying(true);
  };

  const finishedText = textBeat >= TEXT_BEATS.length - 1 && pieceCount >= PIECES.length;

  const toggle = () => {
    if (!playing && stage === STAGES.length - 1 && finishedText) {
      replay();
      return;
    }
    setPlaying((on) => !on);
  };

  const chooseBeat = (next: number) => {
    setPlaying(false);
    setTextBeat(next);
    setPieceCount(next === TEXT_BEATS.length - 1 ? PIECES.length : 0);
  };

  return (
    <section id="vision-encoder" className="space-y-6" aria-label="Vision encoder, from pixels to text">
      <div>
        <div className="eyebrow">Vision encoder</div>
        <h2 className="mt-1 text-2xl font-bold">How an image becomes text</h2>
        <p className="mt-1 max-w-[75ch] text-sm text-ink2">
          Play the {STAGES.length} steps, or click any stage. Steps 2–4 run in VASTRA: check the upload, shrink it to a JPEG, and pack it as Base64 text inside the request.
          Steps 5–14 run at Gemini: unpack the text and the JPEG, then follow one pixel through normalization, the 2×2 patch it belongs to, the 12 numbers of that patch, the matrix multiply, the four-number token, and the word the language model writes.
          This is a small working model: 8×8 pixels, 2×2 patches, and tokens of four numbers.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn" onClick={() => jump(Math.max(0, stage - 1))} disabled={stage === 0}>
          <SkipBack size={16} /> Previous
        </button>
        <button type="button" className="btn btn-primary" aria-pressed={playing} onClick={toggle}>
          {playing ? <Pause size={16} /> : <Play size={16} />}
          {playing ? "Pause" : stage === STAGES.length - 1 && finishedText ? "Play again" : "Play"}
        </button>
        <button type="button" className="btn" onClick={() => jump(Math.min(STAGES.length - 1, stage + 1))} disabled={stage === STAGES.length - 1}>
          Next <SkipForward size={16} />
        </button>
        <button type="button" className="btn" onClick={replay}>
          <RotateCcw size={16} /> Replay
        </button>
      </div>

      <ol className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 lg:grid-cols-7">
        {STAGES.map((item, index) => {
          const on = index === stage;
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-current={on ? "step" : undefined}
                onClick={() => jump(index)}
                className={`flex w-full items-center gap-2 rounded-lg border px-2 py-2 text-left ${on ? "border-accent bg-accentSoft" : "border-line bg-surface hover:bg-surface2"}`}
              >
                <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full font-mono text-[11px] ${index <= stage ? "bg-accent text-accentInk" : "bg-surface2 text-ink3"}`}>
                  {index + 1}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold">{item.short}</span>
                  <span className={`block text-[9px] ${item.where === "VASTRA" ? "text-accent" : "text-ink3"}`}>{item.where}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="h-1 overflow-hidden rounded-full bg-surface2" aria-hidden>
        <motion.div
          className="h-full bg-accent"
          initial={false}
          animate={{ width: `${((stage + 1) / STAGES.length) * 100}%` }}
          transition={{ duration: reduced ? 0 : 0.35 }}
        />
      </div>

      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)]">
        <div className="card min-h-[420px] min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold">{stage === S.text ? TEXT_BEATS[textBeat].title : stageMeta.title}</h3>
            <span className="flex gap-1.5">
              <span className="chip">Runs in {stageMeta.where}</span>
              <span className="chip chip-llm">{stage === S.text ? `Text ${textBeat + 1} of ${TEXT_BEATS.length}` : `Step ${stage + 1} of ${STAGES.length}`}</span>
            </span>
          </div>
          <div className="mt-4">
            <AnimatePresence mode="wait">
              <motion.div key={stage === S.text ? TEXT_BEATS[textBeat].id : stageMeta.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: reduced ? 0 : 0.25 }}>
                {(stage === S.image || stage === S.pixels || stage === S.norm) && (
                  <PixelGrid stage={stage} cell={cell} onPick={pickCell} />
                )}
                {stage === S.ingest && <IngestStep trip={trip} />}
                {stage === S.resize && <ResizeStep trip={trip} />}
                {stage === S.b64enc && <Base64Walk trip={trip} reverse={false} />}
                {stage === S.b64dec && <Base64Walk trip={trip} reverse />}
                {stage === S.decode && <DecodeStep trip={trip} cell={cell} onPick={pickCell} />}
                {stage === S.patch && (
                  <PatchStep selected={activePatch} cell={cell} onPick={pickPatch} />
                )}
                {stage === S.flat && (
                  <FlatStep selected={activePatch} cell={cell} onPick={pickPatch} />
                )}
                {stage === S.matrix && (
                  <MatrixStep selected={activePatch} cell={cell} onPick={pickPatch} />
                )}
                {stage === S.tokens && (
                  <TokenGrid selected={activePatch} onPick={pickPatch} />
                )}
                {stage === S.attend && (
                  <AttentionGrid query={query} weights={weights} onPick={pickPatch} />
                )}
                {stage === S.text && (
                  <TextStage beat={textBeat} pieceCount={pieceCount} cell={cell} onPick={pickCell} onBeat={chooseBeat} />
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        </div>

        <aside className="card min-w-0 space-y-4" aria-live="polite">
          <StageCopy stage={stage} beat={textBeat} />
          <Inspector
            stage={stage}
            beat={textBeat}
            cell={cell}
            rgb={rgb}
            normalized={normalized}
            trip={trip}
            patchId={patchId}
            token={token}
            query={query}
            weight={weights[patchId]}
          />
        </aside>
      </div>
    </section>
  );
}

function PixelGrid({ stage, cell, onPick }: { stage: number; cell: Cell; onPick: (cell: Cell) => void }) {
  const loose = stage >= S.pixels;
  return (
    <div className="mx-auto w-fit">
      <div
        className="grid grid-cols-8 rounded-lg border border-line bg-bg p-1 transition-all"
        style={{ gap: loose ? 5 : 0 }}
      >
        {GRID.map((row, r) =>
          row.map((rgb, c) => {
            const on = sameCell(cell, { r, c });
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                aria-label={`Row ${r + 1}, column ${c + 1}, red ${rgb[0]}, green ${rgb[1]}, blue ${rgb[2]}`}
                aria-pressed={on}
                onClick={() => onPick({ r, c })}
                className="h-8 w-8 rounded-[2px] sm:h-10 sm:w-10"
                style={{
                  background: rgbCss(rgb),
                  outline: on ? "2px solid var(--accent)" : undefined,
                  outlineOffset: 1,
                  zIndex: on ? 1 : undefined,
                }}
              />
            );
          }),
        )}
      </div>
      <p className="mt-3 text-center text-[11px] text-ink3">
        {stage === S.image ? "One picture. Click a square to pin a pixel before it splits apart." : "Each square is one pixel. Click one to pin it."}
      </p>
    </div>
  );
}

function PatchGrid({ selected, onPick, caption }: { selected: number; onPick: (index: number) => void; caption: string }) {
  return (
    <div className="mx-auto w-fit">
      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: PATCHES }, (_, index) => (
          <button
            key={index}
            type="button"
            aria-pressed={index === selected}
            aria-label={`Patch ${index + 1}`}
            onClick={() => onPick(index)}
            className={`grid grid-cols-2 gap-0.5 rounded-md border p-1 ${index === selected ? "border-accent bg-accentSoft" : "border-line bg-bg"}`}
          >
            {patchCells(index).map(({ rgb, cell }) => (
              <span key={`${cell.r}-${cell.c}`} className="h-7 w-7 sm:h-8 sm:w-8" style={{ background: rgbCss(rgb) }} />
            ))}
          </button>
        ))}
      </div>
      <p className="mt-3 text-center text-[11px] text-ink3">{caption}</p>
    </div>
  );
}

function PatchPixels({ index, cell }: { index: number; cell: Cell }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {patchCells(index).map(({ rgb, cell: pixel }, place) => {
        const norm = rgb.map((value, channel) => normalizeChannel(value, channel));
        const on = sameCell(pixel, cell);
        return (
          <div key={`${pixel.r}-${pixel.c}`} className={`rounded-lg border p-2 ${on ? "border-accent bg-accentSoft" : "border-line bg-bg"}`}>
            <div className="flex items-center gap-2">
              <span className="h-4 w-4 rounded-sm" style={{ background: rgbCss(rgb) }} />
              <span className="text-[11px] font-semibold">{PATCH_PLACES[place]}</span>
            </div>
            <p className="mt-1 font-mono text-[10px] text-ink3">
              row {pixel.r + 1}, col {pixel.c + 1} · {colourName(rgb)}
            </p>
            <p className="mt-1 font-mono text-[11px] leading-5">
              {CHANNEL.map((name, channel) => (
                <span key={name} className="block">
                  {name} {norm[channel].toFixed(3)}
                </span>
              ))}
            </p>
          </div>
        );
      })}
    </div>
  );
}

function PatchStep({ selected, cell, onPick }: { selected: number; cell: Cell; onPick: (index: number) => void }) {
  return (
    <div>
      <PatchGrid
        selected={selected}
        onPick={onPick}
        caption="Sixteen squares. The outlined square is one patch: four neighbouring pixels that stay together."
      />
      <PatchPixels index={selected} cell={cell} />
    </div>
  );
}

function FlatStep({ selected, cell, onPick }: { selected: number; cell: Cell; onPick: (index: number) => void }) {
  const values = patchVector(selected);
  const slot = patchIndexOf(cell) === selected ? indexInPatch(cell) : -1;
  return (
    <div>
      <PatchGrid selected={selected} onPick={onPick} caption="Click a patch. Its twelve normalized numbers appear underneath, in read order." />
      <div className="mt-4 grid gap-2 sm:grid-cols-4">
        {PATCH_PLACES.map((place, pixel) => (
          <div key={place} className={`rounded-lg border p-2 ${pixel === slot ? "border-accent bg-accentSoft" : "border-line bg-bg"}`}>
            <p className="text-[11px] font-semibold">{place}</p>
            <p className="font-mono text-[10px] text-ink3">positions {pixel * 3 + 1}–{pixel * 3 + 3}</p>
            <div className="mt-1 grid grid-cols-3 gap-1">
              {CHANNEL.map((name, channel) => (
                <div key={name} className="rounded bg-surface2 px-1 py-1 text-center">
                  <div className="text-[9px] text-ink3">{name}</div>
                  <div className="font-mono text-[11px]">{values[pixel * 3 + channel].toFixed(3)}</div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="mt-3 break-all font-mono text-[11px] leading-5 text-ink2">x = [{values.map((value) => value.toFixed(3)).join(", ")}]</p>
    </div>
  );
}

function MatrixStep({ selected, cell, onPick }: { selected: number; cell: Cell; onPick: (index: number) => void }) {
  const values = patchVector(selected);
  const token = project(values);
  const slot = patchIndexOf(cell) === selected ? indexInPatch(cell) : -1;
  const products = [0, 1, 2, 3].map((row) => rowProducts(values, row));
  return (
    <div>
      <PatchGrid selected={selected} onPick={onPick} caption="Each filled cell is one multiply. The sum column adds the products in that row." />
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-line bg-bg p-3">
          <p className="font-mono text-sm font-semibold">1/4 = 1 ÷ 4</p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink2">A colour row keeps one number from each of the four pixels. Dividing by 4 is the same as multiplying each of those numbers by 1/4.</p>
        </div>
        <div className="rounded-lg border border-line bg-bg p-3">
          <p className="font-mono text-sm font-semibold">1/12 = 1 ÷ 12</p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink2">Brightness keeps all twelve numbers. Dividing by 12 is the same as multiplying each number by 1/12.</p>
        </div>
      </div>
      <div className="mt-4 max-w-full overflow-x-auto">
        <table className="w-max border-collapse font-mono text-[10px]">
          <thead>
            <tr>
              <th className="sticky left-0 bg-surface px-1 py-1 text-left font-normal text-ink3"> </th>
              {values.map((_, column) => {
                const hot = Math.floor(column / 3) === slot;
                return (
                  <th key={column} className={`px-1 py-1 text-center font-normal ${hot ? "text-accent" : "text-ink3"}`}>
                    <span className="block">p{Math.floor(column / 3) + 1}</span>
                    {CHANNEL[column % 3]}
                  </th>
                );
              })}
              <th className="px-2 py-1 text-left font-normal text-ink3">add</th>
            </tr>
            <tr className="border-b border-line">
              <th className="sticky left-0 bg-surface px-1 py-1 text-left font-normal text-ink3">patch</th>
              {values.map((value, column) => (
                <td key={column} className={`px-1 py-1 text-center ${Math.floor(column / 3) === slot ? "text-accent" : "text-ink"}`}>
                  {value.toFixed(3)}
                </td>
              ))}
              <td />
            </tr>
          </thead>
          <tbody>
            {PROJECTION.map((row, rowIndex) => {
              const kept = rowProducts(values, rowIndex);
              let keptAt = 0;
              return (
                <tr key={TOKEN_LABELS[rowIndex]} className="border-t border-line">
                  <th className="sticky left-0 bg-surface px-1 py-1 text-left text-ink">
                    <span className="block">{TOKEN_SHORT[rowIndex]}</span>
                    <span className="block font-normal text-ink3">{rowIndex < 3 ? "1÷4" : "1÷12"}</span>
                  </th>
                  {row.map((weight, column) => {
                    const product = weight === 0 ? null : kept[keptAt++];
                    return (
                      <td
                        key={column}
                        className={`px-1 py-1 text-center align-top ${weight === 0 ? "text-ink3" : "text-ink"} ${Math.floor(column / 3) === slot ? "bg-accentSoft" : ""}`}
                      >
                        {product === null ? (
                          "·"
                        ) : (
                          <>
                            <span className="block text-[9px] text-ink3">
                              {weightLabel(weight)}×{values[column].toFixed(3)}
                            </span>
                            <span className="block font-semibold">{product.toFixed(3)}</span>
                          </>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-2 py-1 align-top font-semibold text-ink">{token[rowIndex].toFixed(3)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-3 space-y-1 break-words font-mono text-[11px] leading-5 text-ink2">
        {TOKEN_LABELS.map((label, rowIndex) => (
          <p key={label}>
            {label} = {products[rowIndex].map((product) => product.toFixed(3)).join(" + ")} = {token[rowIndex].toFixed(3)}
          </p>
        ))}
      </div>
    </div>
  );
}

function TokenGrid({ selected, onPick }: { selected: number; onPick: (index: number) => void }) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TOKENS.map((token, index) => {
          const on = index === selected;
          return (
            <button
              key={index}
              type="button"
              aria-pressed={on}
              onClick={() => onPick(index)}
              className={`rounded-lg border p-2 text-left ${on ? "border-accent bg-accentSoft" : "border-line bg-bg"}`}
            >
              <span className="flex items-center gap-2">
                <span className="grid grid-cols-2 gap-0.5">
                  {patchCells(index).map(({ rgb, cell }) => (
                    <span key={`${cell.r}-${cell.c}`} className="h-2.5 w-2.5" style={{ background: rgbCss(rgb) }} />
                  ))}
                </span>
                <span className="font-mono text-[10px] text-ink3">T{index + 1}</span>
              </span>
              <span className="mt-1 grid grid-cols-4 gap-1">
                {token.map((value, channel) => (
                  <span key={TOKEN_SHORT[channel]} className="text-center">
                    <span className="block text-[9px] text-ink3">{TOKEN_SHORT[channel]}</span>
                    <span className="font-mono text-[11px] leading-4 text-ink">{value.toFixed(2)}</span>
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-center text-[11px] text-ink3">R mean red, G mean green, B mean blue, bri brightness. One token for each of the sixteen patches.</p>
    </div>
  );
}

function AttentionGrid({ query, weights, onPick }: { query: number; weights: number[]; onPick: (index: number) => void }) {
  const detail = attentionDetail(query);
  const q = TOKENS[query];
  const self = detail.rows[query];
  const top = weights
    .map((weight, index) => ({ index, weight }))
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);
  return (
    <div>
      <div className="mx-auto grid w-fit grid-cols-4 gap-2">
        {weights.map((weight, index) => {
          const swatch = patchCells(index)[0].rgb;
          const hot = index === query;
          return (
            <button
              key={index}
              type="button"
              aria-pressed={hot}
              aria-label={`Patch ${index + 1}, attention ${Math.round(weight * 100)} percent`}
              onClick={() => onPick(index)}
              className={`relative grid h-16 w-16 place-items-center rounded-md border sm:h-[4.5rem] sm:w-[4.5rem] ${hot ? "border-accent" : "border-line"}`}
              style={{ background: rgbCss(swatch), opacity: 0.28 + weight * 0.72 }}
            >
              <span className="grid place-items-center leading-tight">
                <span className="font-mono text-[9px] text-ink">T{index + 1}</span>
                <span className="rounded bg-surface/90 px-1 font-mono text-[10px] text-ink">{Math.round(weight * 100)}%</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-center text-xs text-ink2">
        Query patch T{query + 1} puts the most weight on {top.map((item) => `T${item.index + 1} (${Math.round(item.weight * 100)}%)`).join(", ")}. These percentages say where the query looks. They are not word ids and they are not the catalogue tag.
      </p>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <div className="rounded-lg border border-line bg-bg p-3">
          <p className="font-mono text-sm font-semibold">1 · Multiply</p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink2">Pair each of the query’s four numbers with the other token’s four numbers. Add the four products. That sum is the dot.</p>
        </div>
        <div className="rounded-lg border border-line bg-bg p-3">
          <p className="font-mono text-sm font-semibold">2 · Divide</p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink2">Cosine = dot ÷ (|query| × |token|). The same four numbers give 1. Unrelated colours fall toward 0.</p>
        </div>
        <div className="rounded-lg border border-line bg-bg p-3">
          <p className="font-mono text-sm font-semibold">3 · Share</p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink2">Score = cosine × {ATTENTION_SCALE}. The percentage is e^score divided by the sum of e^score over all 16 tokens.</p>
        </div>
      </div>

      <div className="mt-4 rounded-lg border border-line bg-bg p-3 font-mono text-[11px] leading-5 text-ink2">
        <p className="text-sm font-semibold text-ink">Query T{query + 1} compared with itself</p>
        <p>
          |T{query + 1}| = √({q.map((value) => `${value.toFixed(3)}²`).join(" + ")}) = {detail.qLen.toFixed(3)}
        </p>
        {self.products.map((product, channel) => (
          <p key={TOKEN_LABELS[channel]}>
            {TOKEN_SHORT[channel]}: {q[channel].toFixed(3)} × {q[channel].toFixed(3)} = {product.toFixed(3)}
          </p>
        ))}
        <p>dot = {self.products.map((product) => product.toFixed(3)).join(" + ")} = {self.dotProduct.toFixed(3)}</p>
        <p>
          cosine = {self.dotProduct.toFixed(3)} ÷ ({detail.qLen.toFixed(3)} × {self.len.toFixed(3)}) = {self.similarity.toFixed(3)}
        </p>
        <p>score = {self.similarity.toFixed(3)} × {ATTENTION_SCALE} = {self.score.toFixed(3)}</p>
        <p>
          share = e^{self.score.toFixed(3)} ÷ {detail.expTotal.toFixed(1)} = {(self.weight * 100).toFixed(1)}% → tile {Math.round(self.weight * 100)}%
        </p>
        <p className="break-words">
          {detail.expTotal.toFixed(1)} = {detail.rows.map((row) => row.exp.toFixed(1)).join(" + ")}
        </p>
        <p>The divisor is those sixteen e^score values added together. One of them is this query’s own e^score. Dividing by the total turns that one number into its share of 100%.</p>
      </div>

      <div className="mt-4 max-w-full overflow-x-auto">
        <table className="w-max border-collapse font-mono text-[10px]">
          <thead>
            <tr className="text-left text-ink3">
              <th className="sticky left-0 bg-surface px-2 py-1 font-normal">Token</th>
              <th className="px-2 py-1 font-normal">R×R + G×G + B×B + bri×bri</th>
              <th className="px-2 py-1 font-normal">dot</th>
              <th className="px-2 py-1 font-normal">cosine</th>
              <th className="px-2 py-1 font-normal">×{ATTENTION_SCALE}</th>
              <th className="px-2 py-1 font-normal">e^score</th>
              <th className="px-2 py-1 font-normal">share</th>
            </tr>
          </thead>
          <tbody>
            {detail.rows.map((row) => {
              const token = TOKENS[row.index];
              const on = row.index === query;
              return (
                <tr key={row.index} className={`border-t border-line ${on ? "bg-accentSoft" : ""}`}>
                  <th className={`sticky left-0 px-2 py-1 text-left ${on ? "bg-accentSoft" : "bg-surface"}`}>T{row.index + 1}</th>
                  <td className="px-2 py-1 text-ink2">
                    {row.products.map((_, channel) => `${q[channel].toFixed(3)}×${token[channel].toFixed(3)}`).join(" + ")}
                  </td>
                  <td className="px-2 py-1">{row.dotProduct.toFixed(3)}</td>
                  <td className="px-2 py-1">
                    {row.dotProduct.toFixed(3)} ÷ ({detail.qLen.toFixed(3)}×{row.len.toFixed(3)}) = {row.similarity.toFixed(3)}
                  </td>
                  <td className="px-2 py-1">{row.score.toFixed(3)}</td>
                  <td className="px-2 py-1">{row.exp.toFixed(1)}</td>
                  <td className="px-2 py-1 font-semibold">{Math.round(row.weight * 100)}%</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-ink3">
        The sixteen shares add to {(detail.rows.reduce((sum, row) => sum + row.weight, 0) * 100).toFixed(0)}%. The tile rounds each share to the nearest percent.
      </p>
    </div>
  );
}

function TextStage({
  beat,
  pieceCount,
  cell,
  onPick,
  onBeat,
}: {
  beat: number;
  pieceCount: number;
  cell: Cell;
  onPick: (cell: Cell) => void;
  onBeat: (beat: number) => void;
}) {
  const [focus, setFocus] = useState(WINNING_WORD.word);
  const focused = WORD_TABLE.find((word) => word.word === focus) || WORD_TABLE[0];
  const terms = focused.vector.map((weight, index) => HIDDEN[index] * weight);
  const shown = PIECES.slice(0, beat === TEXT_BEATS.length - 1 ? pieceCount : 0);
  const rgb = GRID[cell.r][cell.c];

  return (
    <div className="grid gap-4">
      <ol className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
        {TEXT_BEATS.map((item, index) => {
          const on = index === beat;
          return (
            <li key={item.id}>
              <button
                type="button"
                aria-current={on ? "step" : undefined}
                onClick={() => onBeat(index)}
                className={`flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left ${on ? "border-accent bg-accentSoft" : "border-line bg-bg"}`}
              >
                <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full font-mono text-[10px] ${index <= beat ? "bg-accent text-accentInk" : "bg-surface2 text-ink3"}`}>{index + 1}</span>
                <span className="text-[11px] font-semibold">{item.short}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {beat === 0 && (
        <div className="grid gap-4 lg:grid-cols-[auto_1fr] lg:items-start">
          <div>
            <div className="grid w-fit grid-cols-8 gap-0.5 rounded-lg border border-line bg-bg p-1">
              {GRID.map((row, r) => row.map((pixel, c) => {
                const on = sameCell(cell, { r, c });
                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    aria-pressed={on}
                    aria-label={`Row ${r + 1}, column ${c + 1}, counts as ${colourName(pixel)}`}
                    onClick={() => onPick({ r, c })}
                    className="h-6 w-6 rounded-[2px] sm:h-7 sm:w-7"
                    style={{ background: rgbCss(pixel), outline: on ? "2px solid var(--accent)" : undefined, outlineOffset: 1 }}
                  />
                );
              }))}
            </div>
            <p className="mt-2 max-w-[18rem] text-[11px] text-ink3">{bucketReason(rgb)}</p>
          </div>
          <div className="grid gap-2">
            <div className="rounded-lg border border-line bg-bg px-3 py-2 text-[11px] leading-relaxed text-ink2">
              <p className="font-semibold text-ink">Each pixel adds 1 to one colour</p>
              <p>Ivory when red, green and blue are all high. Gold when red is above 140 and above blue. Navy when blue is above red.</p>
            </div>
            {["navy", "gold", "ivory"].map((name, index) => {
              const count = COLOUR_COUNTS[name] || 0;
              return (
                <div key={name} className="rounded-lg border border-line bg-bg px-3 py-2">
                  <div className="flex items-baseline justify-between gap-3">
                    <b className="text-sm">{name}</b>
                    <span className="font-mono text-sm">{count} pixels</span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-ink2">{shareLine(count)}</p>
                </div>
              );
            })}
            <p className="font-mono text-[11px] text-ink2">
              {(COLOUR_COUNTS.navy || 0)} + {(COLOUR_COUNTS.gold || 0)} + {(COLOUR_COUNTS.ivory || 0)} = {PIXEL_COUNT}
            </p>
            <p className="rounded-lg border border-accent bg-accentSoft px-3 py-2 font-mono text-xs leading-5 text-ink">
              h = [{["navy", "gold", "ivory"].map((name) => `${COLOUR_COUNTS[name] || 0}÷${PIXEL_COUNT}`).join(", ")}]
              <span className="mt-1 block">h = [{HIDDEN.map((share) => share.toFixed(3)).join(", ")}]</span>
            </p>
            <div className="rounded-lg border border-line bg-bg px-3 py-2 text-[11px] leading-relaxed text-ink2">
              <p className="font-semibold text-ink">This picture is the example. h is these three numbers.</p>
              <p className="mt-1">The grid is {N} × {N} = {PIXEL_COUNT} pixels. Each pixel adds 1 to one colour, then that count is divided by {PIXEL_COUNT}. The order is navy, gold, ivory.</p>
              <p className="mt-1">Ivory is the pale collar on the top row, columns 3–6. Red {firstPixel("ivory")[0]}, green {firstPixel("ivory")[1]}, blue {firstPixel("ivory")[2]} are all high, so that square adds 1. The collar is {COLOUR_COUNTS.ivory} pixels.</p>
              <p className="mt-1">Gold is column 1 and column 8. Red {firstPixel("gold")[0]}, green {firstPixel("gold")[1]}, blue {firstPixel("gold")[2]}: red is above 140 and above blue, so that square adds 1. {N} + {N} = {COLOUR_COUNTS.gold} pixels.</p>
              <p className="mt-1">Navy is the cloth that remains. Red {firstPixel("navy")[0]}, green {firstPixel("navy")[1]}, blue {firstPixel("navy")[2]}: blue is above red, so that square adds 1. {PIXEL_COUNT} − {COLOUR_COUNTS.gold} − {COLOUR_COUNTS.ivory} = {COLOUR_COUNTS.navy} pixels.</p>
              <p className="mt-1 font-mono text-ink">{["navy", "gold", "ivory"].map((name) => shareLine(COLOUR_COUNTS[name] || 0)).join(". ")}.</p>
              <p className="mt-1">Those written shares are the hidden state of this picture: h = [{HIDDEN.map((share) => share.toFixed(3)).join(", ")}]. The exact shares add to 1. The written numbers add to {HIDDEN.reduce((sum, share) => sum + Number(share.toFixed(3)), 0).toFixed(3)}, because 0.6875 and 0.0625 both round up. The next step multiplies these three numbers by each word vector.</p>
            </div>
          </div>
        </div>
      )}

      {beat === 1 && (
        <div className="overflow-x-auto">
          <table className="tbl">
            <thead>
              <tr>
                <th>Word</th>
                <th>Id</th>
                <th>Vector · navy, gold, ivory</th>
                <th>Where it comes from</th>
                <th>Catalogue tag</th>
              </tr>
            </thead>
            <tbody>
              {WORD_TABLE.map((word) => (
                <tr key={word.word} className={word.word === WINNING_WORD.word ? "bg-accentSoft/40" : undefined}>
                  <td className="font-semibold">{word.word}</td>
                  <td className="font-mono">{word.id}</td>
                  <td className="font-mono">{word.vector.map((value) => value.toFixed(2)).join("  ")}</td>
                  <td className="text-ink2">{word.measured ? "Aligned with a colour counted in the pixels" : "In the vocabulary. This image has no silk pixels."}</td>
                  <td className="font-mono text-[11px]">{word.measured ? "primary_colour" : "no tag"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {beat === 2 && (
        <div className="grid gap-3">
          <div className="flex flex-wrap gap-2">
            {WORD_TABLE.map((word) => (
              <button key={word.word} type="button" aria-pressed={word.word === focused.word} onClick={() => setFocus(word.word)} className={`btn ${word.word === focused.word ? "btn-primary" : ""}`}>
                {word.word}
              </button>
            ))}
          </div>
          <div className="rounded-lg border border-line bg-bg p-3 font-mono text-sm leading-7">
            <p className="text-[11px] uppercase tracking-wider text-ink3">h from this picture · {focused.word}</p>
            <p className="text-xs text-ink2">h = [{HIDDEN.map((share) => share.toFixed(3)).join(", ")}] enters here, in the order navy, gold, ivory. Each line multiplies one of those shares by the matching number in the {focused.word} vector.</p>
            {terms.map((term, index) => (
              <p key={HIDDEN[index]}>
                {HIDDEN[index].toFixed(3)} × {focused.vector[index].toFixed(2)} = {term.toFixed(3)}
              </p>
            ))}
            <p className="border-t border-line pt-1 font-semibold">score = {terms.reduce((sum, term) => sum + term, 0).toFixed(3)}</p>
          </div>
          <ul className="grid gap-1.5">
            {WORD_TABLE.map((word, index) => (
              <li key={word.word} className="grid grid-cols-[4.5rem_1fr_3rem] items-center gap-2 text-xs">
                <span className="font-semibold">{word.word}</span>
                <span className="h-2 overflow-hidden rounded-full bg-surface2">
                  <span className="block h-full bg-accent" style={{ width: `${(WORD_SCORES[index] / Math.max(...WORD_SCORES)) * 100}%` }} />
                </span>
                <span className="font-mono">{WORD_SCORES[index].toFixed(3)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {beat === 3 && (
        <div className="grid gap-3">
          <ul className="grid gap-2">
            {WORD_TABLE.map((word, index) => {
              const won = word.id === WINNING_WORD.id;
              return (
                <li key={word.word} className={`rounded-lg border px-3 py-2 ${won ? "border-accent bg-accentSoft" : "border-line bg-bg"}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <b>{word.word}</b>
                    <span className="font-mono text-sm">{Math.round(WORD_PROBS[index] * 100)}%</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface2">
                    <div className="h-full bg-accent" style={{ width: `${WORD_PROBS[index] * 100}%` }} />
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-ink3">id {word.id} · score {WORD_SCORES[index].toFixed(3)}</p>
                </li>
              );
            })}
          </ul>
          <p className="rounded-lg bg-code px-3 py-2 font-mono text-sm text-codeInk">
            id {WINNING_WORD.id} → "{WINNING_WORD.word}" → primary_colour
          </p>
        </div>
      )}

      {beat === 4 && (
        <div className="grid gap-3">
          <ol className="grid gap-1.5">
            {shown.map((piece, index) => (
              <li key={`${piece.text}-${index}`} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${piece.source === "image" ? "border-accent bg-accentSoft" : "border-line bg-bg"}`}>
                <span className="font-mono text-sm">{piece.text}</span>
                <span className="text-[11px] text-ink2">{piece.why}</span>
              </li>
            ))}
            {shown.length === 0 && <li className="text-sm text-ink3">The first text token has not been written.</li>}
          </ol>
          <p className="rounded-lg bg-code px-3 py-2 font-mono text-sm text-codeInk">{shown.map((piece) => piece.text).join(" ") || " "}</p>
        </div>
      )}
    </div>
  );
}

function StageCopy({ stage, beat }: { stage: number; beat: number }) {
  const copy = [
    "The photograph is a rectangle of colour. At this step it is still one picture. The encoder has not made a word.",
    `The seller's photo arrives from the browser, the API, or a batch as a normal file upload of raw bytes. VASTRA reads the first bytes to find the real format: PNG, JPEG or WebP pass, and TIFF, PDF or anything else is rejected. It also checks the size (at most ${MAX_UPLOAD_MB} MB), makes sure every pixel decodes, blocks decompression bombs, saves a clean copy without EXIF or GPS, and records a SHA-256 fingerprint.`,
    `Before a model call, the model gateway opens the clean copy, converts it to RGB, and shrinks it so neither side is above ${MAX_PX} px. The shape is kept and a small photo is never enlarged. It is saved again as a JPEG at quality ${Math.round(JPEG_QUALITY * 100)}. A smaller photo means fewer bytes to send and a fixed, predictable token bill.`,
    "JSON can only carry text, so the JPEG bytes are written as Base64. Every 3 bytes (24 bits) become four 6-bit groups, and each group is one of 64 characters: A–Z, a–z, 0–9, + and /. In Python this is base64.b64encode. The text is about a third larger than the bytes. It goes into the Gemini request as inline_data with mime_type image/jpeg, next to the prompt.",
    "This step happens at Google, not in VASTRA. Gemini reads the Base64 text and runs the same table backwards: each character becomes 6 bits, and every 8 bits become one byte. The result is exactly the JPEG bytes VASTRA sent, byte for byte. Nothing is lost in Base64.",
    "The JPEG bytes are compressed. Decoding undoes the compression and gives a grid of pixels, each with red, green and blue. In code this is PIL, OpenCV, or a Hugging Face processor. Google does not publish what Gemini uses. JPEG is lossy, so a value can move by a few units, but the colour stays the same.",
    "The picture is stored as a grid. Every pixel is three integers: red, green, and blue, each from 0 to 255. Click a square and those three numbers stay with you.",
    "Each channel is divided by 255, then shifted by a fixed mean and spread. The colour on screen is unchanged. Each pixel is still one pixel, and it still has three numbers. Those three are the ones the next step groups.",
    "A patch is one square of neighbouring pixels. This lab cuts the 8×8 grid into sixteen 2×2 squares, and the squares do not overlap. The pixel you clicked stays with the three pixels in the same square. Four pixels, three normalized numbers each. Nothing has been averaged yet.",
    "The patch is stored as one list of 12. The order is fixed: left to right, top to bottom, and inside each pixel red, then green, then blue. The pixel you clicked contributes its own three numbers. The other nine come from the three neighbours. That list is the patch.",
    "1/4 is 1 divided by 4. A colour row keeps one number from each of the four pixels, so each of those numbers is multiplied by 1/4. 1/12 is 1 divided by 12. Brightness keeps all twelve numbers, so each is multiplied by 1/12. Every filled cell shows that product. The last column adds the products in the row. A dot is a weight of zero, so that patch number is left out of the row. A trained encoder uses a larger learned matrix. The operation is this same multiply.",
    "There are 16 blocks because the picture holds 16 patches, and each patch becomes one token. The four numbers on a block are the four sums from the multiply: mean red, mean green, mean blue, and brightness of that whole square. They are still numbers. A word appears only in the last step, after a language model chooses an id.",
    "The outlined token is the query. Its four numbers are multiplied by each token’s four numbers and added. That dot, divided by both lengths, is the cosine. Multiplying the cosine by 8 makes the score. Each percentage is e raised to that score, divided by the same total for all sixteen tokens. Similar colours land near cosine 1 and take a larger share.",
  ];
  const textCopy = [
    "This picture is the example. The grid is 8×8, so there are 64 pixels. The pale collar is 4 ivory pixels, the two edge columns are 8 + 8 = 16 gold pixels, and the remaining cloth is 64 − 16 − 4 = 44 navy pixels. h is those counts divided by 64, in the order navy, gold, ivory: 44÷64 = 0.6875, written 0.688; 16÷64 = 0.250; 4÷64 = 0.0625, written 0.063. So h = [0.688, 0.250, 0.063]. These are still numbers. A word appears only when an id wins.",
    "The language model can only write a word that has an id. Each id has a vector in the same order as h: navy, gold, ivory. That id is the mapping from numbers to letters. Silk is listed so an unsupported word stays visible. In this lab the ids are 17, 18, 19 and 20. A live Llama or Gemini tokenizer uses its own ids.",
    "The score of a word is h multiplied by that word's vector, one pair at a time, then added. Click a word to see its three products. The largest sum is the word the pixels support.",
    "Softmax turns the four scores into percentages that add to 100. The winner's id is looked up in the tokenizer. That lookup is the first moment the numbers become letters.",
    "The model then writes one text token at a time. Braces and field names come from the instruction. The colour word and the percentage come from the id that won the multiply.",
  ];
  return (
    <div>
      <p className="text-sm font-semibold">{stage === S.text ? TEXT_BEATS[beat].title : STAGES[stage].title}</p>
      <p className="mt-1 text-sm leading-relaxed text-ink2">{stage === S.text ? textCopy[beat] : copy[stage]}</p>
    </div>
  );
}

function Inspector({
  stage,
  beat,
  cell,
  rgb,
  normalized,
  trip,
  patchId,
  token,
  query,
  weight,
}: {
  stage: number;
  beat: number;
  cell: Cell;
  rgb: RGB;
  normalized: number[];
  trip: RoundTrip | null;
  patchId: number;
  token: number[];
  query: number;
  weight: number;
}) {
  const names = ["R", "G", "B"] as const;
  if (stage >= S.ingest && stage <= S.b64dec) {
    const facts: [string, string][] = [
      ["Runs in", STAGES[stage].where],
      ["Input", ["", "raw file bytes", "clean image file", "JPEG bytes", "Base64 text"][stage]],
      ["Output", ["", "clean copy, no EXIF", `JPEG ≤ ${MAX_PX} px`, "Base64 text in JSON", "JPEG bytes"][stage]],
      ["Code", ["", "storage.py · Pillow", "gateway.py · Pillow", "gateway.py · base64", "Google servers"][stage]],
    ];
    return (
      <div className="space-y-3 border-t border-line pt-3 text-sm">
        <dl className="grid grid-cols-2 gap-2">
          {facts.map(([k, v]) => (
            <div key={k} className="rounded-lg border border-line bg-bg p-2">
              <dt className="text-[11px] text-ink3">{k}</dt>
              <dd className="font-mono text-xs font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        {trip && (
          <p className="font-mono text-[11px] text-ink2">
            Lab photo: {kb(trip.bytes.length)} JPEG = {trip.base64.length} Base64 characters
          </p>
        )}
        <p className="text-[11px] leading-relaxed text-ink3">
          Real numbers from this browser: it draws the 8×8 grid as a {N * BLOCK} px JPEG and encodes it. A {MAX_PX} px product photo goes through the same steps with more bytes.
        </p>
      </div>
    );
  }
  if (stage === S.text) {
    return (
      <div className="space-y-3 border-t border-line pt-3 text-sm">
        <p className="font-mono text-[11px] uppercase tracking-wider text-ink3">Hidden state h · navy, gold, ivory</p>
        <p className="font-mono text-sm">{HIDDEN.map((share) => share.toFixed(3)).join("   ")}</p>
        {beat === 0 && <p className="text-xs text-ink2">On this picture h = [44÷64, 16÷64, 4÷64] = [0.688, 0.250, 0.063]. The next steps multiply those three numbers by a word vector.</p>}
        {beat === 1 && <p className="text-xs text-ink2">Id {WINNING_WORD.id} is reserved for {WINNING_WORD.word}. The vector next to it is what the multiply uses. The id is what the tokenizer will spell.</p>}
        {beat === 2 && <p className="text-xs text-ink2">Score({WINNING_WORD.word}) = {WORD_SCORES[WORD_TABLE.findIndex((word) => word.id === WINNING_WORD.id)].toFixed(3)}, the largest of the four sums.</p>}
        {beat === 3 && <p className="text-xs text-ink2">Tokenizer: {WINNING_WORD.id} spells "{WINNING_WORD.word}". Silk stays in the list and loses, because its vector does not match h.</p>}
        {beat === 4 && <p className="text-xs text-ink2">{WINNER_SHARE}% is {COLOUR_COUNTS[WINNING_WORD.word] || 0} {WINNING_WORD.word} pixels out of {PIXEL_COUNT}. That count is inside the evidence token. The braces are not.</p>}
        <p className="text-[11px] leading-relaxed text-ink3">
          Teaching vectors, not the provider’s vocabulary. A live model multiplies a much longer hidden state by one learned vector per word, then picks the largest id.
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-3 border-t border-line pt-3 text-sm">
      <p className="font-mono text-[11px] uppercase tracking-wider text-ink3">
        Pixel row {cell.r + 1}, column {cell.c + 1} · patch T{patchId + 1} · {colourName(rgb)}
      </p>
      <div className="grid grid-cols-3 gap-2">
        {names.map((name, index) => (
          <div key={name} className="rounded-lg border border-line bg-bg p-2">
            <div className="text-[11px] text-ink3">{name}</div>
            <div className="font-mono text-base font-semibold">{rgb[index]}</div>
            {stage >= S.norm && <div className="font-mono text-[11px] text-accent">{normalized[index].toFixed(3)}</div>}
          </div>
        ))}
      </div>
      {stage >= S.norm && (
        <p className="font-mono text-[11px] leading-5 text-ink2">
          {names.map((name, index) => (
            <span key={name} className="block">
              {name}: ({rgb[index]} / 255 − {MEAN[index]}) / {STD[index]} = {normalized[index].toFixed(3)}
            </span>
          ))}
        </p>
      )}
      {stage >= S.patch && stage < S.text && (
        <p className="text-xs text-ink2">
          This pixel is the {PATCH_PLACES[indexInPatch(cell)]} of patch T{patchId + 1}. Its three normalized numbers occupy positions {indexInPatch(cell) * 3 + 1}–{indexInPatch(cell) * 3 + 3} in the list of 12.
        </p>
      )}
      {stage >= S.matrix && stage < S.text && (
        <div className="rounded-lg border border-line bg-bg p-2">
          <p className="text-[11px] text-ink3">Token T{patchId + 1} · mean red, mean green, mean blue, brightness</p>
          <p className="mt-1 grid grid-cols-4 gap-1">
            {token.map((value, index) => (
              <span key={TOKEN_LABELS[index]} className="text-center">
                <span className="block text-[9px] text-ink3">{TOKEN_SHORT[index]}</span>
                <span className="font-mono text-sm">{value.toFixed(3)}</span>
              </span>
            ))}
          </p>
          {stage === S.tokens && (
            <p className="mt-2 text-[11px] leading-relaxed text-ink2">Each number is a sum across all four pixels in the square.</p>
          )}
        </div>
      )}
      {stage === S.attend && (
        <p className="text-xs text-ink2">
          Query T{query + 1} assigns {Math.round(weight * 100)}% of its attention to this pixel’s patch.
          Click a patch on the left to move the query.
        </p>
      )}
      <p className="text-[11px] leading-relaxed text-ink3">
        Teaching scale, not the provider’s weights. VASTRA sends one JPEG of at most 768 px. The vision encoder and the language model run at the provider. About 258 tokens are billed for one tile of that size on a Gemini-class model.
      </p>
    </div>
  );
}
