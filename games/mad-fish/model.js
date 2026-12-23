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
  // (Iron: far too strong to smash, and too heavy to shift much -- go
  // round it, over it, or take away what it's standing on.)
  iron: { density: 4, friction: 0.8, restitution: 0.02, hp: 70, points: 150 },
  // (Blocks of ice, in the winter harbour: they float, and slide.)
  ice: { density: 0.9, friction: 0.03, restitution: 0.05, hp: 5, points: 40 },
};
// The fishermen: little people (a box with its top corners cut, for the
// physics), w wide and h tall to the top of the head (the hat's on top);
// how fast they walk, m/s.
export const FISHERMEN = {
  deckhand: { w: 0.56, h: 1.1, hp: 7, points: 500, speed: 0.9 },
  captain: { w: 0.78, h: 1.4, hp: 16, points: 1200, speed: 0.7 },
};
// What they're doing when the fish come: fishing off the end of a dock,
// casting (their lines out over the water, again and again -- and a line
// going out catches a fish it meets), walking up and down (or up and down
// ladders), drinking tea, reading the paper, having a nap, sweeping,
// looking out through a spyglass.
export const ACTS = ['fish', 'cast', 'walk', 'tea', 'read', 'nap', 'sweep', 'spyglass'];
// A cast, in seconds: the wind-up (the rod back over his head), the line
// flying out (this is when it catches: anything it meets), then it's in the
// water a while, and reeled in at the end of each `period`. The float
// lands `reach` out, the line going up `high` over the rod's tip on its way.
export const CAST = { wind: 0.55, fly: 0.85, reel: 0.7, high: 1.6 };
// Where his rod's tip is, from his middle (facing right).
export const ROD = { x: 1.5, y: 1.05 };
export const CLIMB = 0.8; // up and down ladders, m/s
export const BOB = 2.6; // a boat bobbing up and down, s
export const DECK = 2.5;
export const CLACK = 0.7; // how springy the blocks in a row off a crane are, one off the next
export const HUNG = 5;
// (Blocks hung in a row are lighter, so a fish sends them flying.)
export const CRADLE = 2.5;
export const SLUNG = 1.6; // ...and a boat up in a sling (a good deal lighter) // how heavy what hangs off a crane is (water is 1)
export const SPARE = 1000; // for every fish not needed

// The fish: round ones, tropical colours, each its own size (and weight)
// and each with a trick -- tap the screen while it's flying.
export const KINDS = {
  bop: { name: 'Bop', r: 0.45, density: 3, colors: ['#ff7b00', '#ffffff'], about: 'A clownfish: just a good, solid bop.' },
  school: { name: 'School', r: 0.32, density: 3, colors: ['#3a86ff', '#ef233c'], about: 'A little neon tetra. Tap while it flies and it turns into a whole school of them!' },
  zip: { name: 'Zip', r: 0.4, density: 3, colors: ['#9b5de5', '#ffd60a'], about: 'A royal gramma. Tap while it flies and it darts ahead, super fast -- great through wood.' },
  puff: { name: 'Puff', r: 0.6, density: 2.4, colors: ['#e9c46a', '#8d5524'], ink: '#a86a1e', about: 'A pufferfish. Tap while it flies and it puffs up, spiky and half as big again!' },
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
// towards the beach). A walker walks his `route` -- points [x, floor]
// along floors and up and down ladders -- there and back (or just `range`,
// [from, to] on the floor he's on). A caster casts every `period` s
// (`phase` s along), his float landing `reach` out.
function fisherman(L, x, base, size = 'deckhand', { act = 'tea', face = -1, range = null, route = null, period = 3.4, phase = 0, reach = 4 } = {}) {
  const g = { x, y: base + FISHERMEN[size].h / 2, size, act, face, route: route || (range && [[range[0], base], [range[1], base]]) };
  if (act === 'cast') g.cast = { period, phase, reach };
  L.fishermen.push(g);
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

// A crate of fireworks (for the harbour festival): knock it hard enough
// to break it and it goes off -- see `blast` in world.js.
function fireworks(L, x, base, s = 0.8) {
  L.pieces.push({ ...piece('wood', x, base + s / 2, s, s), boom: true });
  return base + s;
}
// A see-saw: a post standing in the sea at `pivot` (as fixed as a piling),
// a long plank across its top, one end down on the dock (its top at
// `base`) at x, the other as far the other side, up in the air; someone
// standing on the low end (if `size`).
function seesaw(L, x, base, pivot, { up = 0.7, size = 'deckhand', act = 'tea' } = {}) {
  const top = base + up;
  L.pilings.push({ x: pivot, y: (top + SEABED) / 2, w: P, h: top - SEABED });
  const half = Math.hypot(pivot - x, up);
  const a = Math.atan2(up, pivot - x);
  // (Its underside on the post's top and on the dock's edge.)
  L.pieces.push({ ...piece('wood', pivot - (T / 2) * Math.sin(a), top + (T / 2) * Math.cos(a), 2 * half, T), a, seesaw: true });
  if (size) {
    // (Standing square on the plank, leaning with it.)
    const k = FISHERMEN[size];
    const along = half - 0.7; // from the pivot, down the plank
    const sx = pivot - along * Math.cos(a) - (T + 0.02) * Math.sin(a);
    const sy = top - along * Math.sin(a) + (T + 0.02) * Math.cos(a);
    L.fishermen.push({ x: sx - (k.h / 2) * Math.sin(a), y: sy + (k.h / 2) * Math.cos(a), a, size, act, face: -1, route: null });
  }
}
// A big wheel (a Ferris wheel) on the dock at x: `cars` baskets round a
// rim `r` across, turning once every `period` s, a fisherman in each that
// `riders` names (null: empty). The wheel and its frame stand behind (like
// the lift's crane: nothing hits them); the baskets are as a lift's --
// they go where they go, never break, and their riders go with them.
export const HANG = 0.9; // a basket's middle, below where it hangs from the rim
function wheel(L, x, base, { r = 3, cars = 6, period = 16, riders = [] } = {}) {
  const hub = { x, y: base + r + HANG + 0.55 };
  const id0 = L.wheels.length;
  L.wheels.push({ x, y: hub.y, base, r, period, cars });
  const bw = 1.3;
  const bh = 0.55;
  for (let k = 0; k < cars; k++) {
    const at = (k / cars) * 2 * Math.PI;
    const gx = hub.x + r * Math.sin(at);
    const gy = hub.y - HANG + r * Math.cos(at);
    const id = L.boats.length;
    L.boats.push({ id, x: gx, w: bw, sway: 0, period: 1, phase: 0, wheel: { x: hub.x, y: hub.y - HANG, r, period, at, of: id0 } });
    L.pieces.push({ ...piece('wood', gx, gy, bw, bh, 'basket'), boat: id, hull: true, basket: true, car: k });
    if (riders[k]) {
      fisherman(L, gx, gy - bh / 2 + 0.1, riders[k], { act: k % 2 ? 'spyglass' : 'tea', face: -1 });
      L.fishermen.at(-1).boat = id;
    }
  }
}
// How far round a wheel has turned by `time` (radians; getting going
// gently, like the boats).
export const turned = (time, period) => (2 * Math.PI * (time < 2 ? (time * time) / 4 : time - 1)) / period;
// An iron gate at x on `base`, `h` tall: down a while, then hauled up
// `rise`, up a while, and down again, for ever. Nothing breaks it or
// moves it.
function gate(L, x, base, { h = 2.4, rise = 2.6, down = 2.2, up = 1.6, speed = 2.4 } = {}) {
  const id = L.boats.length;
  const y = base + h / 2 + 0.04;
  L.boats.push({ id, x, w: 0.4, sway: 0, period: 1, phase: 0, path: [[x, y, down], [x, y + rise, up]], speed, gate: true });
  L.pieces.push({ ...piece('iron', x, y, 0.4, h), boat: id, hull: true, gate: true });
}
// A boulder: a great round stone, heavier than it looks, that rolls and
// never breaks.
function boulder(L, x, base, d = 1.2) {
  L.pieces.push({ ...piece('stone', x, base + d / 2, d, d, 'ball'), boulder: true, density: 4.5 });
  return base + d;
}
// A crag with a flat top (from x0 to x1, `high` up) and a slope down from
// it to `low` at x2 -- the land, like any rock.
function crag(L, x0, x1, x2, high, low) {
  L.rocks.push({ x: (x0 + x1) / 2, top: high, w: x1 - x0, foot: (x2 - x0) / 2 + 0.6, pts: [[x0 - 0.7, SEABED], [x2 + 0.3, SEABED], [x2, low], [x1, high], [x0, high], [x0 - 0.25, high - 1.2]] });
}
// A boat: a hull riding the water at x, its deck `w` long, sailing `sway`
// either way and back every `period` s (and bobbing). It's built on (its
// deck's at `top`) inside `fn(top)`: everything put on it goes with it.
// The hull is tough, but a boat can be holed -- and then all aboard go in.
function boat(L, x, { w = 3, sway = 2, period = 9, phase = 0 } = {}, fn = () => {}) {
  const id = L.boats.length;
  const h = 0.9;
  const top = WATER + 0.45;
  L.boats.push({ id, x, w, sway, period, phase });
  L.pieces.push({ ...piece('wood', x, top - h / 2, w, h, 'hull'), boat: id, hull: true });
  const p0 = L.pieces.length;
  const m0 = L.fishermen.length;
  fn(top);
  L.pieces.slice(p0).forEach((p) => (p.boat = id));
  L.fishermen.slice(m0).forEach((g) => (g.boat = id));
  return top;
}
// A ladder from `base` up to `top` (the floor it reaches) -- fishermen go
// up and down it; knock it away and whoever's on it falls.
function ladder(L, x, base, top) {
  L.pieces.push({ ...piece('wood', x, (base + top) / 2, 0.4, top - base, 'ladder'), ladder: true });
}
// Nets hung out to dry between two posts, `drop` deep from just under
// their tops (to the deck, unless told): a fish flying into them is caught.
// While the posts stand.
// With `hoist` ({ period, phase }, seconds) they're hauled up and let down
// again on pulleys, over and over: down on the deck, they catch nothing.
function nets(L, x0, x1, base, { h = 2.8, drop = h, mat = 'wood', hoist = null } = {}) {
  const a = L.pieces.length;
  post(L, mat, x0, base, h);
  post(L, mat, x1, base, h);
  L.nets.push({ a, b: a + 1, drop, hoist });
}
// A harbour crane on its own pier at x (from the seabed: it doesn't move or
// break), `h` up from `base`, its jib reaching `arm` out (`dir`: 1 towards
// the sea) with a great block hanging off the end on a rope, several times
// a fish's weight (`HUNG`) -- a fish sets it swinging, and it goes on
// swinging, through whatever's in its way; another fish with the swing
// swings it higher, one against it checks it. With `row` there are that
// many blocks, side by side along the jib from its end back towards the
// tower, all but touching (and springy: `CLACK`): swing the end one and
// it knocks the next, and that the next -- a Newton's cradle.
function crane(L, x, base, { h = 4.6, arm = 2.6, dir = 1, rope = 1.5, load = 1.1, mat = 'stone', row = 1 } = {}) {
  for (let k = 0; k < row; k++) {
    const c = L.cranes.length;
    const out = arm - k * (load + 0.1);
    L.cranes.push({ x, base, h, arm: out, dir, rope });
    L.pieces.push({ ...piece(mat, x + dir * out, base + h - rope - load / 2, load, load), hang: c, density: row > 1 ? CRADLE : HUNG, ...(row > 1 ? { bounce: CLACK } : {}) });
  }
  return base + h;
}
// A boat up in a sling off a crane's jib (the crane at x, as `crane`),
// hanging `arm` out, `w` long, a fisherman standing in it (if `size`):
// set it swinging -- with a fish, or with whatever's hanging next to it --
// and out he tips.
// A rock: a crag standing up out of the sea, as much the land as the beach
// -- nothing breaks it or moves it. Too tall to get a flat shot past: lob
// over it. (x its middle, top its height, w its width up top; its sides
// slope out to the seabed.)
// (tower: a lighthouse on it -- a great striped tower on a rocky foot, its
// lamp turning; as hard and as fixed as the rock.)
function rock(L, x, top, { w = 1.6, tower = false } = {}) {
  L.rocks.push(tower ? { x, top, w: 1.5, foot: 2.1, tower } : { x, top, w, foot: w / 2 + 1.4 + top * 0.12 });
}
// The outline of a rock, round from the seabed (it's convex). A
// lighthouse's: its tower, tapering, and the cap.
export function rockShape(r) {
  if (r.pts) return r.pts;
  if (r.tower) {
    return [[r.x - r.foot, SEABED], [r.x + r.foot, SEABED], [r.x + r.w / 2, r.top - 0.9], [r.x + 0.25, r.top], [r.x - 0.25, r.top], [r.x - r.w / 2, r.top - 0.9]];
  }
  return [
    [r.x - r.foot, SEABED], [r.x + r.foot, SEABED], [r.x + r.w / 2 + 0.35, r.top - 1.1],
    [r.x + r.w / 4, r.top], [r.x - r.w / 3, r.top - 0.15], [r.x - r.w / 2 - 0.3, r.top - 0.9],
  ];
}
// A lift: a crane on its own pier (an operator in the cab, unbreakable)
// with a jib both ways and a basket on it, that carries fishermen -- picks
// them up off one dock, lifts them, runs along the jib and sets them down
// up on a tower, waits, and takes them back (to and fro, for ever). The
// basket is fixed to its trolley (it doesn't swing) and never breaks; a
// fisherman knocked out of it falls.
// stops: [[x, y, wait], ...] where the basket's floor stops (it runs
// between them in straight lines, high over the docks on the way).
function lift(L, x, base, { h = 7, arm = 5, stops, riders = ['deckhand', 'deckhand'], speed = 1.7 } = {}) {
  const c = L.cranes.length;
  L.cranes.push({ x, base, h, arm, dir: 1, rope: 0, both: true, operator: true });
  const id = L.boats.length;
  const [x0, y0] = stops[0];
  const gap = riders.includes('captain') ? 0.8 : 0.6;
  const w = Math.max(1.7, riders.length * gap + 0.5);
  const bh = 0.55;
  L.boats.push({ id, x: x0, w, sway: 0, period: 1, phase: 0, path: stops, speed, lift: c });
  L.pieces.push({ ...piece('wood', x0, y0 + bh / 2, w, bh, 'basket'), boat: id, hull: true, basket: true });
  riders.forEach((size, k) => fisherman(L, x0 + (k - (riders.length - 1) / 2) * gap, y0 + 0.1, size, { act: k ? 'tea' : 'spyglass', face: -1 }));
  L.fishermen.slice(-riders.length).forEach((g) => (g.boat = id));
  return base + h;
}
function sling(L, x, base, { h = 4.6, arm = 2.6, dir = 1, rope = 1.5, w = 2.4, size = 'deckhand', act = 'tea', face = -1 } = {}) {
  const c = L.cranes.length;
  const top = base + h - rope;
  L.cranes.push({ x, base, h, arm, dir, rope });
  L.pieces.push({ ...piece('wood', x + dir * arm, top - 0.45, w, 0.9, 'hull'), hang: c, density: SLUNG, bounce: CLACK, slung: true });
  if (size) fisherman(L, x + dir * arm, top, size, { act, face });
  return top;
}

// Every level, low and simple to tall and many-sided: its fish (in the
// order they come), and its docks. How many fish, and how much shelter the
// fishermen have, is tuned with tools/mad-fish-eval.mjs so that the levels
// get harder steadily, with a breather wherever there's something new (see
// FISH_README.md): early on, fish to spare; by the end, none.
export const LEVELS = [
  // 1. A little jetty, a fisherman at the end.
  { name: 'The Jetty', fish: ['bop', 'bop', 'bop'], build(L) {
    const d = dock(L, 12, 17, 0.8);
    fisherman(L, 15.5, d, 'deckhand', { act: 'fish', face: 1 });
    crate(L, 13.2, d);
  } },
  // 2. Dominoes: tall boards stood in a row along the pier, the fisherman
  // at the far end of them -- tip the first.
  { name: 'Dominoes', fish: ['bop', 'bop', 'bop'], tip: 'A row of <b>dominoes</b>! Knock the first one over and watch them go...', build(L) {
    const d = dock(L, 12, 19.6, 0.8);
    for (let k = 0; k < 4; k++) post(L, 'stone', 13 + k * 1.2, d, 2.2);
    // (The last one a pillar, with the lookout up on top of it.)
    L.pieces.push(piece('stone', 18, d + 1.1, 0.7, 2.2));
    fisherman(L, 18, d + 2.2, 'deckhand', { act: 'spyglass', face: -1 });
  } },
  // 3. The bait shack.
  { name: 'Bait Shack', fish: ['bop', 'bop', 'bop', 'bop'], build(L) {
    const d = dock(L, 12, 19.2, 1);
    shack(L, 15.6, d, { act: 'read' });
    crate(L, 18.4, d);
  } },
  // 4. A low dock and a high one -- and the School.
  { name: 'High and Low', fish: ['school', 'school', 'bop', 'bop'], build(L) {
    const a = dock(L, 11, 15.8, 0.8);
    fisherman(L, 13.4, a, 'deckhand', { act: 'walk', range: [11.7, 15.1] });
    const b = dock(L, 16.6, 21.4, 2.2);
    shack(L, 19, b, { mat: 'glass', act: 'nap' });
  } },
  // 5. The boulder: a great round stone at the top of the harbour steps
  // (three docks, each lower than the last, away from the beach) -- set it
  // rolling and it bowls down them, through everyone.
  { name: 'The Boulder', fish: ['bop', 'school', 'bop', 'bop'], tip: 'A <b>boulder</b> at the top of the steps! Give it a shove and it rolls...', build(L) {
    const a = dock(L, 11, 14.6, 3.4);
    boulder(L, 12.6, a, 1.3);
    const b = dock(L, 14.9, 18.5, 2.1);
    fisherman(L, 16, b, 'deckhand', { act: 'read' });
    fisherman(L, 17.4, b, 'deckhand', { act: 'tea' });
    const c = dock(L, 18.8, 23.6, 0.8);
    fisherman(L, 20.2, c, 'deckhand', { act: 'nap' });
    crate(L, 21.4, c, 0.7, 'glass');
    fisherman(L, 22.8, c, 'deckhand', { act: 'fish', face: 1 });
  } },
  // 6. The long wharf: a shack, crates, a barrel -- and Zip.
  { name: 'The Long Wharf', fish: ['zip', 'zip', 'bop', 'zip', 'bop', 'bop'], build(L) {
    const d = dock(L, 11.5, 23.5, 1.2);
    shack(L, 14, d, { act: 'tea' });
    crate(L, 16.2, d);
    crate(L, 16.2, d + 0.7, 0.7, 'glass');
    fisherman(L, 18.2, d, 'deckhand', { act: 'walk', range: [17.1, 19.6] });
    barrel(L, 20.6, d);
    fisherman(L, 22.4, d, 'deckhand', { act: 'fish', face: 1 });
  } },
  // 7. Up on tall pilings, and the captain.
  { name: 'The Captain', fish: ['bop', 'zip', 'bop', 'school', 'bop'], build(L) {
    const d = dock(L, 13, 20.2, 3);
    const a = shack(L, 16.6, d, { w: 3, h: 1.9, mat: 'wood', top: 'wood', size: 'captain', act: 'spyglass' });
    roof(L, 'wood', 16.6, a, 3.3);
    crate(L, 14, d);
    crate(L, 19.3, d);
    crate(L, 19.3, d + 0.7);
  } },
  // 8. A stone roof -- and Dive.
  { name: 'Stone Roofs', fish: ['dive', 'bop', 'dive', 'bop', 'bop'], build(L) {
    const d = dock(L, 12, 23, 1.2);
    shack(L, 14, d, { h: 1.4, act: 'read' });
    shack(L, 17.5, d, { h: 1.4, roofed: true, roofMat: 'stone', act: 'walk' });
    crate(L, 20.4, d);
    fisherman(L, 22, d, 'deckhand', { act: 'fish', face: 1 });
  } },
  // 9. The boathouse: wide, crates stacked high -- and Puff.
  { name: 'The Boathouse', fish: ['puff', 'puff', 'bop', 'puff', 'bop', 'bop'], build(L) {
    const d = dock(L, 12, 24, 1.2);
    for (let k = 0; k < 4; k++) crate(L, 13.4, d + k * 0.7, 0.7, k % 2 ? 'glass' : 'wood');
    const a = shack(L, 17.2, d, { w: 3.2, h: 1.8, size: 'deckhand', act: 'sweep' });
    shack(L, 17.2, a, { w: 3.2, h: 1.4, mat: 'glass', roofed: true, act: 'nap' });
    shack(L, 21.6, d, { mat: 'stone', top: 'wood', roofed: true, act: 'walk' });
  } },
  // 10. The lighthouse.
  { name: 'The Lighthouse', fish: ['bop', 'bop', 'school', 'zip', 'bop', 'bop', 'bop'], tip: 'The <b>lighthouse</b> is in the way -- nothing gets through that! Aim <b>high</b> and lob it over.', build(L) {
    // (The lighthouse out on its rock; the keepers' cottage on the dock.)
    rock(L, 9.6, 7.2, { tower: true });
    const d = dock(L, 14, 21.2, 1.2);
    shack(L, 18.6, d, { w: 2.6, h: 1.3, act: 'read' });
    crate(L, 14.8, d);
    fisherman(L, 15.9, d, 'deckhand', { act: 'tea' });
  } },
  // 11. See-saws: a long plank over a post out in the water, one end down
  // on the dock with a fisherman standing on it (the captain behind a stone
  // wall), the
  // other up in the air -- come down on the high end and he's flung in.
  { name: 'See-Saw', fish: ['dive', 'bop', 'dive', 'bop'], tip: 'A <b>see-saw</b>! Come down hard on the high end and whoever is on the low end goes flying.', build(L) {
    const a = dock(L, 10.6, 13, 1);
    seesaw(L, 12.2, a, 15, { size: 'deckhand' });
    const b = dock(L, 19.4, 21.8, 1);
    seesaw(L, 21, b, 23.8, { size: 'captain' });
    L.pieces.push(piece('stone', 19.7, b + 1.1, 0.5, 2.2));
  } },
  // 12. The warehouse: three storeys, wide -- and built the wrong way up:
  // stone above, on wooden props below, behind a wall of stone crates.
  { name: 'The Warehouse', fish: ['zip', 'school', 'dive', 'puff'], tip: 'Stone is hard to smash -- but look what it\'s <b>standing on</b>. Knock out the wooden props!', build(L) {
    const d = dock(L, 11.5, 25.9, 1.2);
    for (let k = 0; k < 3; k++) crate(L, 13.2, d + k * 0.7, 0.7, 'stone');
    let y = d;
    for (const [mat, size, act] of [['wood', 'captain', 'walk'], ['stone', 'deckhand', 'sweep'], ['glass', 'deckhand', 'read']]) {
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
  // 13. Festival night: stone huts a fish can only crack -- and crates
  // of fireworks for the harbour festival stacked beside and under them.
  { name: 'Fireworks', fish: ['bop', 'school', 'bop'], tip: 'Crates of <b>fireworks</b>! Give one a good knock and... BANG!', build(L) {
    const d = dock(L, 12, 24, 1.4);
    // (A stone hut with a crate against its wall; and the captain's, up on
    // stone legs, a crate under the floor.)
    fireworks(L, 13.75, d);
    shack(L, 15.6, d, { w: 2.4, h: 1.6, mat: 'stone', top: 'stone', roofed: true, roofMat: 'stone', act: 'tea' });
    post(L, 'stone', 19.3, d, 1.5);
    post(L, 'stone', 22.3, d, 1.5);
    fireworks(L, 20.8, d);
    const y = plank(L, 'stone', 20.8, d + 1.5, 3.6);
    shack(L, 20.8, y, { w: 2.6, h: 1.7, mat: 'stone', top: 'stone', size: 'captain', roofed: true, roofMat: 'stone', act: 'spyglass' });
  } },
  // 14. The fish market: stalls, crates, a clock tower -- behind a sea
  // wall of stone blocks.
  { name: 'The Fish Market', fish: ['puff', 'school', 'zip', 'dive', 'bop', 'bop', 'bop'], tip: 'A <b>sea wall</b>! Knock it down to get at them -- or lob a fish over the top.', build(L) {
    const d = dock(L, 11, 25, 1.2);
    L.pieces.push(piece('stone', 11.8, d + 0.55, 1.1, 1.1), piece('wood', 11.8, d + 1.5, 0.8, 0.8));
    shack(L, 14, d, { h: 1.3, mat: 'glass', act: 'nap' });
    crate(L, 16.1, d);
    crate(L, 16.1, d + 0.7, 0.7, 'glass');
    let y = d;
    ['stone', 'stone', 'wood', 'wood'].forEach((mat, k) => (y = shack(L, 18.4, y, { w: 2, h: 1.5, mat, top: 'wood', size: mat === 'wood' ? 'deckhand' : null, act: k === 2 ? 'read' : 'tea' })));
    roof(L, 'wood', 18.4, y, 2.4);
    shack(L, 21.8, d, { w: 2.8, h: 1.8, act: 'walk' });
    crate(L, 24.1, d);
    crate(L, 24.1, d + 0.7);
  } },
  // 15. A chain reaction: dominoes along the top of a crag, a boulder at
  // the brink beyond them, a slope down to the dock -- and on the dock,
  // fireworks against the captain's stone hut.
  { name: 'Chain Reaction', fish: ['bop', 'bop', 'school'], tip: 'One thing leads to another... Start with the <b>first domino</b>.', build(L) {
    crag(L, 10, 15.4, 20.6, 4.6, 1.5);
    for (let k = 0; k < 3; k++) { post(L, 'stone', 11.1 + k * 1.2, 4.6, 2.2); L.pieces.at(-1).tough = 3; }
    boulder(L, 15.2, 4.6, 1.1);
    const b = dock(L, 20.9, 29.3, 1);
    fireworks(L, 23, b);
    shack(L, 24.9, b, { w: 2.6, h: 1.8, mat: 'stone', top: 'stone', size: 'captain', roofed: true, roofMat: 'stone', act: 'read' });
    fisherman(L, 28.4, b, 'deckhand', { act: 'fish', face: 1 });
  } },
  // 16. A fisherman casting his line, again and again, out towards the
  // beach: a line going out catches a fish -- time it.
  { name: 'Gone Fishing', fish: ['bop', 'bop', 'bop'], tip: 'Watch his rod! When he <b>casts</b>, his line catches any fish it meets. Shoot between casts -- or high over it.', build(L) {
    const d = dock(L, 12, 19.2, 1);
    fisherman(L, 13, d, 'deckhand', { act: 'cast', reach: 4 });
    shack(L, 16.6, d, { roofed: true, top: 'stone', act: 'tea' });
    crate(L, 18.5, d);
  } },
  // 17. A ladder up the side of the lookout: a fisherman going up and
  // down it -- and up it, quick, when a fish comes.
  { name: 'Up the Ladder', fish: ['school', 'school', 'bop'], tip: 'He climbs the <b>ladder</b> to get away! Knock the ladder down and he falls.', build(L) {
    const d = dock(L, 11.5, 20, 0.9);
    const a = shack(L, 16.8, d, { act: 'nap' });
    ladder(L, 15.15, d, a);
    fisherman(L, 13, d, 'deckhand', { act: 'walk', route: [[12.3, d], [15.15, d], [15.15, a], [17.6, a]] });
    fisherman(L, 19.2, d, 'deckhand', { act: 'tea' });
  } },
  // 18. A rowing boat, to and fro in front of the dock.
  { name: 'The Rowing Boat', fish: ['bop', 'bop', 'bop'], tip: 'A <b>boat</b>, sailing to and fro! Hit it hard enough and it sinks.', build(L) {
    boat(L, 11.4, { w: 2.8, sway: 1.8, period: 8 }, (top) => {
      fisherman(L, 11.8, top, 'deckhand', { act: 'spyglass' });
      crate(L, 10.6, top, 0.6);
    });
    const d = dock(L, 16, 21.2, 1);
    shack(L, 18.6, d, { roofed: true, act: 'read' });
  } },
  // 19. Nets hung out to dry in front of the shack: they catch a fish.
  { name: 'Drying Nets', fish: ['bop', 'zip', 'bop', 'zip', 'bop'], tip: '<b>Nets</b> catch fish! Lob one over them -- or send a fast fish (tap!) to rip right through.', build(L) {
    const d = dock(L, 11.5, 21, 1);
    nets(L, 13, 15.6, d, { h: 2.8 });
    shack(L, 17.6, d, { roofed: true, act: 'tea' });
    crate(L, 19.9, d);
    crate(L, 19.9, d + 0.7);
    fisherman(L, 19.9, d + 1.4, 'deckhand', { act: 'spyglass' });
  } },
  // 20. The crane, at the far end, its jib reaching back over the shop and
  // a stone hanging off it in front: swing it into the shop. (In front of
  // the dock its tower would be a wall: no flat shot would get past.)
  { name: 'The Crane', fish: ['bop', 'bop', 'puff'], tip: 'Hit the block on the <b>crane</b> -- it swings, and goes on swinging!', build(L) {
    const d = dock(L, 12, 19.4, 1);
    crane(L, 20.3, d, { h: 5.6, arm: 5.7, dir: -1, rope: 2.4 });
    fisherman(L, 13.2, d, 'deckhand', { act: 'sweep' });
    const a = shack(L, 16.8, d, { act: 'read' });
    shack(L, 16.8, a, { mat: 'glass', roofed: true, act: 'nap' });
    crate(L, 18.8, d);
  } },
  // 21. The gate: the fishermen under the long jib of a crane (nothing
  // comes down through that), its tower behind them -- and in front, an
  // iron gate going up and down.
  { name: 'The Gate', fish: ['zip', 'bop', 'zip', 'bop'], tip: 'An iron <b>gate</b>, up and down, up and down. Nothing gets through it -- wait till it\'s <b>up</b>!', build(L) {
    const d = dock(L, 12, 21.6, 1);
    gate(L, 13.9, d, { h: 2.7, rise: 2.8 });
    L.cranes.push({ x: 22.4, base: d, h: 3, arm: 8.6, dir: -1, rope: 0 });
    fisherman(L, 15.8, d, 'deckhand', { act: 'tea' });
    crate(L, 17, d);
    fisherman(L, 18.2, d, 'captain', { act: 'read' });
    fisherman(L, 20, d, 'deckhand', { act: 'nap' });
  } },
  // 22. The trawler: a wheelhouse, and a fisherman casting off the back.
  // On the dock a crane with three blocks in a row: a cradle.
  { name: 'The Trawler', fish: ['bop', 'dive', 'school', 'zip'], tip: 'Blocks in a <b>row</b>! Hit the first and the last one flies out -- crash!', build(L) {
    boat(L, 12.4, { w: 5, sway: 1.5, period: 11 }, (top) => {
      fisherman(L, 10.6, top, 'deckhand', { act: 'cast', reach: 3, period: 3.6 });
      shack(L, 13.4, top, { w: 2.2, h: 1.5, roofed: true, act: 'spyglass' });
    });
    const d = dock(L, 18.6, 23.4, 1.2);
    post(L, 'glass', 21 - 1.2 + T / 2, d, 1.6);
    post(L, 'stone', 21 + 1.2 - T / 2, d, 1.6);
    fisherman(L, 21, d, 'deckhand', { act: 'tea' });
    roof(L, 'wood', 21, plank(L, 'stone', 21, d + 1.6, 2.6), 2.7);
    // (Three blocks in a row off the crane, touching: knock the first and
    // the last flies out -- through the glass.)
    crane(L, 24.1, d, { h: 4.4, dir: -1, rope: 3.15, arm: 7.1, load: 0.9, row: 3 });
  } },
  // 23. The winter harbour: blocks of ice -- slippery, and they float.
  { name: 'Winter Harbour', fish: ['zip', 'puff', 'bop'], tip: '<b>Ice!</b> It slides -- and it floats.', build(L) {
    const d = dock(L, 11.5, 21.6, 1);
    for (let k = 0; k < 3; k++) crate(L, 13, d + k * 0.8, 0.8, 'ice');
    shack(L, 16.2, d, { mat: 'ice', top: 'ice', roofed: true, act: 'tea' });
    shack(L, 19.6, d, { w: 2.2, mat: 'ice', top: 'wood', act: 'walk' });
    crate(L, 19.6, d + 1.9, 0.8, 'ice');
  } },
  // 24. A rockslide: a crag in front of the docks, boulders along its
  // top, and a long slope down from it to the dock.
  { name: 'Rockslide', fish: ['bop', 'zip', 'bop', 'bop'], tip: '<b>Boulders</b> up on the crag! Shove them off and they come down the slope...', build(L) {
    crag(L, 10, 13.2, 19.6, 5.4, 1.5);
    for (const x of [10.8, 12.2]) boulder(L, x, 5.4, 1.2);
    const d = dock(L, 19.9, 29.5, 1);
    fisherman(L, 21.4, d, 'deckhand', { act: 'tea' });
    crate(L, 22.6, d, 0.7, 'glass');
    fisherman(L, 23.8, d, 'deckhand', { act: 'read' });
    fisherman(L, 25.8, d, 'deckhand', { act: 'sweep' });
    crate(L, 27, d, 0.7, 'glass');
    fisherman(L, 28.6, d, 'deckhand', { act: 'fish', face: 1 });
  } },
  // 25. The net loft: nets out front, hauled up and let down, and someone
  // casting off the top.
  { name: 'The Net Loft', fish: ['puff', 'zip', 'school'], tip: 'These nets go <b>up and down</b>. Wait till they\'re down -- or rip through them!', build(L) {
    const d = dock(L, 11, 23, 1.2);
    nets(L, 12.2, 14.6, d, { h: 3.2, drop: 2.4, hoist: { period: 5, phase: 1.5 } });
    const a = shack(L, 17.8, d, { w: 3.2, h: 1.9, act: 'walk' });
    const b = shack(L, 17.8, a, { w: 3.2, h: 1.6, mat: 'glass', act: 'sweep' });
    fisherman(L, 17.2, b, 'deckhand', { act: 'cast', reach: 6.6, period: 3.8, phase: 0.8 });
    crate(L, 21.6, d);
    fisherman(L, 21.6, d + 0.7, 'deckhand', { act: 'tea' });
  } },
  // 26. The fair's in town: a big wheel on the dock, the fishermen riding
  // round in its baskets.
  { name: 'The Big Wheel', fish: ['bop', 'school', 'zip', 'bop', 'bop'], tip: 'The <b>big wheel</b>! Round and round they go -- knock them out of their baskets.', build(L) {
    const d = dock(L, 12, 24, 1);
    wheel(L, 18, d, { r: 3.3, cars: 6, period: 16, riders: ['deckhand', null, 'deckhand', 'captain', null, 'deckhand'] });
    crate(L, 13, d);
    fisherman(L, 22.8, d, 'deckhand', { act: 'tea' });
  } },
  // 27. The boatyard: the crane (behind, again), and off its jib, in a
  // row, a stone block and two boats up in slings, a fisherman in each --
  // swing the block and the boats bang together.
  { name: 'The Boatyard', fish: ['zip', 'school', 'bop'], tip: 'Boats up in <b>slings</b>! Swing the block into them and they bang together...', build(L) {
    const d = dock(L, 12, 21.4, 1);
    const up = { h: 5.6, dir: -1, rope: 1.6 };
    crane(L, 22.1, d, { ...up, arm: 9.9, load: 1.1 });
    sling(L, 22.1, d, { ...up, arm: 7.85, act: 'spyglass' });
    sling(L, 22.1, d, { ...up, arm: 5.25, act: 'nap' });
    shack(L, 19.6, d, { w: 2.4, h: 1.8, mat: 'stone', size: 'captain', roofed: true, act: 'tea' });
  } },
  // 28. The cannery: nets, a caster at the end of the dock, a factory of
  // two bays with a terrace -- and a ladder up to it.
  { name: 'The Cannery', fish: ['zip', 'school', 'puff', 'dive'], build(L) {
    const d = dock(L, 11, 25, 1.2);
    fisherman(L, 11.7, d, 'deckhand', { act: 'cast', reach: 4, period: 3.2 });
    nets(L, 12.6, 14.6, d, { h: 2.8 });
    // (An iron wall at the front: no smashing through that.)
    for (const x of [16, 19, 22]) post(L, x === 16 ? 'iron' : 'stone', x, d, 1.9);
    fisherman(L, 17.5, d, 'captain', { act: 'walk', range: [16.15 + 0.54, 18.85 - 0.54] });
    fisherman(L, 20.5, d, 'deckhand', { act: 'read' });
    const y = plank(L, 'wood', 17.42, d + 1.9, 3.14);
    plank(L, 'wood', 20.58, d + 1.9, 3.14);
    post(L, 'wood', 16, y, 1.6);
    post(L, 'wood', 19, y, 1.6);
    fisherman(L, 17.5, y, 'deckhand', { act: 'sweep' });
    roof(L, 'wood', 17.5, plank(L, 'wood', 17.5, y + 1.6, 3.3), 3.4);
    ladder(L, 22.65, d, y);
    fisherman(L, 24.2, d, 'deckhand', { act: 'walk', route: [[24.4, d], [22.65, d], [22.65, y], [19.7, y]] });
  } },
  // 29. The regatta: three boats, a pier with nets at the end.
  { name: 'Regatta', fish: ['bop', 'zip', 'school', 'puff'], build(L) {
    boat(L, 9.6, { w: 2.6, sway: 1, period: 6 }, (top) => fisherman(L, 9.8, top, 'deckhand', { act: 'spyglass' }));
    boat(L, 15.6, { w: 3, sway: 1.1, period: 8.5, phase: 2 }, (top) => shack(L, 15.6, top, { w: 1.9, h: 1.4, roofed: true, act: 'tea' }));
    boat(L, 20, { w: 3.2, sway: 1, period: 7, phase: 4 }, (top) => {
      fisherman(L, 19.3, top, 'deckhand', { act: 'cast', reach: 3.5, period: 3.3 });
      fisherman(L, 20.6, top, 'captain', { act: 'read' });
    });
    const d = dock(L, 24, 29, 1.4);
    nets(L, 24.4, 26.4, d, { h: 2.8 });
    shack(L, 27.8, d, { w: 2, roofed: true, act: 'nap' });
  } },
  // 30. The lift: a crane behind the docks, its driver in the cab, and a
  // basket that takes two up off the low dock to the top of the tower, by
  // the captain, and back down.
  { name: 'The Lift', fish: ['zip', 'school', 'bop', 'bop'], tip: 'The crane gives them a <b>lift</b>, up to the tower and back. Knock them out of the basket!', build(L) {
    const a = dock(L, 11, 16.2, 1);
    const b = dock(L, 18, 23.4, 1);
    // The tower on the far dock: a stone storey, a wooden one, a floor up top.
    const t1 = shack(L, 21.4, b, { w: 2.6, h: 2, mat: 'stone', top: 'wood', act: 'read' });
    const t2 = shack(L, 21.4, t1, { w: 2.6, h: 1.8, size: null });
    fisherman(L, 22.2, t2, 'captain', { act: 'tea' });
    crate(L, 12, a);
    // (The basket: on the low dock, up and over, and down by the captain.)
    lift(L, 17.1, Math.max(a, b), { h: t2 + 3 - Math.max(a, b), arm: 5.2, stops: [[13.6, a + 0.06, 2.5], [13.6, t2 + 1.4, 0], [20.6, t2 + 1.4, 0], [20.6, t2 + 0.06, 2.5]] });
  } },
  // 31. Lighthouse Point: the lighthouse on its rock right in front -- lob
  // everything -- and a stone hut, nets, a glass one behind.
  { name: 'Lighthouse Point', fish: ['zip', 'bop', 'dive', 'puff', 'school', 'bop'], build(L) {
    rock(L, 9.8, 8.5, { tower: true });
    const d = dock(L, 14, 24.4, 1.2);
    shack(L, 15.8, d, { mat: 'stone', top: 'stone', size: 'captain', roofed: true, act: 'read' });
    nets(L, 18.4, 20.4, d, { h: 2.8 });
    shack(L, 22.4, d, { w: 2.2, mat: 'glass', top: 'stone', roofed: true, act: 'nap' });
    crate(L, 18.4 - 0.8, d, 0.7, 'stone');
    fisherman(L, 18.4 - 0.8, d + 0.7, 'deckhand', { act: 'spyglass' });
  } },
  // 32. The stone quay: an iron post out front, stone all the way up --
  // every block takes two knocks.
  { name: 'The Stone Quay', fish: ['bop', 'dive', 'zip'], build(L) {
    const d = dock(L, 11.5, 24, 1);
    post(L, 'iron', 12.6, d, 2.2);
    const a = shack(L, 15, d, { w: 2.6, mat: 'stone', top: 'stone', act: 'walk' });
    shack(L, 15, a, { w: 2.6, mat: 'stone', top: 'stone', size: 'captain', roofed: true, act: 'tea' });
    const b = shack(L, 20.2, d, { w: 2.4, mat: 'stone', top: 'stone', act: 'read' });
    crate(L, 20.2, b, 0.8, 'stone');
    fisherman(L, 20.2, b + 0.8, 'deckhand', { act: 'spyglass' });
  } },
  // 33. Over the wall: nets out front, and the lift taking three up and
  // over the captain's hut, down onto the far end of the dock.
  { name: 'Over the Wall', fish: ['zip', 'school', 'bop', 'puff', 'bop', 'bop'], build(L) {
    const d = dock(L, 11, 25, 1);
    nets(L, 11.8, 13.8, d, { h: 2.8 });
    const a = shack(L, 19.4, d, { w: 2.6, h: 1.9, mat: 'stone', top: 'stone', size: 'captain', roofed: true, act: 'read' });
    lift(L, 19.4, d, { h: a + 3.6 - d, arm: 4.6, riders: ['deckhand', 'captain', 'deckhand'], stops: [[15.8, d + 0.06, 2], [15.8, a + 1.4, 0], [23.4, a + 1.4, 0], [23.4, d + 0.06, 2]] });
  } },
  // 34. Swing shift: the crane behind, a stone block, a boat in a sling, and
  // a stone house with someone pacing inside.
  { name: 'Swing Shift', fish: ['bop', 'zip', 'bop'], build(L) {
    const d = dock(L, 12, 21.4, 1);
    const up = { h: 5.6, dir: -1, rope: 1.6 };
    crane(L, 22.1, d, { ...up, arm: 9.6, load: 1.1 });
    sling(L, 22.1, d, { ...up, arm: 7.2, act: 'spyglass' });
    shack(L, 17.6, d, { w: 2.6, mat: 'stone', top: 'stone', roofed: true, act: 'walk' });
    crate(L, 20.4, d, 0.8, 'stone');
    fisherman(L, 20.4, d + 0.8, 'deckhand', { act: 'tea' });
  } },
  // 35. Storm harbour: a rock out front, a glass hut on a boat, an ice tower
  // on the dock.
  { name: 'Storm Harbour', fish: ['zip', 'puff', 'bop', 'dive', 'school', 'bop', 'bop'], build(L) {
    rock(L, 9, 7.2);
    boat(L, 14.4, { w: 3, sway: 1.1, period: 8 }, (top) => {
      shack(L, 14.4, top, { w: 2, h: 1.4, mat: 'glass', top: 'wood', roofed: true, act: 'tea' });
    });
    const d = dock(L, 18.2, 25.6, 1.4);
    const a = shack(L, 20.2, d, { mat: 'stone', top: 'ice', act: 'read' });
    crate(L, 20.2, a, 0.8, 'ice');
    fisherman(L, 20.2, a + 0.8, 'deckhand', { act: 'spyglass' });
    shack(L, 23.8, d, { w: 2.2, mat: 'ice', top: 'stone', roofed: true, size: 'captain', act: 'walk' });
  } },
  // 36. The grand harbour: a boat, a caster, the lookout and its ladder,
  // nets, and the lighthouse.
  { name: 'The Grand Harbour', fish: ['zip', 'school', 'bop'], build(L) {
    boat(L, 10, { w: 2.8, sway: 1.2, period: 7.5 }, (top) => {
      shack(L, 10.1, top, { w: 1.9, h: 1.4, roofed: true, act: 'spyglass' });
    });
    const d = dock(L, 13.5, 20, 1);
    fisherman(L, 14.2, d, 'deckhand', { act: 'cast', reach: 3.5, period: 3.4 });
    const a = shack(L, 17.4, d, { h: 1.8, mat: 'iron', size: 'captain', act: 'read' });
    ladder(L, 19.05, d, a);
    fisherman(L, 19.6, d, 'deckhand', { act: 'walk', route: [[19.6, d], [19.05, d], [19.05, a], [16.6, a]] });
    const e = dock(L, 20.8, 27, 2.4);
    nets(L, 21.2, 23.2, e, { h: 2.6, drop: 1.7, hoist: { period: 6, phase: 3 } });
    lighthouse(L, 25.2, e, 2);
  } },
];
export const COUNT = LEVELS.length;

// A level built: its pieces, fishermen and pilings (and its fish).
export function level(n) {
  const def = LEVELS[n - 1];
  const L = { n, name: def.name, tip: def.tip, pieces: [], fishermen: [], pilings: [], boats: [], nets: [], cranes: [], rocks: [], wheels: [], fish: def.fish.slice() };
  def.build(L);
  const xs = [
    ...L.pieces.map((p) => p.x + p.w / 2), ...L.pilings.map((p) => p.x), ...L.fishermen.map((g) => g.x + 1),
    ...L.fishermen.filter((g) => g.act === 'fish').map((g) => g.x + g.face * 2.2),
    ...L.boats.map((b) => b.x - b.sway * Math.sin(b.phase) + b.sway + b.w / 2), ...L.cranes.map((c) => c.x + Math.max(0, c.dir * c.arm) + 0.5),
  ];
  L.start = Math.min(...L.pilings.map((p) => p.x), ...L.boats.map((b) => b.x - b.sway * Math.sin(b.phase) - b.sway - b.w / 2), ...L.cranes.map((c) => c.x + Math.min(0, c.dir * c.arm))) - 1;
  L.end = Math.max(...xs) + 2;
  L.top = Math.max(...L.wheels.map((w) => w.y + w.r + 0.6), ...L.boats.filter((b) => b.path).flatMap((b) => b.path.map((q) => q[1] + 2.2)), ...L.rocks.map((r) => r.top + 0.3), ...L.pieces.map((p) => p.y + p.h / 2), ...L.fishermen.map((g) => g.y + FISHERMEN[g.size].h / 2 + 0.3), ...L.cranes.map((c) => c.base + c.h + 0.4));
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
