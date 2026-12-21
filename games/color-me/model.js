// Color Me: the Chopping Game's hundred pictures, to colour in. Each is a
// coloring-book page -- white, with its parts outlined in black (and its
// little dark bits, eyes and the like, printed in black) -- the picture in
// colour small in the corner to go by, and a box of crayons: the picture's
// own colours and a few more. Pick one and scribble: the colour goes on
// inside the lines of the part you started in. Scribble over most of a part
// and the rest fills in; any colour anywhere, and colour over it again if
// you like. Every part coloured, and it's done. (No DOM: tested in Node.)
//
// A picture comes in as n x n pixels, RGBA. Its colours are found by
// counting (coarsely), then taking the commonest ones that look different
// enough from each other; every pixel then gets the nearest, and pixels of
// the same colour that touch make a part. Specks -- the smooth edge between
// two colours, a glint -- join the part next to them.

import { SURPRISES } from '../chop/model.js';

export const PICTURES = SURPRISES;

export const MAX_COLORS = 10;
// Colours closer than this (redmean distance, 0-765) count as the same one:
// the shading in a picture's posterized flats, not a colour of its own.
export const SAME = 58;
// Colours with less of the picture than this don't count as one of its
// colours: they go to the nearest one that does.
export const RARE = 0.004;
// A part smaller than this (a share of the picture) is a speck.
export const SPECK = 0.0012;
// A part darker than INK and smaller than INK_SIZE (a share) is printed in
// black: eyes, nostrils, the thin dark lines in a picture.
export const INK = 55;
export const INK_SIZE = 0.02;
// Scribble over this much of a part, and the rest fills in: just the
// last little bits a finger would miss (it's the child who colours).
export const FILL = 0.85;
// A part coloured in stays coloured in till it's rubbed out to under this.
export const EMPTY = 0.5;
// (A little part -- hardly any inside -- needs less: one dab nearly does it.)
export const FILL_SMALL = 0.6;
// The brush: its radius, a share of the picture's width.
export const BRUSH = 0.05;
// A few more crayons than the picture's own: from these (the ones it
// hasn't got), EXTRA of them.
export const BASICS = ['#e53935', '#fb8c00', '#fdd835', '#43a047', '#1e88e5', '#8e24aa', '#ec407a', '#8d5524', '#212121', '#ffffff', '#81d4fa', '#9e9e9e'];
export const EXTRA = 4;
export const ERASER = -1;

// How different two colours look: the "redmean" weighted distance.
export function distance(a, b) {
  const rm = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const lum = (c) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];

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

// Where a colour goes in a box of crayons: round the rainbow, then the
// browns, greys, black and white.
function order(c) {
  const [r, g, b] = c.map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const sat = max ? (max - min) / max : 0;
  const l = lum(c) / 255;
  if (sat < 0.18 || max < 0.15) return 10 - l; // greys: light to dark, black last but one...
  let h = 0;
  if (max === r) h = ((g - b) / (max - min) + 6) % 6;
  else if (max === g) h = (b - r) / (max - min) + 2;
  else h = (r - g) / (max - min) + 4;
  if (h > 5.85) h -= 6; // (reds just short of the way round: still red)
  // (Browns -- dark, dull oranges -- after the rainbow.)
  if (h < 1.2 && max < 0.65) return 7 + h / 10;
  return h;
}

// The box of crayons for a picture: its own colours, round the rainbow
// (own: true); then a few more (EXTRA, own: false) -- of the basic ones
// it hasn't got, those least like any of its own -- for colouring it some
// other way. [{ rgb, hex, own }]
export function crayons(colors) {
  const rainbow = (list) => list.map((c) => ({ ...c, o: order(c.rgb) })).sort((a, b) => a.o - b.o).map(({ o, ...c }) => c);
  const own = rainbow(colors.map((c) => ({ rgb: c.rgb, hex: c.hex, own: true })));
  const unlike = (c) => Math.min(...own.map((q) => distance(q.rgb, c)));
  const more = BASICS.map((h) => ({ rgb: rgb(h), hex: h, own: false }))
    .filter((c) => unlike(c.rgb) > SAME * 1.4)
    .sort((a, b) => unlike(b.rgb) - unlike(a.rgb))
    .slice(0, EXTRA);
  return [...own, ...rainbow(more)];
}

// A page to colour in, from the picture's n x n RGBA pixels: its parts
// (part[i]: which pixel's in which, -1 for none), which of them are printed
// in ink, its lines, and the box of crayons; and what's been coloured so far
// (paint[i]: which crayon, -1 for none).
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
  // The parts: touching pixels of the same colour.
  const part = new Int32Array(n * n).fill(-1);
  let parts = [];
  const stack = [];
  const near4 = (j) => {
    const x = j % n;
    return [x > 0 ? j - 1 : -1, x < n - 1 ? j + 1 : -1, j >= n ? j - n : -1, j < n * n - n ? j + n : -1];
  };
  let solid = 0;
  for (let i = 0; i < n * n; i++) {
    if (label[i] < 0 || part[i] >= 0) continue;
    const id = parts.length;
    const A = { color: label[i], size: 0 };
    parts.push(A);
    part[i] = id;
    stack.push(i);
    while (stack.length) {
      const j = stack.pop();
      A.size++;
      for (const k of near4(j)) {
        if (k >= 0 && part[k] < 0 && label[k] === A.color) {
          part[k] = id;
          stack.push(k);
        }
      }
    }
    solid += A.size;
  }
  // Specks join the part they share the most edge with (a few rounds, for
  // specks next to specks).
  const speck = Math.max(4, solid * SPECK);
  for (let round = 0; round < 4; round++) {
    const touch = parts.map(() => new Map());
    let any = false;
    for (let i = 0; i < n * n; i++) {
      const a = part[i];
      if (a < 0 || parts[a].size >= speck) continue;
      any = true;
      for (const k of near4(i)) {
        const b = k >= 0 ? part[k] : -1;
        if (b >= 0 && b !== a) touch[a].set(b, (touch[a].get(b) || 0) + (parts[b].size >= speck ? 10 : 1));
      }
    }
    if (!any) break;
    const into = parts.map((A, a) => (A.size < speck && touch[a].size ? [...touch[a].entries()].sort((x, y) => y[1] - x[1])[0][0] : a));
    // (Follow the joins to their end.)
    const root = (a) => {
      for (let k = 0; k < 8 && into[a] !== a; k++) a = into[a];
      return a;
    };
    for (let i = 0; i < n * n; i++) if (part[i] >= 0) part[i] = root(part[i]);
    for (let a = 0; a < parts.length; a++) if (root(a) !== a) parts[root(a)].size += parts[a].size;
  }
  // Number the parts that are left 0, 1, 2...
  const renum = new Int32Array(parts.length).fill(-1);
  const kept = [];
  for (let i = 0; i < n * n; i++) {
    const a = part[i];
    if (a < 0) continue;
    if (renum[a] < 0) {
      renum[a] = kept.length;
      kept.push({ color: parts[a].color, size: 0, x0: n, y0: n, x1: 0, y1: 0, filled: false, ink: false });
    }
    const A = kept[renum[a]];
    part[i] = renum[a];
    const x = i % n;
    const y = (i - x) / n;
    A.size++;
    if (x < A.x0) A.x0 = x;
    if (x > A.x1) A.x1 = x;
    if (y < A.y0) A.y0 = y;
    if (y > A.y1) A.y1 = y;
  }
  parts = kept;
  for (const A of parts) A.ink = lum(colors[A.color].rgb) < INK && A.size < solid * INK_SIZE;
  // The lines: round the outside, and wherever two parts meet (a pixel or
  // two thick, for the size).
  const line = new Uint8Array(n * n);
  const w = Math.max(1, Math.round(n / 220));
  for (let i = 0; i < n * n; i++) {
    const a = part[i];
    if (a < 0) continue;
    if (parts[a].ink) {
      line[i] = 1;
      continue;
    }
    const x = i % n;
    const y = (i - x) / n;
    for (let d = 1; d <= w && !line[i]; d++) {
      for (const [dx, dy] of [[-d, 0], [d, 0], [0, -d], [0, d]]) {
        const xx = x + dx;
        const yy = y + dy;
        const b = xx < 0 || yy < 0 || xx >= n || yy >= n ? -1 : part[yy * n + xx];
        // (Between two parts: just on one side of it, so it's not twice as
        // thick; round the outside: on the inside.)
        if (b < 0 ? true : b !== a && (dx < 0 || dy < 0)) {
          line[i] = 1;
          break;
        }
      }
    }
  }
  // A white part is the paper: it's fine left as it is (coloured white, it
  // wouldn't look any different -- the magic crayon's would be invisible).
  for (const A of parts) {
    const c = colors[A.color].rgb;
    A.paper = !A.ink && lum(c) > 225 && Math.max(...c) - Math.min(...c) < 40;
  }
  // What counts when a part's coloured in: its inside, a little way in from
  // its lines -- a child's scribble doesn't go right up to them (nor should
  // it have to: the last bits fill in). A part too small for much inside:
  // all of it that shows.
  const core = new Uint8Array(n * n);
  const far = Math.max(2, Math.round(n / 100));
  const dist = new Int32Array(n * n).fill(far);
  const queue = [];
  for (let i = 0; i < n * n; i++) {
    if (line[i] || part[i] < 0) {
      dist[i] = 0;
      queue.push(i);
    }
  }
  for (let h = 0; h < queue.length; h++) {
    const i = queue[h];
    if (dist[i] + 1 >= far) continue;
    const x = i % n;
    for (const j of [x > 0 ? i - 1 : -1, x < n - 1 ? i + 1 : -1, i - n, i + n]) {
      if (j < 0 || j >= n * n || dist[j] <= dist[i] + 1) continue;
      dist[j] = dist[i] + 1;
      queue.push(j);
    }
  }
  const inside = new Int32Array(parts.length);
  for (let i = 0; i < n * n; i++) if (part[i] >= 0 && dist[i] >= far) inside[part[i]]++;
  parts.forEach((A, a) => (A.small = inside[a] < 40));
  for (let i = 0; i < n * n; i++) {
    const a = part[i];
    if (a >= 0 && !line[i] && (dist[i] >= far || parts[a].small)) core[i] = 1;
  }
  const paint = new Int8Array(n * n).fill(-1);
  const left = parts.filter((A) => !A.ink && !A.paper).length;
  const alpha = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) alpha[i] = rgba[i * 4 + 3];
  return { n, colors, crayons: crayons(colors), part, parts, line, core, paint, alpha, left, done: false, lines: true };
}

// The part at pixel (x, y), or -1 (outside the picture, or printed in ink).
export function partAt(P, x, y) {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || yi < 0 || xi >= P.n || yi >= P.n) return -1;
  const a = P.part[yi * P.n + xi];
  return a >= 0 && !P.parts[a].ink ? a : -1;
}

// Baby mode's tap at (x, y): which part it fills. One still to colour
// under the finger, that one (a good aim pays); else the nearest still to
// colour within r -- off the line, off a part done, off the picture; else
// the part under the finger, or the nearest any; -1 for nothing near at
// all. (A white part's the paper: never one still to colour.)
export function babyPart(P, x, y, r) {
  const { parts } = P;
  const under = partAt(P, x, y);
  if (open(P, under)) return under;
  const near = closest(P, x, y, r, (a) => open(P, a));
  if (near >= 0) return near;
  if (under >= 0) return under;
  return closest(P, x, y, r, (a) => a >= 0 && !parts[a].ink);
}

// A part still to colour: not a line, not the paper, not filled in.
export const open = (P, a) => a >= 0 && !P.parts[a].ink && !P.parts[a].paper && !P.parts[a].filled;

// The part nearest (x, y), within r, that `ok` says will do (or -1).
export function closest(P, x, y, r, ok) {
  const { n, part } = P;
  const xi = Math.round(x);
  const yi = Math.round(y);
  const R = Math.ceil(r);
  let best = R * R + 1;
  let id = -1;
  for (let yy = Math.max(0, yi - R); yy <= Math.min(n - 1, yi + R); yy++) {
    for (let xx = Math.max(0, xi - R); xx <= Math.min(n - 1, xi + R); xx++) {
      const d = (xx - xi) ** 2 + (yy - yi) ** 2;
      if (d >= best) continue;
      const a = part[yy * n + xx];
      if (ok(a)) [best, id] = [d, a];
    }
  }
  return id;
}

// The magic crayon's finger down at (x, y): the part it colours (or -1,
// for nothing yet). A part under the finger, that one -- unless it's the
// paper: then (or off the picture, or on a line) the nearest part still to
// colour within r.
export function magicPart(P, x, y, r) {
  const under = partAt(P, x, y);
  if (under >= 0 && !P.parts[under].paper) return under;
  return closest(P, x, y, r, (a) => open(P, a));
}

// The parts other than `id` in the circle at (cx, cy), radius r, in the
// same colour as it (and none for the paper): the magic crayon's stroke
// carries on into them.
export function alike(P, id, cx, cy, r) {
  const { n, part, parts } = P;
  const A = parts[id];
  const found = new Set();
  if (!A || A.ink || A.paper) return found;
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(n - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(n - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const a = part[y * n + x];
      if (a < 0 || a === id || found.has(a)) continue;
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      const B = parts[a];
      if (!B.ink && !B.paper && B.color === A.color) found.add(a);
    }
  }
  return found;
}

// Colour with crayon k (or rub out, k = ERASER) in a circle at (cx, cy),
// radius r -- inside part `id` only. Returns the box of pixels changed (or
// null).
export function scribble(P, id, k, cx, cy, r) {
  const { n, part, paint } = P;
  const A = P.parts[id];
  if (!A || A.ink) return null;
  const x0 = Math.max(A.x0, Math.floor(cx - r));
  const x1 = Math.min(A.x1, Math.ceil(cx + r));
  const y0 = Math.max(A.y0, Math.floor(cy - r));
  const y1 = Math.min(A.y1, Math.ceil(cy + r));
  let box = null;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      const i = y * n + x;
      if (part[i] !== id || paint[i] === k) continue;
      paint[i] = k;
      if (!box) box = [x, y, x, y];
      else {
        if (x < box[0]) box[0] = x;
        if (y < box[1]) box[1] = y;
        if (x > box[2]) box[2] = x;
        if (y > box[3]) box[3] = y;
      }
    }
  }
  return box;
}

// Once a scribble's done (the finger lifted): has the part enough colour
// on it to fill in? It fills with the colour there's most of (the rest of
// it -- what's coloured stays as it is). Rubbed out to less than that, it's
// not coloured in any more (and doesn't fill in again till it's coloured:
// `fill` false, after the eraser). Returns { filled, emptied, done } --
// done: that was the last part to colour.
export function finish(P, id, fill = true) {
  const A = P.parts[id];
  const res = { filled: false, emptied: false, done: false };
  if (!A || A.ink || A.paper) return res;
  const { n, part, paint, core } = P;
  const count = new Map();
  // (Counting just its inside, `core`: under a line colour can't be seen --
  // a small part is half line -- and next to one a child's scribble
  // doesn't quite reach.)
  let got = 0;
  let all = 0;
  let any = 0;
  for (let y = A.y0; y <= A.y1; y++) {
    for (let x = A.x0; x <= A.x1; x++) {
      const i = y * n + x;
      if (part[i] !== id) continue;
      if (paint[i] >= 0) {
        any++;
        count.set(paint[i], (count.get(paint[i]) || 0) + 1);
      }
      if (!core[i]) continue;
      all++;
      if (paint[i] >= 0) got++;
    }
  }
  if (!all) [got, all] = [any, A.size];
  if (A.filled) {
    if (got >= all * EMPTY) return res;
    A.filled = false;
    P.left++;
    res.emptied = true;
    return res;
  }
  if (!fill || got < all * (A.small ? FILL_SMALL : FILL)) return res;
  const k = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0];
  for (let y = A.y0; y <= A.y1; y++) {
    for (let x = A.x0; x <= A.x1; x++) {
      const i = y * n + x;
      if (part[i] === id && paint[i] < 0) paint[i] = k;
    }
  }
  A.filled = true;
  A.with = k;
  P.left--;
  res.filled = true;
  res.done = P.left === 0 && !P.done;
  if (res.done) P.done = true;
  return res;
}

// The crayon of the picture's own colour for part `id` (for the magic
// crayon, which picks it by itself), or -1 for none.
export function own(P, id) {
  const A = P.parts[id];
  if (!A || A.ink) return -1;
  const hex = P.colors[A.color]?.hex;
  return P.crayons.findIndex((c) => c.own && c.hex === hex);
}

// Undo: a part as it is before a scribble -- its pixels' colours, and
// whether it's coloured in -- and back to that.
export function snapshot(P, id) {
  // (No part: the whole page.)
  if (id === undefined) return { paint: P.paint.slice(), parts: P.parts.map((A) => [A.filled, A.with]), left: P.left, done: P.done };
  const A = P.parts[id];
  const w = A.x1 - A.x0 + 1;
  const data = new Int8Array(w * (A.y1 - A.y0 + 1));
  for (let y = A.y0; y <= A.y1; y++) data.set(P.paint.subarray(y * P.n + A.x0, y * P.n + A.x0 + w), (y - A.y0) * w);
  return { id, data, filled: A.filled, with: A.with, left: P.left, done: P.done };
}

export function restore(P, snap) {
  if (snap.id === undefined) {
    P.paint.set(snap.paint);
    P.parts.forEach((A, k) => ([A.filled, A.with] = snap.parts[k]));
    P.left = snap.left;
    P.done = snap.done;
    return [0, 0, P.n - 1, P.n - 1];
  }
  const A = P.parts[snap.id];
  const w = A.x1 - A.x0 + 1;
  for (let y = A.y0; y <= A.y1; y++) P.paint.set(snap.data.subarray((y - A.y0) * w, (y - A.y0 + 1) * w), y * P.n + A.x0);
  A.filled = snap.filled;
  A.with = snap.with;
  P.left = snap.left;
  P.done = snap.done;
  return [A.x0, A.y0, A.x1, A.y1];
}

// A page's colouring, to keep (run-length: a page is long runs of one
// colour), and back. It goes back only on the same page worked out the same
// size -- the parts are numbered the same then.
export function pack(P) {
  const { paint } = P;
  const vals = [];
  const lens = [];
  let v = paint[0];
  let len = 0;
  for (let i = 0; i < paint.length; i++) {
    if (paint[i] === v) len++;
    else {
      vals.push(v);
      lens.push(len);
      v = paint[i];
      len = 1;
    }
  }
  vals.push(v);
  lens.push(len);
  return { n: P.n, vals: Int8Array.from(vals), lens: Uint32Array.from(lens), parts: P.parts.map((A) => [A.filled, A.with]), crayons: P.crayons.length, left: P.left, done: P.done };
}

export function unpack(P, s) {
  if (!s || s.n !== P.n || s.parts?.length !== P.parts.length || s.crayons !== P.crayons.length) return false;
  let i = 0;
  for (let k = 0; k < s.lens.length; k++) i += s.lens[k];
  if (i !== P.n * P.n) return false;
  i = 0;
  for (let k = 0; k < s.vals.length; k++) {
    P.paint.fill(s.vals[k], i, i + s.lens[k]);
    i += s.lens[k];
  }
  P.parts.forEach((A, k) => ([A.filled, A.with] = s.parts[k]));
  P.left = s.left;
  P.done = s.done;
  return true;
}

// Printing: up to eight pictures to a sheet of US Letter, more on more
// sheets -- one picture the whole sheet, two one over the other, then two
// across, as many rows as it takes.
export const PER_SHEET = 8;
export function sheets(count) {
  const out = [];
  for (let from = 0; from < count; from += PER_SHEET) {
    const m = Math.min(PER_SHEET, count - from);
    const [cols, rows] = m === 1 ? [1, 1] : m === 2 ? [1, 2] : [2, Math.ceil(m / 2)];
    out.push({ from, count: m, cols, rows });
  }
  return out;
}

// Start again: a clean page.
export function clear(P) {
  P.paint.fill(-1);
  for (const A of P.parts) A.filled = false;
  P.left = P.parts.filter((A) => !A.ink && !A.paper).length;
  P.done = false;
}

// How much is coloured in, 0 to 1 (by parts).
export function progress(P) {
  const all = P.parts.filter((A) => !A.ink && !A.paper).length;
  return all ? (all - P.left) / all : 1;
}

// A little grain, as crayon on paper: a pixel's shade, by where it is.
export function grain(i) {
  let h = (i * 2654435761) >>> 0;
  h ^= h >>> 15;
  return ((h & 255) / 255 - 0.5) * 18;
}

// The page as it is, RGBA: white paper, the lines and ink black, and the
// colouring (a little grainy). With the lines hidden (P.lines false), the
// colouring goes right up to its edges -- just the lines round what's not
// coloured yet still show -- just the box [x0, y0, x1, y1] of it into
// `out` (or all of it).
// The page as the picture has it: every part in its own colour (to hold
// up against your own colouring).
export function sample(P, out) {
  const paint = new Int8Array(P.n * P.n).fill(-1);
  const ks = P.parts.map((A, id) => own(P, id));
  for (let i = 0; i < paint.length; i++) if (P.part[i] >= 0) paint[i] = ks[P.part[i]];
  return render({ ...P, paint }, out);
}

export function render(P, out, box = [0, 0, P.n - 1, P.n - 1]) {
  const { n, line, paint, alpha, crayons: box2, part, parts, lines } = P;
  for (let y = box[1]; y <= box[3]; y++) {
    for (let x = box[0]; x <= box[2]; x++) {
      const i = y * n + x;
      const j = i * 4;
      if (!alpha[i]) {
        out[j + 3] = 0;
        continue;
      }
      if (line[i] && (lines || paint[i] < 0 || parts[part[i]].ink)) {
        out[j] = out[j + 1] = out[j + 2] = 34;
      } else if (paint[i] >= 0) {
        const c = box2[paint[i]].rgb;
        const g = grain(i);
        out[j] = c[0] + g;
        out[j + 1] = c[1] + g;
        out[j + 2] = c[2] + g;
      } else {
        out[j] = out[j + 1] = out[j + 2] = 255;
      }
      out[j + 3] = alpha[i];
    }
  }
  return out;
}
