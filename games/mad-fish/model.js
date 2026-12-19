// Mad Fish: the rules and the levels, with no drawing in them (they run in
// node for the tests). The fish are mad at the fishermen -- all those hooks
// and nets -- and they're knocking down the docks, piers and wharves built
// out over the water, buildings and all, to dunk every last fisherman in
// the sea. (Nobody's hurt: a fisherman knocked in, or given a good bump,
// goes in with a splash and swims for it.)
//
// Metres and seconds, side on: x to the right, y up. The slingshot stands
// on the beach at x = 0; the sea starts a little way off, its surface at
// y = 0 and its bed at SEABED; the docks stand out in it, on pilings.

export const G = 10;
export const POUCH = { x: 0, y: 2.6 };
export const VMAX = 22; // a full pull, m/s
export const MIN_PULL = 0.1; // (a fraction of a full pull)
export const BAND = 1.4; // how far the pouch comes back on a full pull, m
export const SHORE = 6; // where the beach ends and the sea begins
export const WATER = 0;
export const SEABED = -3;
export const BEACH = 0.6; // the beach's height above the water

// What the docks are made of: how heavy (water is 1: wood floats, stone
// sinks), how slippery, and how hard to break (the impulse it takes, N·s,
// all told).
export const MATS = {
  wood: { density: 0.7, friction: 0.7, restitution: 0.1, hp: 9, points: 50 },
  glass: { density: 1.3, friction: 0.2, restitution: 0.05, hp: 3.2, points: 30 },
  stone: { density: 2.4, friction: 0.8, restitution: 0.05, hp: 16, points: 80 },
};
// The fishermen: little people (a box with its top corners cut, for the
// physics), w wide and h tall to the top of the head (the hat's on top);
// how fast they walk, m/s.
export const FISHERMEN = {
  deckhand: { w: 0.56, h: 1.1, hp: 7, points: 500, speed: 0.9 },
  captain: { w: 0.78, h: 1.4, hp: 16, points: 1200, speed: 0.7 },
};
// What they're doing when the fish come: fishing off the end of a dock,
// walking up and down (the only one that moves), drinking tea, reading the
// paper, having a nap, sweeping, looking out through a spyglass.
export const ACTS = ['fish', 'walk', 'tea', 'read', 'nap', 'sweep', 'spyglass'];
export const DECK = 2.5;
export const SPARE = 1000; // for every fish not needed

// The fish: round ones, tropical colours, each its own size (and weight)
// and each with a trick -- tap the screen while it's flying.
export const KINDS = {
  bop: { name: 'Bop', r: 0.45, density: 3, colors: ['#ff7b00', '#ffffff'], about: 'A clownfish: just a good, solid bop.' },
  school: { name: 'School', r: 0.32, density: 3, colors: ['#3a86ff', '#ef233c'], about: 'A little neon tetra. Tap while it flies and it turns into a whole school of them!' },
  zip: { name: 'Zip', r: 0.4, density: 3, colors: ['#9b5de5', '#ffd60a'], about: 'A royal gramma. Tap while it flies and it darts ahead, super fast -- great through wood.' },
  puff: { name: 'Puff', r: 0.6, density: 2.4, colors: ['#e9c46a', '#8d5524'], ink: '#a86a1e', about: 'A pufferfish. Tap while it flies and it puffs up, spiky and twice as big!' },
  dive: { name: 'Dive', r: 0.62, density: 3.4, colors: ['#22223b', '#ffd166'], about: 'A big anglerfish from the deep. Tap while it flies and it dives straight down, heavy as stone.' },
};

// ------------------------------------------------------------ the levels

const T = 0.3; // a plank's thickness
const P = 0.4; // a piling's thickness
const piece = (mat, x, y, w, h, shape = 'box') => ({ mat, shape, x, y, w, h });

// Builders: each adds its pieces (and fishermen) to the level `L`, standing
// on `base`, and returns the height of its top.
function post(L, mat, x, base, h) {
  L.pieces.push(piece(mat, x, base + h / 2, T, h));
  return base + h;
}
function plank(L, mat, x, base, w) {
  L.pieces.push(piece(mat, x, base + T / 2, w, T));
  return base + T;
}
function crate(L, x, base, s = 0.7, mat = 'wood') {
  L.pieces.push(piece(mat, x, base + s / 2, s, s));
  return base + s;
}
function barrel(L, x, base, d = 0.7, mat = 'wood') {
  L.pieces.push(piece(mat, x, base + d / 2, d, d, 'ball'));
  return base + d;
}
function roof(L, mat, x, base, w, h = 0.9) {
  L.pieces.push(piece(mat, x, base + h / 2, w, h, 'roof'));
  return base + h;
}
// A fisherman standing at x on `base`, doing `act`, facing `face` (-1:
// towards the beach); a walker walks up and down `range`.
function fisherman(L, x, base, size = 'deckhand', { act = 'tea', face = -1, range = null } = {}) {
  L.fishermen.push({ x, y: base + FISHERMEN[size].h / 2, size, act, face, range });
}
// A dock: pilings driven into the seabed (they don't move or break) from
// x0 to x1, standing `top` out of the water, and a deck of planks across
// them -- a plank from each piling to the next, DECK times as tough as an
// ordinary plank (knock down what's on it, not the floor from under it).
// Returns the deck's top.
function dock(L, x0, x1, top) {
  const n = Math.max(1, Math.round((x1 - x0) / 2.4));
  const gap = (x1 - x0) / n;
  for (let k = 0; k <= n; k++) {
    const x = x0 + k * gap;
    L.pilings.push({ x, y: (top + SEABED) / 2, w: P, h: top - SEABED });
  }
  for (let k = 0; k < n; k++) {
    plank(L, 'wood', x0 + (k + 0.5) * gap, top, gap);
    L.pieces.at(-1).deck = true; // (decking: stouter than the rest)
  }
  return top + T;
}
// A shack: two walls and a plank across them, a fisherman inside (if
// `size`), and a roof on top (if `roofed`).
function shack(L, x, base, { w = 2.4, h = 1.6, mat = 'wood', top = 'wood', size = 'deckhand', roofed = false, roofMat = 'wood', act = 'tea', face = -1 } = {}) {
  post(L, mat, x - w / 2 + T / 2, base, h);
  post(L, mat, x + w / 2 - T / 2, base, h);
  // (A walker inside walks from wall to wall, not quite touching.)
  const room = w / 2 - T - (size ? FISHERMEN[size].w / 2 : 0) - 0.15;
  if (size) fisherman(L, x, base, size, { act, face, range: act === 'walk' ? [x - room, x + room] : null });
  const y = plank(L, top, x, base + h, w + 0.2);
  return roofed ? roof(L, roofMat, x, y, w + 0.3) : y;
}
// A lighthouse: stone storeys up to a glass lamp room and a red roof, the
// keeper at the top.
function lighthouse(L, x, base, storeys) {
  let y = base;
  for (let k = 0; k < storeys; k++) y = shack(L, x, y, { w: 1.8, h: 1.5, mat: 'stone', top: 'stone', size: null });
  y = shack(L, x, y, { w: 1.8, h: 1.3, mat: 'glass', top: 'wood', size: 'deckhand', act: 'spyglass' });
  return roof(L, 'wood', x, y, 2.2, 1.1);
}

// Every level, low and simple to tall and many-sided: its fish (in the
// order they come), and its docks.
export const LEVELS = [
  // 1. A little jetty, a fisherman at the end.
  { name: 'The Jetty', fish: ['bop', 'bop', 'bop'], build(L) {
    const d = dock(L, 12, 17, 0.8);
    fisherman(L, 15.5, d, 'deckhand', { act: 'fish', face: 1 });
    crate(L, 13.2, d);
  } },
  // 2. Crates on the pier.
  { name: 'Crates', fish: ['bop', 'bop', 'bop'], build(L) {
    const d = dock(L, 12, 19.2, 0.8);
    crate(L, 13.5, d);
    crate(L, 13.5, d + 0.7);
    fisherman(L, 15, d, 'deckhand', { act: 'tea' });
    barrel(L, 16.6, d);
    fisherman(L, 18, d, 'deckhand', { act: 'fish', face: 1 });
  } },
  // 3. The bait shack.
  { name: 'Bait Shack', fish: ['bop', 'bop', 'bop'], build(L) {
    const d = dock(L, 12, 19.2, 1);
    shack(L, 15.6, d, { roofed: true, act: 'read' });
    crate(L, 18.4, d);
  } },
  // 4. A low dock and a high one -- and the School.
  { name: 'High and Low', fish: ['school', 'school', 'bop'], build(L) {
    const a = dock(L, 11, 15.8, 0.8);
    fisherman(L, 13.4, a, 'deckhand', { act: 'walk', range: [11.7, 15.1] });
    const b = dock(L, 16.6, 21.4, 2.2);
    shack(L, 19, b, { mat: 'glass', roofed: true, act: 'nap' });
  } },
  // 5. Two storeys.
  { name: 'The Tackle Shop', fish: ['bop', 'school', 'bop'], build(L) {
    const d = dock(L, 12, 21.6, 1);
    const a = shack(L, 16.8, d, { w: 2.8, act: 'walk' });
    shack(L, 16.8, a, { w: 2.8, mat: 'glass', roofed: true, act: 'read' });
    crate(L, 13.5, d);
    barrel(L, 14.4, d);
    crate(L, 20.4, d);
    fisherman(L, 20.4, d + 0.7, 'deckhand', { act: 'fish', face: 1 });
  } },
  // 6. The long wharf -- and Zip.
  { name: 'The Long Wharf', fish: ['zip', 'zip', 'bop'], build(L) {
    const d = dock(L, 11.5, 23.5, 1.2);
    shack(L, 14, d, { roofed: true, act: 'tea' });
    shack(L, 17.5, d, { mat: 'glass', roofed: true, act: 'walk' });
    shack(L, 21, d, { roofed: true, top: 'stone', act: 'nap' });
  } },
  // 7. Up on tall pilings, and the captain.
  { name: 'The Captain', fish: ['bop', 'zip', 'school', 'bop'], build(L) {
    const d = dock(L, 13, 20.2, 3);
    const a = shack(L, 16.6, d, { w: 3, h: 1.9, mat: 'wood', top: 'stone', size: 'captain', act: 'spyglass' });
    roof(L, 'wood', 16.6, a, 3.3);
    crate(L, 14, d);
    crate(L, 19.3, d);
    crate(L, 19.3, d + 0.7);
  } },
  // 8. Stone roofs -- and Dive.
  { name: 'Stone Roofs', fish: ['dive', 'dive', 'bop'], build(L) {
    const d = dock(L, 12, 23, 1.2);
    [['read', 14], ['walk', 17.5], ['tea', 21]].forEach(([act, x]) => shack(L, x, d, { h: 1.4, top: 'stone', roofed: true, roofMat: 'stone', act }));
  } },
  // 9. The boathouse: wide, crates stacked high -- and Puff.
  { name: 'The Boathouse', fish: ['puff', 'puff', 'bop'], build(L) {
    const d = dock(L, 12, 24, 1.2);
    for (let k = 0; k < 4; k++) crate(L, 13.4, d + k * 0.7, 0.7, k % 2 ? 'glass' : 'wood');
    const a = shack(L, 17.2, d, { w: 3.2, h: 1.8, size: 'deckhand', act: 'sweep' });
    shack(L, 17.2, a, { w: 3.2, h: 1.4, mat: 'glass', roofed: true, act: 'nap' });
    shack(L, 21.6, d, { mat: 'stone', top: 'wood', roofed: true, act: 'walk' });
  } },
  // 10. The lighthouse.
  { name: 'The Lighthouse', fish: ['school', 'zip', 'bop', 'dive'], build(L) {
    const d = dock(L, 14, 21.2, 1.5);
    lighthouse(L, 18.2, d, 2);
    shack(L, 15.4, d, { h: 1.4, roofed: true, act: 'tea' });
  } },
  // 11. The harbour steps: three docks, each higher than the last.
  { name: 'Harbour Steps', fish: ['zip', 'puff', 'bop', 'school'], build(L) {
    const a = dock(L, 11, 14.6, 0.8);
    shack(L, 12.8, a, { roofed: true, act: 'walk' });
    const b = dock(L, 15.4, 19, 2.2);
    const c = shack(L, 17.2, b, { top: 'stone', act: 'read' });
    shack(L, 17.2, c, { mat: 'glass', roofed: true, act: 'nap' });
    const e = dock(L, 19.8, 24.6, 3.6);
    shack(L, 22.2, e, { w: 2.8, h: 1.9, mat: 'stone', size: 'captain', roofed: true, act: 'spyglass' });
  } },
  // 12. The warehouse: three storeys, wide.
  { name: 'The Warehouse', fish: ['zip', 'school', 'dive', 'puff'], build(L) {
    const d = dock(L, 11.5, 25.9, 1.2);
    for (let k = 0; k < 3; k++) crate(L, 13.2, d + k * 0.7, 0.7, 'stone');
    let y = d;
    for (const [mat, size, act] of [['stone', 'captain', 'walk'], ['wood', 'deckhand', 'sweep'], ['glass', 'deckhand', 'read']]) {
      post(L, mat, 15, y, 1.9);
      post(L, mat, 18, y, 1.9);
      post(L, mat, 21, y, 1.9);
      const x = size === 'captain' ? 16.5 : 19.5;
      const room = 1.5 - T / 2 - FISHERMEN[size].w / 2 - 0.15;
      fisherman(L, x, y, size, { act, range: act === 'walk' ? [x - room, x + room] : null });
      y = plank(L, 'wood', 16.5, y + 1.9, 3.3);
      plank(L, 'wood', 19.5, y - T, 3.3);
    }
    roof(L, 'wood', 16.5, y, 3.4);
    roof(L, 'wood', 19.5, y, 3.4);
  } },
  // 13. Two towers and a bridge between.
  { name: 'Watchtowers', fish: ['bop', 'zip', 'dive', 'school', 'puff'], build(L) {
    const d = dock(L, 12, 24, 1.4);
    let a = d;
    let b = d;
    for (const mat of ['stone', 'wood', 'glass']) {
      a = shack(L, 14.5, a, { w: 2, h: 1.5, mat, top: 'wood', size: mat === 'wood' ? 'deckhand' : null, act: 'spyglass' });
      b = shack(L, 21, b, { w: 2, h: 1.5, mat, top: 'wood', size: mat === 'stone' ? 'deckhand' : null, act: 'tea' });
    }
    roof(L, 'wood', 14.5, a, 2.4);
    roof(L, 'wood', 21, b, 2.4);
    shack(L, 17.75, d, { w: 3.2, h: 1.9, mat: 'wood', top: 'stone', size: 'captain', roofed: true, act: 'walk' });
  } },
  // 14. The fish market: stalls, crates, a clock tower.
  { name: 'The Fish Market', fish: ['school', 'puff', 'zip', 'dive', 'bop'], build(L) {
    const d = dock(L, 11, 25, 1.2);
    shack(L, 13, d, { h: 1.3, mat: 'glass', roofed: true, act: 'nap' });
    crate(L, 15.2, d);
    barrel(L, 15.2, d + 0.7);
    let y = d;
    ['stone', 'stone', 'wood', 'wood'].forEach((mat, k) => (y = shack(L, 18, y, { w: 2, h: 1.5, mat, top: 'wood', size: mat === 'wood' ? 'deckhand' : null, act: k === 2 ? 'read' : 'tea' })));
    roof(L, 'stone', 18, y, 2.4);
    shack(L, 21.6, d, { w: 2.8, h: 1.8, top: 'stone', size: 'captain', act: 'walk' });
    crate(L, 24, d);
    crate(L, 24, d + 0.7);
  } },
  // 15. The whole harbour: piers high and low, the lighthouse, the
  // harbourmaster's house.
  { name: 'The Harbour', fish: ['zip', 'school', 'dive', 'puff', 'bop', 'zip'], build(L) {
    const a = dock(L, 10.5, 15.3, 1);
    shack(L, 12.9, a, { mat: 'glass', roofed: true, act: 'walk' });
    const b = dock(L, 16.1, 20.9, 2.6);
    const c = shack(L, 18.5, b, { w: 2.8, mat: 'stone', top: 'stone', size: 'captain', act: 'tea' });
    shack(L, 18.5, c, { w: 2.8, h: 1.4, mat: 'wood', roofed: true, act: 'read' });
    const e = dock(L, 21.7, 26.5, 1.6);
    lighthouse(L, 24.1, e, 3);
  } },
];
export const COUNT = LEVELS.length;

// A level built: its pieces, fishermen and pilings (and its fish).
export function level(n) {
  const def = LEVELS[n - 1];
  const L = { n, name: def.name, pieces: [], fishermen: [], pilings: [], fish: def.fish.slice() };
  def.build(L);
  const xs = [...L.pieces.map((p) => p.x + p.w / 2), ...L.pilings.map((p) => p.x), ...L.fishermen.map((g) => g.x + 1), ...L.fishermen.filter((g) => g.act === 'fish').map((g) => g.x + g.face * 2.2)];
  L.start = Math.min(...L.pilings.map((p) => p.x)) - 1;
  L.end = Math.max(...xs) + 2;
  L.top = Math.max(...L.pieces.map((p) => p.y + p.h / 2), ...L.fishermen.map((g) => g.y + FISHERMEN[g.size].h / 2 + 0.3));
  return L;
}

// The pull on the slingshot -- a direction (dx, dy on the screen: y down)
// and how far, p, 0..1 of a full pull -- as where the fish leaves from and
// how fast. Too small a pull isn't a shot (null).
export function launch(dx, dy, p) {
  const len = Math.hypot(dx, dy);
  if (p < MIN_PULL || !len) return null;
  const ux = -dx / len;
  const uy = dy / len; // (pulled down the screen: off it goes up)
  return {
    x: POUCH.x - ux * BAND * p, y: POUCH.y - uy * BAND * p,
    vx: ux * VMAX * p, vy: uy * VMAX * p,
  };
}

// The arc the fish would fly (ignoring what's in the way): points every dt
// till it comes down to the water, and how much of it to show while aiming
// -- the first part, not where it comes down.
export function arc(s, dt = 1 / 30) {
  const pts = [];
  for (let t = 0; t < 6; t += dt) {
    const p = { x: s.x + s.vx * t, y: s.y + s.vy * t - (G * t * t) / 2 };
    pts.push(p);
    if (p.y < WATER) break;
  }
  return pts;
}
export const shown = (pts) => pts.slice(0, Math.max(3, Math.round(pts.length * 0.45)));

// Stars: one for dunking every fisherman; two and three for a good score
// (their worth and some of the dock's, then with a fish to spare).
export function par(L) {
  const men = L.fishermen.reduce((s, g) => s + FISHERMEN[g.size].points, 0);
  const pieces = L.pieces.reduce((s, p) => s + MATS[p.mat].points, 0);
  return { two: men + Math.round(pieces * 0.3), three: men + Math.round(pieces * 0.5) + SPARE };
}
export function stars(L, score) {
  const p = par(L);
  return score >= p.three ? 3 : score >= p.two ? 2 : 1;
}
