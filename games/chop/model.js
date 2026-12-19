// The Chopping Game: a block of ice in chunks, with a surprise frozen
// inside; each tap chops a chunk, and once every chunk over it is gone the
// surprise is free. (No DOM: tested in Node.)
//
// The block is W wide and H tall, in block units, y down. Its chunks are the
// cells of a Voronoi diagram -- of points scattered over a grid, each cell
// the part of the block nearer its point than any other -- so they fit
// together with no gaps, like cracked ice.

export const W = 1;
export const H = 1.2;

// What's frozen inside, in turn (then round again).
export const SURPRISES = [
  { emoji: '🐧', name: 'A penguin' },
  { emoji: '🐶', name: 'A puppy' },
  { emoji: '🎁', name: 'A present' },
  { emoji: '🦄', name: 'A unicorn' },
  { emoji: '🐢', name: 'A turtle' },
  { emoji: '🦖', name: 'A dinosaur' },
  { emoji: '🍦', name: 'An ice cream' },
  { emoji: '🐱', name: 'A kitten' },
  { emoji: '🚂', name: 'A train' },
  { emoji: '🐠', name: 'A fish' },
  { emoji: '🧸', name: 'A teddy bear' },
  { emoji: '🦊', name: 'A fox' },
  { emoji: '🚀', name: 'A rocket' },
  { emoji: '🐙', name: 'An octopus' },
  { emoji: '🍩', name: 'A doughnut' },
  { emoji: '🦁', name: 'A lion' },
  { emoji: '🎈', name: 'A balloon' },
  { emoji: '🐘', name: 'An elephant' },
  { emoji: '🦋', name: 'A butterfly' },
  { emoji: '💎', name: 'A diamond' },
  // (And eighty more, to 100: animals, things that go, things to eat and
  // things to play with, taking turns.)
  { emoji: '🐻', name: 'A bear' },
  { emoji: '🍎', name: 'An apple' },
  { emoji: '⚽', name: 'A ball' },
  { emoji: '🐼', name: 'A panda' },
  { emoji: '🚒', name: 'A fire engine' },
  { emoji: '🐅', name: 'A tiger' },
  { emoji: '🍌', name: 'A banana' },
  { emoji: '🦒', name: 'A giraffe' },
  { emoji: '🪁', name: 'A kite' },
  { emoji: '🦓', name: 'A zebra' },
  { emoji: '🚓', name: 'A police car' },
  { emoji: '🐒', name: 'A monkey' },
  { emoji: '🍓', name: 'A strawberry' },
  { emoji: '🥁', name: 'A drum' },
  { emoji: '🐸', name: 'A frog' },
  { emoji: '🐇', name: 'A bunny' },
  { emoji: '🚑', name: 'An ambulance' },
  { emoji: '🍉', name: 'A watermelon' },
  { emoji: '🐖', name: 'A pig' },
  { emoji: '🎸', name: 'A guitar' },
  { emoji: '🐄', name: 'A cow' },
  { emoji: '🍕', name: 'A pizza' },
  { emoji: '🐑', name: 'A sheep' },
  { emoji: '🚌', name: 'A bus' },
  { emoji: '👑', name: 'A crown' },
  { emoji: '🐎', name: 'A horse' },
  { emoji: '🐓', name: 'A rooster' },
  { emoji: '🧁', name: 'A cupcake' },
  { emoji: '🐤', name: 'A chick' },
  { emoji: '🌈', name: 'A rainbow' },
  { emoji: '🚜', name: 'A tractor' },
  { emoji: '🦆', name: 'A duck' },
  { emoji: '🍭', name: 'A lollipop' },
  { emoji: '🦉', name: 'An owl' },
  { emoji: '🏰', name: 'A castle' },
  { emoji: '🦜', name: 'A parrot' },
  { emoji: '🚗', name: 'A car' },
  { emoji: '🎂', name: 'A birthday cake' },
  { emoji: '🦩', name: 'A flamingo' },
  { emoji: '🦚', name: 'A peacock' },
  { emoji: '⛄', name: 'A snowman' },
  { emoji: '🐳', name: 'A whale' },
  { emoji: '🥕', name: 'A carrot' },
  { emoji: '⛵', name: 'A sailboat' },
  { emoji: '🐬', name: 'A dolphin' },
  { emoji: '🌻', name: 'A sunflower' },
  { emoji: '🦈', name: 'A shark' },
  { emoji: '🍇', name: 'Some grapes' },
  { emoji: '🦀', name: 'A crab' },
  { emoji: '🚁', name: 'A helicopter' },
  { emoji: '🎃', name: 'A pumpkin' },
  { emoji: '🐌', name: 'A snail' },
  { emoji: '🍍', name: 'A pineapple' },
  { emoji: '🐞', name: 'A ladybug' },
  { emoji: '🐝', name: 'A bee' },
  { emoji: '🏠', name: 'A house' },
  { emoji: '✈️', name: 'An airplane' },
  { emoji: '🐛', name: 'A caterpillar' },
  { emoji: '🍒', name: 'Some cherries' },
  { emoji: '🦔', name: 'A hedgehog' },
  { emoji: '☂️', name: 'An umbrella' },
  { emoji: '🦥', name: 'A sloth' },
  { emoji: '🍄', name: 'A mushroom' },
  { emoji: '🛸', name: 'A flying saucer' },
  { emoji: '🦘', name: 'A kangaroo' },
  { emoji: '🦛', name: 'A hippo' },
  { emoji: '🎡', name: 'A ferris wheel' },
  { emoji: '🍿', name: 'Some popcorn' },
  { emoji: '🦏', name: 'A rhino' },
  { emoji: '🏎️', name: 'A racing car' },
  { emoji: '🐊', name: 'A crocodile' },
  { emoji: '🎠', name: 'A carousel horse' },
  { emoji: '🦕', name: 'A long-neck dinosaur' },
  { emoji: '🥞', name: 'Some pancakes' },
  { emoji: '🪼', name: 'A jellyfish' },
  { emoji: '🚚', name: 'A truck' },
  { emoji: '🦙', name: 'A llama' },
  { emoji: '⭐', name: 'A star' },
  { emoji: '🍔', name: 'A burger' },
  { emoji: '🐉', name: 'A dragon' },
];

// A little pseudo-random sequence, the same every time for a level.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

// Keep the part of polygon pts on the side of the line through (x, y) with
// normal (nx, ny) where the dot product is at most d.
function clip(pts, nx, ny, d) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const da = a[0] * nx + a[1] * ny - d;
    const db = b[0] * nx + b[1] * ny - d;
    if (da <= 0) out.push(a);
    if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
      const t = da / (da - db);
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  return out;
}

export const area = (pts) => Math.abs(pts.reduce((a, [x, y], i) => {
  const [u, v] = pts[(i + 1) % pts.length];
  return a + x * v - u * y;
}, 0)) / 2;

export const centroid = (pts) => {
  let x = 0;
  let y = 0;
  let a = 0;
  pts.forEach(([x0, y0], i) => {
    const [x1, y1] = pts[(i + 1) % pts.length];
    const c = x0 * y1 - x1 * y0;
    a += c;
    x += (x0 + x1) * c;
    y += (y0 + y1) * c;
  });
  return [x / (3 * a), y / (3 * a)];
};

export function inside(pts, x, y) {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// How many chunks level n's block is in, and how many chops each takes:
// big chunks, one chop each, to begin with; then more of them, some of
// thicker ice (two chops, then three).
export function sizeOf(n) {
  const cols = Math.min(5, 2 + Math.floor((n + 1) / 2));
  const rows = Math.min(6, 2 + Math.floor(n / 2));
  return { cols, rows };
}
function hpFor(n, r) {
  if (n <= 2) return 1;
  const thick = Math.min(0.5, (n - 2) * 0.08);
  if (r() >= thick) return 1;
  return n >= 7 && r() < 0.3 ? 3 : 2;
}

// Level n (from 1): { n, surprise, chunks: [{ pts, hp, max }] }.
export function level(n) {
  const r = rng(n * 7919 + 13);
  const { cols, rows } = sizeOf(n);
  const seeds = [];
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) seeds.push([((i + 0.2 + r() * 0.6) * W) / cols, ((j + 0.2 + r() * 0.6) * H) / rows]);
  }
  const chunks = seeds.map(([sx, sy], k) => {
    let pts = [[0, 0], [W, 0], [W, H], [0, H]];
    seeds.forEach(([ox, oy], m) => {
      if (m === k) return;
      // (Nearer this seed than that one: the side of their bisector it's on.)
      const nx = ox - sx;
      const ny = oy - sy;
      pts = clip(pts, nx, ny, (nx * (ox + sx) + ny * (oy + sy)) / 2);
    });
    const hp = hpFor(n, r);
    return { pts, hp, max: hp };
  });
  return { n, surprise: SURPRISES[(n - 1) % SURPRISES.length], chunks };
}

// How far (x, y) is from the edge of polygon pts (0 inside it).
function away(pts, x, y) {
  if (inside(pts, x, y)) return 0;
  let best = Infinity;
  pts.forEach(([ax, ay], k) => {
    const [bx, by] = pts[(k + 1) % pts.length];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  });
  return best;
}

// The chunk at (x, y) in the block, if any is left there: its index, or -1.
// (Within reach of it will do: a little finger just missing a small piece
// left over still chops it -- the nearest.)
export function chunkAt(lv, x, y, reach = 0) {
  const i = lv.chunks.findIndex((c) => c.hp > 0 && inside(c.pts, x, y));
  if (i >= 0 || !reach) return i;
  let best = -1;
  let d = reach;
  lv.chunks.forEach((c, k) => {
    if (c.hp <= 0) return;
    const e = away(c.pts, x, y);
    if (e <= d) [best, d] = [k, e];
  });
  return best;
}

// A chop at (x, y): the chunk there, a chop the less; null if there's no
// ice there. { i, broke }
export function chop(lv, x, y, reach = 0) {
  const i = chunkAt(lv, x, y, reach);
  if (i < 0) return null;
  lv.chunks[i].hp--;
  return { i, broke: lv.chunks[i].hp === 0 };
}

// The surprise fills most of the block: a square this much of its width,
// in the middle. (The picture itself, once it's loaded, says just which
// chunks it's under -- see play.js.)
export const SIZE = 0.9;
export const inBox = (x, y) => Math.abs(x - W / 2) <= (SIZE * W) / 2 && Math.abs(y - H / 2) <= (SIZE * W) / 2;

// Which chunks are over the surprise: the ones that have to go to free it
// (the rest, out in the corners, needn't be chopped). covers(pts) says
// whether a chunk is over it; to begin with, over the square it's drawn
// in (any of the chunk's area in it).
export function needs(lv, covers = boxCovers) {
  for (const c of lv.chunks) c.need = !!covers(c.pts);
}
function boxCovers(pts) {
  // (Sampled: a grid of points over the chunk, any of them in the square.)
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  for (let i = 0; i <= 8; i++) {
    for (let j = 0; j <= 8; j++) {
      const [x, y] = [x0 + ((x1 - x0) * (i + 0.5)) / 9, y0 + ((y1 - y0) * (j + 0.5)) / 9];
      if (inside(pts, x, y) && inBox(x, y)) return true;
    }
  }
  return false;
}

// The chunks still to chop to free it (all of them, till needs() has said
// which are over it).
export const left = (lv) => lv.chunks.filter((c) => c.hp > 0 && c.need !== false).length;
export const free = (lv) => left(lv) === 0;
