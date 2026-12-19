// Color Me: the Chopping Game's hundred pictures, to colour in. Each starts
// as a coloring-book page -- the picture in light greys, with the edges
// between its colours drawn in -- and under it a swatch for each of the
// picture's own colours. Pick one and swipe over the picture: wherever the
// colour under your finger is that one, it comes back; anything else stays
// grey. Colour most of an area and the rest of it fills in by itself; every
// area coloured and the picture's done. (No DOM: tested in Node.)
//
// A picture comes in as n x n pixels, RGBA. Its colours are found by
// counting (coarsely), then taking the commonest ones that look different
// enough from each other; every pixel then gets the nearest, and pixels of
// the same colour that touch make an area.

import { SURPRISES } from '../chop/model.js';

export const PICTURES = SURPRISES;

export const MAX_COLORS = 10;
// Colours closer than this (redmean distance, 0-765) count as the same one:
// the shading in a picture's posterized flats, not a colour of its own.
export const SAME = 58;
// Colours with less of the picture than this don't get a swatch: they go to
// the nearest one that does.
export const RARE = 0.004;
// An area smaller than this (a share of the picture) is a speck -- the
// soft edge between two colours, a glint -- and any colour fills it.
export const SPECK = 0.0012;
// Colour this much of an area, and the rest fills in.
export const FILL = 0.55;
// The brush: its radius, a share of the picture's width.
export const BRUSH = 0.05;

// How different two colours look: the "redmean" weighted distance.
export function distance(a, b) {
  const rm = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

// The picture's colours: [{ rgb, hex }], darkest first.
export function palette(rgba) {
  const bins = new Map();
  let total = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 200) continue;
    const key = ((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3);
    let b = bins.get(key);
    if (!b) bins.set(key, (b = { n: 0, r: 0, g: 0, b: 0 }));
    b.n++;
    b.r += rgba[i];
    b.g += rgba[i + 1];
    b.b += rgba[i + 2];
    total++;
  }
  const list = [...bins.values()].map((b) => ({ n: b.n, c: [b.r / b.n, b.g / b.n, b.b / b.n] })).sort((a, b) => b.n - a.n);
  // The commonest colours, each looking different from those before it.
  let centres = [];
  for (const b of list) {
    if (b.n < total * RARE || centres.length >= MAX_COLORS) break;
    if (centres.every((c) => distance(c, b.c) > SAME)) centres.push(b.c.slice());
  }
  if (!centres.length && list.length) centres.push(list[0].c.slice());
  // Then a couple of rounds of settling each on the average of what's
  // nearest it.
  for (let round = 0; round < 3; round++) {
    const sums = centres.map(() => [0, 0, 0, 0]);
    for (const b of list) {
      const k = nearest(centres, b.c);
      sums[k][0] += b.c[0] * b.n;
      sums[k][1] += b.c[1] * b.n;
      sums[k][2] += b.c[2] * b.n;
      sums[k][3] += b.n;
    }
    centres = centres.map((c, k) => (sums[k][3] ? [sums[k][0] / sums[k][3], sums[k][1] / sums[k][3], sums[k][2] / sums[k][3]] : c));
  }
  return centres.sort((a, b) => lum(a) - lum(b)).map((c) => ({ rgb: c.map(Math.round), hex: hex(c) }));
}

function nearest(centres, c) {
  let best = 0;
  let bd = Infinity;
  for (let k = 0; k < centres.length; k++) {
    const d = distance(centres[k], c);
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  return best;
}

// A page to colour in, from the picture's n x n RGBA pixels: its colours,
// which colour each pixel is (-1: not part of the picture), its areas, and
// what's been coloured so far.
export function page(rgba, n) {
  const colors = palette(rgba);
  const centres = colors.map((c) => c.rgb);
  const label = new Int16Array(n * n).fill(-1);
  const memo = new Map();
  for (let i = 0; i < n * n; i++) {
    if (rgba[i * 4 + 3] < 40) continue;
    const key = (rgba[i * 4] << 16) | (rgba[i * 4 + 1] << 8) | rgba[i * 4 + 2];
    let k = memo.get(key);
    if (k === undefined) memo.set(key, (k = nearest(centres, [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]])));
    label[i] = k;
  }
  // The areas: touching pixels of the same colour.
  const area = new Int32Array(n * n).fill(-1);
  const areas = [];
  const stack = [];
  let solid = 0;
  for (let i = 0; i < n * n; i++) {
    if (label[i] < 0 || area[i] >= 0) continue;
    const id = areas.length;
    const A = { color: label[i], size: 0, done: 0, filled: false, x0: n, y0: n, x1: 0, y1: 0 };
    areas.push(A);
    area[i] = id;
    stack.push(i);
    while (stack.length) {
      const j = stack.pop();
      const x = j % n;
      const y = (j - x) / n;
      A.size++;
      if (x < A.x0) A.x0 = x;
      if (x > A.x1) A.x1 = x;
      if (y < A.y0) A.y0 = y;
      if (y > A.y1) A.y1 = y;
      for (const k of [x > 0 ? j - 1 : -1, x < n - 1 ? j + 1 : -1, y > 0 ? j - n : -1, y < n - 1 ? j + n : -1]) {
        if (k >= 0 && area[k] < 0 && label[k] === A.color) {
          area[k] = id;
          stack.push(k);
        }
      }
    }
    solid += A.size;
  }
  const speck = Math.max(4, solid * SPECK);
  for (const A of areas) A.speck = A.size < speck;
  // How much of each colour there is to do (not counting specks).
  const left = colors.map(() => 0);
  for (const A of areas) if (!A.speck) left[A.color]++;
  return { n, colors, label, area, areas, left, shown: new Uint8Array(n * n), solid, done: false };
}

// A coloring-book page: each pixel light grey for how light it is, and the
// edges between areas (not specks) darker -- the lines to colour inside.
export function grey(P, rgba) {
  const { n, label, area, areas } = P;
  const out = new Uint8ClampedArray(n * n * 4);
  const big = (i) => label[i] >= 0 && !areas[area[i]].speck;
  // (Lines about a 250th of the picture thick: a pixel or two.)
  const w = Math.max(1, Math.round(n / 250));
  for (let i = 0; i < n * n; i++) {
    const a = rgba[i * 4 + 3];
    if (!a) continue;
    const l = lum([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]);
    let v = 255 - (255 - l) * 0.5;
    if (big(i)) {
      const x = i % n;
      const me = label[i];
      for (let d = 1; d <= w; d++) {
        if ((x >= d && big(i - d) && label[i - d] !== me) || (i >= n * d && big(i - n * d) && label[i - n * d] !== me)) {
          v = 70;
          break;
        }
      }
    }
    out[i * 4] = out[i * 4 + 1] = out[i * 4 + 2] = v;
    out[i * 4 + 3] = a;
  }
  return out;
}

// Swipe colour `k` over a circle at (cx, cy), radius r (pixels): every
// pixel under it of that colour (or in a speck) comes back. Returns what
// changed -- { box: [x0, y0, x1, y1] | null, filled: areas filled in,
// finished: colours just done, done: the whole picture's done, wrong: the
// colour that's under the brush instead, if none of k is }.
export function paint(P, k, cx, cy, r) {
  const { n, label, area, areas, shown } = P;
  const res = { box: null, filled: [], finished: [], done: false, wrong: null };
  if (P.done) return res;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(n - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(n - 1, Math.ceil(cy + r));
  const touched = new Set();
  const other = new Map();
  let hit = false;
  const grow = (a, b, c, d) => {
    if (!res.box) res.box = [a, b, c, d];
    else res.box = [Math.min(res.box[0], a), Math.min(res.box[1], b), Math.max(res.box[2], c), Math.max(res.box[3], d)];
  };
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      const i = y * n + x;
      const c = label[i];
      if (c < 0) continue;
      const A = areas[area[i]];
      if (c !== k && !A.speck) {
        if (!A.filled) other.set(c, (other.get(c) || 0) + 1);
        continue;
      }
      if (c === k) hit = true;
      if (shown[i]) continue;
      shown[i] = 1;
      A.done++;
      touched.add(area[i]);
      grow(x, y, x, y);
    }
  }
  if (!hit && other.size) res.wrong = [...other.entries()].sort((a, b) => b[1] - a[1])[0][0];
  for (const id of touched) {
    const A = areas[id];
    if (A.filled || A.done < A.size * FILL) continue;
    fill(P, id);
    res.filled.push(id);
    grow(A.x0, A.y0, A.x1, A.y1);
    if (!A.speck && --P.left[A.color] === 0) res.finished.push(A.color);
  }
  if (P.left.every((m) => m === 0)) {
    // Every area coloured: the rest (specks and all) comes too.
    P.done = res.done = true;
    for (let id = 0; id < areas.length; id++) if (!areas[id].filled) fill(P, id);
    res.box = [0, 0, n - 1, n - 1];
  }
  return res;
}

function fill(P, id) {
  const A = P.areas[id];
  A.filled = true;
  for (let y = A.y0; y <= A.y1; y++) {
    for (let x = A.x0; x <= A.x1; x++) {
      const i = y * P.n + x;
      if (P.area[i] === id) P.shown[i] = 1;
    }
  }
  A.done = A.size;
}

// How much is coloured in, 0 to 1 (of the areas that count).
export function progress(P) {
  let all = 0;
  let got = 0;
  for (const A of P.areas) {
    if (A.speck) continue;
    all += A.size;
    got += A.filled ? A.size : A.done;
  }
  return all ? got / all : 1;
}
