/** Same rescale the vision-encoder lesson uses. A live encoder learns a larger matrix. */
export const MEAN = [0.485, 0.456, 0.406];
export const STD = [0.229, 0.224, 0.225];

export type RGB = [number, number, number];
export type Grid = RGB[][];

export const N = 8;
export const PATCH = 2;
export const PATCHES = (N / PATCH) * (N / PATCH);

const PAPER: RGB = [246, 244, 238];
const INK: RGB = [28, 28, 32];

/** A small label: two dark lines of print on a light ground. Used only when the run has no label file. */
export const SAMPLE_LABEL: Grid = Array.from({ length: N }, (_, r) =>
  Array.from({ length: N }, (_, c) => ((r === 2 || r === 3) && c >= 1 && c <= 5 ? INK : PAPER)),
);

const COLOUR_ID: Record<string, number> = {
  black: 11, white: 12, grey: 13, brown: 14, red: 15, orange: 16,
  yellow: 17, green: 18, blue: 19, navy: 20, purple: 21, pink: 22, silk: 30,
  ink: 41, paper: 42,
};

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function normalizeChannel(value: number, channel: number): number {
  return round3((value / 255 - MEAN[channel]) / STD[channel]);
}

/** 0.299 R + 0.587 G + 0.114 B, the brightness used for print versus paper. */
export function luma(rgb: RGB): number {
  return round3(0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]);
}

export function colourName(rgb: RGB): string {
  const [r, g, b] = rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const light = (max + min) / 2;
  const delta = max - min;
  if (b >= g && b > r + 12) return light < 90 ? "navy" : "blue";
  if (delta < 18) {
    if (light < 45) return "black";
    if (light > 210) return "white";
    return "grey";
  }
  let hue = 0;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue *= 60;
  if (hue < 0) hue += 360;
  if (light < 80 && hue >= 190 && hue < 270) return "navy";
  if (hue < 15 || hue >= 345) return light < 90 ? "brown" : "red";
  if (hue < 42) return light < 110 ? "brown" : "orange";
  if (hue < 70) return "yellow";
  if (hue < 165) return "green";
  if (hue < 250) return "blue";
  if (hue < 300) return "purple";
  return "pink";
}

export function colourId(name: string): number {
  return COLOUR_ID[name] ?? 99;
}

export type Cell = { r: number; c: number };

export function patchIndexOf(cell: Cell): number {
  return Math.floor(cell.r / PATCH) * (N / PATCH) + Math.floor(cell.c / PATCH);
}

export function patchOrigin(index: number): Cell {
  return { r: Math.floor(index / (N / PATCH)) * PATCH, c: (index % (N / PATCH)) * PATCH };
}

export function patchCells(grid: Grid, index: number): { cell: Cell; rgb: RGB }[] {
  const origin = patchOrigin(index);
  const out: { cell: Cell; rgb: RGB }[] = [];
  for (let dr = 0; dr < PATCH; dr++) {
    for (let dc = 0; dc < PATCH; dc++) {
      const cell = { r: origin.r + dr, c: origin.c + dc };
      out.push({ cell, rgb: grid[cell.r][cell.c] });
    }
  }
  return out;
}

export function patchVector(grid: Grid, index: number): number[] {
  return patchCells(grid, index).flatMap(({ rgb }) => rgb.map((value, channel) => normalizeChannel(value, channel)));
}

/** Colour rows keep one channel from each of the four pixels (weight 1/4). Brightness keeps all 12 (weight 1/12). */
export function project(x: number[]): number[] {
  const colour = [0, 1, 2].map((channel) => {
    const sum = [0, 1, 2, 3].reduce((total, pixel) => total + x[pixel * 3 + channel], 0);
    return round3(sum / 4);
  });
  const brightness = round3(x.reduce((total, value) => total + value, 0) / 12);
  return [...colour, brightness];
}

export function tokenOf(grid: Grid, index: number): number[] {
  return project(patchVector(grid, index));
}

function dot(a: number[], b: number[]): number {
  return a.reduce((sum, value, i) => sum + value * b[i], 0);
}

export function cosine(a: number[], b: number[]): number {
  const denom = Math.sqrt(dot(a, a)) * Math.sqrt(dot(b, b));
  if (denom === 0) return 0;
  return dot(a, b) / denom;
}

export function shareLine(count: number, total: number): string {
  const exact = count / total;
  const written = exact.toFixed(3);
  const precise = exact.toFixed(4);
  if (Number(precise) === Number(written)) return `${count} ÷ ${total} = ${written}`;
  return `${count} ÷ ${total} = ${precise}, written ${written}`;
}

export type Share = { name: string; id: number; count: number; share: number; vector: number[] };

/** Top colours actually present in this 8×8 sample, plus silk as a word the pixels do not support. */
export function colourShares(grid: Grid): { shares: Share[]; hidden: number[] } {
  const counts: Record<string, number> = {};
  for (const row of grid) {
    for (const rgb of row) {
      const name = colourName(rgb);
      counts[name] = (counts[name] || 0) + 1;
    }
  }
  const ranked = Object.entries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 3);
  const hidden = ranked.map(([, count]) => round3(count / (N * N)));
  const shares: Share[] = ranked.map(([name, count], index) => ({
    name,
    id: colourId(name),
    count,
    share: hidden[index],
    vector: hidden.map((_, slot) => (slot === index ? 0.92 : 0.04)),
  }));
  shares.push({
    name: "silk",
    id: colourId("silk"),
    count: 0,
    share: 0,
    vector: hidden.map(() => 0.05),
  });
  return { shares, hidden };
}

export function wordScore(hidden: number[], vector: number[]): number {
  return round3(hidden.reduce((sum, share, index) => sum + share * vector[index], 0));
}

/** A word id you can recompute: add the character codes. */
export function wordId(word: string): { id: number; codes: number[] } {
  const codes = [...word].map((ch) => ch.charCodeAt(0));
  return { id: codes.reduce((sum, code) => sum + code, 0), codes };
}

export function factVector(word: string): number[] {
  const letters = [...word.toLowerCase()];
  const vowels = letters.filter((ch) => "aeiou".includes(ch)).length;
  const { id } = wordId(word);
  return [round3(letters.length / 10), round3(vowels / Math.max(letters.length, 1)), round3(id / 1000)];
}

/** Fixed vector for "this word may enter the title". The products are what the page shows. */
export const TITLE_VECTOR = [0.4, 0.3, 0.8];
