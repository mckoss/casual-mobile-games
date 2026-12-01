// Benji's Town: the town on screen, in 3D -- the helpers going about their
// jobs, people and cars pottering about, and a tray of the level's jobs
// ticking off. Tap a helper and it goes to its next job (the early levels);
// later, tap one and you're its driver -- or walking the dog -- seeing the
// town from the driver's seat. Everyone minds the traffic lights (you too),
// and people cross only at the crosswalks.
//
// The town is seen from above at an angle (isometric), turned a quarter at
// a time with the buttons at the bottom. The camera follows the action:
// close in on a helper while it's off on a job, back out to see everyone
// when it's done. Drag the ground to look about.
import { SIZE, isRoad, drivePath, jobAt, nextJob, canDo, COLLECT, DROP, TOWER, LOTS, ACTIVITIES, helperFor, activityOf, newJobs, shuffle } from './town.js';
import { tick, partAt, light, sky, sunAt, WINDOW, NIGHT } from './clock.js';
import { walkways, walkDoor, junctions, crossings, isJunction, isLit, lights, walkSignal, armOf, atEdge, circleAt, CIRCLE } from './streets.js';
import { Traffic, lanePoint, startDir, streetTiles, alongStreet, HONK } from './traffic.js';
import { ahead, driveTurn, onFrom, walkAhead, walkTurn } from './steer.js';
import * as D from './draw.js';
import { emoji, preload } from './emoji.js';
import * as I from './iso.js';

const SPEED = { garbage: 2.2, mail: 2.6, mixer: 2, bus: 2.1, money: 2.4, food: 2.2, taxi: 2.6, ambulance: 2.8, heli: 3.2, plane: 5, family: 2.4, digger: 1.6, steel: 2.2, fire: 2.8, police: 2.8, walker: 1.3, car: 1.6, person: 0.9 };
export const COLORS = { garbage: '#2a9d8f', mail: '#e63946', mixer: '#ff9f1c', bus: '#ffb703', money: '#2d6a4f', food: '#52b788', taxi: '#ffd60a', ambulance: '#e63946', heli: '#c1121f', plane: '#1d4e89', family: '#f77f00', digger: '#f4a261', steel: '#e85d04', fire: '#d62828', police: '#1d4e89', walker: '#7b2cbf' };
// The jobs, as pictures in the tray.
const ICONS = { bin: '🗑️', recycle: '♻️', dump: '🚮', letter: '✉️', parcel: '📦', walk: '🐕', home: '🏠', build: '🧱', kid: '🧒', school: '🏫', cash: '💰', bank: '🏦', crate: '🥕', store: '🏪', fare: '🙋', shop: '🛒', back: '🏡', patient: '🤒', lift: '🤕', ward: '🏥', trip: '✈️', ferry: '⛴️', eat: '🍝', dig: '🚜', girders: '🏗️', storey: '🏢', topping: '🏢', fire: '🔥', catch: '🦹', jail: '🔒' };
const PEOPLE = ['#ef476f', '#118ab2', '#ffd166', '#06d6a0'];
const SIGNS = { post: '📮', shop: '🍎', cafe: '🍦', dump: '🚮', yard: '🚧', firehouse: '🚒', police: '🚓', school: '🏫', bank: '🏦', grocery: '🛒', farm: '🌽', taxi: '🚕', hospital: '🏥', tower: '🏗️', airport: '✈️', ferry: '⛴️', restaurant: '🍝', pizza: '🍕' };
const BUILDINGS = { post: ['#e63946', '#8d1b26'], shop: ['#ffd166', '#e09f3e'], cafe: ['#f4a261', '#9c6644'] };
const BTN = 28; // the turn buttons' radius
// Out past the edge of town: the airport's runway (east), and Island City,
// out in the sea (west).
const RUNWAY = { y: 5.5, x0: 17.7, x1: 23.4 };
const ISLAND = { x: -9.5, y: 8.5, r: 4.2 };
// Island City's road: up from the ferry's landing on the east shore, and
// round the south side of the island (south of the airstrip) to a turning
// circle at the west end -- points along it, and how far along each is.
const ISLE_A0 = 0.5; // (the angle round from the island's middle, east = 0, of the landing)
const ISLE_ROAD = (() => {
  const C = ISLAND;
  const at = (r, a) => ({ x: C.x + Math.cos(a) * r, y: C.y + Math.sin(a) * r });
  const pts = [at(C.r - 0.15, ISLE_A0)];
  for (let a = ISLE_A0; a < 2.95; a += 0.08) pts.push(at(3, a));
  pts.push(at(3, 2.95));
  let s = 0;
  return pts.map((p, k) => ({ ...p, s: (s += k ? Math.hypot(p.x - pts[k - 1].x, p.y - pts[k - 1].y) : 0) }));
})();
const ISLE_LEN = ISLE_ROAD[ISLE_ROAD.length - 1].s;
// The car ferry: where it ties up, at the end of the street at the west edge
// of town (y = 6), and offshore of the island's landing -- facing along the
// way across (it's double-ended: it sails back the way it came).
const FERRY_TOWN = { x: -1.35, y: 6.5 };
const FERRY_ISLE = (() => {
  const P = ISLE_ROAD[0];
  const d = Math.hypot(P.x - FERRY_TOWN.x, P.y - FERRY_TOWN.y);
  return { x: P.x - ((P.x - FERRY_TOWN.x) / d) * 1.05, y: P.y - ((P.y - FERRY_TOWN.y) / d) * 1.05 };
})();
const FERRY_HEAD = Math.atan2(FERRY_ISLE.y - FERRY_TOWN.y, FERRY_ISLE.x - FERRY_TOWN.x);
const FERRY_DECK = 0.115; // (how high its car deck is)
// The family's car out for fun (no job): the ferry over, the restaurant,
// the ferry back, home -- a stage at a time (h.fun: 0 to 3).
const FUN = ['ferry', 'restaurant', 'isleFerry', null];
const FUN_ICONS = ['⛴️', '🍝', '⛴️', '🏠'];
// As far as anything goes, out over the sea.
const WORLD = { x0: -20, x1: SIZE + 14, y0: -12, y1: SIZE + 12 };
// How far the camera can go: the town, the airport and the island.
const VIEW = { x0: -13, x1: SIZE + 7, y0: -2, y1: SIZE + 2 };
const BOX = 40; // the tray's pictures (and the gap between them: 5)
// The taxi driver asking the fare where to (seconds into it): turning round,
// asking, the answer, and all of it.
const ASK = { turn: 0.5, where: 1.3, answer: 3.3, total: 6 };
const LOOK = 1.75;
// The park's trees (x, y in it, and size) and its pond.
const PARK_TREES = [[0.45, 0.5, 1.1], [1.5, 0.45, 0.95], [0.5, 1.5, 0.9]];
const PARK_POND = { x: 1.25, y: 1.2, r: 0.42 };
const FETCH_AIM = 0.45; // walking the dog yourself: time to turn to the throw // how far round you can look (radians, either way)
const HOSE = 3.2; // seconds of the fire engine's hose to put a fire out
const FREE_DAY = 360; // seconds the clock takes to go round: morning to night and morning again
const SURPRISE = [100, 180]; // seconds between surprises (a fire, a robber): somewhere between
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Play {
  constructor(canvas, town, hooks = {}) {
    preload([...Object.values(ICONS), ...Object.values(SIGNS), '🌅', '🌤️', '☀️', '🌇', '🌙', '🚗', '🚶', '💦', '📣']);
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.town = town;
    this.towerNow = town.tower || 0; // how far along the big building site is
    this.hooks = hooks;
    this.done = new Set();
    this.t = 0;
    // The time of day: from dawn -- and round, by itself, morning to night
    // and morning again.
    this.clock = 0.03;
    this.night = false; // (as it was before free play: always day for the jobs)
    this.runs = 0; // activities started so far
    town.jobs = [];
    this.fx = [];
    this.confetti = [];
    this.won = false;
    this.stage = {}; // building lots: stages built so far
    // The sidewalks: each place's spot outside its door, and the places by
    // each spot (for the dog walker).
    this.walk = walkways();
    this.spot = new Map(town.places.map((p) => [p.id, walkDoor(this.walk, p)]));
    this.atSpot = new Map();
    for (const p of town.places) this.atSpot.set(this.spot.get(p.id), [...(this.atSpot.get(this.spot.get(p.id)) || []), p]);
    this.junctions = junctions();
    this.crossings = crossings();
    const onFoot = (node) => ({ node, ...this.walk.nodes[node] });
    const parked = (tile, dir = startDir(tile)) => ({ tile, dir, ...lanePoint(tile, dir) });
    // The car ferry, tied up at the town's end of the way across.
    this.ferry = { x: FERRY_TOWN.x, y: FERRY_TOWN.y, head: FERRY_HEAD, side: 'town', phase: 'idle', t: 0, car: null };
    this.newHelper = (h) => {
      const m = {
        ...h, ...(h.kind === 'walker' ? onFoot(this.spot.get(h.home)) : parked(h.at)), tile: h.at,
        path: [], face: 1, pause: 0, hop: 0, loaded: h.kind !== 'mixer', load: 0, patience: 1.2, len: h.kind === 'police' || h.kind === 'taxi' ? 0.29 : 0.38,
      };
      m.head = m.dir ? Math.atan2(m.dir.y, m.dir.x) : 0;
      // (The helicopter: on the hospital roof, on its helipad.)
      if (m.kind === 'heli') Object.assign(m, this.pad(), { z: I.ROOF + 0.04 });
      // (The airplane: at the far end of the runway, facing along it.)
      if (m.kind === 'plane') Object.assign(m, { x: RUNWAY.x1 - 0.8, y: RUNWAY.y, z: 0, head: Math.PI });
      return m;
    };
    this.helpers = town.helpers.map(this.newHelper);
    // Life in the town: cars and people out and about.
    const r = (() => {
      let s = (town.seed || 1) * 31 + 7;
      return () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
    })();
    this.rand = r;
    // (The first surprise -- a fire, or a robber -- in a while.)
    this.surpriseAt = SURPRISE[0] * 0.75;
    this.streets = streetTiles(SIZE);
    const anyStreet = () => this.streets[Math.floor(r() * this.streets.length)];
    const anyWhere = () => Math.floor(r() * this.walk.nodes.length);
    // (The cars start parked clear of each other, and of the helpers.)
    const taken = new Set();
    const clear = (t) => {
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) taken.add(`${t.x + dx},${t.y + dy}`);
      return t;
    };
    for (const h of this.helpers) if (h.kind !== 'walker') clear(h.tile);
    const freeStreet = () => {
      let t = anyStreet();
      for (let k = 0; k < 50 && taken.has(`${t.x},${t.y}`); k++) t = anyStreet();
      return clear(t);
    };
    this.ambient = [
      { kind: 'car', color: '#ef476f' }, { kind: 'car', color: '#118ab2' }, { kind: 'car', color: '#8338ec' }, { kind: 'car', color: '#06d6a0' },
      { kind: 'person', color: PEOPLE[0] }, { kind: 'person', color: PEOPLE[1] }, { kind: 'person', color: PEOPLE[2] }, { kind: 'person', color: PEOPLE[3] }, { kind: 'person', color: PEOPLE[1] },
    ].map((a, k) => ({
      ...a, id: `a${k}`, ...(a.kind === 'car' ? { ...parked(freeStreet()), len: 0.29 } : onFoot(anyWhere())), path: [], face: 1, pause: r() * 2, hop: 0,
    }));
    this.anyStreet = anyStreet;
    this.anyWhere = anyWhere;
    this.stars = Array.from({ length: 70 }, () => [r(), r() * 0.6, 0.5 + r()]);
    this.traffic = new Traffic(this.walk, (o) => this.budge(o));
    const movers = [...this.helpers, ...this.ambient];
    this.traffic.cars = movers.filter((m) => m.kind !== 'walker' && m.kind !== 'person' && m.kind !== 'heli' && m.kind !== 'plane');
    this.traffic.people = movers.filter((m) => m.kind === 'walker' || m.kind === 'person');
    // Which way each is facing (turning smoothly as it goes).
    for (const m of movers) {
      m.head = m.dir ? Math.atan2(m.dir.y, m.dir.x) : r() * Math.PI * 2;
      m.px = m.x;
      m.py = m.y;
    }
    this.said = -99;
    // The camera: the whole town to begin with, then in to the helpers.
    this.view = new I.View();
    this.eye = new I.Eye(); // (in the driver's seat)
    this.fp = null; // whose seat you're in: { h, gas, v, intent, hint, ... }
    this.rot = 0; // quarter turns
    this.spin = null;
    this.cam = { x: SIZE / 2, y: SIZE / 2, k: 0 };
    this.intro = 1.2;
    this.calm = 9; // seconds since a helper was busy
    this.manual = 0; // seconds left of looking where you dragged it
    this.zoom = 1; // in (more) or out (less) from where the camera would be
    this.touches = new Map(); // fingers down on the town, by pointer id
    this.focus = null;
    this.onDown = (e) => this.pointer(e, 'down');
    this.onMove = (e) => this.pointer(e, 'move');
    this.onUp = (e) => this.pointer(e, 'up');
    // (A mouse wheel, or two fingers on a trackpad: zoom.)
    this.onWheel = (e) => {
      if (this.fp) return;
      e.preventDefault();
      this.zoomBy(Math.exp(-e.deltaY * 0.0015));
    };
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointermove', this.onMove);
    canvas.addEventListener('pointerup', this.onUp);
    canvas.addEventListener('pointercancel', this.onUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.resize();
    this.last = performance.now();
    const loop = (now) => {
      // (A slow phone, a frame taking a while: the town goes on at its own
      // pace all the same -- the time since the last frame in steps of at
      // most a twentieth of a second, not slowed down. Up to a fifth of a
      // second: after a pause, it just carries on.)
      let dt = Math.max(0, Math.min(0.2, (now - this.last) / 1000)); // (the first frame's can be a hair before)
      this.last = now;
      const steps = Math.ceil(dt / 0.05) || 1;
      dt /= steps;
      // (Faster, for the end-to-end tests: more steps a frame.)
      for (let k = 0; k < steps * (this.speed || 1); k++) this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.hooks.engine?.(null);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointermove', this.onMove);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.canvas.removeEventListener('pointercancel', this.onUp);
    this.canvas.removeEventListener('wheel', this.onWheel);
  }

  // The town above, and below it a band with the tray of jobs between the
  // two turn buttons. How close the camera comes: the whole town (fit), the
  // usual view (out), and close in on the action (in).
  resize() {
    const rect = this.canvas.getBoundingClientRect();
    // (Twice the screen's pixels at most: three times over -- a big phone's
    // -- it's more than twice the drawing, every frame, for a picture that
    // looks no different.)
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.dpr = dpr;
    this.W = rect.width;
    this.H = rect.height;
    const n = ACTIVITIES.length;
    this.per = Math.max(1, Math.floor((this.W - 4 * BTN - 30) / (BOX + 5)));
    this.trayH = Math.max(2 * BTN + 16, Math.ceil(n / this.per) * (BOX + 5) + 14);
    this.viewH = Math.max(50, this.H - this.trayH);
    this.view.ox = this.W / 2;
    this.view.oy = this.viewH / 2;
    this.kFit = Math.max(6, Math.min((this.W - 16) / (SIZE * 1.42), (this.viewH - 16) / (SIZE * 0.71 + 1)));
    this.kOut = Math.max(this.kFit, Math.min(this.W * 1.25, this.viewH) / 7);
    this.kIn = this.kOut * 1.6;
    if (!this.cam.k) this.cam.k = this.kFit;
    const y = this.viewH + this.trayH / 2;
    this.buttons = [{ x: BTN + 10, y, dir: -1 }, { x: this.W - BTN - 10, y, dir: 1 }];
    // In the driver's seat: the view, and the buttons along the bottom.
    // Walking the dog: ◀ ▲ ▶. Driving: a steering wheel far left (for your
    // left thumb), the headlights and the horn, and the gas pedal far right
    // (your right thumb).
    this.seatH = this.H - 110;
    const py = this.H - 55;
    this.pads = [
      { act: 'left', x: this.W * 0.18, y: py, r: 34 },
      { act: 'go', x: this.W / 2, y: py, r: 42 },
      { act: 'right', x: this.W * 0.82, y: py, r: 34 },
    ];
    const wheel = { act: 'wheel', x: 72, y: py, r: 44 };
    const gas = { act: 'gas', x: this.W - 50, y: py, r: 42, w: 62, h: 88 };
    const a = wheel.x + wheel.r + 22;
    const b = gas.x - gas.w / 2 - 12;
    this.carPads = [
      wheel,
      { act: 'lamp', x: a + (b - a) * 0.22, y: py, r: 27 },
      { act: 'horn', x: a + (b - a) * 0.74, y: py, r: 31 },
      gas,
    ];
    this.eye.F = this.baseF = this.W / 2 / Math.tan((40 * Math.PI) / 180);
    this.eye.ox = this.W / 2;
    this.eye.oy = this.seatH * 0.36;
    this.camera(0);
  }

  // Where a point in the town is on the page (for the end-to-end tests).
  screenOf(x, y, z = 0) {
    const r = this.canvas.getBoundingClientRect();
    const [sx, sy] = this.view.at(x, y, z);
    return { x: r.left + sx, y: r.top + sy };
  }

  place(id) {
    return this.town.places.find((p) => p.id === id) || Play.isle()[id];
  }

  // ------------------------------------------------------------ the jobs

  // A helper's next job: the one you chose for it (in the tray), if it can
  // do that now; or the nearest bin left (trash or recycling), then the
  // dump; the next letter; the park, then home; the house, a stage at a
  // time. (The mixer, empty, goes to the yard first to load up.)
  nextOf(h) {
    const chosen = this.town.jobs[h.chosen];
    if (chosen && canDo(this.town, h, chosen, this.done)) return chosen;
    // (Bins, children, money: the nearest first, in any order.)
    const bins = this.town.jobs.filter((j) => j.helper === h.id && !this.done.has(j.i) && COLLECT[j.kind]);
    if (bins.length) {
      const dist = (j) => this.way(h, this.near(h, this.place(j.place))).length;
      return bins.reduce((a, b) => (dist(b) < dist(a) ? b : a));
    }
    return nextJob(this.town, h, this.done);
  }

  // Where a helper should go next.
  targetPlace(h) {
    if (h.treat) return this.place(h.treat.place);
    const j = this.nextOf(h);
    // (The family's car, out for fun: the next stop of its outing.)
    if (!j && h.fun != null) return this.place(FUN[h.fun] || h.home);
    if (!j) return null;
    if (h.kind === 'mixer' && !h.loaded) return this.place('yard');
    return this.place(j.place);
  }

  target(h) {
    // (The police car to the robber: the side of the shop they're on.)
    if (h.kind === 'police' && this.robber && !this.robber.caught && this.nextOf(h)?.kind === 'catch') return this.robber.door;
    const p = this.targetPlace(h);
    return p ? this.near(h, p) : null;
  }

  // The nearest street tile beside a place (any of them will do).
  near(h, p) {
    if (h.kind === 'walker' || p.doors.length < 2) return p.door;
    const dist = (d) => this.way(h, d).length;
    return p.doors.reduce((a, b) => (dist(b) < dist(a) ? b : a));
  }

  // The way a helper would drive to a street tile, from where it is and the
  // way it's facing.
  way(h, to) {
    // (The helicopter flies straight there.)
    if (h.kind === 'heli') return h.tile.x === to.x && h.tile.y === to.y ? [h.tile] : [h.tile, to];
    if (h.kind === 'plane') return [h.tile];
    return drivePath(h.tile, h.dir, to);
  }

  // The airplane's trip to Island City, step by step: aboard, along the
  // runway and up, over the town, over the sea, down onto the island's
  // airstrip; a while there; round, and back the same way, home along the
  // runway and round to face it again.
  planeRoute() {
    const [R, S] = [RUNWAY, ISLAND];
    const P = (x, y, z, v) => ({ to: { x, y, z }, v });
    const A = (st, fix = false) => ({ ...st, steer: true, fix });
    return Play.legs([
      { wait: 1.6 },
      P(R.x0 + 0.6, R.y, 0, 3.2), { event: 'up' },
      // (Up in the air, on the way: yours to steer -- steer: the way it's
      // heading -- till the last leg in, to the fix lined up with the
      // runway; from there it lands.)
      A(P(14, R.y, 1.0, 5)), A(P(3, 6.6, 2.6, 5.5)), A(P(S.x + 4.4, S.y, 1.0, 5), true), P(S.x + 2.2, S.y, 0, 3.5), P(S.x - 1.2, S.y, 0, 1.6),
      { event: 'island' }, { wait: 3 }, { turn: 0 },
      P(S.x + 2.4, S.y, 0, 3.2), { event: 'up' }, A(P(S.x + 5, S.y, 1.0, 5)), A(P(5, 9.6, 2.6, 5.5)), A(P(14.4, R.y, 1.0, 5), true), P(R.x0 + 0.6, R.y, 0, 3.5), P(R.x1 - 0.8, R.y, 0, 1.6),
      { turn: Math.PI }, { event: 'home' },
    ]);
  }

  // Each step of a trip, marked with its leg: 'out' (till it's there) or
  // 'back' (from there on) -- which fix the autopilot heads for.
  static legs(steps) {
    let leg = 'out';
    return steps.map((st) => {
      if (st.event === 'island') leg = 'back';
      return { ...st, leg };
    });
  }

  // Island City's places, along its road: the restaurant (and, next door,
  // the pizza place), and the ferry's landing. { kind, x, y (its corner, as
  // for the town's places), at (its middle), s (how far along the road its
  // stop is), stop (that point), step (its front step), doors (none: no
  // street of the town's) }.
  static isle() {
    if (Play.islePlaces) return Play.islePlaces;
    const C = ISLAND;
    const near = (a) => ISLE_ROAD.reduce((p, q) => (Math.hypot(q.x - C.x - Math.cos(a) * 3, q.y - C.y - Math.sin(a) * 3) < Math.hypot(p.x - C.x - Math.cos(a) * 3, p.y - C.y - Math.sin(a) * 3) ? q : p));
    const shop = (id, kind, a) => {
      const at = { x: C.x + Math.cos(a) * 1.8, y: C.y + Math.sin(a) * 1.8 };
      const stop = near(a);
      return { id, kind, isle: true, x: at.x - 0.5, y: at.y - 0.5, at, head: a, stop, s: stop.s, step: { x: C.x + Math.cos(a) * 2.3, y: C.y + Math.sin(a) * 2.3 }, doors: [], door: null };
    };
    const P = ISLE_ROAD[0];
    Play.islePlaces = {
      restaurant: shop('restaurant', 'restaurant', 1.42),
      pizza: shop('pizza', 'pizza', 2.15),
      isleFerry: { id: 'isleFerry', kind: 'isleFerry', isle: true, x: P.x - 0.5, y: P.y - 0.5, at: P, stop: P, s: 0, doors: [], door: null },
    };
    return Play.islePlaces;
  }

  // A point s along Island City's road: { x, y, a (the way the road runs
  // there) }.
  static islePoint(s) {
    const R = ISLE_ROAD;
    const v = clamp(s, 0, ISLE_LEN);
    let k = 1;
    while (k < R.length - 1 && R[k].s < v) k++;
    const [p, q] = [R[k - 1], R[k]];
    const u = (v - p.s) / (q.s - p.s || 1);
    return { x: p.x + (q.x - p.x) * u, y: p.y + (q.y - p.y) * u, a: Math.atan2(q.y - p.y, q.x - p.x) };
  }

  // On Island City: driving along its road to the next stop (the
  // restaurant, or back to the ferry) -- on the right-hand side, the way
  // it's going -- and stopping there.
  isleDrive(m, dt) {
    const I2 = m.isle;
    const p = this.targetPlace(m) || this.isleFree(m);
    if (!I2.go || !p?.isle) {
      this.isleSet(m);
      return;
    }
    const dir = Math.sign(p.s - I2.s);
    const step = SPEED[m.kind] * 0.8 * dt;
    if (Math.abs(p.s - I2.s) <= step) {
      I2.s = p.s;
      I2.dir = dir || I2.dir;
      this.isleSet(m);
      this.isleArrive(m, p);
      return;
    }
    I2.s += dir * step;
    I2.dir = dir;
    this.isleSet(m);
  }

  // On Island City with nothing it has to do (driven over on the ferry for
  // fun): the restaurant first, then back to the ferry.
  isleFree(m) {
    if (m.kind !== 'family' || !m.isle) return null;
    return Play.isle()[m.isle.ate ? 'isleFerry' : 'restaurant'];
  }

  // Where a car on the island's road is (and which way it faces): its lane,
  // the right-hand side the way it's going.
  isleSet(m) {
    const I2 = m.isle;
    const q = Play.islePoint(I2.s);
    const a = I2.dir < 0 ? q.a + Math.PI : q.a;
    const lane = 0.12;
    m.x = q.x + Math.cos(a + Math.PI / 2) * lane;
    m.y = q.y + Math.sin(a + Math.PI / 2) * lane;
    m.head = a;
    m.z = 0;
  }

  // At a stop on the island: the restaurant -- out, in, dinner, and back
  // out to the car -- or the ferry's landing: onto the ferry home.
  isleArrive(m, p) {
    m.isle.go = false;
    this.stopHere(m);
    const job = this.town.jobs.find((j) => j.place === p.id && canDo(this.town, m, j, this.done));
    if (!job) {
      // (Out for fun: dinner -- or the ferry home.)
      if (p.id === 'isleFerry') {
        m.fun = 2;
        this.callFerry(m, null, 'isle');
      } else if (p.id === 'restaurant') {
        m.isle.ate = true;
        if (m.fun != null) m.fun = 2;
        m.deliver = this.delivery(m, 'eat', { x: p.at.x - 0.5, y: p.at.y - 0.5 }, p.step, true);
        m.deliver.color = m.color;
        m.pause = m.deliver.total;
        this.hooks.sfx?.('pop');
      }
      return;
    }
    if (job.kind === 'ferry') {
      this.callFerry(m, job, 'isle');
      return;
    }
    this.done.add(job.i);
    m.last = job.kind;
    m.next = true;
    if (job.kind === 'eat') {
      m.deliver = this.delivery(m, 'eat', { x: p.at.x - 0.5, y: p.at.y - 0.5 }, p.step, true);
      m.deliver.color = m.color;
      m.pause = m.deliver.total;
      this.hooks.sfx?.('pop');
    }
    this.hooks.haptic?.(20);
    this.finished(m);
  }

  // A car at the ferry, to go across (side: where it is, 'town' or
  // 'isle'): it waits there, out of the traffic, for the ferry -- which
  // comes for it if it's over on the other side.
  callFerry(m, job, side) {
    m.ferry = { job: job ? job.i : null, side, phase: 'wait' };
    m.path = [];
    m.pause = 1;
    m.isle = side === 'isle' ? m.isle : null;
    this.traffic.cars = this.traffic.cars.filter((c) => c !== m);
    if (job) this.done.delete(job.i);
  }

  // The ferry, going about its day: tied up, it takes on a car that's
  // waiting there (or, one waiting over the other side, goes across for
  // it); then across, the car on its deck, and the car off -- onto the
  // island's road, or back onto the street in town.
  ferryUpdate(dt) {
    const F = this.ferry;
    const dock = (side) => (side === 'town' ? FERRY_TOWN : FERRY_ISLE);
    const waiting = (side) => this.helpers.find((m) => m.ferry?.phase === 'wait' && m.ferry.side === side);
    const ease = (u) => {
      const v = clamp(u, 0, 1);
      return v * v * (3 - 2 * v);
    };
    const turn = (a, b, u) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * u;
    F.t += dt;
    if (F.phase === 'idle') {
      const here = waiting(F.side);
      if (here) {
        // (Aboard: up the ramp and onto the deck.)
        F.car = here;
        F.phase = 'load';
        F.t = 0;
        here.ferry.phase = 'board';
        here.ferry.from = { x: here.x, y: here.y, head: here.head };
        this.hooks.say?.('All aboard the ferry!');
        this.hooks.sfx?.('ding');
      } else if (waiting(F.side === 'town' ? 'isle' : 'town')) {
        // (Over the other side for them.)
        Object.assign(F, { phase: 'sail', t: 0, from: F.side, to: F.side === 'town' ? 'isle' : 'town' });
      }
      return;
    }
    const m = F.car;
    if (F.phase === 'load') {
      const u = ease(F.t / 1.4);
      const fr = m.ferry.from;
      const head = F.side === 'town' ? FERRY_HEAD : FERRY_HEAD + Math.PI;
      m.x = fr.x + (F.x - fr.x) * u;
      m.y = fr.y + (F.y - fr.y) * u;
      m.head = turn(fr.head, head, u);
      m.z = FERRY_DECK * u;
      if (F.t >= 1.4) {
        Object.assign(F, { phase: 'sail', t: 0, from: F.side, to: F.side === 'town' ? 'isle' : 'town' });
        m.ferry.phase = 'aboard';
        this.hooks.sfx?.('whoosh');
      }
      return;
    }
    if (F.phase === 'sail') {
      const T = 4.6;
      const [a, b] = [dock(F.from), dock(F.to)];
      const u = ease(F.t / T);
      F.x = a.x + (b.x - a.x) * u;
      F.y = a.y + (b.y - a.y) * u;
      if (m) Object.assign(m, { x: F.x, y: F.y, z: FERRY_DECK });
      if (F.t >= T) {
        F.side = F.to;
        F.t = 0;
        if (!m) {
          F.phase = 'idle';
          return;
        }
        F.phase = 'unload';
        m.ferry.phase = 'off';
        m.ferry.from = { x: m.x, y: m.y, head: m.head };
        if (F.side === 'isle') this.hooks.say?.('Welcome to Island City!');
      }
      return;
    }
    if (F.phase === 'unload') {
      const u = ease(F.t / 1.4);
      const fr = m.ferry.from;
      const out = F.side === 'town' ? { x: 0.5, y: 6.5, head: 0 } : { ...ISLE_ROAD[0], head: Play.islePoint(0.01).a };
      m.x = fr.x + (out.x - fr.x) * u;
      m.y = fr.y + (out.y - fr.y) * u;
      m.head = turn(fr.head, out.head, u);
      m.z = FERRY_DECK * (1 - u);
      if (F.t < 1.4) return;
      // (Off: on the island's road, or back on the street in town.)
      const job = m.ferry.job;
      m.ferry = null;
      m.pause = 0;
      m.z = 0;
      F.car = null;
      F.phase = 'idle';
      if (F.side === 'isle') {
        m.isle = { s: 0, dir: 1, go: false };
        this.isleSet(m);
      } else {
        m.isle = null;
        const tile = { x: 0, y: 6 };
        Object.assign(m, { tile, dir: { x: 1, y: 0 }, ...lanePoint(tile, { x: 1, y: 0 }), head: 0, path: [] });
        if (!this.traffic.cars.includes(m)) this.traffic.cars.push(m);
      }
      m.last = 'ferry';
      this.stopHere(m);
      if (job == null) {
        // (Out for fun: on to the next stop of the outing.)
        if (m.fun != null) m.fun = F.side === 'isle' ? 1 : 3;
        return;
      }
      this.done.add(job);
      m.next = true;
      this.finished(m);
    }
  }

  // The airplane's trip: a step at a time.
  planeFly(m, dt) {
    const tr = m.trip;
    if (!tr) return;
    m.pause = 1;
    // (Steered -- or on autopilot back to the runway after: flying free.)
    if (tr.free || (tr.turn != null && this.steerable(m))) {
      this.flyFree(m, dt);
      return;
    }
    const next = () => {
      tr.k++;
      tr.t = 0;
    };
    const st = tr.steps[tr.k];
    if (!st) {
      // Home: the trip done. (Flying again, just for fun: nothing to tick
      // off -- but well done all the same.)
      m.trip = null;
      m.pause = 0;
      if (tr.job !== null) this.done.add(tr.job);
      this.finished(m);
      return;
    }
    if (st.wait) {
      tr.t += dt;
      if (tr.t >= st.wait) next();
      return;
    }
    if (st.event) {
      if (st.event === 'up') {
        this.hooks.sfx?.('whoosh');
        this.hooks.say?.('Up we go!');
      } else if (st.event === 'island') {
        this.pop('🏝️', { x: ISLAND.x - 0.5, y: ISLAND.y - 1 });
        this.hooks.sfx?.('ding');
        this.hooks.say?.('Welcome to Island City!');
      } else if (st.event === 'home') this.hooks.say?.('Home again!');
      next();
      return;
    }
    if (st.turn !== undefined) {
      const d = Math.atan2(Math.sin(st.turn - m.head), Math.cos(st.turn - m.head));
      m.head += Math.max(-2 * dt, Math.min(2 * dt, d));
      if (Math.abs(d) < 0.01) next();
      return;
    }
    const dx = st.to.x - m.x;
    const dy = st.to.y - m.y;
    const d = Math.hypot(dx, dy);
    const step = st.v * dt;
    if (d <= step) {
      Object.assign(m, { x: st.to.x, y: st.to.y, z: st.to.z });
      next();
      return;
    }
    const a = Math.atan2(dy, dx);
    m.head += Math.atan2(Math.sin(a - m.head), Math.cos(a - m.head)) * Math.min(1, dt * 3);
    m.x += (dx / d) * step;
    m.y += (dy / d) * step;
    m.z += (st.to.z - m.z) * (step / d);
  }

  // Up in the air on the way, where you can steer it?
  steerable(m) {
    const tr = m.trip;
    if (!tr) return false;
    if (tr.free) return true;
    const st = tr.steps[tr.k];
    // (Whenever it's up in the air -- coming in to land too.)
    return !!st?.to && (m.z || 0) > 0.4;
  }

  // Flying free: steered (tr.turn, -1 left or 1 right, held), along at a
  // steady speed and height; let go, the autopilot takes it back -- round
  // to a point out on the line the runway it's heading for runs along
  // (the island's on the way there, home on the way back), then in to the
  // fix on that line, and from there it lands as ever.
  flyFree(m, dt) {
    const tr = m.trip;
    const f = (tr.free ||= { auto: null });
    // (The fix for this leg: the island's on the way out, home's on the way
    // back.)
    const leg = tr.steps[tr.k].leg;
    const k = tr.steps.findIndex((st) => st.fix && st.leg === leg);
    const F = tr.steps[k].to;
    const T = tr.steps[k + 1].to;
    const n = Math.hypot(T.x - F.x, T.y - F.y) || 1;
    const L = { x: (T.x - F.x) / n, y: (T.y - F.y) / n };
    const V = 4.2;
    const CRUISE = 2.2;
    const OUT = 3.5;
    let turn = 0;
    let z = CRUISE;
    if (tr.turn != null) {
      turn = tr.turn;
      f.auto = null;
    } else {
      // (Behind the fix already, coming in along the line: straight to it.
      // Anywhere else: first round to a point well out along the line.)
      if (!f.auto) f.auto = (m.x - F.x) * L.x + (m.y - F.y) * L.y < -OUT * 0.7 && Math.abs((m.x - F.x) * L.y - (m.y - F.y) * L.x) < 1 ? 'fix' : 'entry';
      const aim = f.auto === 'entry' ? { x: F.x - L.x * OUT, y: F.y - L.y * OUT } : F;
      const to = aim;
      const d = Math.hypot(to.x - m.x, to.y - m.y);
      const off = Math.atan2(Math.sin(Math.atan2(to.y - m.y, to.x - m.x) - m.head), Math.cos(Math.atan2(to.y - m.y, to.x - m.x) - m.head));
      // (Close, and it's behind: straight on a little first, to come round
      // wide rather than circle it.)
      turn = Math.abs(off) > Math.PI / 2 && d < 2.2 ? 0 : clamp(off * 2, -1, 1);
      const there = Math.hypot(aim.x - m.x, aim.y - m.y);
      if (f.auto === 'entry' && there < 1) f.auto = 'fix';
      if (f.auto === 'fix') {
        z = F.z + (CRUISE - F.z) * clamp((d - 0.5) / 3.5, 0, 1);
        if (there < 0.6) {
          // (On the line, at the fix: in to land.)
          tr.k = k + 1;
          tr.t = 0;
          tr.free = null;
          return;
        }
      }
    }
    // (Not off the edge of the world: round, back toward the town.)
    if (m.x < WORLD.x0 + 2 || m.x > WORLD.x1 - 2 || m.y < WORLD.y0 + 2 || m.y > WORLD.y1 - 2) {
      const home = Math.atan2(SIZE / 2 - m.y, SIZE / 2 - m.x);
      turn = Math.sign(Math.atan2(Math.sin(home - m.head), Math.cos(home - m.head))) || 1;
    }
    m.head += turn * 1.5 * dt;
    m.head = Math.atan2(Math.sin(m.head), Math.cos(m.head));
    m.z += clamp(z - m.z, -0.9 * dt, 0.9 * dt);
    m.x += Math.cos(m.head) * V * dt;
    m.y += Math.sin(m.head) * V * dt;
  }

  // The helipad on the hospital roof: { x, y }.
  pad() {
    const p = this.town.places.find((q) => q.id === 'hospital');
    return { x: p.x + (p.w || 1) / 2, y: p.y + (p.h || 1) / 2 };
  }

  // The helicopter, flying (over everything, along no street): up off the
  // ground, straight across town high up, and down where it's going -- on
  // the street by a place, or (by the hospital) on the helipad on its
  // roof. There: its job (or, flying home, just there).
  fly(m, dt) {
    const to = m.path[0];
    m.flying = !!to;
    if (!to) return;
    const roof = this.place('hospital').doors.some((d) => d.x === to.x && d.y === to.y);
    const at = roof ? this.pad() : { x: to.x + 0.5, y: to.y + 0.5 };
    const low = roof ? I.ROOF + 0.04 : 0;
    const high = 1.9;
    const d = Math.hypot(at.x - m.x, at.y - m.y);
    m.z = m.z || 0;
    if (d > 0.02) {
      // (Off the ground first; then along, coming down as it gets there.)
      const want = d > 1.4 ? high : low + (high - low) * (d / 1.4);
      if (m.z < Math.min(want, 0.7) && d > 0.5) m.z = Math.min(high, m.z + 1.1 * dt);
      else {
        const step = Math.min(d, SPEED.heli * dt * (this.fp?.h === m ? 1 : 1));
        const a = Math.atan2(at.y - m.y, at.x - m.x);
        m.head = m.head + Math.atan2(Math.sin(a - m.head), Math.cos(a - m.head)) * Math.min(1, dt * 4);
        m.x += ((at.x - m.x) / d) * step;
        m.y += ((at.y - m.y) / d) * step;
        m.z += Math.max(-1.2 * dt, Math.min(1.2 * dt, want - m.z));
      }
      return;
    }
    // (Over it: down.)
    if (Math.abs(m.z - low) > 0.01) {
      m.z += Math.max(-1.2 * dt, Math.min(1.2 * dt, low - m.z));
      return;
    }
    m.z = low;
    m.tile = to;
    m.path.shift();
    m.flying = false;
    if (!m.budging) this.arrive(m, to);
    if (!m.path.length) m.budging = false;
  }

  // A helper with nothing to do, parked in the way of other cars: off home
  // (to the end of its street, out of everyone's way). (Not yours, nor one
  // busy with a job: they'll be going on in a moment.)
  budge(o, bedtime = false) {
    // (Not the airplane: it's never on the streets.)
    if (!this.helpers.includes(o) || o.kind === 'plane' || this.fp?.h === o || o.path.length || (o.pause > 0 && !bedtime) || o.deliver) return;
    // (Home: where it parks -- the fire engine and the police car down the
    // end of the street beside the station, the rest at the door.)
    const home = o.at || this.place(o.home).door;
    if (o.tile.x === home.x && o.tile.y === home.y) {
      // Home already, and still in the way (parked where the others need to
      // get by): once round -- on along the street (or round the turning
      // circle) and back -- so they can.
      const d = isRoad(o.tile.x + o.dir.x, o.tile.y + o.dir.y) ? o.dir : { x: -o.dir.x, y: -o.dir.y };
      const on = { x: o.tile.x + d.x, y: o.tile.y + d.y };
      if (!isRoad(on.x, on.y)) return;
      o.path = [on, ...drivePath(on, d, home).slice(1)];
      o.budging = true;
      return;
    }
    o.path = this.way(o, home).slice(1);
    o.budging = true;
  }

  // Tap mode: off it goes to its next job.
  send(h) {
    h.atPark = false;
    // (On Island City: off along its road to the next stop.)
    if (h.isle) {
      if (this.targetPlace(h) || this.isleFree(h)) h.isle.go = true;
      return;
    }
    const p = this.targetPlace(h);
    if (!p) {
      h.hop = 1;
      return;
    }
    this.hooks.sfx?.(h.kind === 'walker' ? 'pop' : 'honk');
    if (h.kind === 'walker') {
      h.path = this.walk.route(h.node, this.spot.get(p.id)).slice(1);
      if (!h.path.length) this.reached(h, h.node);
      return;
    }
    h.budging = false;
    h.path = this.way(h, this.near(h, p)).slice(1);
    if (!h.path.length) this.arrive(h, h.tile);
  }

  // The dog walker at a spot on the sidewalk: outside a place with a job?
  reached(h, node) {
    if (h.treat) {
      if (node === this.spot.get(h.treat.place)) this.visit(h);
      return;
    }
    const p = (this.atSpot.get(node) || []).find((q) => jobAt(this.town, h, q.door, this.done));
    if (p) this.arrive(h, p.door);
  }

  // At a street tile: a job to do here?
  arrive(h, tile) {
    // (At the ferry, or across on Island City: nothing on the town's
    // streets to do.)
    if (h.ferry || h.isle) return;
    if (h.kind === 'walker') h.tile = tile;
    // (Off for a treat: nothing else till then.)
    if (h.treat) {
      if (h.kind !== 'walker' && this.place(h.treat.place).doors.some((d) => d.x === tile.x && d.y === tile.y)) this.visit(h);
      return;
    }
    if (h.kind === 'mixer' && !h.loaded) {
      if (this.place('yard').doors.some((d) => d.x === tile.x && d.y === tile.y)) {
        // Concrete, for the foundation and the walls; for the roof, wood
        // and tiles (on the back, in place of the drum).
        const roof = this.forRoof(h);
        h.loaded = true;
        h.cargo = roof ? 'roof' : 'concrete';
        h.pause = roof ? 1 : 0.6;
        h.last = 'load';
        h.next = true;
        this.stopHere(h);
        this.pop(roof ? '🪵' : '🪣', tile);
        this.hooks.sfx?.(roof ? 'hammer' : 'pour', roof ? 3 : 0.5);
      }
      return;
    }
    // (The family's car with no job of its own: driven onto the ferry, it
    // takes it across -- an outing; home again, that's that.)
    if (h.kind === 'family' && !this.nextOf(h)) {
      if (this.place('ferry').doors.some((d) => d.x === tile.x && d.y === tile.y) && (h.fun == null || h.fun === 0)) {
        h.fun = 1;
        this.callFerry(h, null, 'town');
        return;
      }
      const home = this.place(h.home);
      if (h.fun === 3 && home.doors.some((d) => d.x === tile.x && d.y === tile.y)) {
        h.fun = null;
        this.stopHere(h);
        h.path = [];
        h.pause = 0.6;
        this.pop('❤️', { x: home.x, y: home.y });
        this.hooks.sfx?.('ding');
        this.hooks.say?.('Home again!');
      }
      return;
    }
    // (Going for the job you chose, any other on the way will do too.)
    const chosen = this.town.jobs[h.chosen];
    const job = chosen && canDo(this.town, h, chosen, this.done) && this.place(chosen.place).doors.some((d) => d.x === tile.x && d.y === tile.y) ? chosen : jobAt(this.town, h, tile, this.done);
    if (!job) return;
    // (At the dump -- or the school, or the bank -- with nothing on board:
    // nothing to drop off.)
    if (DROP.has(job.kind) && !h.load) return;
    const left = this.town.jobs.some((o) => o.helper === h.id && COLLECT[o.kind] && !this.done.has(o.i));
    // (Tipped out with bins still to get: back for them, and here again.)
    if (!(DROP.has(job.kind) && left)) this.done.add(job.i);
    if (h.chosen === job.i) h.chosen = null;
    // (When this is done: say what's next.)
    h.last = job.kind;
    h.next = true;
    this.stopHere(h);
    h.path = [];
    const p = this.place(job.place);
    const at = { x: p.x + (p.w || 1) / 2 - 0.5, y: p.y + (p.h || 1) / 2 - 0.5 };
    switch (job.kind) {
      case 'bin':
      case 'recycle':
        h.load++;
        h.pause = 0.7;
        this.pop('✨', at);
        this.hooks.sfx?.(job.kind === 'recycle' ? 'cans' : 'bags');
        break;
      case 'dump':
        h.load = 0;
        h.pause = 0.8;
        this.pop('🚮', at);
        this.hooks.sfx?.('crash');
        break;
      case 'kid':
        // A child out of the house and onto the bus.
        h.load++;
        h.deliver = this.board(h, 'kid', at, this.doorstep(p, h), 1, false, p.color);
        h.pause = h.deliver.total;
        this.hooks.sfx?.('pop');
        return;
      case 'school': {
        // Everyone off, and into school.
        const n = h.load;
        h.load = 0;
        h.deliver = this.board(h, 'school', at, this.doorstep(p, h), n, true);
        h.pause = h.deliver.total;
        this.hooks.sfx?.('ding');
        this.hooks.say?.('Have a great day at school!');
        return;
      }
      case 'cash':
        // Into the shop for its money, and out with it.
        h.load++;
        h.deliver = this.delivery(h, 'cash', at, this.doorstep(p, h), true);
        h.pause = h.deliver.total;
        this.hooks.sfx?.('pop');
        return;
      case 'bank':
        // The money out of the back of the truck, and into the bank.
        h.load = 0;
        h.deliver = this.delivery(h, 'bank', at, this.doorstep(p, h));
        h.pause = h.deliver.total;
        this.hooks.sfx?.('pop');
        return;
      case 'ferry':
        // At the ferry terminal: wait for the ferry, and aboard. (Ticked
        // off once it's across and off the other side.)
        this.callFerry(h, job, 'town');
        h.next = false;
        return;
      case 'trip':
        // All aboard! (The trip done -- ticked off -- only once it's home.)
        this.done.delete(job.i);
        if (h.trip) return;
        h.trip = { job: job.i, steps: this.planeRoute(), k: 0, t: 0 };
        h.pause = 1;
        this.pop('🧳', at);
        this.hooks.sfx?.('ding');
        this.hooks.say?.('All aboard!');
        return;
      case 'dig':
        // The excavator digs (scoop after scoop): the hole half dug, then
        // dug.
        h.pause = 3;
        h.digging = true;
        this.towerNow = job.stage === 1 ? 0.5 : 1;
        this.save();
        this.pop('🕳️', at);
        this.hooks.sfx?.('rumble');
        this.hooks.say?.(job.stage === 1 ? 'Dig, dig, dig!' : 'The hole is dug!');
        break;
      case 'girders':
        // Steel girders loaded on at the builders' yard.
        h.cargo = 'steel';
        h.pause = 1.2;
        this.pop('🏗️', at);
        this.hooks.sfx?.('hammer', 2);
        this.hooks.say?.('Steel for the tower!');
        break;
      case 'storey':
      case 'topping':
        // Up they go: another storey on the tower (or, at the top, the roof).
        h.cargo = null;
        h.pause = 2.5;
        this.towerNow = job.kind === 'topping' ? TOWER : Math.floor(this.towerNow) + 1;
        this.save();
        this.pop(job.kind === 'topping' ? '🎉' : '🏢', at);
        this.hooks.sfx?.('hammer', 5);
        this.hooks.say?.(job.kind === 'topping' ? 'The tower is finished!' : 'Another floor on the tower!');
        break;
      case 'patient':
      case 'lift':
        // Someone poorly (or hurt) helped in.
        h.rider = p.color || '#4cc9f0';
        h.deliver = this.board(h, job.kind, at, this.doorstep(p, h), 1, false, h.rider, true);
        h.pause = h.deliver.total;
        this.hooks.sfx?.('pop');
        return;
      case 'ward':
        // At the hospital: in they go, to the doctors.
        h.deliver = this.board(h, 'ward', at, h.kind === 'heli' ? { x: h.x + 0.4, y: h.y } : this.doorstep(p, h), 1, true, h.rider, true);
        h.deliver.base = h.z || 0;
        h.pause = h.deliver.total;
        this.hooks.sfx?.('ding');
        this.hooks.say?.('The doctors will help you feel better!');
        return;
      case 'crate':
        // Food from the farm, loaded on.
        h.load++;
        h.pause = 1.2;
        this.pop('🥕', at);
        this.hooks.sfx?.('bags');
        this.hooks.say?.('Fresh food from the farm!');
        break;
      case 'store':
        // The crates out of the back and into the store.
        h.load = 0;
        h.deliver = this.delivery(h, 'store', at, this.doorstep(p, h));
        h.pause = h.deliver.total;
        this.hooks.sfx?.('pop');
        return;
      case 'fare':
        // Someone out of their house and into the taxi.
        h.fare = { color: p.color || '#4cc9f0' };
        h.deliver = this.board(h, 'fare', at, this.doorstep(p, h), 1, false, h.fare.color, true);
        // (Then, in the back: the driver turns round -- "Where would you
        // like to go?" -- "To the store, please!")
        {
          const d = h.deliver;
          const side = d.steps[d.steps.length - 1].a;
          d.steps.push({ do: 'ask', a: side, b: side, head: h.head, t: d.total, dur: ASK.total });
          d.total += ASK.total;
        }
        h.pause = h.deliver.total;
        this.hooks.sfx?.('pop');
        return;
      case 'shop':
        // Out at the store, in for the shopping, and back with it.
        h.deliver = this.delivery(h, 'shop', at, this.doorstep(p, h), true);
        h.deliver.color = h.fare?.color;
        h.pause = h.deliver.total;
        this.hooks.sfx?.('pop');
        return;
      case 'back':
        // Home, and in with the shopping.
        h.deliver = this.board(h, 'back', at, this.doorstep(p, h), 1, true, h.fare?.color, true);
        h.fare = null;
        h.pause = h.deliver.total;
        this.hooks.sfx?.('ding');
        this.hooks.say?.('Thank you!');
        return;
      case 'letter':
      case 'parcel':
        // The postal worker hops out, takes it out of the back of the van,
        // carries it up to the house (the front door, when the street's in
        // front), hands it over, and walks back and hops in.
        h.deliver = this.delivery(h, job.kind, at, { x: Math.max(p.x + 0.2, Math.min(p.x + 0.8, h.x)), y: Math.max(p.y + 0.2, Math.min(p.y + 0.86, h.y)) });
        h.pause = h.deliver.total;
        this.hooks.sfx?.('pop');
        return;
      case 'catch':
      case 'jail': {
        // The officer out of the car, up to the robber, the handcuffs on, and
        // back with them into the car -- or, at the jail, in through its door
        // with them, and back. (The camera out of the car to watch, as for a
        // delivery.)
        const to = job.kind === 'catch' ? this.robber.spot : { x: Math.max(p.x + 0.2, Math.min(p.x + 0.8, h.x)), y: Math.max(p.y + 0.2, Math.min(p.y + 0.86, h.y)) };
        h.deliver = this.escort(h, job.kind, at, to);
        h.pause = h.deliver.total;
        this.hooks.sfx?.('pop');
        return;
      }
      case 'fire': {
        // The hose, on the fire: the camera out of the cab to watch (as for
        // a delivery), the water arcing up onto the roof.
        h.pause = HOSE;
        const house = { x: p.x + (p.w || 1) / 2, y: p.y + (p.h || 1) / 2 };
        h.spray = { at: house, cam: this.delivery(h, 'fire', at, house).cam };
        if (this.fire) this.fire.douse = this.t;
        this.pop('💦', at);
        this.hooks.sfx?.('spray', HOSE);
        break;
      }
      case 'walk':
        // Play in the park a while (then, a tap, home again).
        h.pause = 2.4;
        h.playing = 2.4;
        h.atPark = true;
        this.pop('🎾', at);
        this.hooks.sfx?.('pop');
        break;
      case 'home':
        h.pause = 0.6;
        this.pop('❤️', at);
        this.hooks.sfx?.('ding');
        break;
      case 'build':
        this.stage[job.place] = job.stage;
        // (Finished: a home, from now on -- kept.)
        if (job.stage === 3) {
          this.place(job.place).kind = 'home';
          this.save();
        }
        h.loaded = false;
        h.cargo = null;
        // (A spell of hammering, and with the roof on, hooray.)
        h.pause = 2;
        this.pop(job.stage === 3 ? '🎉' : '🔨', at);
        this.hooks.sfx?.('hammer', 5);
        if (job.stage === 3) this.hooks.sfx?.('checkpoint');
        break;
      default:
        break;
    }
    this.hooks.haptic?.(20);
    this.finished(h);
  }

  // A helper's jobs all done (for now): say what you did -- and then,
  // after it's said, hooray!
  finished(h) {
    if (this.town.jobs.some((j) => j.helper === h.id && !this.done.has(j.i))) return;
    // (The fire engine: once the fire's out.)
    const out = h.kind === 'fire' ? HOSE : 0;
    // (Said a moment after -- in turn: two helpers done at once each get
    // theirs said, not one in place of the other.)
    this.later = this.later || [];
    this.later.push({ t: this.t + (h.kind === 'mail' || h.kind === 'money' || h.kind === 'food' ? 1.6 : 0.9) + out, line: { garbage: 'You picked up all the garbage! Great job!', mail: 'You delivered all the mail! Great job!', walker: 'You took the dog for a walk! Great job!', mixer: 'You built a house! Great job!', bus: 'You took the kids to school! Great job!', money: 'You took the money to the bank! Great job!', food: 'You brought food to the store! Great job!', taxi: 'You took them shopping! Great job!', ambulance: 'You took them to the hospital! Great job!', heli: 'You flew them to the hospital! Great job!', digger: 'You dug the hole! Great job!', plane: 'You flew to Island City! Great job!', family: 'You took them to dinner on Island City! Great job!', steel: this.towerNow >= TOWER ? 'You finished the tower! Great job!' : 'You built a floor of the tower! Great job!', fire: 'You put out the fire, great job!', police: 'You took the robber to jail! Great job!' }[h.kind], cheer: true });
    this.later.sort((p, q) => p.t - q.t);
  }

  // Yay! -- a cheer, as in the letter tracer (the synthesised fanfare
  // without one), and a shower of confetti as it starts: in turn, after
  // whatever's being said (the cheer waits its turn in the line of things
  // to say -- see index.js).
  hooray() {
    const burst = () => {
      // (Down the screen in about two seconds: a burst, not a long
      // drizzle.)
      for (let k = 0; k < 90; k++) {
        this.confetti.push({
          x: this.rand() * this.W, y: -this.rand() * this.H * 0.3, vx: (this.rand() - 0.5) * 80, vy: (0.35 + this.rand() * 0.35) * this.H,
          c: ['#ef476f', '#ffd166', '#06d6a0', '#118ab2', '#ff9f1c'][k % 5], a: this.rand() * 6,
        });
      }
    };
    if (this.hooks.cheer) this.hooks.cheer(burst);
    else {
      this.hooks.sfx?.('win');
      burst();
    }
  }

  // ------------------------------------------------------------- fire!

  // A fire breaks out at a house: flames and smoke from the roof, a job for
  // the fire engine (in the tray, and its button bouncing), and the town
  // calls for it.
  ignite(place) {
    this.town.jobs.push({ helper: 'fire', kind: 'fire', place, i: this.town.jobs.length });
    this.fire = { place, douse: null };
    this.resize();
    this.hooks.sfx?.('crackle');
    this.hooks.say?.('Fire! Call the fire engine!');
    const h = this.helpers.find((m) => m.kind === 'fire');
    if (h && !this.fp) {
      this.hint = { h, t: this.t };
      this.idle = 0;
      // (A look at the fire, first.)
      const p = this.place(place);
      this.peek = { h: { x: p.x + (p.w || 1) / 2, y: p.y + (p.h || 1) / 2 }, t: 3.5 };
    }
  }

  // ------------------------------------------------------------- robber!

  // A robber at the shop (or the café): waiting outside it, a job for the
  // police car -- catch them, then take them to jail -- and the town calls
  // for it.
  robbery(place) {
    const n = this.town.jobs.length;
    this.town.jobs.push({ helper: 'police', kind: 'catch', place, i: n }, { helper: 'police', kind: 'jail', place: 'police', last: true, i: n + 1 });
    // (Standing just outside, on the street side you can see -- the side
    // nearest the camera -- where the police car will pull up.)
    const p = this.place(place);
    const d = p.doors.reduce((a, b) => (b.x + b.y > a.x + a.y ? b : a));
    const spot = { x: p.x + 0.5 + (d.x - p.x) * 0.36, y: p.y + 0.5 + (d.y - p.y) * 0.36 };
    this.robber = { place, door: d, spot, head: Math.atan2(d.y - p.y, d.x - p.x), caught: false };
    this.resize();
    this.hooks.sfx?.('alarm');
    this.hooks.say?.(place === 'bank' ? 'Bank robber! Call the police!' : 'Robber! Call the police!');
    const h = this.helpers.find((m) => m.kind === 'police');
    if (h && !this.fp) {
      this.hint = { h, t: this.t };
      this.idle = 0;
      // (A look at the robber, first.)
      this.peek = { h: { x: spot.x, y: spot.y }, t: 3.5 };
    }
  }

  // Its job done -- the fire out, the robber in jail -- and not yours to
  // drive: back to where it waits, out of the way (not left in the road).
  homeAgain(h) {
    if (this.fp?.h === h || this.town.jobs.some((j) => j.helper === h.id && !this.done.has(j.i))) return;
    h.path = this.way(h, h.at).slice(1);
    h.budging = true;
  }

  // Out to the robber and back with them (kind 'catch'), or to the jail's
  // door with them and back (kind 'jail'): a delivery's steps, with
  // handcuffs at the robber instead of a shop at the door.
  escort(h, kind, at, door) {
    const d = this.delivery(h, kind, at, door, true);
    d.snack = false;
    if (kind === 'catch') {
      const st = d.steps.find((q) => q.do === 'inside');
      st.do = 'cuff';
      st.dur = 1.2;
      let t = 0;
      for (const q of d.steps) {
        q.t = t;
        t += q.dur;
      }
      d.total = t;
    }
    return d;
  }

  // Where the robber is (and which way they face), or null when out of
  // sight: outside the shop till caught; then behind the officer, walking
  // back to the car; in the car; out with the officer to the jail's door;
  // and in.
  robberAt() {
    const r = this.robber;
    if (!r) return null;
    const h = this.helpers.find((m) => m.kind === 'police');
    const d = h?.deliver;
    const behind = (q) => ({ x: q.x - Math.cos(q.head) * 0.13, y: q.y - Math.sin(q.head) * 0.13, head: q.head, walking: q.walking, z: q.z });
    if (d?.kind === 'catch') {
      const q = this.postie(d);
      const back = d.steps.findIndex((st) => st.do === 'cuff') < d.steps.indexOf(d.steps.findLast((st) => st.t <= d.t));
      if (!back) return { x: r.spot.x, y: r.spot.y, head: r.head, walking: false, z: 0, cuffed: q.step === 'cuff' && q.u > 0.5 };
      return q.step === 'in' && q.u > 0.5 ? null : { ...behind(q), cuffed: true };
    }
    if (d?.kind === 'jail') {
      const q = this.postie(d);
      const inside = d.steps.findIndex((st) => st.do === 'inside') <= d.steps.indexOf(d.steps.findLast((st) => st.t <= d.t));
      return inside || (q.step === 'out' && q.u < 0.5) ? null : { ...behind(q), cuffed: true };
    }
    return r.caught ? null : { x: r.spot.x, y: r.spot.y, head: r.head + Math.sin(this.t * 3) * 0.6, walking: false, z: 0, cuffed: false };
  }

  // The handcuffs on: caught! (And on to the jail.)
  cuffed(h) {
    this.robber.caught = true;
    this.pop('🚨', h.deliver.at);
    this.hooks.sfx?.('clink');
    this.hooks.say?.('You caught the robber!');
    this.hooks.haptic?.(20);
  }

  // In the jail with them: done.
  jailed(h) {
    this.robber = null;
    this.pop('🔒', h.deliver.at);
    this.hooks.sfx?.('ding');
    this.hooks.haptic?.(20);
    this.finished(h);
  }

  // How much fire there is (1, all ablaze; to 0 as the hose puts it out).
  blaze() {
    if (!this.fire) return 0;
    return this.fire.douse === null ? 1 : Math.max(0, 1 - (this.t - this.fire.douse) / (HOSE * 0.85));
  }

  // Driving it yourself, and there: stop (till you press to go on), with
  // nothing chosen -- an arrow you pressed on the way is done with.
  stopHere(h) {
    if (this.fp?.h !== h) return;
    this.fp.go = false;
    this.fp.intent = null;
  }

  // A delivery, step by step (slowly enough to follow): out of the van's
  // side door, round to the back, take the letter or parcel out, carry it
  // up to the door, hand it over, walk back and hop in. Each step: { do,
  // a, b (where, from and to), head, t (when it starts), dur }.
  delivery(h, kind, at, door, snack = false) {
    const fx = Math.cos(h.head);
    const fy = Math.sin(h.head);
    // (Which side of the van the house is.)
    let [sx, sy] = [-fy, fx];
    if (sx * (door.x - h.x) + sy * (door.y - h.y) < 0) [sx, sy] = [-sx, -sy];
    const side = { x: h.x + sx * 0.24 + fx * 0.12, y: h.y + sy * 0.24 + fy * 0.12 };
    const rear = { x: h.x - fx * 0.52 + sx * 0.08, y: h.y - fy * 0.52 + sy * 0.08 };
    const face = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
    const walk = (a, b) => ({ do: 'walk', a, b, head: face(a, b), dur: Math.max(0.5, Math.hypot(b.x - a.x, b.y - a.y) / 0.55) });
    // (Walking the dog, it's you: from where you are, and the dog waits.)
    const start = h.kind === 'walker' ? { x: h.x, y: h.y } : side;
    const steps = snack ? [
      ...(h.kind === 'walker' ? [] : [{ do: 'out', a: side, b: side, head: face(side, door), dur: 0.6 }]),
      walk(start, door),
      { do: 'inside', a: door, b: door, head: face(start, door), dur: 1.6 },
      { ...walk(door, start), carry: true },
      ...(h.kind === 'walker' ? [] : [{ do: 'in', a: side, b: side, head: face(door, side), dur: 0.4, carry: true }]),
    ] : [
      { do: 'out', a: side, b: side, head: face(side, rear), dur: 0.6 },
      walk(side, rear),
      { do: 'take', a: rear, b: rear, head: face(rear, h), dur: 1.1 },
      { ...walk(rear, door), carry: true },
      { do: 'give', a: door, b: door, head: face(rear, door), dur: 1.3 },
      walk(door, side),
      { do: 'in', a: side, b: side, head: face(door, side), dur: 0.4 },
    ];
    let t = 0;
    for (const st of steps) {
      st.t = t;
      t += st.dur;
    }
    // (The camera, out of the cab: down in the street behind the van,
    // looking past its back doors to the house.)
    // (Tipped down a little less than straight at it, so it's in the
    // middle of the picture, not up by the horizon.)
    const mid = { x: rear.x * 0.45 + door.x * 0.55, y: rear.y * 0.45 + door.y * 0.55 };
    const cam = { x: rear.x - fx * 0.75 - sx * 0.3, y: rear.y - fy * 0.75 - sy * 0.3, z: 0.75 };
    cam.h = face(cam, mid);
    cam.pitch = -Math.atan2(cam.z - 0.2, Math.hypot(mid.x - cam.x, mid.y - cam.y)) + 0.2;
    return { t: 0, kind, at, steps, total: t, cam, snack };
  }

  // A treat on the way: the shop's apple, or an ice cream from the café.
  // (Tapping the sign: off goes the helper you're driving -- or the one
  // you're watching, or the nearest one out on a trip, or else the
  // nearest -- and the arrow and dots show the way there at once.)
  treat(p) {
    // (Free: not in the middle of a delivery, nor a trip. Stopped a moment
    // on a job is fine -- the treat's next, as soon as it's done.)
    const free = (h) => !h.deliver && !h.trip && !h.spray && !h.treat;
    let h = this.fp ? this.fp.h : null;
    if (!h) {
      const dist = (m) => Math.hypot(m.x - p.x - 0.5, m.y - p.y - 0.5);
      const out = this.helpers.filter((m) => free(m) && m.path.length && !m.budging);
      h = (this.focus && out.includes(this.focus) && this.focus) || out.sort((a, b) => dist(a) - dist(b))[0] || this.helpers.filter(free).sort((a, b) => dist(a) - dist(b))[0];
    }
    if (!h || !free(h)) {
      this.hooks.sfx?.('tap');
      return;
    }
    h.hop = 1;
    this.hooks.sfx?.('pop');
    // (Where it was going, to go on there after.)
    h.treat = { place: p.id, resume: h.path.length && !h.budging ? h.path[h.path.length - 1] : null };
    h.budging = false;
    // (Right by it -- stopped there, or going past: in for it, now.)
    if (h.pause <= 0 && this.byTreat(h)) {
      this.visit(h);
      return;
    }
    if (this.fp?.h === h) return; // (you drive it there)
    this.focus = h;
    this.manual = 0;
    if (h.kind === 'walker') h.path = this.walk.route(h.node, this.spot.get(p.id)).slice(1);
    else h.path = this.way(h, this.near(h, p)).slice(1);
    // (There already: in for it -- once it's done what it's doing.)
    if (!h.path.length && h.pause <= 0) this.visit(h);
  }

  // Is a helper on its way to a treat right by the shop -- stopped beside
  // it, or driving (or walking) past its door?
  byTreat(h) {
    const p = h.treat && this.place(h.treat.place);
    if (!p) return false;
    if (h.kind === 'walker') {
      const at = this.walk.nodes[this.spot.get(p.id)];
      return !!at && Math.hypot(h.x - at.x, h.y - at.y) < 0.7;
    }
    return p.doors.some((d) => Math.hypot(h.x - d.x - 0.5, h.y - d.y - 0.5) < 1.15);
  }

  // There: out of the cab (or, the dog walker, leaving the dog by the
  // door), into the shop, and out with the treat -- yum!
  visit(h) {
    const p = this.place(h.treat.place);
    h.path = [];
    this.stopHere(h);
    const at = { x: p.x, y: p.y };
    const door = { x: Math.max(p.x + 0.2, Math.min(p.x + 0.8, h.x)), y: Math.max(p.y + 0.2, Math.min(p.y + 0.86, h.y)) };
    h.deliver = this.delivery(h, p.kind === 'cafe' ? 'cone' : 'apple', at, door, true);
    h.pause = h.deliver.total;
  }

  // Where to walk up to a place from a helper beside it: the front step,
  // on the side nearest the helper.
  doorstep(p, h) {
    return { x: Math.max(p.x + 0.2, Math.min(p.x + (p.w || 1) - 0.2, h.x)), y: Math.max(p.y + 0.2, Math.min(p.y + (p.h || 1) - 0.14, h.y)) };
  }

  // Children walking between a house (or the school) at door and the bus:
  // onto it (off false: one child, out of the house), or off it and in
  // through the school door (off true: n of them, one after another). Like
  // a delivery (the camera out of the cab to watch); kid: drawn as
  // children (color: the first one's shirt).
  board(h, kind, at, door, n, off, color = null, grown = false) {
    const d = this.delivery(h, kind, at, door, true);
    const side = d.steps.find((q) => q.do === 'out')?.a || { x: h.x, y: h.y };
    const face = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
    const walk = (a, b) => ({ do: 'walk', a, b, head: face(a, b), dur: Math.max(0.6, Math.hypot(b.x - a.x, b.y - a.y) / 0.5) });
    d.steps = off ? [
      { do: 'out', a: side, b: side, head: face(side, door), dur: 0.4 },
      walk(side, door),
      { do: 'inside', a: door, b: door, head: face(side, door), dur: 0.3 },
    ] : [
      walk(door, side),
      { do: 'in', a: side, b: side, head: face(door, side), dur: 0.4 },
    ];
    let t = 0;
    for (const st of d.steps) {
      st.t = t;
      t += st.dur;
    }
    // (One after another, a little apart.)
    d.kid = true;
    d.kids = Math.max(1, n);
    d.gap = 0.5;
    d.total = t + (d.kids - 1) * d.gap;
    d.color = color;
    d.grown = grown;
    return d;
  }

  // On board: hello!
  boarded(h) {
    const [pic, line] = { fare: ['🙋', 'Hop in!'], patient: ['🤒', 'Into the ambulance!'], lift: ['🤕', 'Up into the helicopter!'] }[h.deliver.kind] || ['🧒', 'Hop on the bus!'];
    this.pop(pic, h.deliver.at);
    this.hooks.sfx?.('ding');
    this.hooks.say?.(line);
    this.hooks.haptic?.(20);
  }

  // Out of the shop with it: said, and on with the trip.
  treated(h) {
    const d = h.deliver;
    if (d.kind === 'shop') {
      // (The groceries, bought.)
      this.pop('🛍️', d.at);
      this.hooks.sfx?.('ding');
      this.hooks.say?.('I got the groceries!');
      this.hooks.haptic?.(20);
      return;
    }
    if (d.kind === 'eat') {
      // (Dinner, at the restaurant on Island City.)
      this.pop('🍝', d.at);
      this.hooks.sfx?.('ding');
      this.hooks.say?.('Yum! Dinner was delicious!');
      this.hooks.haptic?.(20);
      return;
    }
    if (d.kind === 'cash') {
      // (The shop's money, for the bank.)
      this.pop('💰', d.at);
      this.hooks.sfx?.('cartfull');
      this.hooks.say?.('Here’s the money!');
      this.hooks.haptic?.(20);
      return;
    }
    this.pop(d.kind === 'cone' ? '🍦' : '🍎', d.at);
    this.hooks.sfx?.('ding');
    this.hooks.say?.(d.kind === 'cone' ? 'Yum! Ice cream!' : 'A delicious apple!');
    this.hooks.haptic?.(20);
  }

  // The postal worker at the door: here's your letter (or package)!
  handOver(h) {
    const d = h.deliver;
    if (d.kind === 'bank' || d.kind === 'store') {
      const bank = d.kind === 'bank';
      this.pop(bank ? '🏦' : '🛒', d.at);
      this.hooks.sfx?.('cartfull');
      this.hooks.say?.(bank ? 'The money is safe in the bank!' : 'Fresh food for the store!');
      this.hooks.haptic?.(20);
      this.finished(h);
      return;
    }
    this.pop(d.kind === 'letter' ? '💌' : '🎁', d.at);
    this.hooks.sfx?.('ding');
    this.hooks.say?.(d.kind === 'letter' ? 'Here’s your letter!' : 'A package for you!');
    this.hooks.haptic?.(20);
    this.finished(h);
  }


  // ------------------------------------------------------- the day goes by

  // The clock on: round and round, the day and the night (free play -- no
  // new day, no days at all).
  passTime(dt) {
    this.clock = (this.clock + dt / FREE_DAY) % 1;
    // (The picture of the time of day, in the title -- and, as each part of
    // the day comes round, said.)
    const part = partAt(this.clock);
    if (part === this.shown) return;
    const first = this.shown === undefined;
    this.hooks.onPart?.((this.shown = part));
    if (!first) this.hooks.say?.({ morning: 'Good morning!', midday: 'Lunch time!', evening: 'Good evening!', night: 'It’s night time! Turn on your headlights!' }[part]);
  }


  // What to do next, said out loud -- and that helper's button bouncing,
  // with a ring round it: a moment after a part of the day begins, and
  // whenever nobody's busy and there are buttons waiting (now and then,
  // not on and on), each helper in turn.
  suggest(dt) {
    const waiting = this.goButtons().filter((b) => this.ready(b.h));
    const busy = this.helpers.some((h) => (h.path.length && !h.budging) || h.pause > 0 || h.deliver || h.ferry || h.isle?.go);
    if (this.fp || this.won || !waiting.length || busy) {
      this.idle = 0;
      return;
    }
    this.idle = (this.idle || 0) + dt;
    if (this.idle < (this.prompt ?? 6)) return;
    const k = (waiting.findIndex((b) => b.h === this.hint?.h) + 1) % waiting.length;
    const h = waiting[k].h;
    this.hint = { h, t: this.t };
    this.idle = 0;
    this.prompt = 10;
    this.tellJob(h);
  }

  // Says what a helper's next job is.
  tellJob(h) {
    this.hooks.say?.(this.jobLine(h));
  }

  // A step of a job done, and more to do: say what's next -- straight away,
  // so you're never left wondering (the next of the same: "the next
  // package"; the mixer loaded: off to the building site) -- and, watching
  // from above, its button bounces.
  tellNext(h) {
    const j = this.nextOf(h);
    if (!j) return;
    const same = j.kind === h.last || ((j.kind === 'letter' || j.kind === 'parcel') && (h.last === 'letter' || h.last === 'parcel'));
    const line = j.kind === 'build' && h.loaded ? 'Time to drive to the construction site!'
      : same ? { letter: 'Time to deliver the next letter!', parcel: 'Time to deliver the next package!', bin: 'Time to pick up the next garbage!', recycle: 'Time to pick up the next recycling!', kid: 'Time to pick up the next kid!', cash: 'Time to pick up more money!' }[j.kind]
      : null;
    this.hooks.say?.(line || this.jobLine(h));
    if (!this.fp) {
      this.hint = { h, t: this.t };
      this.idle = 0;
    }
  }

  // Starting off on a job (sent from above, or driving it yourself --
  // getting in, or switching to it): what you're doing, said. (The
  // airplane with nothing to do: off to Island City again.)
  startLine(h) {
    const j = this.nextOf(h);
    if (!j && h.fun != null) return ['Let’s drive onto the ferry!', 'Let’s go to the restaurant!', 'Let’s take the ferry home!', 'Let’s drive home!'][h.fun];
    if (!j) return h.kind === 'plane' ? 'Let’s fly to Island City!' : null;
    // (The family's car, off out to dinner: there, and back.)
    if (h.kind === 'family') return { 1: 'Let’s drive onto the ferry!', 2: 'Let’s go to the restaurant!', 3: 'Let’s take the ferry home!', 4: 'Let’s drive home!' }[j.seq] || null;
    const kind = j.kind === 'build' ? `${h.loaded ? 'build' : 'load'}${j.stage}` : j.kind;
    if (kind === 'dig' && j.stage === 2) return 'Let’s dig some more!';
    return ({ bin: 'Let’s pick up the garbage!', recycle: 'Let’s pick up the recycling!', dump: 'Let’s take the garbage to the dump!', letter: 'Let’s deliver the mail!', parcel: 'Let’s deliver the mail!', walk: 'Let’s take the dog for a walk!', home: 'Let’s take the dog home!', load1: 'Let’s get concrete for the foundation!', build1: 'Let’s build the foundation!', load2: 'Let’s get concrete for the walls!', build2: 'Let’s build the walls!', load3: 'Let’s get wood and tiles for the roof!', build3: 'Let’s put the roof on!', kid: 'Let’s pick up the kids for school!', school: 'Let’s take the kids to school!', cash: 'Let’s pick up the money for the bank!', bank: 'Let’s take the money to the bank!', crate: 'Let’s get fresh food from the farm!', store: 'Let’s take the food to the store!', fare: 'Let’s pick someone up in the taxi!', shop: 'Let’s go to the store!', back: 'Let’s take them home!', patient: 'Let’s help someone who is sick!', lift: 'Let’s fly to someone who is hurt!', ward: 'Let’s go to the hospital!', dig: 'Let’s dig a hole for the tower!', trip: 'Let’s fly to Island City!', girders: 'Let’s get steel for the tower!', storey: 'Let’s build the next floor!', topping: 'Let’s put the roof on the tower!', fire: 'Let’s put out the fire!', catch: 'Let’s catch the robber!', jail: 'Let’s take the robber to jail!' })[kind] || null;
  }

  // What a helper's next job is, in words.
  jobLine(h) {
    const j = this.nextOf(h);
    if (!j) return null;
    const kind = j.kind === 'build' ? `${h.loaded ? 'build' : 'load'}${j.stage}` : j.kind;
    if (h.kind === 'family') return { 1: 'Time to take the ferry to Island City!', 2: 'Time to go to the restaurant!', 3: 'Time to take the ferry home!', 4: 'Time to drive home!' }[j.seq] || null;
    if (kind === 'catch') return 'Time to catch the robber!';
    if (kind === 'jail') return 'Time to take the robber to jail!';
    return ({ bin: 'The garbage needs to be picked up!', recycle: 'The recycling needs to be picked up!', dump: 'Time to take the garbage to the dump!', letter: 'Time to deliver the mail!', parcel: 'Time to deliver the mail!', walk: 'Time to take the dog for a walk!', home: 'Time to take the dog home!', load1: 'Time to build a house! Get some concrete for the foundation.', build1: 'Now build the foundation!', load2: 'Get more concrete for the walls!', build2: 'Now build the walls!', load3: 'Get wood and tiles for the roof!', build3: 'Now put the roof on!', kid: 'The kids need a ride to school!', school: 'Time to take the kids to school!', cash: 'The money needs to go to the bank!', bank: 'Time to take the money to the bank!', crate: 'The store needs food from the farm!', store: 'Time to take the food to the store!', fare: 'Someone needs a ride to the store!', shop: 'Time to go to the store!', back: 'Time to take them home!', patient: 'Someone is sick! Call the ambulance!', lift: 'Someone is hurt! Call the helicopter!', ward: 'Time to go to the hospital!', dig: j.stage === 2 ? 'Dig some more!' : 'Time to dig a hole for the tower!', trip: 'Time to fly to Island City!', girders: 'Get steel for the tower!', storey: 'Time to build the next floor!', topping: 'Time to put the roof on the tower!', fire: 'Time to put out the fire!' }[kind]);
  }



  pop(icon, tile, k = 1) {
    this.fx.push({ icon, x: tile.x + 0.5, y: tile.y + 0.5, t: 0, k });
  }

  // ------------------------------------------------------------- zoom

  // Zoom in (f > 1) or out, from where the camera is: anywhere from the
  // whole town (a little smaller) to a few houses, whatever the camera's
  // doing -- close in on a helper at work, you can still pull right out to
  // see the whole town. (zoom: how far in or out that leaves you from
  // where the camera would be, kept as it goes on following them; the
  // camera stays put a while, for a look round.)
  zoomBy(f) {
    const k = this.fitK(this.cam.k * f);
    if (Math.abs(k - this.cam.k) < 1e-6) return;
    this.cam.k = k;
    this.zoom = k / (this.goalK || k);
    this.manual = 8;
  }

  // (No further out than a little more than the whole town; no further in
  // than a couple of houses across.)
  fitK(k) {
    return clamp(k, this.kFit * 0.7, this.kIn * 2);
  }

  canZoom(act) {
    return act === 'in' ? this.cam.k < this.kIn * 2 - 1e-6 : this.cam.k > this.kFit * 0.7 + 1e-6;
  }

  // The zoom buttons, top right of the town: ＋ over －.
  zoomButtons() {
    return [{ act: 'in', x: this.W - 32, y: 34, r: 22 }, { act: 'out', x: this.W - 32, y: 86, r: 22 }];
  }

  drawZoom() {
    const { g } = this;
    for (const q of this.zoomButtons()) {
      g.globalAlpha = this.canZoom(q.act) ? 0.92 : 0.3;
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#1d3557';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(q.x, q.y, q.r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.strokeStyle = '#1d3557';
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(q.x - 9, q.y);
      g.lineTo(q.x + 9, q.y);
      if (q.act === 'in') {
        g.moveTo(q.x, q.y - 9);
        g.lineTo(q.x, q.y + 9);
      }
      g.stroke();
      g.lineCap = 'butt';
    }
    g.globalAlpha = 1;
  }

  // ------------------------------------------------------------- touches

  // Keep a finger's moves (and its lifting) coming here, even off the town.
  // (Never mind if it can't be: we'll still hear it lift.)
  capture(id) {
    try {
      this.canvas.setPointerCapture?.(id);
    } catch {
      // (A pointer that's gone already.)
    }
  }

  pointer(e, type) {
    const r = this.canvas.getBoundingClientRect();
    const sx = e.clientX - r.left;
    const sy = e.clientY - r.top;
    // (A finger lifted anywhere -- in the driver's seat too -- is off the
    // town. And a first finger down means no other's still down: any we
    // didn't hear lift -- say, one that tapped a helper and put you in its
    // driver's seat before it lifted -- forgotten. Otherwise the next tap
    // looks like the second finger of a pinch, and does nothing.)
    if (type === 'up') this.touches.delete(e.pointerId);
    if (type === 'down' && e.isPrimary !== false) {
      this.touches.clear();
      this.pinch = null;
    }
    if (this.fp) {
      this.seat(e, type, sx, sy);
      return;
    }
    // Two fingers on the town: pinch to zoom in and out (and move them
    // together to move it about).
    if (type === 'down' && sy < this.viewH) this.touches.set(e.pointerId, { sx, sy });
    else if (type === 'move' && this.touches.has(e.pointerId)) this.touches.set(e.pointerId, { sx, sy });
    if (this.touches.size >= 2) {
      const [a, b] = [...this.touches.values()];
      const d = Math.max(10, Math.hypot(a.sx - b.sx, a.sy - b.sy));
      const mid = { sx: (a.sx + b.sx) / 2, sy: (a.sy + b.sy) / 2 };
      if (!this.pinch) {
        this.pan = null;
        this.pinch = { d, mid, k: this.cam.k, x: this.cam.x, y: this.cam.y };
        if (type === 'down') e.preventDefault();
        return;
      }
      this.zoomBy((this.pinch.k * d) / this.pinch.d / this.cam.k);
      const shift = this.view.shift(mid.sx - this.pinch.mid.sx, mid.sy - this.pinch.mid.sy);
      this.cam.x = clamp(this.pinch.x - shift.x, VIEW.x0, VIEW.x1);
      this.cam.y = clamp(this.pinch.y - shift.y, VIEW.y0, VIEW.y1);
      return;
    }
    if (this.pinch) {
      // (One finger lifted: the pinch is over -- no tap, no drag from here.)
      this.pinch = null;
      this.pan = null;
      return;
    }
    if (type === 'down') {
      e.preventDefault();
      this.capture(e.pointerId);
      // The turn buttons.
      const b = this.buttons.find((q) => Math.hypot(q.x - sx, q.y - sy) < BTN + 10);
      if (b) {
        this.turn(b.dir);
        return;
      }
      if (sy > this.viewH) {
        // Something to do, in the bar: started, and off it goes.
        const box = (this.trayBoxes || []).find((q) => sx >= q.x - 3 && sx <= q.x + q.box + 3 && sy >= q.y - 3 && sy <= q.y + q.box + 3);
        if (box) this.tapActivity(box.a.id);
        return;
      }
      // The ball, at the park: fetch!
      const fb = this.fetchButton();
      if (fb && Math.hypot(fb.x - sx, fb.y - sy) < fb.r + 10) {
        this.throwBall(fb.h);
        return;
      }
      // A helper's button, over it: off it goes on its next job.
      const go = this.goButtons().find((b) => Math.hypot(b.x - sx, b.y - sy) < b.r + 10);
      if (go) {
        this.start(go.h);
        return;
      }
      // Zoom in, zoom out. (Under a helper's button, if one's over them.)
      const z = this.zoomButtons().find((q) => Math.hypot(q.x - sx, q.y - sy) < q.r + 8);
      if (z) {
        if (this.canZoom(z.act)) {
          this.zoomBy(z.act === 'in' ? 1.4 : 1 / 1.4);
          this.hooks.sfx?.('tap');
        }
        return;
      }
      // The shop's apple, the café's ice cream: a treat!
      const shop = this.signAt(this.view, sx, sy);
      if (shop) {
        this.treat(shop);
        return;
      }
      // The nearest helper (or passer-by) within reach of the finger.
      const reach = Math.max(30, this.view.k * 0.55);
      const near = (list) => list.map((h) => {
        const [hx, hy] = this.view.at(h.x, h.y, (h.z || 0) + 0.25);
        return { h, d: Math.hypot(hx - sx, hy - sy) };
      }).filter((o) => o.d < reach).sort((a, c) => a.d - c.d)[0]?.h;
      const h = near(this.helpers);
      if (h) {
        if (this.ready(h)) this.start(h);
        // (Nothing to do: what it does, started.)
        else if (!this.busyWith(h) && activityOf(h.id) && !h.ferry && !h.isle && !h.trip && !(h.pause > 0) && !h.deliver) this.tapActivity(activityOf(h.id));
        else {
          h.hop = 1;
          this.hooks.sfx?.('tap');
        }
        return;
      }
      const a = near(this.ambient);
      if (a) {
        a.hop = 1;
        this.hooks.sfx?.(a.kind === 'car' ? 'honk' : 'pop');
        return;
      }
      // Otherwise: drag the town about, to look round.
      this.pan = { id: e.pointerId, sx, sy, x: this.cam.x, y: this.cam.y };
      return;
    }
    if (this.pan && e.pointerId === this.pan.id) {
      if (type === 'move') {
        if (Math.hypot(sx - this.pan.sx, sy - this.pan.sy) > 8) this.manual = 8;
        if (this.manual > 0) {
          const d = this.view.shift(sx - this.pan.sx, sy - this.pan.sy);
          this.cam.x = clamp(this.pan.x - d.x, VIEW.x0, VIEW.x1);
          this.cam.y = clamp(this.pan.y - d.y, VIEW.y0, VIEW.y1);
        }
      } else this.pan = null;
    }
  }

  // In the driver's seat (or walking the dog), made for a three-year-old:
  // a button you can press does something you can see and hear, at once --
  // never later on. Driving, along the bottom: the steering wheel (a thumb
  // on it, slid left or right: the way you'll turn at the next corner, lit
  // till you have -- the arrow on the road, said out loud; let go, it
  // springs back to the middle), the headlights, the horn, and the gas
  // pedal (hold it to go: off it, you slow down and stop). Walking, ◀ ▲ ▶ choose the way where
  // it next divides, as you go. A
  // button that would do nothing is faded, and does nothing. (Back out to
  // the town: the switch top right.) A finger dragged across the
  // windshield looks round; a tap on it honks.
  seat(e, type, sx, sy) {
    const f = this.fp;
    const drag = f.drag;
    if (type === 'move') {
      // (Riding the airplane: a finger dragged left or right is the yoke
      // turned that way -- the further, the harder.)
      if (f.helm && e.pointerId === f.helm.id) {
        if (f.h.trip) f.h.trip.turn = clamp((sx - f.helm.sx) / 60, -1, 1);
        return;
      }
      // (The steering wheel, turned by the thumb on it: slid left, or right.)
      if (f.steer && e.pointerId === f.steer.id) {
        this.steerTo(clamp((sx - f.steer.sx) / 46, -1.3, 1.3));
        return;
      }
      if (!drag || e.pointerId !== drag.id) return;
      if (Math.abs(sx - drag.sx) > 8) drag.moved = true;
      if (drag.moved) f.look = clamp(drag.look - (sx - drag.sx) / this.eye.F, -LOOK, LOOK);
      return;
    }
    if (type === 'up') {
      // (Off the gas: you slow down, and stop. Off the wheel: it springs
      // back to the middle -- the way you chose stays chosen.)
      if (f.gas === e.pointerId) f.gas = null;
      if (f.steer?.id === e.pointerId) f.steer = null;
      // (Flying: let go of ◀ or ▶ -- or the wheel -- and the autopilot takes
      // it back.)
      if (f.helm?.id === e.pointerId) {
        f.helm = null;
        if (f.h.trip) f.h.trip.turn = null;
        return;
      }
      if (f.hold?.id === e.pointerId) {
        f.hold = null;
        if (f.h.trip) f.h.trip.turn = null;
      }
      if (!drag || e.pointerId !== drag.id) return;
      f.drag = null;
      f.lookT = 0;
      if (drag.moved) return;
      // (A tap on the shop's sign, or the café's: a treat. Anywhere else, a
      // honk.)
      const shop = this.signAt(this.eye, sx, sy);
      if (shop) this.treat(shop);
      else if (f.h.kind !== 'walker' && !f.ride) this.honk('tap');
      else this.hooks.sfx?.('pop');
      return;
    }
    e.preventDefault();
    // (The picker open: who to be -- a tap on one; anywhere else, shut.)
    if (this.picker) {
      const c = this.pickerButtons().find((q) => Math.hypot(q.x - sx, q.y - sy) < q.r + 8);
      if (c) this.takeOver(c.h);
      else {
        this.picker = false;
        this.hooks.sfx?.('tap');
      }
      return;
    }
    // (Who you are, top left: tap for the picker -- everyone you could be.)
    const me = this.badge();
    if (Math.hypot(me.x - sx, me.y - sy) < me.r + 10) {
      this.picker = true;
      this.hooks.sfx?.('tap');
      return;
    }
    // (A job along the top: into the seat of whoever does it.)
    const box = (this.seatBoxes || []).find((q) => sx >= q.x - 4 && sx <= q.x + q.box + 4 && sy >= q.y - 4 && sy <= q.y + q.box + 4);
    if (box) {
      const h = this.helpers.find((m) => m.id === box.j.helper);
      const live = h && !this.done.has(box.j.i) && this.targetPlace(h);
      if (h && (live || this.canFly(h))) {
        if (live && canDo(this.town, h, box.j, this.done)) h.chosen = box.j.i;
        this.takeOver(h);
      } else this.hooks.sfx?.('tap');
      return;
    }
    // (The big button for a fire, or a robber: into that driver's seat.)
    const sos = this.emergencies().find((q) => Math.hypot(q.x - sx, q.y - sy) < q.r + 10);
    if (sos) {
      this.switchTo(sos.h);
      return;
    }
    const b = this.seatButtons().find((q) => this.onPad(q, sx, sy));
    if (b?.act === 'ball') this.throwBall(f.h);
    else if (b?.act === 'lamp') {
      // (The headlights: on, or off.)
      this.headlights = !this.headlights;
      this.hooks.sfx?.('tap');
    } else if (b?.act === 'horn') this.honk();
    else if (b?.act === 'wheel') {
      // (A thumb on the wheel: steering.)
      f.steer = { id: e.pointerId, sx: sx - (f.steerA || 0) * 46, way: null };
      this.capture(e.pointerId);
    }
    else if (b?.act === 'gas') {
      // (On the gas, for as long as that finger's down.)
      if (!this.can('gas')) return;
      f.gas = e.pointerId;
      this.capture(e.pointerId);
      f.flash = { act: 'gas', t: this.t };
      this.hooks.haptic?.(8);
    } else if (b && (f.h.ferry || f.h.isle)) {
      // (Island City: ▲, and on along the road to the next stop.)
      if (b.act !== 'go' || !this.can('go')) return;
      f.h.isle.go = true;
      f.flash = { act: 'go', t: this.t };
      this.hooks.sfx?.('tap');
      this.tell('Let’s go!');
    } else if (b && f.ride) {
      // (Flying: ◀ or ▶ held, turning that way for as long as it's held.)
      if (!this.can(b.act)) return;
      f.hold = { id: e.pointerId, act: b.act };
      f.h.trip.turn = b.act === 'left' ? -1 : 1;
      f.flash = { act: b.act, t: this.t };
      this.capture(e.pointerId);
      this.hooks.sfx?.('tap');
    } else if (b) this.choose(b.act);
    else if (f.ride && this.can('left')) {
      // (Riding, and it can be steered: a finger on the view takes the
      // wheel -- held still, on as it's going.)
      this.capture(e.pointerId);
      f.helm = { id: e.pointerId, sx };
      f.h.trip.turn = 0;
    } else {
      this.capture(e.pointerId);
      f.drag = { id: e.pointerId, sx, look: f.look, moved: false };
    }
  }

  // The steering wheel turned to angle a (radians; left negative): turned
  // well over, the way you'll turn at the next corner (if there's a turn
  // that way there) -- and, held, back to the middle, straight on. It
  // always turns, whether or not there's a way to go that way.
  steerTo(a) {
    const f = this.fp;
    f.steerA = a;
    const want = a < -0.35 ? 'left' : a > 0.35 ? 'right' : null;
    if (want === f.steer?.way) return;
    if (f.steer) f.steer.way = want;
    if (want ? this.can(want) && f.intent !== want : f.intent !== null) {
      f.intent = want;
      this.plan(f);
      f.flash = { act: want || 'wheel', t: this.t };
      this.hooks.sfx?.('tap');
      this.tell({ left: 'Left!', right: 'Right!' }[want] || 'Straight on!');
    }
  }

  // What a button would do now -- at once -- if anything: start you off,
  // or change the way you go at the corner coming up.
  can(act) {
    const f = this.fp;
    const h = f.h;
    if (f.ride) return (act === 'left' || act === 'right') && h.kind === 'plane' && this.steerable(h);
    if (h.ferry || h.isle) return (act === 'lamp' || act === 'horn') || (act === 'go' && !!h.isle && !h.isle.go && h.pause <= 0 && !h.deliver && !!(this.targetPlace(h) || this.isleFree(h)));
    // Driving: the lights and the horn, always; the gas, unless you're busy
    // with a job (out of the cab, say); ◀ or ▶, the way to turn at the
    // corner coming up -- if it's a different way from straight on (or to
    // change your mind: press it again for straight on).
    if (h.kind !== 'walker' && !this.pedal) {
      // The simple buttons: only stopped -- at the line, which way through
      // the corner; anywhere else, ▲ on to the corner. (The lights and the
      // horn, up on the windshield, always.) Held up behind a car: ▲ is the
      // horn too.
      if (act === 'lamp' || act === 'horn') return true;
      if (h.pause > 0 || h.deliver) return false;
      const o = f.options;
      const way = act === 'go' ? 'straight' : act;
      if (f.go && this.honkable(h)) return act === 'go';
      return !f.go && (f.atCorner && o ? way === 'straight' || o[way] !== o.straight : act === 'go');
    }
    if (h.kind !== 'walker') {
      if (act === 'lamp' || act === 'horn' || act === 'wheel') return true;
      if (h.pause > 0 || h.deliver) return false;
      if (act === 'gas') return true;
      if (act !== 'left' && act !== 'right') return false;
      const o = f.options;
      return !!o && (f.intent === act || o[act] !== o.straight);
    }
    if (h.pause > 0 || h.deliver) return false;
    const o = f.options;
    const way = act === 'go' ? 'straight' : act;
    if (!o) return act === 'go' && !f.go;
    if (f.go) return o[way] !== o.now;
    return way === 'straight' || o[way] !== o.straight;
  }

  // Driving, and there's a fire (not yet being put out) or a robber on the
  // loose: a big button for each, top right, to be the driver of the fire
  // engine or the police car instead. [{ h, icon, color, x, y, r }]
  emergencies() {
    const f = this.fp;
    if (!f) return [];
    const out = [];
    const add = (kind, icon, color) => {
      const h = this.helpers.find((m) => m.kind === kind);
      if (h && f.h !== h && this.targetPlace(h)) out.push({ h, icon, color });
    };
    if (this.fire && this.fire.douse === null) add('fire', '🚒', '#d62828');
    if (this.robber) add('police', '🚓', '#1d4e89');
    if (this.town.jobs.some((j) => j.helper === 'ambulance' && !this.done.has(j.i))) add('ambulance', '🚑', '#e63946');
    return out.map((q, k) => ({ ...q, x: this.W - 62, y: 150 + k * 112, r: 46 }));
  }

  // The headlight switch, top left of the windshield (driving, not walking
  // the dog): { x, y, r }.
  lampButton() {
    if (!this.fp || this.fp.h.kind === 'walker' || this.fp.ride) return null;
    return this.pedal ? this.carPads.find((q) => q.act === 'lamp') : { act: 'lamp', x: 54, y: 150, r: 36 };
  }

  // Driving with the pedals (the steering wheel and the gas), not the
  // simple buttons (◀ ▲ ▶, a block at a time)?
  usePedals() {
    return !!this.pedal && !!this.fp && this.fp.h.kind !== 'walker' && !this.fp.ride;
  }

  // Simple buttons or pedals: yours to choose (the switch in the top bar).
  // Changed while driving: stopped, nothing chosen, ready to go again.
  setPedal(on) {
    this.pedal = on;
    const f = this.fp;
    if (!f) return;
    Object.assign(f, { gas: null, steer: null, steerA: 0, go: false, intent: null, v: 0 });
    this.plan(f);
  }

  // Is it dark out (night, or nearly)?
  dark() {
    return light(this.clock).bright < 0.45;
  }

  // The buttons along the bottom, for what you're in.
  padList() {
    // (On the ferry, or Island City: just ▲, on to the next stop.)
    if (this.fp?.h.ferry || this.fp?.h.isle) return this.pads.filter((q) => q.act === 'go');
    // (Riding: nothing to press in the helicopter -- in the airplane, ◀ and
    // ▶ to steer: always there, faded till it can be steered.)
    if (this.fp?.ride) return this.fp.h.kind === 'plane' ? this.pads.filter((q) => q.act !== 'go') : [];
    return this.usePedals() ? this.carPads : this.pads;
  }

  // Every button there is to press in the driver's seat: along the bottom,
  // and (with the simple buttons) the headlights and the horn up on the
  // windshield.
  seatButtons() {
    const list = this.padList();
    if (this.fp?.ride) return list;
    // (Walking the dog, at the park: the ball, big, in the middle.)
    if (this.fp?.h.kind === 'walker') return this.canFetch(this.fp.h) ? [{ act: 'ball', x: this.W / 2, y: this.seatH * 0.6, r: 48 }, ...list] : list;
    return this.usePedals() || this.fp?.h.kind === 'walker' ? list : [this.lampButton(), this.hornButton(), ...list];
  }

  // Is (sx, sy) on button q? (Round, or the pedal's rectangle -- and a
  // little round each, for a small finger.)
  onPad(q, sx, sy) {
    if (q.w) return Math.abs(sx - q.x) < q.w / 2 + 10 && Math.abs(sy - q.y) < q.h / 2 + 8;
    return Math.hypot(q.x - sx, q.y - sy) < q.r + 10;
  }

  // The horn, under the headlight switch: there all the time you're
  // driving (not walking the dog), and every press honks. { x, y, r }
  hornButton() {
    if (!this.fp || this.fp.h.kind === 'walker' || this.fp.ride) return null;
    return this.pedal ? this.carPads.find((q) => q.act === 'horn') : { act: 'horn', x: 54, y: 252, r: 42 };
  }

  // Beep! Your horn: heard at once (the horn for what you're driving), and
  // the cars ahead make way for a while -- pulling over, so you can drive
  // down the middle -- and a helper parked in front of you with nothing to
  // do drives off out of the way.
  honk(act = 'horn') {
    const f = this.fp;
    const h = f.h;
    h.honk = this.t + HONK;
    f.flash = { act, t: this.t };
    this.hooks.sfx?.('honk', h.kind);
    this.hooks.haptic?.(15);
    const idle = (o) => this.helpers.includes(o) && o !== h && !o.path.length && !(o.pause > 0) && !o.deliver;
    // (The one at the front of whatever's holding you up...)
    const seen = new Set([h]);
    let o = h.blocker;
    while (o?.blocker && !seen.has(o.blocker)) {
      seen.add(o);
      o = o.blocker;
    }
    if (o && idle(o)) this.budge(o);
    // (...and any parked just ahead, in your way.)
    const a = h.head ?? Math.atan2(h.dir.y, h.dir.x);
    for (const m of this.helpers) {
      if (m.kind === 'walker' || !idle(m)) continue;
      const along = (m.x - h.x) * Math.cos(a) + (m.y - h.y) * Math.sin(a);
      const across = Math.abs((m.x - h.x) * Math.sin(a) - (m.y - h.y) * Math.cos(a));
      if (along > 0 && along < 1.6 && across < 0.45) this.budge(m);
    }
  }

  // The headlight switch: a lamp with its beams -- lit, and glowing, when on.
  // The horn button: round, white, the horn on it -- flashing yellow as it
  // honks, and glowing when you're held up behind a car (press me!).
  drawHorn(q) {
    const { g } = this;
    const f = this.fp;
    const flash = f.flash && ['horn', 'tap', 'go'].includes(f.flash.act) ? Math.max(0, 1 - (this.t - f.flash.t) / 0.5) : 0;
    const ask = f.go && this.honkable(f.h) ? 0.35 + 0.35 * Math.sin(this.t * 8) : 0;
    if (flash || ask) {
      g.fillStyle = `rgba(255,200,0,${Math.max(ask, 0.3 + 0.6 * flash)})`;
      g.beginPath();
      g.arc(q.x, q.y, q.r + 8 + flash * 6, 0, Math.PI * 2);
      g.fill();
    }
    const r = q.r * (1 - 0.08 * flash);
    g.fillStyle = '#ffffff';
    g.strokeStyle = '#f4a261';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(q.x, q.y, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.font = `${Math.round(r * 1.05)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    emoji(g, '📣', q.x, q.y + 2);
  }

  // The steering wheel along the bottom: a wheel in the colour of what
  // you're driving, turned by your thumb (and springing back to the
  // middle); either side of it a little arrow, lit up yellow for the way
  // you're turning at the next corner -- glowing, the way to the job.
  drawWheel(q) {
    const { g } = this;
    const f = this.fp;
    const glow = 0.5 + 0.5 * Math.sin(this.t * 8);
    for (const way of ['left', 'right']) {
      const side = way === 'left' ? -1 : 1;
      const x = q.x + side * (q.r + 13);
      const chosen = f.intent === way;
      const hint = !chosen && f.hint === way && this.can(way);
      if (hint) {
        g.fillStyle = `rgba(255,200,0,${0.3 + 0.4 * glow})`;
        g.beginPath();
        g.arc(x, q.y, 13, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = chosen ? '#ffb703' : this.can(way) ? '#1d3557' : 'rgba(29,53,87,0.25)';
      g.beginPath();
      g.moveTo(x + side * 9, q.y);
      g.lineTo(x - side * 5, q.y - 10);
      g.lineTo(x - side * 5, q.y + 10);
      g.closePath();
      g.fill();
    }
    const flash = f.flash && ['left', 'right', 'wheel'].includes(f.flash.act) ? Math.max(0, 1 - (this.t - f.flash.t) / 0.4) : 0;
    if (f.steer || flash) {
      g.fillStyle = `rgba(255,200,0,${Math.max(f.steer ? 0.25 : 0, flash * 0.7)})`;
      g.beginPath();
      g.arc(q.x, q.y, q.r + 7, 0, Math.PI * 2);
      g.fill();
    }
    g.save();
    g.translate(q.x, q.y);
    g.rotate(f.steerA || 0);
    g.strokeStyle = '#1b1b1b';
    g.lineWidth = 9;
    g.beginPath();
    g.arc(0, 0, q.r - 5, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = 7;
    g.beginPath();
    for (const a of [Math.PI, 0, Math.PI / 2]) {
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * (q.r - 5), Math.sin(a) * (q.r - 5));
    }
    g.stroke();
    g.fillStyle = COLORS[f.h.kind] || '#555';
    g.strokeStyle = '#1b1b1b';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, q.r * 0.3, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // (A mark at the top, to see it turn.)
    g.fillStyle = '#ffd166';
    g.beginPath();
    g.arc(0, -(q.r - 5), 5, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // The gas pedal: a tall green pedal with ridges across it -- pressed
  // down (a little smaller, darker) while your finger's on it.
  drawGas(q) {
    const { g } = this;
    const on = this.fp.gas != null;
    const s = on ? 0.93 : 1;
    const w = q.w * s;
    const h = q.h * s;
    const x = q.x - w / 2;
    const y = q.y - h / 2 + (on ? 3 : 0);
    if (on) {
      g.fillStyle = 'rgba(46,204,113,0.35)';
      g.beginPath();
      g.roundRect(x - 8, y - 8, w + 16, h + 16, 20);
      g.fill();
    }
    g.fillStyle = on ? '#1e9e57' : '#2ecc71';
    g.strokeStyle = '#1d3557';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x, y, w, h, 14);
    g.fill();
    g.stroke();
    g.strokeStyle = on ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.22)';
    g.lineWidth = 4;
    g.lineCap = 'round';
    for (let k = 1; k <= 5; k++) {
      const ry = y + (h * k) / 6;
      g.beginPath();
      g.moveTo(x + w * 0.24, ry);
      g.lineTo(x + w * 0.76, ry);
      g.stroke();
    }
    g.lineCap = 'butt';
  }

  drawLamp(q) {
    const { g } = this;
    const on = !!this.headlights;
    // (Dark, and off: glowing -- press me!)
    if (!on && this.dark()) {
      g.fillStyle = `rgba(255,200,0,${0.35 + 0.35 * Math.sin(this.t * 8)})`;
      g.beginPath();
      g.arc(q.x, q.y, q.r + 9, 0, Math.PI * 2);
      g.fill();
    }
    if (on) {
      g.fillStyle = 'rgba(255,209,102,0.45)';
      g.beginPath();
      g.arc(q.x, q.y, q.r + 8, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = on ? '#fff7d6' : '#ffffff';
    g.strokeStyle = on ? '#f4a261' : '#8d99ae';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(q.x, q.y, q.r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    // (The lamp: a D, and its beams going off to the right.)
    const s = q.r / 36;
    const ink = on ? '#e76f51' : '#6c757d';
    g.fillStyle = ink;
    g.strokeStyle = ink;
    g.beginPath();
    g.moveTo(q.x - 4 * s, q.y - 14 * s);
    g.quadraticCurveTo(q.x - 22 * s, q.y - 14 * s, q.x - 22 * s, q.y);
    g.quadraticCurveTo(q.x - 22 * s, q.y + 14 * s, q.x - 4 * s, q.y + 14 * s);
    g.closePath();
    g.fill();
    g.lineWidth = 3.5 * s;
    g.lineCap = 'round';
    for (const dy of [-10, -3.5, 3.5, 10]) {
      g.beginPath();
      g.moveTo(q.x + 2 * s, q.y + dy * s);
      g.lineTo(q.x + 18 * s, q.y + dy * s + (on ? dy * 0.25 : 0) * s);
      g.stroke();
    }
    g.lineCap = 'butt';
  }

  // Out of this seat and into another helper's.
  switchTo(h) {
    this.leave();
    this.enter(h);
  }

  // The big buttons for a fire or a robber, pulsing.
  drawEmergencies() {
    const { g } = this;
    for (const q of this.emergencies()) {
      const pulse = 0.5 + 0.5 * Math.sin(this.t * 6);
      g.fillStyle = `rgba(255,200,0,${0.35 + 0.4 * pulse})`;
      g.beginPath();
      g.arc(q.x, q.y, q.r + 8 + pulse * 4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.strokeStyle = q.color;
      g.lineWidth = 6;
      g.beginPath();
      g.arc(q.x, q.y, q.r, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.font = `${Math.round(q.r * 1.1)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      emoji(g, q.icon, q.x, q.y + 2);
    }
  }

  // Held up behind a car (not a light, or someone crossing), and not
  // honking already?
  honkable(h) {
    return (h.wait === 'car' || h.wait === 'turn') && !(this.t < (h.honk ?? -1));
  }

  // Is a press now the way at the corner coming up? (Not, driving, till
  // you're stopped at it.)
  choosing() {
    const f = this.fp;
    return !!f.options && (f.h.kind === 'walker' || f.atCorner || this.usePedals());
  }

  // A button pressed (act: 'go', 'left' or 'right'): if it does anything
  // (see can), do it now.
  choose(act) {
    const f = this.fp;
    this.plan(f);
    if (!this.can(act)) return false;
    // The simple buttons, held up behind a car: ▲ honks (the cars ahead
    // pull over, and on you go).
    if (f.h.kind !== 'walker' && !this.pedal && f.go && this.honkable(f.h)) {
      this.honk(act);
      return true;
    }
    // With the pedals: ◀ or ▶ (the steering wheel) is the way you'll turn
    // at the next corner (lit, till you've turned) -- or, pressed again,
    // straight on after all.
    if (this.usePedals()) {
      f.intent = f.intent === act ? null : act;
      this.plan(f);
      f.flash = { act, t: this.t };
      this.hooks.sfx?.('tap');
      this.tell({ left: 'Left!', right: 'Right!' }[f.intent] || 'Straight on!');
      return true;
    }
    const way = this.choosing() ? { go: 'straight', left: 'left', right: 'right' }[act] : null;
    f.go = true;
    // (Walking on from the park: no more fetch, home next.)
    f.h.atPark = false;
    if (way) f.intent = way;
    this.plan(f);
    f.flash = { act, t: this.t };
    this.hooks.sfx?.('tap');
    this.tell({ left: 'Left!', right: 'Right!', straight: 'Straight on!' }[way] || 'Let’s go!');
    return true;
  }

  // A job picked from the tray: its helper's next (if it can be, now), its
  // button bouncing and the camera on it a moment; and said.
  pick(j) {
    const h = this.helpers.find((m) => m.id === j.helper);
    if (!h || this.done.has(j.i) || this.won) {
      this.hooks.sfx?.('tap');
      return;
    }
    if (canDo(this.town, h, j, this.done)) h.chosen = j.i;
    this.hint = { h, t: this.t };
    this.peek = { h, t: 2.5 };
    this.manual = 0;
    this.idle = 0;
    this.prompt = 10;
    h.hop = 1;
    this.hooks.sfx?.('tap');
    this.tellJob(h);
  }

  // Where a building's sign is (the shop's apple, the café's cone): [x, y,
  // z] in the town.
  signOf(p) {
    const h = Math.atan2(p.door.y - p.y, p.door.x - p.x);
    return [p.x + 0.5 + Math.cos(h) * 0.39, p.y + 0.5 + Math.sin(h) * 0.39, 0.47];
  }

  // The shop or café whose sign is under the finger at (sx, sy), if any.
  signAt(view, sx, sy) {
    for (const p of this.town.places) {
      if (p.kind !== 'shop' && p.kind !== 'cafe') continue;
      const [x, y, z] = this.signOf(p);
      if (view instanceof I.Eye && !view.sees(x, y)) continue;
      const at = view.at(x, y, z);
      if (at && Math.hypot(at[0] - sx, at[1] - sy) < Math.max(26, Math.min(90, view.scale(x, y, z) * 0.3))) return p;
    }
    return null;
  }

  // Is a helper waiting to be started on its next job (its button showing)?
  ready(h) {
    return !this.won && !this.fp && !h.path.length && h.pause <= 0 && !h.deliver && !h.fetch && !h.ferry && !h.isle?.go && (!!this.targetPlace(h) || (!!h.isle && !!this.isleFree(h)));
  }

  // Has a helper started on its job (so where it's going shows)?
  started(h) {
    return this.fp?.h === h || (h.path.length > 0 && !h.budging) || h.pause > 0 || !!h.deliver;
  }

  // Off on its next job: by itself (the early levels) -- or you're its
  // driver.
  start(h) {
    h.hop = 1;
    if ((h.kind === 'fire' || h.kind === 'police' || h.kind === 'ambulance') && !this.drive) this.hooks.sfx?.('siren', h.kind);
    if (this.hint?.h === h) this.hint = null;
    this.idle = 0;
    this.prompt = 6;
    // (The airplane, its trip done -- or none today: off again, for fun.)
    // (What it's off to do, said -- in the seat, as you get in.)
    if (this.drive) this.enter(h);
    else {
      this.hooks.say?.(this.startLine(h));
      this.send(h);
      this.focus = h;
      this.manual = 0;
    }
  }

  // ------------------------------------------------------ things to do

  // Something to do, chosen (from the bar along the bottom, or a helper
  // tapped): its jobs, for its helper -- unless it's at it already. Every
  // lot built on: they're cleared, to build again; the tower finished: a
  // new one, from the hole up. Fire and robbers happen there and then.
  // Returns the helper (or null).
  startActivity(id) {
    const h = this.helpers.find((m) => m.id === helperFor(id, this.towerNow));
    if (!h) return null;
    if (this.busyWith(h)) return h;
    if (id === 'fire') {
      if (!this.fire) this.ignite(shuffle(this.town.places.filter((p) => p.kind === 'home'), this.rand)[0].id);
      return h;
    }
    if (id === 'robber') {
      if (!this.robber) this.robbery(['shop', 'cafe', 'bank'][Math.floor(this.rand() * 3)]);
      return h;
    }
    if (id === 'build' && !LOTS.some((l) => this.place(l).kind === 'lot')) {
      for (const l of LOTS) {
        this.place(l).kind = 'lot';
        delete this.stage[l];
      }
      this.save();
    }
    if (id === 'tower' && this.towerNow >= TOWER) {
      this.towerNow = 0;
      this.save();
      return this.startActivity('tower');
    }
    const jobs = newJobs(this.town, id, this.towerNow, this.rand);
    if (!jobs) return null;
    const run = ++this.runs;
    for (const j of jobs) this.town.jobs.push({ ...j, act: id, run, i: this.town.jobs.length });
    return h;
  }

  // The jobs of everything under way (each activity's, done or not, till
  // it's all done; a fire's, a robber's, till they're dealt with).
  activeJobs() {
    const on = new Set(this.town.jobs.filter((j) => !this.done.has(j.i)).map((j) => j.run ?? `x${j.i}`));
    return this.town.jobs.filter((j) => on.has(j.run ?? `x${j.i}`));
  }

  // Has a helper jobs still to do?
  busyWith(h) {
    return this.town.jobs.some((j) => j.helper === h.id && !this.done.has(j.i));
  }

  // An activity chosen: started, and off its helper goes (driving: into its
  // seat) -- or, at it already, a look at it.
  tapActivity(id) {
    const h = this.startActivity(id);
    if (!h) {
      this.hooks.sfx?.('tap');
      return;
    }
    if (this.fp) {
      this.takeOver(h);
      return;
    }
    if (this.ready(h)) this.start(h);
    else {
      h.hop = 1;
      this.focus = h;
      this.manual = 0;
      this.peek = { h, t: 2 };
      this.hooks.sfx?.('tap');
    }
  }

  // What's been built, kept: the lots built on, and how far along the tower
  // is -- for the next visit.
  save() {
    this.hooks.onSave?.({ built: LOTS.filter((l) => this.place(l).kind === 'home').length, tower: this.towerNow });
  }

  // The airplane can go off to Island City again (as often as you like):
  // home, nothing it has to do, in the day.
  canFly(h) {
    return h.kind === 'plane' && !h.trip && h.pause <= 0 && !this.targetPlace(h) && !this.night && !this.won;
  }

  // Into the seat of h, whatever you're in now -- from the picker, or a job
  // tapped along the top. (The airplane with nothing to do: off again.)
  takeOver(h) {
    this.picker = false;
    if (this.fp?.h === h) {
      this.hooks.sfx?.('tap');
      return;
    }
    // (Nothing to do: its activity, started -- the family's car excepted,
    // yours to drive about as you like.)
    if (!this.busyWith(h) && h.kind !== 'family') {
      const id = activityOf(h.id);
      if (id) this.startActivity(id);
    }
    if (this.fp) this.leave();
    this.enter(h);
  }

  // Who you could be, in the picker: everyone (the building site's
  // excavator or steel truck, whichever's needed now).
  choosable() {
    const site = helperFor('tower', this.towerNow);
    return this.helpers.filter((h) => (h.id !== 'digger' && h.id !== 'steel') || h.id === site || this.busyWith(h) || this.fp?.h === h);
  }

  // The buttons over the helpers waiting to start, where they are on the
  // screen: { h, x, y, r, icon, edge (which way the helper is, for one
  // that's off the screen: its button kept in view at the edge) }.
  goButtons() {
    if (this.fp) return [];
    const { view } = this;
    const r = clamp(view.k * 0.3, 20, 30);
    return this.helpers.filter((h) => this.ready(h)).map((h) => {
      const at = view.at(h.x, h.y, (h.z || 0) + (h.kind === 'walker' ? 0.55 : 0.7));
      if (!at) return null;
      const b = { h, x: at[0], y: at[1] - r - 10, r, icon: this.targetPlace(h) ? this.nextIcon(h) : h.kind === 'family' ? '⛴️' : '✈️', edge: null };
      const m = r + 8;
      const x = clamp(b.x, m, this.W - m);
      const y = clamp(b.y, m, this.viewH - m - 10);
      if (x !== b.x || y !== b.y) {
        const d = Math.hypot(b.x - x, b.y - y);
        b.edge = { x: (b.x - x) / d, y: (b.y - y) / d };
        [b.x, b.y] = [x, y];
      }
      return b;
    }).filter(Boolean);
  }

  // ------------------------------------------------------------- fetch

  // At the park with the dog, the walk done (waiting to go home): throw the
  // ball? (As often as you like -- then home.)
  // (Walking the dog yourself, the way on ahead is always planned: stopped
  // there will do.)
  canFetch(h) {
    const still = !h.path.length || (this.fp?.h === h && !this.fp.go);
    return h.kind === 'walker' && !!h.atPark && still && h.pause <= 0 && !h.deliver && !h.fetch && !this.won && !this.night;
  }

  // The ball button, from above: beside the dog walker in the park.
  fetchButton() {
    if (this.fp) return null;
    const h = this.helpers.find((m) => this.canFetch(m));
    const at = h && this.view.at(h.x, h.y, 0.2);
    if (!at) return null;
    const r = clamp(this.view.k * 0.3, 22, 32);
    return { h, x: clamp(at[0] + r * 2.3, r + 8, this.W - r - 8), y: clamp(at[1] + r * 0.4, r + 8, this.viewH - r - 18), r };
  }

  // Where the dog is beside its walker (at the walker's right, as drawn),
  // and the model origin that puts a dog's middle at (x, y), heading a.
  static dogSpot(x, y, a) {
    return { x: x + Math.cos(a) * 0.24 - Math.sin(a) * 0.14, y: y + Math.sin(a) * 0.24 + Math.cos(a) * 0.14 };
  }

  static dogOrigin(x, y, a) {
    return { x: x - (Math.cos(a) * 0.24 - Math.sin(a) * 0.14), y: y - (Math.sin(a) * 0.24 + Math.cos(a) * 0.14) };
  }

  // Throw! The ball flies off across the park; the dog runs after it,
  // picks it up, and brings it back.
  throwBall(h) {
    const park = this.place('park');
    const from = Play.dogSpot(h.x, h.y, h.head ?? 0);
    // (A good long throw: the furthest of a few spots in the park -- not in
    // the pond. Walking the dog yourself, one you can see from where you
    // are: no tree in the way.)
    const spot = () => ({ x: park.x + 0.3 + Math.random() * ((park.w || 1) - 0.6), y: park.y + 0.3 + Math.random() * ((park.h || 1) - 0.6) });
    const far = (q) => Math.hypot(q.x - from.x, q.y - from.y);
    const dry = (q) => Math.hypot(q.x - park.x - PARK_POND.x, q.y - park.y - PARK_POND.y) > PARK_POND.r + 0.15 && PARK_TREES.every(([tx, ty]) => Math.hypot(q.x - park.x - tx, q.y - park.y - ty) > 0.3);
    const eye = { x: h.x - Math.cos(h.head ?? 0) * 0.14, y: h.y - Math.sin(h.head ?? 0) * 0.14 };
    const clear = (q) => PARK_TREES.every(([tx, ty, size]) => {
      // (How near the line from your eye to it the tree is.)
      const [ax, ay] = [q.x - eye.x, q.y - eye.y];
      const [bx, by] = [park.x + tx - eye.x, park.y + ty - eye.y];
      const u = clamp((ax * bx + ay * by) / (ax * ax + ay * ay || 1), 0, 1);
      return Math.hypot(bx - ax * u, by - ay * u) > 0.32 * size;
    });
    const spots = Array.from({ length: 30 }, spot).filter(dry);
    const seen = this.fp?.h === h ? spots.filter(clear) : [];
    const pool = seen.length ? seen : spots.slice(0, 5);
    const to = pool.length ? pool.reduce((p, q) => (far(q) > far(p) ? q : p)) : spot();
    const run = Math.hypot(to.x - from.x, to.y - from.y) / 2.4;
    const fly = 0.9;
    const out = Math.max(fly + 0.15, run);
    // (Walking the dog yourself: a moment first to turn and look where
    // it's going -- then you watch it fly, and the dog run for it.)
    const aim = this.fp?.h === h ? FETCH_AIM : 0;
    h.fetch = { t: -aim, from, to, fly, out, grab: 0.35, back: Math.max(0.5, run) };
    h.fetch.total = out + h.fetch.grab + h.fetch.back;
    h.pause = h.fetch.total + aim;
    this.hooks.sfx?.('pop');
    this.hooks.haptic?.(15);
    this.hooks.say?.('Fetch!');
  }

  // Where the ball and the dog are, playing fetch.
  fetchAt(f) {
    const lerp = (a, b, u) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
    const face = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
    const t = Math.max(0, f.t);
    let dog;
    if (t < f.out) dog = { ...lerp(f.from, f.to, Math.min(1, t / f.out)), head: face(f.from, f.to), walking: true };
    else if (t < f.out + f.grab) dog = { ...f.to, head: face(f.from, f.to), walking: false };
    else dog = { ...lerp(f.to, f.from, Math.min(1, (t - f.out - f.grab) / f.back)), head: face(f.to, f.from), walking: true };
    let ball;
    if (t < f.fly) ball = { ...lerp(f.from, f.to, t / f.fly), z: 0.25 + Math.sin(Math.PI * (t / f.fly)) * 0.7 - 0.22 * (t / f.fly) };
    else if (t < f.out + f.grab * 0.5) ball = { ...f.to, z: 0 };
    else ball = { x: dog.x + Math.cos(dog.head) * 0.12, y: dog.y + Math.sin(dog.head) * 0.12, z: 0.1 };
    return { dog, ball };
  }

  // Is the mixer's next load for a roof (wood and tiles, not concrete)?
  forRoof(h) {
    const j = this.nextOf(h);
    return j?.kind === 'build' && j.stage === 3;
  }

  // The picture of a helper's next job (on its button).
  nextIcon(h) {
    if (h.kind === 'mixer' && !h.loaded) return this.forRoof(h) ? '🪵' : '🪣';
    const j = this.nextOf(h);
    if (!j) return h.fun != null ? FUN_ICONS[h.fun] : '⛴️';
    return j.kind === 'build' && j.stage === 3 ? '🏠' : ICONS[j.kind];
  }

  // Says something (but not the same thing again straight away).
  tell(line) {
    if (line === this.told && this.t - this.toldT < 1.5) return;
    this.told = line;
    this.toldT = this.t;
    this.hooks.say?.(line);
  }

  // Into the driver's seat of a helper (or the dog walker's shoes).
  enter(h) {
    this.touches.clear();
    this.pinch = null;
    this.picker = false;
    // (The helicopter and the airplane fly themselves: you ride along, in
    // the cockpit, looking out.)
    const ride = h.kind === 'heli' || h.kind === 'plane';
    if (!ride) {
      h.path = [];
      h.budging = false;
    }
    this.fp = { h, ride, go: false, v: 0, intent: null, hint: null, head: h.head, look: 0, lookT: 0, drag: null, away: 0, out: null, wheel: 0, done: 0, wait: null, held: null, waited: 0, last: h.kind === 'walker' ? h.node : h.tile };
    this.focus = h;
    if (h.kind === 'fire' || h.kind === 'police' || h.kind === 'ambulance') this.hooks.sfx?.('siren', h.kind);
    else this.hooks.sfx?.(h.kind === 'walker' ? 'pop' : ride ? 'whoosh' : 'honk', h.kind);
    this.hooks.say?.(this.startLine(h) || 'Let’s go!');
    // (On the ferry, or Island City: it's where it is.)
    if (h.ferry || h.isle) return;
    if (ride) {
      // (Off it goes, if it's not on its way already.)
      if (!h.trip && !h.path.length && h.pause <= 0 && this.targetPlace(h)) this.send(h);
      return;
    }
    // Already there (the mixer parked at the yard, say): the job's done
    // here and now -- not off round the block and back to do it.
    const p = this.targetPlace(h);
    if (!p) return;
    if (h.kind === 'walker') {
      if (h.node === this.spot.get(p.id)) this.reached(h, h.node);
    } else if (p.doors.some((d) => d.x === h.tile.x && d.y === h.tile.y)) this.arrive(h, h.tile);
  }

  // The steering wheel. On: straight into a driver's seat -- the one you're
  // watching at it (on its way, on a job, flying, at the park with the dog),
  // if any; else the one you last got out of, if it's still got work to do;
  // or the helper the town's suggesting (its button bouncing), the one being
  // watched, or any with a job. Off: back out to the town (and it's
  // remembered which).
  setDrive(on) {
    this.drive = on;
    if (!on) {
      if (this.fp) this.leave();
      return;
    }
    if (this.fp || this.won || this.night) return;
    const works = (h) => !!h && this.helpers.includes(h) && !!this.targetPlace(h);
    // (Watching one at it -- on its way, on a job, up in the airplane, the
    // dog at the park: into that one, first of all. The one you're
    // watching, or any that's busy.)
    const busy = (h) => !!h && this.helpers.includes(h) && ((h.path.length > 0 && !h.budging) || h.pause > 0 || !!h.deliver || !!h.trip || !!h.fetch || !!h.ferry || !!h.isle?.go || (h.kind === 'walker' && !!h.atPark));
    const now = [this.focus, ...this.helpers].find((x) => busy(x) && (works(x) || !!x.trip));
    // (Nothing to do anywhere: the family's car, to drive about.)
    const h = now || [this.lastFp, this.hint?.h, this.focus, ...this.helpers.filter((x) => this.ready(x)), ...this.helpers].find(works) || this.helpers.find((x) => x.kind === 'family');
    if (!h) return;
    if (this.hint?.h === h) this.hint = null;
    this.idle = 0;
    this.enter(h);
  }

  // Back out to the town (the helper stops at the next street tile).
  leave() {
    const h = this.fp.h;
    this.touches.clear();
    this.pinch = null;
    this.lastFp = h;
    const ride = this.fp.ride;
    if (h.trip) h.trip.turn = null;
    this.fp.helm = null;
    this.fp = null;
    this.picker = false;
    if (ride) {
      // (Flying: it flies on by itself.)
    } else if (h.kind === 'walker') h.path = h.path.slice(0, 1);
    else h.path = isJunction(h.path[0]?.x, h.path[0]?.y) ? h.path.slice(0, 2) : h.path.slice(0, 1);
    Object.assign(this.cam, { x: h.x, y: h.y, k: this.kIn });
    this.calm = 0;
    this.manual = 0;
  }

  // A quarter turn of the town (dir 1: clockwise).
  turn(dir) {
    this.rot += dir;
    this.spin = { from: this.view.yaw, to: this.rot, t: 0 };
    this.hooks.sfx?.('tap');
  }

  // ------------------------------------------------------ driving yourself

  // Driving the family's car on the ferry, or on Island City: the ferry
  // takes it across by itself; on the island, ▲ and it drives along the
  // road to the next stop (and stops there). The camera follows the car,
  // out of it to watch them go in for dinner.
  isleSteer(dt) {
    const f = this.fp;
    const h = f.h;
    if (h.deliver) f.out = h.deliver.cam;
    f.away = clamp(f.away + (h.deliver ? dt : -dt) / 0.8, 0, 1);
    f.head = h.head;
    f.route = [];
    f.go = !!h.isle?.go;
    f.engine = h.isle?.go || h.ferry?.phase === 'board' || h.ferry?.phase === 'off' ? 0.45 : 0.12;
    if (!f.drag && f.look) {
      f.lookT += dt;
      if (f.lookT > 1) f.look = Math.abs(f.look) < 0.01 ? 0 : f.look * (1 - Math.min(1, dt * 3));
    }
  }

  // Riding in the helicopter or the airplane: it flies itself (the
  // helicopter on to its next job by itself too); the camera out of the
  // cockpit for someone getting in or out, as on a delivery; the engine
  // with it; back out to the town a moment after it's done.
  rideAlong(dt) {
    const f = this.fp;
    const h = f.h;
    if (h.deliver) f.out = h.deliver.cam;
    f.away = clamp(f.away + (h.deliver ? dt : -dt) / 0.8, 0, 1);
    const busy = h.pause > 0 || !!h.deliver || !!h.trip;
    if (h.kind === 'heli' && !busy && !h.path.length && this.targetPlace(h)) this.send(h);
    const flying = h.kind === 'plane' ? !!h.trip && (h.z > 0.01 || h.trip.k > 1) : !!h.flying;
    // (Up in the airplane, and yours to steer: say so -- once a trip.)
    if (h.kind === 'plane' && h.trip && !h.trip.told && this.steerable(h)) {
      h.trip.told = true;
      this.tell('Steer left or right!');
    }
    f.engine = flying ? 0.35 + 0.35 * clamp((h.z || 0) / 2, 0, 1) : 0.12;
    // (The yoke, leaning into a turn.)
    const turn = Math.atan2(Math.sin(h.head - f.head), Math.cos(h.head - f.head)) / Math.max(dt, 1e-3);
    f.head = h.head;
    // (Held -- ◀ ▶ or a finger: the wheel turned just as far as that.)
    const held = h.trip?.turn;
    f.wheel += ((held != null ? held * 0.6 : clamp(turn * 0.35, -0.6, 0.6)) - f.wheel) * Math.min(1, dt * (held != null ? 10 : 4));
    if (!busy && !h.path.length && !this.targetPlace(h)) {
      f.done += dt;
      if (f.done > 2) this.leave();
    } else f.done = 0;
    if (!f.drag && f.look) {
      f.lookT += dt;
      if (f.lookT > 1) f.look = Math.abs(f.look) < 0.01 ? 0 : f.look * (1 - Math.min(1, dt * 3));
    }
  }

  fpSteer(dt) {
    const f = this.fp;
    const h = f.h;
    const busy = h.pause > 0 || !!h.deliver;
    // (A little slower than they go by themselves: time to look about, and
    // to turn.)
    // (The camera out of the cab for a delivery -- and back in.)
    if (h.deliver || h.spray) f.out = (h.deliver || h.spray).cam;
    f.away = clamp(f.away + ((h.deliver && !this.asking(h)) || h.spray ? dt : -dt) / 0.8, 0, 1);
    if (!this.usePedals()) {
      // Walking, or the simple buttons: going (at a steady speed) once
      // you've pressed to go, slowing down to stop at the line at the next
      // corner when there's no way chosen there yet.
      let want = f.go && !busy ? SPEED[h.kind] * 0.7 : 0;
      if (f.stopIn != null) want = Math.min(want, 0.35 + 1.6 * f.stopIn);
      f.v += clamp(want - f.v, -6 * dt, 3 * dt);
      f.engine = 0.1 + 0.4 * (f.v / SPEED[h.kind]);
    } else {
      // Driving: on the gas, speeding up (to a bit slower than they go by
      // themselves: time to look about, and to turn); off it, slowing down
      // -- coasting -- to a stop. (No brake: the lights, the people
      // crossing and the cars in front stop you all the same.)
      if (busy) f.gas = null;
      f.go = f.gas != null;
      const top = SPEED[h.kind] * 0.75;
      f.v = busy ? 0 : clamp(f.v + (f.go ? 1.1 : -1.3) * dt, 0, top);
      // (Held up -- a red light, a car -- the engine waits, ticking over.)
      if (h.wait && h.movedAt !== undefined && this.t - h.movedAt > 0.3) f.v = Math.min(f.v, 0.4);
      f.engine = 0.1 + 0.5 * (f.v / top) + (f.go ? 0.12 : 0);
    }
    this.plan(f);
    // (Driving in the dark, headlights off: say so -- once a drive.)
    if (h.kind !== 'walker' && !this.headlights && this.dark() && !f.lightsSaid) {
      f.lightsSaid = true;
      this.tell('Turn on your headlights!');
    }
    // (The simple buttons: there, and still no way chosen -- stop, and ask.)
    if (h.kind !== 'walker' && !this.pedal && f.go && !f.intent && !h.path.length && !busy) {
      f.go = false;
      this.tell('Which way?');
    }
    // Turning round (the circle at the end of the street): say so.
    const n = h.path[0];
    const round = h.kind !== 'walker' && !!n && atEdge(n.x, n.y) && (n.x !== h.tile.x || n.y !== h.tile.y);
    if (round && !f.round && f.v > 0.1) this.tell('Turn around!');
    f.round = round && f.v > 0.1;
    // Playing fetch: looking where the ball's going -- turning that way
    // before it's thrown -- and then at the dog, out after it and back
    // (till it's right by you). Back to ahead after, as for a look round.
    if (h.kind === 'walker' && h.fetch) {
      const q = h.fetch;
      const at = q.t < q.fly ? q.to : this.fetchAt(q).dog;
      if (q.t < q.fly || Math.hypot(at.x - h.x, at.y - h.y) > 0.6) {
        const want = Math.atan2(at.y - h.y, at.x - h.x) - f.head;
        const turn = Math.atan2(Math.sin(want - f.look), Math.cos(want - f.look));
        f.look += turn * Math.min(1, dt * 7);
      }
      f.lookT = 0;
    }
    f.see = clamp((f.see || 0) + (h.kind === 'walker' && h.fetch ? dt : -dt) * 3, 0, 1);
    // Looked round: back to looking ahead, a moment after letting go.
    if (!f.drag && f.look) {
      f.lookT += dt;
      if (f.lookT > 1) f.look = Math.abs(f.look) < 0.01 ? 0 : f.look * (1 - Math.min(1, dt * 3));
    }
    // Which way you're looking, and the wheel, turning with you. (On foot,
    // waiting to cross: looking across the crosswalk, at the walk signal on
    // the far side, a little zoomed in.)
    const crossing = h.kind === 'walker' && (h.wait === 'walk' || h.wait === 'car') && h.path.length > 0;
    let ahead = h.head;
    if (crossing) {
      const b = this.walk.nodes[h.path[0]];
      ahead = Math.atan2(b.y - h.y, b.x - h.x);
    }
    f.zoom = (f.zoom || 1) + ((crossing ? 1.4 : 1) - (f.zoom || 1)) * Math.min(1, dt * 3);
    const d = ahead - f.head;
    const turnRate = Math.atan2(Math.sin(d), Math.cos(d));
    f.head += turnRate * Math.min(1, dt * 6);
    // (The steering wheel along the bottom, let go: back to the middle.)
    if (!f.steer && f.steerA) f.steerA = Math.abs(f.steerA) < 0.01 ? 0 : f.steerA * (1 - Math.min(1, dt * 9));
    const lean = { left: -0.5, right: 0.5 }[f.intent] || 0;
    f.wheel += (clamp(turnRate * 3 + (f.steerA || 0) * 0.8, -1.6, 1.6) + lean - f.wheel) * Math.min(1, dt * 6);
    // Held up (for more than a moment): say why, every time -- and say go
    // when you go again.
    const now = f.go && !busy ? h.wait : null;
    f.waited = now && now === f.held ? f.waited + dt : 0;
    f.held = now;
    const wait = now && (now === 'light' || now === 'walk' || f.waited > 0.5) ? now : null;
    if (wait && wait !== 'car' && wait !== f.wait) {
      this.tell({ light: 'Red light stop!', walk: 'Wait for the walking man!', people: 'Wait! Someone’s crossing.', turn: 'Wait for the car!' }[wait]);
    } else if (!wait && f.wait === 'light') this.tell('Green light go!');
    else if (!wait && f.wait === 'walk') this.tell('Walk!');
    f.wait = wait;
    // Back out to the town a moment after its jobs are all done. (Not the
    // family's car: yours to drive about, as long as you like.)
    if (!this.targetPlace(h) && !busy && h.kind !== 'family') {
      f.done += dt;
      if (f.done > 1.5) this.leave();
    } else f.done = 0;
  }

  // The way on ahead, as it is right now.
  plan(f) {
    // (Riding along, flying: it knows the way. On the ferry, or Island
    // City's one road: likewise.)
    if (f.ride || f.h.ferry || f.h.isle) return;
    if (f.h.kind === 'walker') this.planWalk(f, f.h);
    else this.planDrive(f, f.h);
  }

  // Driving: the street on ahead from where you are (or the tile you're
  // heading into), turning at the next intersection the way you chose (or,
  // not choosing, the way to the job). You can change your mind right up to
  // the middle of the intersection (choosing after that is for the next
  // one); turned toward someone on a crosswalk, you wait for them.
  planDrive(f, h) {
    // (Always a way on along the street you're on.)
    alongStreet(h);
    if (!isJunction(h.tile.x, h.tile.y) && isJunction(f.last.x, f.last.y)) f.intent = null;
    f.last = h.tile;
    const at = lanePoint(h.tile, h.dir);
    const off = Math.hypot(h.x - at.x, h.y - at.y);
    const inside = isJunction(h.tile.x, h.tile.y);
    if (inside && h.path.length && off > 0.3) {
      // (On the way out: too late to turn now.)
      f.options = null;
      return;
    }
    const moving = !inside && h.path.length > 0 && off > 0.02;
    const base = moving ? h.path[0] : h.tile;
    const dir = moving && (base.x !== h.tile.x || base.y !== h.tile.y) ? { x: base.x - h.tile.x, y: base.y - h.tile.y } : h.dir;
    const to = this.target(h);
    f.hint = to ? driveTurn(base, dir, to) : null;
    const turn = f.intent || (this.pedal ? 'straight' : f.hint || 'straight');
    f.route = to ? this.driveRoute(base, dir, to, turn) : [];
    const plan = [...(moving ? [base] : []), ...ahead(base, dir, turn)];
    // The corner, and the way out of it (for the arrow on the road).
    const k = plan.findIndex((t) => isJunction(t.x, t.y));
    const j = k >= 0 ? plan[k] : inside ? h.tile : null;
    const exit = k >= 0 ? plan[k + 1] : plan[0];
    const prev = k > 0 ? plan[k - 1] : moving ? h.tile : base;
    const into = inside ? h.dir : j && { x: j.x - prev.x, y: j.y - prev.y };
    f.corner = j && exit ? { at: { x: j.x + 0.5, y: j.y + 0.5 }, into, out: { x: exit.x - j.x, y: exit.y - j.y } } : null;
    // Where each way out of it goes -- if it's the next thing. (With the
    // simple buttons, not round a dead end first: a choice there would be
    // for later on. With the gas pedal, the way at the corner after it can
    // be chosen ahead of time.)
    let from = moving ? h.tile : base;
    let next = !!f.corner;
    for (const t of plan) {
      if (this.pedal || isJunction(t.x, t.y)) break;
      if (t.x - from.x === -dir.x && t.y - from.y === -dir.y) next = false;
      from = t;
    }
    const exitOf = (turn) => {
      const pl = [...(moving ? [base] : []), ...ahead(base, dir, turn)];
      const i = pl.findIndex((t) => isJunction(t.x, t.y));
      const e = i >= 0 ? pl[i + 1] : pl[0];
      return e ? `${e.x},${e.y}` : '';
    };
    f.options = next ? { straight: exitOf('straight'), left: exitOf('left'), right: exitOf('right'), now: f.intent ? `${exit.x},${exit.y}` : '' } : null;
    // One block at a time: with no way chosen yet, only as far as the line
    // before the corner (no arrow on the road).
    f.stopIn = null;
    f.atCorner = false;
    // The simple buttons: one block at a time -- with no way chosen yet,
    // only as far as the line before the corner (no arrow on the road).
    // (Driving with the gas pedal, there's no stopping at every corner:
    // through it, the way chosen -- or straight on.)
    if (!this.pedal && next && !f.intent && !inside) {
      plan.length = k;
      f.atCorner = k === 0;
      f.corner = null;
      const end = plan.length ? lanePoint(plan[plan.length - 1], dir) : { x: h.x, y: h.y };
      f.stopIn = Math.hypot(end.x - h.x, end.y - h.y);
    }
    // Let through the intersection already, and turning another way now:
    // that crosswalk's yours too (and anyone on it, you wait for).
    if (j && exit && h.pass === `${j.x},${j.y}`) {
      const arm = armOf(j, exit);
      if (!h.passArms.includes(arm)) h.passArms = [h.passArms[0], arm];
    }
    h.path = plan;
  }

  // The way you'd go (for the dots on the road): turning at the first
  // corner the way you chose (first), and after that the way to the job.
  driveRoute(t, d, to, first) {
    const out = [t];
    for (let n = 0; n < 40 && (t.x !== to.x || t.y !== to.y); n++) {
      const corner = isJunction(t.x, t.y);
      const next = ahead(t, d, corner && first ? first : driveTurn(t, d, to))[0];
      if (corner) first = null;
      if (!next) break;
      d = { x: next.x - t.x, y: next.y - t.y };
      t = next;
      out.push(t);
    }
    return out.map((q, i) => lanePoint(q, i ? { x: q.x - out[i - 1].x, y: q.y - out[i - 1].y } : d));
  }

  // Walking the dog: along the sidewalk the way you're facing, round the
  // bends, and where the way divides, the way you asked (or back round).
  planWalk(f, h) {
    const w = this.walk;
    if (h.node !== f.last && w.adj[h.node].length > 2) f.intent = null;
    f.last = h.node;
    const target = this.targetPlace(h);
    const to = target ? this.spot.get(target.id) : null;
    let a = h.node;
    let b = h.path[0];
    if (b === undefined) {
      // Standing still: the way you're facing.
      const p = w.nodes[a];
      const fx = Math.cos(h.head);
      const fy = Math.sin(h.head);
      const dot = (n) => ((w.nodes[n].x - p.x) * fx + (w.nodes[n].y - p.y) * fy) / Math.hypot(w.nodes[n].x - p.x, w.nodes[n].y - p.y);
      b = w.adj[a].map((e) => e.to).sort((u, v) => dot(v) - dot(u))[0];
    }
    let hint = to !== null ? walkTurn(w, a, b, to) : null;
    // Turning round: you chose to, or (not choosing) it's the way to go.
    if (f.intent === 'back' || (!f.intent && hint === 'back')) {
      [a, b] = [b, a];
      if (f.intent === 'back') f.intent = null;
      hint = to !== null ? walkTurn(w, a, b, to) : null;
    }
    f.hint = hint;
    h.path = [b, ...walkAhead(w, a, b, f.intent || (hint === 'back' ? null : hint) || 'straight')];
    // (The arrows on the sidewalk: the way you're going -- where it next
    // divides, the way you chose -- and on from there to the job.)
    const on = to !== null ? w.route(h.path[h.path.length - 1], to) : [];
    f.route = to !== null ? [...h.path.slice(0, -1), ...on].map((n) => w.nodes[n]) : [];
    // Where the way divides next, and where each way from there goes.
    const seq = [a, ...h.path];
    const [p, q, r] = seq.slice(-3);
    if (seq.length >= 3 && w.adj[q].length > 2) {
      const unit = (u, v) => {
        const [dx, dy] = [w.nodes[v].x - w.nodes[u].x, w.nodes[v].y - w.nodes[u].y];
        const d = Math.hypot(dx, dy) || 1;
        return { x: dx / d, y: dy / d };
      };
      f.corner = { at: w.nodes[q], into: unit(p, q), out: unit(q, r), s: 0.5 };
      f.options = { straight: onFrom(w, p, q), left: onFrom(w, p, q, 'left'), right: onFrom(w, p, q, 'right'), now: r };
    } else {
      f.corner = null;
      f.options = null;
    }
  }


  // In the taxi, the fare just in: how far through asking them where to
  // (seconds), or null.
  asking(h) {
    const d = h.deliver;
    if (d?.kind !== 'fare') return null;
    const ask = d.steps.find((q) => q.do === 'ask');
    return ask && d.t >= ask.t ? d.t - ask.t : null;
  }

  // How far round the driver's turned, to look at the fare in the back (0
  // ahead, 1 right round): round once the camera's back in the cab, and
  // back again at the end.
  lookBack(h) {
    const s2 = this.asking(h);
    if (s2 === null) return 0;
    const ease = (u) => {
      const v = clamp(u, 0, 1);
      return v * v * (3 - 2 * v);
    };
    return ease((s2 - ASK.turn) / 0.8) * (1 - ease((s2 - (ASK.total - 0.8)) / 0.8));
  }

  // Where the postal worker is, out of the van on a delivery.
  postie(d) {
    const st = d.steps.findLast((q) => q.t <= d.t) || d.steps[0];
    const u = Math.min(1, (d.t - st.t) / st.dur);
    const e = u * u * (3 - 2 * u);
    // (Carrying it: from halfway through taking it out, to halfway through
    // handing it over.)
    const carry = st.carry || (st.do === 'take' && u > 0.5) || (st.do === 'give' && u < 0.5);
    return {
      x: st.a.x + (st.b.x - st.a.x) * e,
      y: st.a.y + (st.b.y - st.a.y) * e,
      head: st.head,
      carry: carry ? d.kind : null,
      walking: st.do === 'walk',
      // (Hopping out and in: up out of the cab and back.)
      z: st.do === 'out' ? (1 - u) * 0.12 : st.do === 'in' ? u * 0.12 : 0,
      step: st.do,
      u,
      // (In the shop: out of sight.)
      hidden: st.do === 'inside' || st.do === 'ask',
      // (The van's back doors: open while it's taken out.)
      open: !d.snack && (st.do === 'take' || (st.do === 'walk' && st.carry && u < 0.35) || (st.do === 'walk' && !st.carry && st.b === d.steps[2].a && u > 0.7)),
    };
  }

  // ------------------------------------------------------------- camera

  // Where the camera wants to be: on the helper that's busy (the one tapped
  // last), close in; a moment after the job's done, back out to see all the
  // helpers and where they're going next. Still for a while after the town's
  // been dragged.
  goal(dt) {
    const busy = (h) => h.path.length > 0 || h.pause > 0 || !!h.deliver || !!h.ferry || !!h.isle?.go;
    // (A job just chosen in the tray: a look at the helper who'll do it.)
    if (this.peek) {
      this.peek.t -= dt;
      if (this.peek.t > 0) return { x: this.peek.h.x, y: this.peek.h.y, k: this.kIn };
      this.peek = null;
    }
    if (this.won) return { x: SIZE / 2, y: SIZE / 2, k: this.kFit };
    const f = (this.focus && busy(this.focus) && this.focus) || this.helpers.find(busy);
    if (f) {
      this.focus = f;
      this.calm = 0;
      return this.manual > 0 ? null : { x: f.x, y: f.y, k: f.kind === 'plane' ? this.kFit * 1.5 : this.kIn };
    }
    this.calm += dt;
    if (this.manual > 0 || this.calm < 0.9) return null;
    if (this.intro > 0) return { x: SIZE / 2, y: SIZE / 2, k: this.kFit };
    const pts = [];
    for (const h of this.helpers) {
      // (Not the airplane, waiting out at the airport.)
      if (h.kind === 'plane') continue;
      pts.push([h.x, h.y]);
      const p = this.targetPlace(h);
      if (p) pts.push([p.x + (p.w || 1) / 2, p.y + (p.h || 1) / 2]);
    }
    const { c, s } = this.view;
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const [x, y] of pts) {
      const u = x * c - y * s;
      const v = x * s + y * c;
      [u0, u1, v0, v1] = [Math.min(u0, u), Math.max(u1, u), Math.min(v0, v), Math.max(v1, v)];
    }
    const k = clamp(Math.min((this.W - 100) / (u1 - u0 + 1e-6), (this.viewH - 160) / ((v1 - v0) * 0.5 + 1e-6)), this.kFit, this.kOut);
    const um = (u0 + u1) / 2;
    const vm = (v0 + v1) / 2 - 0.4; // (a little higher: the arrows stand up over the places)
    return { x: um * c + vm * s, y: -um * s + vm * c, k };
  }

  camera(dt) {
    if (this.spin) {
      this.spin.t = Math.min(1, this.spin.t + dt / 0.6);
      const u = this.spin.t;
      this.view.turn(this.spin.from + (this.spin.to - this.spin.from) * u * u * (3 - 2 * u));
      if (u >= 1) this.spin = null;
    }
    this.intro -= dt;
    this.manual -= dt;
    const c = this.cam;
    const goal = this.fp ? null : this.goal(dt);
    if (goal) {
      this.goalK = goal.k;
      const a = 1 - Math.exp(-dt * 2.6);
      c.x += (goal.x - c.x) * a;
      c.y += (goal.y - c.y) * a;
      c.k += (this.fitK(goal.k * this.zoom) - c.k) * (1 - Math.exp(-dt * 1.8));
    }
    c.x = clamp(c.x, VIEW.x0, VIEW.x1);
    c.y = clamp(c.y, VIEW.y0, VIEW.y1);
    Object.assign(this.view, { x: c.x, y: c.y, k: c.k });
  }

  // ------------------------------------------------------------- update

  update(dt) {
    this.t += dt;
    this.traffic.t = this.t;
    this.passTime(dt);
    this.suggest(dt);
    // Now and then, a surprise: fire at a house! -- or a robber at the shop,
    // the café or the bank. (Not while you're flying.)
    if (this.t >= this.surpriseAt) {
      this.surpriseAt = this.t + SURPRISE[0] + this.rand() * (SURPRISE[1] - SURPRISE[0]);
      if (!this.fire && !this.robber && !this.fp?.ride) this.startActivity(this.rand() < 0.5 ? 'fire' : 'robber');
    }
    // (What was done, said a moment after.)
    // (Well done, said -- then, after it, hooray.)
    while (this.later?.length && this.t >= this.later[0].t) {
      const q = this.later.shift();
      this.hooks.say?.(q.line, q.cheer);
      if (q.cheer) this.hooray();
    }
    if (this.fp) {
      if (this.fp.ride) this.rideAlong(dt);
      else if (this.fp.h.ferry || this.fp.h.isle) this.isleSteer(dt);
      else this.fpSteer(dt);
    }
    // The engine, driving: ticking over, and rising as you put your foot
    // down and speed up. (Off, out of the cab.)
    const f = this.fp;
    this.hooks.engine?.(f && f.h.kind !== 'walker' && !f.h.deliver && !f.h.spray ? f.engine ?? 0.1 : null);
    // The fire engine on its way to a fire (or at it), or the police car to a
    // robber: lights flashing, siren going, and through the red lights --
    // and everyone pulls over for it.
    for (const h of this.helpers) {
      h.driven = this.fp?.h === h;
      h.urgent = (h.kind === 'fire' && !!this.fire && (this.started(h) || !!h.spray))
        || (h.kind === 'police' && !!this.robber && !this.robber.caught && (this.started(h) || !!h.deliver))
        || (h.kind === 'ambulance' && this.town.jobs.some((j) => j.helper === h.id && !this.done.has(j.i)) && (this.started(h) || !!h.deliver));
      if (h.urgent && !h.spray) {
        if (this.t >= this.sirenAt) {
          this.hooks.sfx?.('wail', h.kind);
          // (Round after round, on the beat: no gap between them.)
          this.sirenAt = this.sirenAt + 0.84 > this.t ? this.sirenAt + 0.84 : this.t + 0.84;
        }
      } else if (!this.helpers.some((o) => o.urgent && !o.spray)) this.sirenAt = this.t + 2.6; // (after the siren it starts with)
    }
    this.ferryUpdate(dt);
    const move = (m) => {
      // (On the ferry: it carries them. On Island City: its road.)
      if (m.ferry) {
        m.pause = 1;
        return;
      }
      if (m.isle) {
        if (m.pause > 0) m.pause -= dt;
        else this.isleDrive(m, dt);
        return;
      }
      if (m.kind === 'plane') {
        this.planeFly(m, dt);
        return;
      }
      if (m.pause > 0) {
        m.pause -= dt;
        // (Stopped, on a job: pulls over for the fire engine all the same.)
        if (this.traffic.cars.includes(m)) this.traffic.pullOver(m, dt);
        return;
      }
      if (m.kind === 'heli') {
        this.fly(m, dt);
        return;
      }
      // (At the park, waiting to be sent home: the dog still playing.)
      m.playing = m.atPark && !m.path.length ? 1 : 0;
      const helper = m.kind !== 'car' && m.kind !== 'person';
      const speed = this.fp?.h === m ? this.fp.v : SPEED[m.kind];
      if (m.kind === 'walker' || m.kind === 'person') {
        const node = this.traffic.walk(m, speed, dt);
        if (node !== null && helper) this.reached(m, node);
      } else {
        const tile = this.traffic.drive(m, speed, dt);
        // (Jobs as it gets to them -- not on its way home out of the way.)
        if (tile && helper && !m.budging) this.arrive(m, tile);
        if (!m.path.length) m.budging = false;
      }
    };
    for (const h of this.helpers) {
      move(h);
      // (On its way to a treat, and there -- or going right past it, or
      // just done with what it was doing beside it: stop, and in for it.)
      if (h.treat && !h.deliver && h.pause <= 0 && !h.trip && this.byTreat(h)) this.visit(h);
      // (The hose off, the fire out.)
      if (h.spray && h.pause <= 0) {
        h.spray = null;
        this.fire = null;
        this.homeAgain(h);
      }
      // A step done (and the helper free again): what's next, at once.
      if (h.next && h.pause <= 0 && !h.deliver) {
        h.next = false;
        this.tellNext(h);
      }
      // (A ball thrown for the dog, now and then, while it plays.)
      // (Fetch: the dog back with the ball -- good dog!)
      if (h.fetch) {
        h.fetch.t += dt;
        if (h.fetch.t >= h.fetch.total) {
          h.fetch = null;
          this.pop('❤️', { x: h.x - 0.5, y: h.y - 0.6 }, 0.6);
          this.hooks.sfx?.('ding');
          this.hooks.say?.('Good dog!');
        }
      }
      h.hop = Math.max(0, h.hop - dt * 2.5);
      if (h.deliver) {
        const d = h.deliver;
        const was = d.t;
        d.t += dt;
        const at = (step, u) => {
          const st = d.steps.find((q) => q.do === step);
          return st.t + st.dur * u;
        };
        if (d.kid) {
          // (On the bus: hello.)
          if (['kid', 'fare', 'patient', 'lift'].includes(d.kind) && was < at('in', 0.5) && d.t >= at('in', 0.5)) this.boarded(h);
          // (The taxi's fare, asked where to.)
          if (d.kind === 'fare') {
            const ask = d.steps.find((q) => q.do === 'ask');
            const passed = (s2) => was < ask.t + s2 && d.t >= ask.t + s2;
            if (passed(ASK.where)) this.hooks.say?.('Where would you like to go?');
            if (passed(ASK.answer)) {
              this.pop('🛒', d.at);
              this.hooks.say?.('To the store, please!');
            }
          }
        } else if (d.kind === 'catch') {
          if (was < at('cuff', 0.5) && d.t >= at('cuff', 0.5)) this.cuffed(h);
        } else if (d.kind === 'jail') {
          if (was < at('inside', 0.3) && d.t >= at('inside', 0.3)) this.jailed(h);
        } else if (d.snack) {
          // (Out of the shop, with it.)
          if (was < at('inside', 1) && d.t >= at('inside', 1)) this.treated(h);
        } else {
          // (Out of the back of the van; then at the door, over it goes.)
          if (was < at('take', 0.5) && d.t >= at('take', 0.5)) {
            const p = this.postie(d);
            this.pop('✨', { x: p.x - 0.5, y: p.y - 0.5 }, 0.4);
            this.hooks.sfx?.('pop');
          }
          if (was < at('give', 0.5) && d.t >= at('give', 0.5)) this.handOver(h);
        }
        if (d.t >= d.total) {
          h.deliver = null;
          // (The robber in jail: the police car back to where it parks.)
          if (d.kind === 'jail') this.homeAgain(h);
          // (Children on the bus, or at school: that's done.)
          if (d.kid) this.finished(h);
          // (A treat had: on with the trip it was on.)
          if (d.snack && h.treat) {
            const back = h.treat.resume;
            h.treat = null;
            if (back !== null && this.fp?.h !== h) {
              if (h.kind === 'walker') h.path = this.walk.route(h.node, back).slice(1);
              else h.path = this.way(h, back).slice(1);
            }
          }
        }
      }
      // A helper held up at a red light: say so (now and then), and say go.
      // (Yours, from the driver's seat: fpSteer says, every time.)
      if (this.fp?.h === h) continue;
      if ((h.wait === 'light' || h.wait === 'walk') && !h.held && this.t - this.said > 15) {
        h.held = true;
        this.said = this.t;
        this.hooks.say?.(h.wait === 'walk' ? 'Wait for the walking man!' : 'Red light stop!');
      } else if (h.held && !h.wait) {
        h.held = false;
        if (h.path.length) this.hooks.say?.(h.kind === 'walker' ? 'Walk!' : 'Green light go!');
      }
    }
    for (const a of this.ambient) {
      if (!a.path.length && a.pause <= 0) {
        if (a.kind === 'car') a.path = drivePath(a.tile, a.dir, this.anyStreet()).slice(1);
        else a.path = this.walk.route(a.node, this.anyWhere()).slice(1);
        a.pause = 0.5 + this.rand() * 2;
      }
      move(a);
      a.hop = Math.max(0, a.hop - dt * 2.5);
    }
    // (Where you are now: the way on, and what the buttons would do.)
    if (this.fp) this.plan(this.fp);
    // Everyone on foot turns smoothly to face the way they're going. (Cars
    // and trucks: the traffic turns them, as they go.)
    for (const m of [...this.helpers, ...this.ambient]) {
      if (this.traffic.cars.includes(m)) continue;
      const dx = m.x - m.px;
      const dy = m.y - m.py;
      if (dx * dx + dy * dy > 1e-8) {
        const d = Math.atan2(dy, dx) - m.head;
        m.head += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 12);
      }
      m.px = m.x;
      m.py = m.y;
    }
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < 1.4);
    for (const c of this.confetti) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.a += dt * 6;
    }
    this.confetti = this.confetti.filter((c) => c.y < this.H + 20);
    this.camera(dt);
  }

  // --------------------------------------------------------------- draw

  draw() {
    const { g } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.fp) this.drawSeat();
    else this.drawTown();
    // (Each turned straight on the canvas's transform: no saving and
    // restoring for every bit.)
    for (const c of this.confetti) {
      const [ca, sa] = [Math.cos(c.a) * this.dpr, Math.sin(c.a) * this.dpr];
      g.setTransform(ca, sa, -sa, ca, c.x * this.dpr, c.y * this.dpr);
      g.fillStyle = c.c;
      g.fillRect(-5, -3, 10, 6);
    }
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  // The sky, the colour of the time of day: the sun going over (or the
  // moon), and at night the stars.
  sky(h) {
    const { g } = this;
    const [top, bottom] = sky(this.clock);
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, top);
    grad.addColorStop(1, bottom);
    g.fillStyle = grad;
    g.fillRect(0, 0, this.W, h);
    const dark = 1 - light(this.clock).bright;
    if (dark > 0.3) {
      g.fillStyle = '#ffffff';
      for (const [x, y, s] of this.stars) {
        g.globalAlpha = Math.min(1, (dark - 0.3) * 2) * (0.6 + 0.4 * Math.sin(this.t * 2 + x * 40));
        g.fillRect(x * this.W, y * h, s * 1.6, s * 1.6);
      }
      g.globalAlpha = 1;
    }
    const { sun, u } = sunAt(this.clock);
    const x = this.W * (0.08 + 0.84 * u);
    const y = h * (0.3 - 0.22 * Math.sin(Math.PI * u));
    const r = Math.min(26, h * 0.05);
    g.fillStyle = sun ? 'rgba(255,220,120,0.35)' : 'rgba(255,255,255,0.15)';
    g.beginPath();
    g.arc(x, y, r * 1.7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = sun ? '#ffd23f' : '#f4f1de';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    if (!sun) {
      // (A crescent: a bite out of it, the colour of the sky.)
      g.fillStyle = top;
      g.beginPath();
      g.arc(x + r * 0.45, y - r * 0.2, r * 0.85, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Dusk and night over the town (in the view h high): darker and bluer,
  // a glow of gold at sunset -- and the lights coming on: the houses'
  // windows, the streetlamps on the corners, the cars' headlights.
  // A place's building, as a model (for the headlights to light), or null.
  placeModel(p) {
    const cx = p.x + (p.w || 1) / 2;
    const cy = p.y + (p.h || 1) / 2;
    const h = Math.atan2(p.door.y - p.y, p.door.x - p.x);
    switch (p.kind) {
      case 'home': return I.house(cx, cy, h, p.color);
      case 'lot': return this.stage[p.id] ? I.house(cx, cy, h, p.color, this.stage[p.id]) : null;
      case 'police': return I.policeStation(cx, cy, h);
      case 'firehouse': return I.firehouse(cx, cy, h);
      case 'school': return I.school(cx, cy, h, this.t);
      case 'bank': return I.bank(cx, cy, h);
      case 'grocery': return I.grocery(cx, cy, h);
      case 'farm': return I.farm(cx, cy, h);
      case 'taxi': return I.taxiStand(cx, cy, h);
      case 'hospital': return I.hospital(cx, cy, h);
      case 'airport': return I.terminal(cx, cy, h);
      case 'ferry': return I.ferryTerminal(cx, cy, h);
      case 'tower': return I.tower(cx, cy, h, this.towerNow, this.t);
      default: return BUILDINGS[p.kind] ? I.building(cx, cy, h, ...BUILDINGS[p.kind]) : null;
    }
  }

  // Night from the driver's seat (or walking the dog), as it really looks:
  // dark all over -- and lit only where light falls. Your headlights: a
  // soft beam on the road ahead, fading to the sides and on ahead, and the fronts
  // of the buildings in the beam (their own outlines -- nothing glows in
  // the air); with them off, only the pools of light under the street
  // lamps. (Other cars: their headlights, small and bright, and the patch
  // of road they light.) A darkness drawn over the view with the light cut
  // out of it.
  // A soft round blob, for light on the ground: a gaussian, white in the
  // middle fading to nothing at the edge (made once).
  static glow() {
    if (Play.glowImg) return Play.glowImg;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const x = c.getContext('2d');
    const img = x.createImageData(64, 64);
    for (let j = 0; j < 64; j++) {
      for (let i = 0; i < 64; i++) {
        const r = Math.hypot(i + 0.5 - 32, j + 0.5 - 32) / 32;
        // (sigma 0.35 of the radius; nothing at all past the edge)
        const a = r >= 1 ? 0 : Math.exp(-(r * r) / (2 * 0.35 * 0.35)) * (1 - r ** 8);
        img.data.set([255, 255, 255, Math.round(a * 255)], (j * 64 + i) * 4);
      }
    }
    x.putImageData(img, 0, 0);
    return (Play.glowImg = c);
  }

  nightLights(view, H) {
    const { g } = this;
    const { bright, warm } = light(this.clock);
    const dark = 1 - bright;
    if (warm > 0.05) {
      g.fillStyle = `rgba(255,140,60,${0.12 * warm})`;
      g.fillRect(0, 0, this.W, H);
    }
    if (dark < 0.05) return;
    const layer = (this.nightLayer ||= document.createElement('canvas'));
    if (layer.width !== this.canvas.width || layer.height !== this.canvas.height) {
      layer.width = this.canvas.width;
      layer.height = this.canvas.height;
    }
    const l = layer.getContext('2d');
    l.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    l.globalCompositeOperation = 'source-over';
    l.clearRect(0, 0, this.W, H);
    l.fillStyle = `rgba(6,9,30,${0.88 * dark})`;
    l.fillRect(0, 0, this.W, H);
    l.globalCompositeOperation = 'destination-out';
    const cut = (pts, a) => {
      if (!pts || pts.length < 3 || pts.some((q) => !q) || a <= 0.01) return;
      l.fillStyle = `rgba(0,0,0,${Math.min(1, a)})`;
      l.beginPath();
      pts.forEach(([x, y], k) => (k ? l.lineTo(x, y) : l.moveTo(x, y)));
      l.closePath();
      l.fill();
    };
    // Light on the ground, soft all over: made of fuzzy round blobs (a
    // gaussian each, laid flat on the ground -- in perspective), so there's
    // no edge anywhere. Where they overlap the dark thins out the more.
    // (Soft, so drawn small -- a quarter the size, much quicker -- on a map
    // of how much of the dark is left, and stretched over the dark after.)
    const W = this.W;
    const Q = 0.25;
    const map = (this.lightMap ||= document.createElement('canvas'));
    const [mw, mh] = [Math.ceil(W * Q), Math.ceil(H * Q)];
    if (map.width !== mw || map.height !== mh) {
      map.width = mw;
      map.height = mh;
    }
    const m = map.getContext('2d');
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalAlpha = 1;
    m.globalCompositeOperation = 'source-over';
    m.fillStyle = '#000';
    m.fillRect(0, 0, mw, mh);
    m.globalCompositeOperation = 'destination-out';
    const blob = (x, y, r, a) => {
      if (a <= 0.004) return;
      const c = view.at(x, y, 0.01);
      const ex = view.at(x + r, y, 0.01);
      const ey = view.at(x, y + r, 0.01);
      if (!c || !ex || !ey) return;
      const [ax, ay, bx, by] = [ex[0] - c[0], ex[1] - c[1], ey[0] - c[0], ey[1] - c[1]];
      if (Math.abs(ax) + Math.abs(ay) + Math.abs(bx) + Math.abs(by) > W * 3) return;
      m.setTransform(Q * ax, Q * ay, Q * bx, Q * by, Q * c[0], Q * c[1]);
      m.globalAlpha = Math.min(1, a);
      m.drawImage(Play.glow(), -1, -1, 2, 2);
    };
    // A beam from (x, y) along heading a: across it a gaussian, wider the
    // further out; along it, fading as the light spreads (inverse square,
    // softened close to the lamp) -- no end to it, it just fades away.
    const beam = (x, y, a, { near, spread, width, far, step, strength }) => {
      const [fx, fy] = [Math.cos(a), Math.sin(a)];
      for (let d = step(0) * 0.5; d < far; d += step(d)) {
        const sd = width + spread * d;
        const along = Math.min(1, d / 0.6) / (1 + (d / near) ** 2);
        // (How much the dark is to thin out here: so that the light comes
        // out as strength x along, in the middle of the beam.)
        const want = -Math.log(1 - Math.min(0.97, strength * along));
        const ds = step(d);
        for (let s2 = 0; s2 <= sd * 2.4; s2 += ds) {
          const a2 = (want * Math.exp(-(s2 * s2) / (2 * sd * sd))) / (2 * Math.PI);
          for (const side of s2 ? [-s2, s2] : [0]) blob(x + fx * d - fy * side, y + fy * d + fx * side, ds / 0.35, a2);
        }
      }
    };
    const f = this.fp;
    const lamps = Math.min(1, Math.max(0, (dark - 0.35) * 2.5));
    // The street lamps at the corners: a soft pool of light under each.
    if (lamps > 0) {
      for (const { x, y } of this.junctions) {
        if (this.seen(view, x + 0.5, y + 0.5)) blob(x + 0.5, y + 0.5, 0.95, 0.55 * lamps);
      }
    }
    // Other cars' headlights: the road just ahead of them.
    for (const c of this.traffic.cars) {
      if (f?.h === c || !this.seen(view, c.x, c.y)) continue;
      const len = c.len || 0.38;
      if (lamps > 0) beam(c.x + Math.cos(c.head) * len, c.y + Math.sin(c.head) * len, c.head, { near: 0.9, spread: 0.18, width: 0.12, far: 2.6, step: () => 0.42, strength: 0.5 * lamps });
    }
    // Your headlights: the road ahead, and the buildings in the beam.
    if (this.headlights && f && f.h.kind !== 'walker' && !f.ride && !(f.away > 0.25)) {
      const h = f.h;
      const a = f.head;
      const [fx, fy] = [Math.cos(a), Math.sin(a)];
      const len = h.len || 0.38;
      const [x0, y0] = [h.x + fx * len, h.y + fy * len];
      const REACH = 9;
      const NEAR = 3.6;
      const spread = (d) => 0.16 + 0.15 * d;
      const along = (d) => Math.min(1, d / 0.6) / (1 + (d / NEAR) ** 2);
      beam(x0, y0, a, { near: NEAR, spread: 0.15, width: 0.16, far: REACH, step: (d) => 0.28 + 0.05 * d, strength: 0.95 });
      for (const p of this.town.places) {
        const px = p.x + (p.w || 1) / 2;
        const py = p.y + (p.h || 1) / 2;
        const ahead = (px - x0) * fx + (py - y0) * fy;
        const side = Math.abs((px - x0) * -fy + (py - y0) * fx);
        if (ahead < -0.5 || ahead > REACH + 1 || side > 0.6 + ahead * 0.6) continue;
        const m = this.placeModel(p);
        if (!m) continue;
        for (const face of m.parts) {
          const [cx, cy] = face.pts.reduce((s2, q) => [s2[0] + q[0] / face.pts.length, s2[1] + q[1] / face.pts.length], [0, 0]);
          const d = Math.hypot(cx - x0, cy - y0);
          // (Lit as it faces the light, as the beam falls on it: less out
          // to the side, and the further it is.)
          const facing = -(face.n[0] * (cx - x0) + face.n[1] * (cy - y0)) / (d || 1);
          const reach = (cx - x0) * fx + (cy - y0) * fy;
          if (facing <= 0.05 || reach <= 0 || d > REACH) continue;
          const off = (cx - x0) * -fy + (cy - y0) * fx;
          cut(view.poly(face.pts), 0.9 * facing * along(Math.max(reach, 0.6)) * Math.exp(-(off * off) / (2 * spread(reach) ** 2)));
        }
      }
    }
    // (The dark, as much as is left of it on the map.)
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.globalCompositeOperation = 'destination-in';
    l.imageSmoothingEnabled = true;
    l.drawImage(map, 0, 0, mw, mh, 0, 0, (mw / Q) * this.dpr, (mh / Q) * this.dpr);
    l.globalCompositeOperation = 'source-over';
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(layer, 0, 0);
    g.restore();
    // (Other cars' headlamps themselves: two small bright dots each.)
    for (const c of this.traffic.cars) {
      if (f?.h === c || !this.seen(view, c.x, c.y)) continue;
      const [fx, fy] = [Math.cos(c.head), Math.sin(c.head)];
      const len = (c.len || 0.38) + 0.01;
      for (const s2 of [-0.1, 0.1]) {
        const at = view.at(c.x + fx * len - fy * s2, c.y + fy * len + fx * s2, 0.12);
        if (!at) continue;
        const r = Math.max(1.2, Math.min(5, view.scale(c.x, c.y, 0.12) * 0.03));
        g.fillStyle = `rgba(255,247,214,${0.9 * lamps})`;
        g.beginPath();
        g.arc(at[0], at[1], r, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  dusk(view, h) {
    const { g } = this;
    const { bright, warm } = light(this.clock);
    const dark = 1 - bright;
    if (warm > 0.05) {
      g.fillStyle = `rgba(255,140,60,${0.12 * warm})`;
      g.fillRect(0, 0, this.W, h);
    }
    if (dark < 0.05) return;
    g.fillStyle = `rgba(14,20,64,${0.62 * dark})`;
    g.fillRect(0, 0, this.W, h);
    const on = Math.min(1, Math.max(0, (dark - 0.35) * 2.5));
    if (!on) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const glow = (x, y, z, size, rgb, a) => {
      if (!this.seen(view, x, y)) return;
      const at = view.at(x, y, z);
      if (!at) return;
      const r = Math.min(260, view.scale(x, y, z) * size);
      const grad = g.createRadialGradient(at[0], at[1], 0, at[0], at[1], r);
      grad.addColorStop(0, `rgba(${rgb},${a * on})`);
      grad.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grad;
      g.beginPath();
      g.arc(at[0], at[1], r, 0, Math.PI * 2);
      g.fill();
    };
    for (const p of this.town.places) {
      if (p.kind === 'home' || p.kind === 'post' || p.kind === 'shop' || p.kind === 'cafe' || (p.kind === 'lot' && this.stage[p.id] === 3)) {
        glow(p.x + 0.5, p.y + 0.5, 0.3, 0.45, '255,210,120', 0.55);
      }
    }
    for (const { x, y } of this.junctions) glow(x + 0.5, y + 0.5, 0.02, 0.9, '255,230,170', 0.35);
    for (const c of this.traffic.cars) {
      if (this.fp?.h === c && !(this.fp.away > 0.25)) continue;
      const [fx, fy] = [Math.cos(c.head), Math.sin(c.head)];
      glow(c.x + fx * ((c.len || 0.38) + 0.25), c.y + fy * ((c.len || 0.38) + 0.25), 0.02, 0.35, '255,245,200', 0.6);
    }
    g.restore();
  }

  // The town from above.
  drawTown() {
    const { g, view } = this;
    const k = view.k;
    this.sky(this.viewH);
    g.save();
    g.beginPath();
    g.rect(0, 0, this.W, this.viewH);
    g.clip();
    this.drawSea(view);
    I.paint(g, view, I.slab(SIZE).parts);
    this.drawAway(view);
    this.drawGround(view);
    // Everything standing up, back to front -- see-through when it's in
    // front of a helper.
    const spots = this.helpers.map((h) => ({ d: view.depth(h.x, h.y), at: view.at(h.x, h.y, 0.2) }));
    for (const o of this.things(view).sort((a, b) => a.d - b.d)) {
      let alpha = 1;
      if (o.tall) {
        const [ox, oy] = view.at(o.x, o.y);
        if (spots.some((s) => s.d < o.d && Math.abs(s.at[0] - ox) < k * 0.5 && s.at[1] > oy - k * o.tall && s.at[1] < oy + k * 0.3)) alpha = 0.35;
      }
      o.draw(alpha);
    }
    this.flames(view);
    this.dusk(view, this.viewH);
    this.overlays(view, this.helpers.filter((h) => h.path.length > 0 && !h.budging));
    this.drawZoom();
    this.drawGo();
    this.drawFetch(this.fetchButton());
    g.restore();
    this.drawTray(false);
  }

  // From the driver's seat (the walker's eyes; the postal worker's, out on
  // a delivery): the town all round at street level, the way to the job in
  // dots, the dashboard and wheel -- and the buttons.
  drawSeat() {
    const { g, eye } = this;
    const f = this.fp;
    const h = f.h;
    const d = h.deliver;
    // (Zoomed in, and looking up a little, at a walk signal you're waiting
    // for.)
    const zoom = f.zoom || 1;
    eye.F = this.baseF * zoom;
    if (f.ride) {
      // (In the cockpit: up front, looking out -- and down a little more
      // the higher it is, at the town below.)
      const z = h.z || 0;
      const plane = h.kind === 'plane';
      const fwd = plane ? 0.36 : 0.16;
      const pitch = plane ? -0.1 - 0.32 * clamp(z / 2.6, 0, 1) : -0.18 - 0.34 * clamp(z / 1.9, 0, 1);
      eye.set(h.x + Math.cos(h.head) * fwd, h.y + Math.sin(h.head) * fwd, z + (plane ? 0.26 : 0.24), h.head + f.look, pitch);
    } else if (h.kind === 'walker') eye.set(h.x - Math.cos(f.head) * 0.14, h.y - Math.sin(f.head) * 0.14, 0.5, f.head + f.look, -0.34 + (zoom - 1) * 0.5);
    else eye.set(h.x + Math.cos(f.head) * 0.2, h.y + Math.sin(f.head) * 0.2, 0.36 + (h.z || 0), f.head + f.look, -0.16);
    // On a delivery, the camera floats out of the cab to watch from across
    // the street (and back in after).
    const c = f.out;
    if (f.away > 0 && c) {
      const k = f.away * f.away * (3 - 2 * f.away);
      const mix = (a, b) => a + (b - a) * k;
      const turn = Math.atan2(Math.sin(c.h + f.look - eye.h), Math.cos(c.h + f.look - eye.h));
      eye.set(mix(eye.x, c.x), mix(eye.y, c.y), mix(eye.z, c.z), eye.h + turn * k, mix(eye.pitch, c.pitch));
    }
    // (The taxi driver, turned round to the fare in the back.)
    const back = h.kind === 'taxi' ? this.lookBack(h) : 0;
    if (back > 0) eye.set(eye.x, eye.y, eye.z, eye.h + Math.PI * back, eye.pitch);
    this.sky(this.seatH);
    g.save();
    g.beginPath();
    g.rect(0, 0, this.W, this.seatH);
    g.clip();
    // Fields all round the town (the sea to the west), then the town --
    // and out past it, the island and the airport.
    I.rect(g, eye, -40, -40, SIZE + 40, SIZE + 40, '#7cc15a');
    this.drawSea(eye);
    I.rect(g, eye, 0, 0, SIZE, SIZE, '#8fd16a');
    this.drawAway(eye);
    this.drawGround(eye);
    // The way you'll go: little arrows along it (through the corner coming
    // up the way you chose, and on to the job).
    if (!d) this.dots(eye, f.route || [], eye, 0.6);
    for (const o of this.things(eye).sort((a, b) => a.d - b.d)) o.draw(o.fade);
    this.flames(eye);
    this.nightLights(eye, this.seatH);
    this.overlays(eye, d ? [] : [h]);
    // In the cab: the dashboard and the wheel, turning as you turn (going
    // as the camera floats out).
    if (f.ride && f.away < 0.3) this.cockpit(h, f.wheel);
    else if (h.kind !== 'walker' && f.away < 0.3 && back < 1) {
      g.save();
      g.translate(-back * this.W * 1.2, 0);
      this.dashboard(h, f.wheel);
      g.restore();
    }
    if (back > 0) this.backSeat(h, back);
    if (h.urgent) this.cabLights();
    // Held up: why, big, up top -- a red light, the red hand, someone
    // crossing, a car.
    if (f.wait) this.waitSign(f.wait);
    this.drawEmergencies();
    // (Walking the dog, at the park: the ball.)
    const ball = this.fp?.h.kind === 'walker' && this.seatButtons().find((q) => q.act === 'ball');
    if (ball) this.drawFetch(ball);
    // (The simple buttons: the headlights and the horn up on the windshield.)
    if (this.fp && this.fp.h.kind !== 'walker' && !this.fp.ride && !this.pedal) {
      this.drawLamp(this.lampButton());
      this.drawHorn(this.hornButton());
    }
    g.restore();
    this.drawPads();
    this.drawTray(true);
    // Who you are (top left) -- and, tapped, everyone you could be.
    this.drawBadge();
    if (this.picker) this.drawPicker();
  }

  // Who you are, in the driver's seat: a round badge top left with what
  // you're in (the truck itself, in its colours) and the picture of the
  // job you're on. Tap it to be someone else.
  badge() {
    return { x: 36, y: 40, r: 28 };
  }

  // A helper in a little circle: the truck (or the dog walker and the dog)
  // as it looks in the town, in its colours, facing you.
  drawHelperIn(h, x, y, r) {
    const { g } = this;
    const v = (this.mini ||= new I.View());
    const span = { plane: 1.3, heli: 0.9, bus: 0.85, steel: 0.8, mixer: 0.75, fire: 0.78, digger: 0.75, walker: 0.55 }[h.kind] || 0.68;
    Object.assign(v, { x: 0, y: 0, k: (r * 1.3) / span, ox: x, oy: y + r * 0.2 });
    g.save();
    g.beginPath();
    g.arc(x, y, r - 2, 0, Math.PI * 2);
    g.clip();
    const a = Math.PI * 0.75;
    if (h.kind === 'walker') {
      I.paint(g, v, I.person(-0.05, -0.12, a, this.t, COLORS.walker, {}).parts);
      I.paint(g, v, I.dog(0.12, 0.1, a, this.t, false).parts);
    } else {
      const cargo = h.kind === 'bus' ? h.load : h.kind === 'digger' ? 0 : h.cargo;
      I.paint(g, v, I.vehicle(h.kind, 0, 0, a, this.t, h.color, 0, false, false, cargo).parts);
    }
    g.restore();
  }

  // A round button with a helper in it: white, ringed in its colour (gold,
  // thick, for you) -- and the picture of its next job in a bubble.
  drawHelperButton(h, x, y, r, mine) {
    const { g } = this;
    if (mine) {
      g.fillStyle = 'rgba(255,209,102,0.85)';
      g.beginPath();
      g.arc(x, y, r + 7, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#ffffff';
    g.strokeStyle = COLORS[h.kind] || '#1d3557';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    this.drawHelperIn(h, x, y, r);
    const icon = this.targetPlace(h) ? this.nextIcon(h) : ACTIVITIES.find((a) => a.id === activityOf(h.id))?.icon || null;
    if (!icon) return;
    const br = Math.max(11, r * 0.42);
    const [bx, by] = [x + r * 0.72, y + r * 0.72];
    g.fillStyle = '#ffffff';
    g.strokeStyle = COLORS[h.kind] || '#1d3557';
    g.lineWidth = 2.5;
    g.beginPath();
    g.arc(bx, by, br, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.font = `${Math.round(br * 1.25)}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    emoji(g, icon, bx, by + 1);
  }

  drawBadge() {
    const b = this.badge();
    this.drawHelperButton(this.fp.h, b.x, b.y, b.r, false);
  }

  // The picker: everyone you could be, big, over the view -- you among them
  // (ringed in gold).
  pickerButtons() {
    const list = this.choosable();
    const r = 40;
    const gap = 22;
    const per = Math.max(1, Math.floor((this.W - 24) / (2 * r + gap)));
    const rows = Math.ceil(list.length / per);
    const top = Math.max(90, (this.seatH - rows * (2 * r + gap)) / 2 + r);
    return list.map((h, k) => {
      const row = Math.floor(k / per);
      const n = Math.min(per, list.length - row * per);
      const x = this.W / 2 + ((k % per) - (n - 1) / 2) * (2 * r + gap);
      return { h, x, y: top + row * (2 * r + gap), r };
    });
  }

  drawPicker() {
    const { g } = this;
    g.fillStyle = 'rgba(13,27,42,0.55)';
    g.fillRect(0, 0, this.W, this.H);
    for (const q of this.pickerButtons()) this.drawHelperButton(q.h, q.x, q.y, q.r, q.h === this.fp.h);
  }

  // In the cockpit (riding in the helicopter or the airplane): the
  // instrument panel along the bottom, its dials, and the yoke -- leaning
  // as it turns.
  cockpit(h, lean) {
    const { g, W } = this;
    const H = this.seatH;
    const top = H - Math.min(84, H * 0.15);
    g.fillStyle = '#2b2d42';
    g.beginPath();
    g.moveTo(0, H);
    g.lineTo(0, top + 22);
    g.quadraticCurveTo(W / 2, top - 18, W, top + 22);
    g.lineTo(W, H);
    g.closePath();
    g.fill();
    // (The dials: white faces, a needle each, gently moving.)
    const r = Math.min(20, W * 0.05);
    for (const [k, x] of [[0, W * 0.14], [1, W * 0.27], [2, W * 0.73], [3, W * 0.86]]) {
      const y = top + 34;
      g.fillStyle = '#f8f9fa';
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#8d99ae';
      g.lineWidth = 3;
      g.stroke();
      const a = -Math.PI / 2 + Math.sin(this.t * (0.7 + k * 0.3) + k) * 0.9 + (k === 1 ? (h.z || 0) * 0.8 : 0);
      g.strokeStyle = k % 2 ? '#e63946' : '#212529';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
      g.stroke();
    }
    // The yoke: the column, and the bar with its two handles.
    const cx = W / 2;
    const cy = H - 18;
    g.fillStyle = '#1b1b1b';
    g.fillRect(cx - 7, cy, 14, 30);
    g.save();
    g.translate(cx, cy);
    g.rotate(lean);
    const w = Math.min(W * 0.2, 80);
    g.strokeStyle = '#1b1b1b';
    g.lineWidth = 12;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-w, -26);
    g.lineTo(-w, 0);
    g.lineTo(w, 0);
    g.lineTo(w, -26);
    g.stroke();
    g.fillStyle = COLORS[h.kind] || '#1d4e89';
    g.beginPath();
    g.arc(0, 0, 9, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // A fire engine's or a police car's lights flashing, red and blue: a glow
  // round each end of its light bar (on m, z up), in turn.
  beacon(view, m, z) {
    const { g } = this;
    const red = Math.floor(this.t * 6) % 2 === 0;
    const c = Math.cos(m.head);
    const s = Math.sin(m.head);
    for (const side of [-1, 1]) {
      const on = side < 0 ? red : !red;
      if (!on) continue;
      // (The fire engine's bar is on its cab; the police car's on its roof.)
      const ahead = m.kind === 'police' ? 0 : 0.245;
      const x = m.x + c * ahead - s * 0.06 * side;
      const y = m.y + s * ahead + c * 0.06 * side;
      const at = view.at(x, y, z);
      if (!at) continue;
      const r = Math.min(110, view.scale(x, y, z) * 0.6);
      const glow = g.createRadialGradient(at[0], at[1], 0, at[0], at[1], r);
      glow.addColorStop(0, 'rgba(255,255,255,0.95)');
      glow.addColorStop(0.12, side < 0 ? 'rgba(255,40,40,0.9)' : 'rgba(60,130,255,0.9)');
      glow.addColorStop(1, side < 0 ? 'rgba(255,40,40,0)' : 'rgba(60,130,255,0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(at[0], at[1], r, 0, Math.PI * 2);
      g.fill();
    }
  }

  // Driving the fire engine on its way: its lights flashing at the top
  // corners of the windshield, red, then blue.
  cabLights() {
    const { g, W } = this;
    const red = Math.floor(this.t * 6) % 2 === 0;
    const r = Math.min(W * 0.55, 260);
    for (const left of [true, false]) {
      if (left !== red) continue;
      const x = left ? 0 : W;
      const glow = g.createRadialGradient(x, 0, 0, x, 0, r);
      glow.addColorStop(0, left ? 'rgba(255,40,40,0.85)' : 'rgba(60,130,255,0.85)');
      glow.addColorStop(1, left ? 'rgba(255,40,40,0)' : 'rgba(60,130,255,0)');
      g.fillStyle = glow;
      g.fillRect(left ? 0 : W - r, 0, r, r);
    }
  }

  // Why you're waiting, as a big picture at the top of the view.
  waitSign(why) {
    const { g } = this;
    const x = this.W / 2;
    const y = 112;
    const r = 46 + Math.sin(this.t * 6) * 3;
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.strokeStyle = '#e63946';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    if (why === 'light') D.signal(g, x, y, 170, 'red');
    else if (why === 'walk') D.walkSign(g, x, y, 300, 'stop', 0);
    else {
      g.font = '50px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      emoji(g, why === 'people' ? '🚶' : '🚗', x, y + 2);
    }
  }

  // The dashboard across the bottom of the windscreen, in the cab's colour,
  // and the steering wheel.
  // In the taxi, turned round: the back of the cab -- the roof and the
  // pillars round the back window (the street behind, out of it), the back
  // seat, and the fare sitting on it, buckled in -- and what's said: "Where
  // would you like to go?", and their answer, the store (waving). Slides in
  // as the driver turns (back: 0 to 1).
  backSeat(h, back) {
    const { g, W } = this;
    const H = this.seatH;
    const s2 = this.asking(h) ?? 0;
    const color = h.fare?.color || h.deliver?.color || '#4cc9f0';
    g.save();
    g.translate((1 - back) * W * 1.2, 0);
    // The roof lining, and the pillars either side of the back window.
    g.fillStyle = '#4a4a4a';
    g.beginPath();
    g.moveTo(-W * 0.04, 0);
    g.lineTo(W * 1.04, 0);
    g.lineTo(W * 1.04, H * 0.1);
    g.quadraticCurveTo(W / 2, H * 0.2, -W * 0.04, H * 0.1);
    g.closePath();
    g.fill();
    g.fillStyle = '#3a3a3a';
    for (const sd of [-1, 1]) {
      const x0 = sd < 0 ? 0 : W;
      g.beginPath();
      g.moveTo(x0 + sd * W * 0.04, 0);
      g.lineTo(x0 - sd * W * 0.02, 0);
      g.lineTo(x0 - sd * W * 0.16, H * 0.52);
      g.lineTo(x0 + sd * W * 0.04, H * 0.6);
      g.closePath();
      g.fill();
    }
    // The shelf under the back window, and the back seat.
    g.fillStyle = '#2b2b2b';
    g.fillRect(-W * 0.04, H * 0.5, W * 1.08, H * 0.06);
    const seat = '#1f2a44';
    g.fillStyle = seat;
    const sx = W * 0.06;
    const sw = W * 0.88;
    const sy = H * 0.55;
    g.beginPath();
    g.roundRect(sx, sy, sw, H * 0.5, W * 0.06);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.08)';
    g.lineWidth = 3;
    for (const u of [1 / 3, 2 / 3]) {
      g.beginPath();
      g.moveTo(sx + sw * u, sy + H * 0.04);
      g.lineTo(sx + sw * u, H);
      g.stroke();
    }
    // The fare: sitting in the middle, buckled in.
    const r = Math.min(W * 0.14, H * 0.11);
    const cx = W / 2;
    const cy = H * 0.5;
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(cx - r * 1.5, cy + r * 0.9, r * 3, H, r * 0.9);
    g.fill();
    // (Waving, as they answer.)
    const waving = s2 > ASK.answer && s2 < ASK.total - 0.8;
    const wave = waving ? Math.sin(this.t * 9) * 0.35 : 0;
    g.save();
    g.translate(cx + r * 1.35, cy + r * 1.4);
    g.rotate(waving ? -2.3 + wave : -0.25);
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(-r * 0.3, 0, r * 0.6, r * 1.6, r * 0.3);
    g.fill();
    g.fillStyle = '#f1c27d';
    g.beginPath();
    g.arc(0, r * 1.7, r * 0.34, 0, Math.PI * 2);
    g.fill();
    g.restore();
    // (The seat belt, across.)
    g.strokeStyle = '#6c757d';
    g.lineWidth = r * 0.22;
    g.beginPath();
    g.moveTo(cx - r * 1.3, cy + r * 1.1);
    g.lineTo(cx + r * 1.1, H);
    g.stroke();
    // The head: a face, smiling, and hair.
    g.fillStyle = '#f1c27d';
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#5a3825';
    g.beginPath();
    g.arc(cx, cy - r * 0.1, r * 1.04, Math.PI * 1.02, Math.PI * 1.98);
    g.fill();
    g.fillStyle = '#212529';
    for (const sd of [-1, 1]) {
      g.beginPath();
      g.arc(cx + sd * r * 0.36, cy + r * 0.05, r * 0.12, 0, Math.PI * 2);
      g.fill();
    }
    g.strokeStyle = '#212529';
    g.lineWidth = Math.max(2, r * 0.09);
    g.lineCap = 'round';
    g.beginPath();
    const talking = s2 > ASK.answer && s2 < ASK.answer + 1.4 ? Math.abs(Math.sin(this.t * 14)) : 0;
    g.ellipse(cx, cy + r * 0.38, r * 0.34, r * (0.14 + 0.16 * talking), 0, 0, Math.PI);
    g.stroke();
    // What's said, in bubbles: the driver's question (from down here) --
    // then their answer, with a picture of where (the store).
    const bubble = (x, y, w, bh, tail, text, pic) => {
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#212529';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(x, y, w, bh, 16);
      g.fill();
      g.stroke();
      g.beginPath();
      g.moveTo(tail[0] - 10, y + (tail[1] > y ? bh : 0));
      g.lineTo(tail[0], tail[1]);
      g.lineTo(tail[0] + 10, y + (tail[1] > y ? bh : 0));
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffff';
      g.fillRect(tail[0] - 8.5, y + (tail[1] > y ? bh - 2 : 0), 17, 4);
      g.fillStyle = '#212529';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const fs = Math.round(Math.min(22, W * 0.05));
      g.font = `bold ${fs}px system-ui, sans-serif`;
      if (pic) {
        g.font = `${Math.round(bh * 0.6)}px system-ui, sans-serif`;
        emoji(g, pic, x + bh * 0.55, y + bh / 2);
        g.font = `bold ${fs}px system-ui, sans-serif`;
        g.fillText(text, x + bh * 0.55 + (w - bh * 0.55) / 2, y + bh / 2);
      } else g.fillText(text, x + w / 2, y + bh / 2);
    };
    const bw = Math.min(W - 24, 330);
    if (s2 > ASK.where - 0.1 && s2 < ASK.answer + 0.3) bubble((W - bw) / 2, H * 0.78, bw, 52, [W * 0.3, H], 'Where would you like to go?');
    if (s2 > ASK.answer - 0.1 && s2 < ASK.total - 0.6) bubble(W - bw * 0.8 - 12, cy - r * 2.9, bw * 0.8, 64, [cx + r * 0.2, cy - r * 1.1], 'To the store, please!', '🛒');
    g.restore();
  }

  dashboard(h, wheel) {
    const { g, W } = this;
    const top = this.seatH - Math.min(90, this.seatH * 0.16);
    g.fillStyle = { garbage: '#2f3e46', mail: '#3d0e14', mixer: '#4a3b1a' }[h.kind] || '#333333';
    g.beginPath();
    g.moveTo(0, this.seatH);
    g.lineTo(0, top + 18);
    g.quadraticCurveTo(W / 2, top - 14, W, top + 18);
    g.lineTo(W, this.seatH);
    g.closePath();
    g.fill();
    const r = Math.min(W * 0.2, 80);
    const cx = W / 2;
    const cy = this.seatH + r * 0.25;
    g.save();
    g.translate(cx, cy);
    g.rotate(wheel);
    g.strokeStyle = '#1b1b1b';
    g.lineWidth = r * 0.22;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.stroke();
    g.lineWidth = r * 0.14;
    g.beginPath();
    for (const a of [Math.PI, 0, -Math.PI / 2]) {
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.stroke();
    g.fillStyle = COLORS[h.kind];
    g.beginPath();
    g.arc(0, 0, r * 0.28, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }

  // The ball button: a tennis ball, bouncing gently.
  drawFetch(q) {
    if (!q) return;
    const { g } = this;
    const y = q.y - Math.abs(Math.sin(this.t * 4)) * 4;
    g.fillStyle = 'rgba(255,200,0,0.35)';
    g.beginPath();
    g.arc(q.x, y, q.r + 7, 0, Math.PI * 2);
    g.fill();
    // (Yellow-green and fuzzy, the two white curves of its seam.)
    const r = q.r;
    const fur = g.createRadialGradient(q.x - r * 0.35, y - r * 0.35, r * 0.1, q.x, y, r);
    fur.addColorStop(0, '#f4ff6a');
    fur.addColorStop(1, '#b5d82a');
    g.fillStyle = fur;
    g.strokeStyle = COLORS.walker;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(q.x, y, r, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.save();
    g.beginPath();
    g.arc(q.x, y, r - 2, 0, Math.PI * 2);
    g.clip();
    g.strokeStyle = '#ffffff';
    g.lineWidth = Math.max(3, r * 0.11);
    g.lineCap = 'round';
    g.beginPath();
    g.arc(q.x - r * 1.25, y, r * 0.95, -1.05, 1.05);
    g.stroke();
    g.beginPath();
    g.arc(q.x + r * 1.25, y, r * 0.95, Math.PI - 1.05, Math.PI + 1.05);
    g.stroke();
    g.restore();
  }

  // The buttons over the helpers waiting to start: a round button in the
  // helper's colour, with its next job's picture, pulsing gently, and a
  // little green "go" in the corner.
  drawGo() {
    const { g } = this;
    for (const b of this.goButtons()) {
      // (The one just suggested: bouncing, with a glowing ring.)
      const hinted = this.hint?.h === b.h;
      const hop = hinted ? Math.abs(Math.sin(this.t * 6)) * Math.max(0.35, 1 - (this.t - this.hint.t) / 3) : 0;
      b.y -= hop * 12;
      const r = b.r * (1 + Math.sin(this.t * 5) * 0.06) * (hinted ? 1.15 : 1);
      const c = COLORS[b.h.kind];
      if (hinted) {
        g.fillStyle = `rgba(255,209,102,${0.45 + 0.3 * Math.sin(this.t * 8)})`;
        g.beginPath();
        g.arc(b.x, b.y, r + 9, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = 'rgba(0,0,0,0.18)';
      g.beginPath();
      g.arc(b.x, b.y + 3, r, 0, Math.PI * 2);
      g.fill();
      // (Its point: down at the helper -- or, kept in view at the edge of
      // the screen, toward where it is.)
      const [ux, uy] = b.edge ? [b.edge.x, b.edge.y] : [0, 1];
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(b.x + ux * r * 0.8 - uy * r * 0.35, b.y + uy * r * 0.8 + ux * r * 0.35);
      g.lineTo(b.x + ux * (r + 9), b.y + uy * (r + 9));
      g.lineTo(b.x + ux * r * 0.8 + uy * r * 0.35, b.y + uy * r * 0.8 - ux * r * 0.35);
      g.fill();
      g.beginPath();
      g.arc(b.x, b.y, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(b.x, b.y, r * 0.78, 0, Math.PI * 2);
      g.fill();
      g.font = `${Math.round(r * 0.95)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      emoji(g, b.icon, b.x, b.y + 1);
      const [gx, gy, gr] = [b.x + r * 0.72, b.y - r * 0.72, r * 0.42];
      g.fillStyle = '#2ecc71';
      g.strokeStyle = '#ffffff';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(gx, gy, gr, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(gx - gr * 0.3, gy - gr * 0.45);
      g.lineTo(gx + gr * 0.5, gy);
      g.lineTo(gx - gr * 0.3, gy + gr * 0.45);
      g.closePath();
      g.fill();
    }
  }

  // Arrows over where the helpers (those given) are going, and -- once the
  // mail van's started -- the letters and parcels houses are waiting for;
  // little pictures popping up where a job was done.
  overlays(view, pointing) {
    const { g } = this;
    const bob = Math.sin(this.t * 5) * 0.06;
    const size = (x, y, z) => Math.min(150, view.scale(x, y, z));
    const waiting = new Map();
    const mail = this.helpers.find((h) => h.kind === 'mail');
    for (const j of this.town.jobs) if (mail && this.started(mail) && !this.done.has(j.i) && (j.kind === 'letter' || j.kind === 'parcel')) waiting.set(j.place, ICONS[j.kind]);
    for (const p of this.town.places) {
      if (!waiting.has(p.id)) continue;
      const [x, y, z] = [p.x + (p.w || 1) / 2, p.y + (p.h || 1) / 2, 0.75];
      const at = view.at(x, y, z);
      if (at) D.bubble(g, at[0], at[1], size(x, y, z) * 0.9, waiting.get(p.id), bob * size(x, y, z));
    }
    for (const h of pointing) {
      const dest = this.targetPlace(h);
      if (!dest) continue;
      const [x, y, z] = [dest.x + (dest.w || 1) / 2, dest.y + (dest.h || 1) / 2, 0.85];
      const at = view.at(x, y, z);
      if (at) D.arrow(g, at[0], at[1], size(x, y, z), COLORS[h.kind], bob * size(x, y, z));
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const f of this.fx) {
      const at = view.at(f.x, f.y, 0.7 + f.t * 0.8);
      if (!at) continue;
      g.globalAlpha = Math.max(0, 1 - f.t / 1.4);
      g.font = `${Math.round(size(f.x, f.y, 0.7) * (0.5 + f.t * 0.3) * f.k)}px system-ui, sans-serif`;
      emoji(g, f.icon, at[0], at[1]);
    }
    g.globalAlpha = 1;
  }

  // The driving buttons: ◀ ▲ ▶ along the bottom (the way to turn glowing),
  // and the way back out to the town, top left.
  drawPads() {
    const { g } = this;
    const f = this.fp;
    g.fillStyle = '#f1f5f9';
    g.fillRect(0, this.seatH, this.W, this.H - this.seatH);
    const glow = 0.5 + 0.5 * Math.sin(this.t * 8);
    const car = this.usePedals();
    for (const b of this.padList()) {
      // (Faded: it would do nothing now, so it does nothing.)
      const live = this.can(b.act);
      g.globalAlpha = live ? 1 : 0.25;
      if (b.act === 'lamp') this.drawLamp(b);
      else if (b.act === 'horn') this.drawHorn(b);
      else if (b.act === 'gas') this.drawGas(b);
      else if (b.act === 'wheel') this.drawWheel(b);
      else {
        // An arrow. Walking: glowing, the way to the job where the way
        // divides next. Driving: ◀ or ▶ lit up yellow while it's the way
        // you're turning at the next corner -- and glowing gently, the way
        // to the job, if that's a turn. Just pressed: a flash.
        const way = b.act === 'go' ? 'straight' : b.act;
        const chosen = (car && f.intent === b.act) || (f.ride && f.hold?.act === b.act);
        const lit = live && !chosen && way === (car ? f.hint : this.choosing() ? f.hint || 'straight' : 'straight');
        const flash = f.flash?.act === b.act ? Math.max(0, 1 - (this.t - f.flash.t) / 0.4) : 0;
        if (lit || flash) {
          g.fillStyle = `rgba(255,200,0,${Math.max(lit ? 0.35 + 0.4 * glow : 0, flash)})`;
          g.beginPath();
          g.arc(b.x, b.y, b.r + 9 + flash * 6, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = chosen ? '#ffd166' : b.act === 'go' ? '#2ecc71' : '#ffffff';
        g.strokeStyle = chosen ? '#e76f51' : '#1d3557';
        g.lineWidth = chosen ? 5 : 3;
        g.beginPath();
        g.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        // (The simple buttons, held up behind a car: ▲ is the horn.)
        if (b.act === 'go' && live && f.go && f.h.kind !== 'walker' && this.honkable(f.h)) {
          g.font = `${Math.round(b.r * 1.1)}px system-ui, sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          emoji(g, '📣', b.x, b.y + 2);
          continue;
        }
        const a = { go: -Math.PI / 2, left: Math.PI, right: 0 }[b.act];
        const s = b.r * 0.55;
        g.fillStyle = b.act === 'go' ? '#ffffff' : '#1d3557';
        g.beginPath();
        g.moveTo(b.x + Math.cos(a) * s, b.y + Math.sin(a) * s);
        g.lineTo(b.x + Math.cos(a + 2.4) * s, b.y + Math.sin(a + 2.4) * s);
        g.lineTo(b.x + Math.cos(a - 2.4) * s, b.y + Math.sin(a - 2.4) * s);
        g.closePath();
        g.fill();
      }
    }
    g.globalAlpha = 1;
  }

  // Could anything at (x, y) show, from this camera?
  seen(view, x, y) {
    if (view instanceof I.Eye) return view.sees(x, y);
    const [sx, sy] = view.at(x, y);
    const k = view.k;
    return sx > -k * 1.3 && sx < this.W + k * 1.3 && sy > -k * 0.7 && sy < this.viewH + k * 1.3;
  }

  // The way a helper's going, as points on the ground: from where it is,
  // along its lane (or the sidewalk) to the end of its path.
  routePoints(h) {
    if (h.kind === 'walker') return [{ x: h.x, y: h.y }, ...h.path.map((n) => this.walk.nodes[n])];
    const pts = [{ x: h.x, y: h.y }];
    let prev = h.tile;
    h.path.forEach((t, i) => {
      const d = t.x === prev.x && t.y === prev.y ? h.dir : { x: t.x - prev.x, y: t.y - prev.y };
      const n = h.path[i + 1];
      pts.push(lanePoint(t, d, n && { x: n.x - t.x, y: n.y - t.y }));
      prev = t;
    });
    return pts;
  }

  // The fire: flames licking up from the roof and smoke rising -- and,
  // with the fire engine there, the hose's water arcing onto it (and
  // steam, as it goes out).
  flames(view) {
    const { g, t } = this;
    const k = this.blaze();
    if (this.fire && k > 0) {
      const p = this.place(this.fire.place);
      const [cx, cy] = [p.x + (p.w || 1) / 2, p.y + (p.h || 1) / 2];
      const base = view.at(cx, cy, 0.7);
      if (base) {
        const s = Math.min(260, view.scale(cx, cy, 0.7));
        // Smoke (or steam, being put out), puffing up.
        for (let i = 0; i < 6; i++) {
          const u = (t * 0.35 + i / 6) % 1;
          g.fillStyle = this.fire.douse === null ? `rgba(70,70,70,${0.35 * (1 - u)})` : `rgba(235,240,245,${0.55 * (1 - u)})`;
          g.beginPath();
          g.arc(base[0] + Math.sin(i * 2.1 + t) * s * 0.08 + u * s * 0.15, base[1] - s * (0.35 + u * 0.9), s * (0.07 + u * 0.14), 0, Math.PI * 2);
          g.fill();
        }
        // Flames: tongues of orange round yellow, flickering.
        for (let i = 0; i < 5; i++) {
          const x = base[0] + (i - 2) * s * 0.13;
          const hgt = s * k * (0.45 + 0.16 * Math.sin(t * 11 + i * 1.7) + (i === 2 ? 0.15 : 0));
          const w = s * k * 0.11;
          for (const [col, f] of [['#ff6b00', 1], ['#ffd166', 0.55]]) {
            g.fillStyle = col;
            g.beginPath();
            g.moveTo(x - w * f, base[1]);
            g.quadraticCurveTo(x - w * f, base[1] - hgt * f * 0.6, x + Math.sin(t * 7 + i) * w * 0.4, base[1] - hgt * f);
            g.quadraticCurveTo(x + w * f, base[1] - hgt * f * 0.6, x + w * f, base[1]);
            g.closePath();
            g.fill();
          }
        }
      }
    }
    // The hose: drops of water arcing from the fire engine up onto the roof.
    for (const h of this.helpers) {
      if (!h.spray) continue;
      const { at } = h.spray;
      for (let i = 0; i < 16; i++) {
        const u = (t * 1.6 + i / 16) % 1;
        const x = h.x + (at.x - h.x) * u;
        const y = h.y + (at.y - h.y) * u;
        const z = 0.45 + 0.25 * u + Math.sin(Math.PI * u) * 0.55;
        const q = view.at(x, y, z);
        if (!q) continue;
        g.fillStyle = 'rgba(76,201,240,0.9)';
        g.beginPath();
        g.arc(q[0], q[1], Math.max(1.5, Math.min(9, view.scale(x, y, z) * 0.035)), 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  // Little yellow arrows along a way on the ground, pointing the way it
  // goes (not within near of from).
  dots(view, pts, from, near) {
    let left = 0;
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len < 1e-6) continue;
      const [ux, uy] = [(b.x - a.x) / len, (b.y - a.y) / len];
      for (; left < len; left += 0.35) {
        const u = left / len;
        const [px, py] = [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u];
        if (Math.hypot(px - from.x, py - from.y) <= near || !this.seen(view, px, py)) continue;
        // (An arrow: a short shaft, and the head in front.)
        const at = (along, side) => [px + ux * along - uy * side, py + uy * along + ux * side];
        I.flat(this.g, view, [
          at(-0.11, 0.024), at(0.01, 0.024), at(0.01, 0.068), at(0.11, 0),
          at(0.01, -0.068), at(0.01, -0.024), at(-0.11, -0.024),
        ], '#ffd166', 0.01);
      }
      left -= len;
    }
  }

  // Which way the street at the edge of town (x, y) goes out of it.
  outOf(x, y) {
    if (isRoad(x, y - 1) || isRoad(x, y + 1)) return { x: 0, y: y === 0 ? -1 : 1 };
    return { x: x === 0 ? -1 : 1, y: 0 };
  }

  // The ground: the places' yards, the sidewalks and streets, the middle
  // lines, crosswalks and stop lines.
  // The sea, west of town (with Island City out in it).
  drawSea(view) {
    I.rect(this.g, view, -40, -40, SIZE + 40, SIZE + 40, '#4ea8de', -0.15);
  }

  // Out past the edge of town: the island (its beach, its grass, its
  // airstrip), and the airport (its grass, its runway).
  drawAway(view) {
    const { g } = this;
    const S = ISLAND;
    const ring = (r) => Array.from({ length: 28 }, (_, k) => [S.x + Math.cos((k / 28) * Math.PI * 2) * r, S.y + Math.sin((k / 28) * Math.PI * 2) * r * 0.95]);
    I.flat(g, view, ring(S.r), '#e9d8a6', -0.04);
    I.flat(g, view, ring(S.r - 0.45), '#8fd16a', -0.02);
    I.rect(g, view, S.x - 1.9, S.y - 0.32, S.x + 2.9, S.y + 0.32, '#5d6470');
    for (let x = S.x - 1.6; x < S.x + 2.6; x += 0.6) I.rect(g, view, x, S.y - 0.03, x + 0.3, S.y + 0.03, '#f8f9fa');
    // (Island City's road: round the south of the island, a white line
    // down the middle, a turning circle at the end.)
    const road = ISLE_ROAD;
    for (let k = 1; k < road.length; k++) {
      const [p, q] = [road[k - 1], road[k]];
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const [nx, ny] = [(-(q.y - p.y) / d) * 0.28, ((q.x - p.x) / d) * 0.28];
      // (a little past each end, so the bends join up)
      const [ex, ey] = [((q.x - p.x) / d) * 0.03, ((q.y - p.y) / d) * 0.03];
      I.flat(g, view, [[p.x - ex + nx, p.y - ey + ny], [q.x + ex + nx, q.y + ey + ny], [q.x + ex - nx, q.y + ey - ny], [p.x - ex - nx, p.y - ey - ny]], '#5d6470', -0.01);
    }
    const end = road[road.length - 1];
    I.disc(g, view, end.x, end.y, 0.46, 0.46, '#5d6470', -0.01);
    for (let v = 0.25; v < ISLE_LEN - 0.4; v += 0.5) {
      const [a, b] = [Play.islePoint(v), Play.islePoint(v + 0.22)];
      const [nx, ny] = [-Math.sin(a.a) * 0.025, Math.cos(a.a) * 0.025];
      I.flat(g, view, [[a.x + nx, a.y + ny], [b.x + nx, b.y + ny], [b.x - nx, b.y - ny], [a.x - nx, a.y - ny]], '#f8f9fa', -0.005);
    }
    const R = RUNWAY;
    I.rect(g, view, SIZE - 0.02, 3.4, R.x1 + 0.8, 7.6, '#8fd16a');
    I.rect(g, view, SIZE - 0.02, R.y - 0.4, R.x1 + 0.4, R.y + 0.4, '#5d6470');
    for (let x = R.x0; x < R.x1; x += 0.7) I.rect(g, view, x, R.y - 0.03, x + 0.35, R.y + 0.03, '#f8f9fa');
  }

  drawGround(view) {
    const { g } = this;
    const R = (x0, y0, x1, y1, c) => I.rect(g, view, x0, y0, x1, y1, c);
    for (const p of this.town.places) {
      const c = { park: '#6cc04a', lot: '#c8a27a', dump: '#a98467', yard: '#e9c46a' }[p.kind];
      if (c) R(p.x + 0.06, p.y + 0.06, p.x + (p.w || 1) - 0.06, p.y + (p.h || 1) - 0.06, c);
      if (p.kind === 'park') I.disc(g, view, p.x + PARK_POND.x, p.y + PARK_POND.y, PARK_POND.r, 0.3, '#4cc9f0');
    }
    const roads = [];
    for (let x = 0; x < SIZE; x++) for (let y = 0; y < SIZE; y++) if (isRoad(x, y) && this.seen(view, x + 0.5, y + 0.5)) roads.push([x, y]);
    const W = 0.18;
    for (const [x, y] of roads) R(x - W, y - W, x + 1 + W, y + 1 + W, '#b5bac2');
    for (const [x, y] of roads) R(x - W + 0.02, y - W + 0.02, x + 1 + W - 0.02, y + 1 + W - 0.02, '#e1e4e9');
    for (const [x, y] of roads) R(x - 0.003, y - 0.003, x + 1.003, y + 1.003, '#5d6470');
    // The turning circles at the ends of the streets, round an island.
    for (const [x, y] of roads) {
      if (!atEdge(x, y)) continue;
      const o = circleAt({ x, y }, this.outOf(x, y));
      I.disc(g, view, o.x, o.y, CIRCLE.paved, CIRCLE.paved, '#5d6470', 0.001);
      I.disc(g, view, o.x, o.y, CIRCLE.island + 0.03, CIRCLE.island + 0.03, '#e1e4e9', 0.004);
      I.disc(g, view, o.x, o.y, CIRCLE.island, CIRCLE.island, '#6cc04a', 0.006);
    }
    const white = '#f8f9fa';
    for (const [x, y] of roads) {
      if (isJunction(x, y) || atEdge(x, y)) continue;
      const ns = isRoad(x, y - 1) || isRoad(x, y + 1);
      const a = (ns ? isJunction(x, y - 1) : isJunction(x - 1, y)) ? 0.44 : 0;
      const b = (ns ? isJunction(x, y + 1) : isJunction(x + 1, y)) ? 0.56 : 1;
      for (let u = a + 0.04; u < b - 0.04; u += 0.32) {
        const e = Math.min(b, u + 0.18);
        if (ns) R(x + 0.475, y + u, x + 0.525, y + e, white);
        else R(x + u, y + 0.475, x + e, y + 0.525, white);
      }
    }
    for (const { ix: x, iy: y, arm } of this.crossings) {
      if (!this.seen(view, x + 0.5, y + 0.5)) continue;
      for (let q = 0; q < 5; q++) {
        const o = 0.06 + q * 0.2;
        if (arm === 'n') R(x + o, y - 0.4, x + o + 0.1, y - 0.1, white);
        if (arm === 's') R(x + o, y + 1.1, x + o + 0.1, y + 1.4, white);
        if (arm === 'w') R(x - 0.4, y + o, x - 0.1, y + o + 0.1, white);
        if (arm === 'e') R(x + 1.1, y + o, x + 1.4, y + o + 0.1, white);
      }
      if (arm === 'n') R(x, y - 0.48, x + 0.5, y - 0.44, white);
      if (arm === 's') R(x + 0.5, y + 1.44, x + 1, y + 1.48, white);
      if (arm === 'w') R(x - 0.48, y + 0.5, x - 0.44, y + 1, white);
      if (arm === 'e') R(x + 1.44, y, x + 1.48, y + 0.5, white);
    }
    // From above: the way each helper on its way is going, in dots along
    // the road (or the sidewalk), the same as from the driver's seat.
    if (view instanceof I.View) {
      for (const h of this.helpers) {
        if (!h.path.length || h.budging) continue;
        this.dots(view, this.routePoints(h), { x: h.x, y: h.y }, 0.3);
      }
    }
    // Shadows under everyone.
    for (const m of [...this.helpers, ...this.ambient]) {
      if (this.fp?.h === m && !(this.fp.away > 0.25)) continue; // (you, in the cab)
      const r = m.kind === 'person' || m.kind === 'walker' ? 0.12 : 0.3;
      if (view instanceof I.Eye && Math.hypot(m.x - view.x, m.y - view.y) < 0.45) continue;
      if (this.seen(view, m.x, m.y)) I.disc(g, view, m.x, m.y, r, r, 'rgba(0,0,0,0.16)');
    }
  }

  // Everything standing up in the town: { x, y (where it stands), d (how
  // near), tall (how high it stands, if it can hide a helper), draw(alpha) }.
  // (From the driver's seat, not the truck you're in -- just the dog, when
  // you're walking it.)
  things(view) {
    const { g, t } = this;
    const list = [];
    const add = (x, y, draw, tall = 0, close = 0.2, fade = 1) => {
      if (!this.seen(view, x, y)) return;
      // (Not anyone right on top of you, filling the view.)
      if (view instanceof I.Eye && Math.hypot(x - view.x, y - view.y) < close) return;
      list.push({ x, y, d: view.depth(x, y), tall, draw, fade });
    };
    const model = (m, tall, close, fade) => add(m.x, m.y, (a) => I.paint(g, view, m.parts, a), tall, close, fade);
    // (Playing fetch, walking the dog yourself: the park's trees near you
    // see-through, so as not to hide the ball and the dog.)
    const see = view instanceof I.Eye ? this.fp?.see || 0 : 0;
    const thin = (x, y) => 1 - 0.75 * see * clamp((1.6 - Math.hypot(x - view.x, y - view.y)) / 0.5, 0, 1);
    const sign = (x, y, z, icon) => {
      const at = view.at(x, y, z);
      if (!at) return;
      g.font = `${Math.round(Math.min(120, view.scale(x, y, z) * 0.34))}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      emoji(g, icon, at[0], at[1]);
    };
    // Island City: tall bright buildings and palm trees.
    for (const [bx, by, tall, c] of [[-10.6, 7.0, 1.4, '#ff8fab'], [-9.3, 6.5, 1.9, '#a0c4ff'], [-8.1, 7.1, 1.1, '#ffd166'], [-11.4, 6.0, 0.9, '#9bf6ff'], [-7.9, 9.85, 1.3, '#caffbf']]) {
      const m = new I.Model(bx, by);
      m.box(-0.3, -0.3, 0, 0.3, 0.3, tall, c);
      m.box(-0.33, -0.33, tall, 0.33, 0.33, tall + 0.05, '#495057');
      model(m, tall);
    }
    for (const [px, py] of [[-12.6, 7.6], [-12.9, 9.9], [-11.2, 12.1], [-8.4, 12.4], [-6.3, 11.6], [-6.4, 6.9], [-7.8, 5.0], [-11.0, 4.9], [-6.1, 8.0]]) model(I.palm(px, py, 1.1), 0.6);
    // The restaurant (🍝) and the pizza place (🍕), on Island City's road.
    for (const p of [Play.isle().restaurant, Play.isle().pizza]) {
      const m = I.building(p.at.x, p.at.y, p.head, ...(p.kind === 'restaurant' ? ['#ffcad4', '#9d0208'] : ['#ffe8a3', '#2a9d8f']));
      add(p.at.x, p.at.y, (a) => {
        I.paint(g, view, m.parts, a);
        g.globalAlpha = a;
        sign(p.at.x + Math.cos(p.head) * 0.42, p.at.y + Math.sin(p.head) * 0.42, 0.55, SIGNS[p.kind]);
        g.globalAlpha = 1;
      }, 0.95);
    }
    // The ferry's landings: a ramp out from the end of the street, and one
    // up from the island's shore -- and the ferry (with the car aboard it,
    // on its deck).
    const isleShore = ISLE_ROAD[0];
    const bow = { x: FERRY_ISLE.x + Math.cos(FERRY_HEAD) * 0.6, y: FERRY_ISLE.y + Math.sin(FERRY_HEAD) * 0.6 };
    model(I.quay(0.08, 6.5, -0.72, 6.5), 0.1, 0);
    model(I.quay(bow.x, bow.y, isleShore.x + Math.cos(FERRY_HEAD) * 0.1, isleShore.y + Math.sin(FERRY_HEAD) * 0.1), 0.1, 0);
    {
      const F = this.ferry;
      const boat = I.ferry(F.x, F.y, F.head);
      const c = F.car;
      const shown = c && !(this.fp?.h === c && this.fp.away <= 0.25);
      const car = shown && I.vehicle(c.kind, c.x, c.y, c.head, t, c.color, c.z || 0);
      add(F.x, F.y, (a) => {
        I.paint(g, view, boat.parts, a);
        if (car) I.paint(g, view, car.parts, a);
      }, 0.5, 0);
    }
    const taken = new Set();
    for (const p of this.town.places) {
      for (let x = p.x; x < p.x + (p.w || 1); x++) for (let y = p.y; y < p.y + (p.h || 1); y++) taken.add(y * SIZE + x);
      const cx = p.x + (p.w || 1) / 2;
      const cy = p.y + (p.h || 1) / 2;
      const h = Math.atan2(p.door.y - p.y, p.door.x - p.x);
      if (p.kind === 'home') model(I.house(cx, cy, h, p.color), 0.95);
      else if (BUILDINGS[p.kind]) {
        const m = I.building(cx, cy, h, ...BUILDINGS[p.kind]);
        add(cx, cy, (a) => {
          I.paint(g, view, m.parts, a);
          g.globalAlpha = a;
          sign(...this.signOf(p), SIGNS[p.kind]);
          g.globalAlpha = 1;
        }, 0.95);
      } else if (p.kind === 'police') {
        const m = I.policeStation(cx, cy, h);
        add(cx, cy, (a) => {
          I.paint(g, view, m.parts, a);
          g.globalAlpha = a;
          sign(cx + Math.cos(h) * 0.42, cy + Math.sin(h) * 0.42, 0.54, SIGNS.police);
          g.globalAlpha = 1;
        }, 0.95);
      } else if (p.kind === 'ferry') {
        const m = I.ferryTerminal(cx, cy, h);
        add(cx, cy, (a) => {
          I.paint(g, view, m.parts, a);
          g.globalAlpha = a;
          sign(cx, cy, 0.85, SIGNS.ferry);
          g.globalAlpha = 1;
        }, 0.7);
      } else if (p.kind === 'airport') {
        const m = I.terminal(cx, cy, h);
        add(cx, cy, (a) => {
          I.paint(g, view, m.parts, a);
          g.globalAlpha = a;
          sign(cx, cy, 0.7, SIGNS.airport);
          g.globalAlpha = 1;
        }, 1);
      } else if (p.kind === 'tower') {
        const m = I.tower(cx, cy, h, this.towerNow, t);
        add(cx, cy, (a) => {
          I.paint(g, view, m.parts, a);
          if (this.towerNow < TOWER) {
            g.globalAlpha = a;
            sign(cx - 0.75, cy - 0.75, 0.5, SIGNS.tower);
            g.globalAlpha = 1;
          }
        }, 0.4 + Math.max(0, Math.floor(this.towerNow) - 1) * 0.36);
      } else if (p.kind === 'hospital') {
        const m = I.hospital(cx, cy, h);
        add(cx, cy, (a) => {
          I.paint(g, view, m.parts, a);
          g.globalAlpha = a;
          sign(cx + Math.cos(h) * 0.72, cy + Math.sin(h) * 0.72, 1.18, SIGNS.hospital);
          g.globalAlpha = 1;
        }, 1.5);
      } else if (p.kind === 'grocery' || p.kind === 'farm' || p.kind === 'taxi') {
        const m = p.kind === 'grocery' ? I.grocery(cx, cy, h) : p.kind === 'farm' ? I.farm(cx, cy, h) : I.taxiStand(cx, cy, h);
        const out = p.kind === 'grocery' ? 0.62 : 0.3;
        add(cx, cy, (a) => {
          I.paint(g, view, m.parts, a);
          g.globalAlpha = a;
          sign(cx + Math.cos(h) * out, cy + Math.sin(h) * out, p.kind === 'grocery' ? 0.82 : 0.6, SIGNS[p.kind]);
          g.globalAlpha = 1;
        }, p.kind === 'grocery' ? 0.8 : 0.5);
      } else if (p.kind === 'school' || p.kind === 'bank') {
        const school = p.kind === 'school';
        const m = school ? I.school(cx, cy, h, t) : I.bank(cx, cy, h);
        const out = school ? 0.86 : 0.44;
        add(cx, cy, (a) => {
          I.paint(g, view, m.parts, a);
          g.globalAlpha = a;
          sign(cx + Math.cos(h) * out, cy + Math.sin(h) * out, school ? 0.98 : 0.66, SIGNS[p.kind]);
          g.globalAlpha = 1;
        }, school ? 1.3 : 0.95);
      } else if (p.kind === 'firehouse') {
        const m = I.firehouse(cx, cy, h);
        add(cx, cy, (a) => {
          I.paint(g, view, m.parts, a);
          g.globalAlpha = a;
          sign(cx + Math.cos(h) * 0.42, cy + Math.sin(h) * 0.42, 0.56, SIGNS.firehouse);
          g.globalAlpha = 1;
        }, 0.95);
      } else if (p.kind === 'lot') {
        if (this.stage[p.id]) model(I.house(cx, cy, h, p.color, this.stage[p.id]), 0.95);
        else model(I.stakes(cx, cy));
      } else if (p.kind === 'dump' || p.kind === 'yard') {
        const m = p.kind === 'dump' ? I.heap(cx, cy) : I.bricks(cx, cy);
        add(cx, cy, (a) => {
          I.paint(g, view, m.parts, a);
          sign(cx, cy, 0.6, SIGNS[p.kind]);
        });
      } else if (p.kind === 'park') {
        for (const [tx, ty, size] of PARK_TREES) model(I.tree(p.x + tx, p.y + ty, size), 0.75, 0.2, see ? thin(p.x + tx, p.y + ty) : 1);
        model(I.bench(p.x + 0.95, p.y + 0.9));
      }
      // A bin out by the door, waiting for the truck: trash (green) or
      // recycling (blue).
      const bin = this.town.jobs.find((j) => (j.kind === 'bin' || j.kind === 'recycle') && j.place === p.id && !this.done.has(j.i));
      if (bin) model(I.bin(cx + (p.door.x - p.x) * 0.4, cy + (p.door.y - p.y) * 0.4, bin.kind === 'recycle'));
      // A child out front with a backpack, waiting for the school bus --
      // till the bus comes and they're walking out to it.
      const kid = this.town.jobs.find((j) => j.kind === 'kid' && j.place === p.id && !this.done.has(j.i));
      if (kid) {
        const kx = cx + (p.door.x - p.x) * 0.42 + (p.door.y - p.y) * 0.2;
        const ky = cy + (p.door.y - p.y) * 0.42 - (p.door.x - p.x) * 0.2;
        const m = I.person(kx, ky, h, t, p.color || '#4cc9f0', { kid: true });
        add(kx, ky, (a) => {
          I.paint(g, view, m.parts, a);
          sign(kx, ky, 0.5 + Math.abs(Math.sin(t * 3)) * 0.05, '🎒');
        }, 0, 0.3);
      }
      // Someone out front waiting for the taxi, waving.
      if (this.town.jobs.some((j) => j.kind === 'fare' && j.place === p.id && !this.done.has(j.i))) {
        const kx = cx + (p.door.x - p.x) * 0.42 - (p.door.y - p.y) * 0.2;
        const ky = cy + (p.door.y - p.y) * 0.42 + (p.door.x - p.x) * 0.2;
        const m = I.person(kx, ky, h, t, p.color || '#4cc9f0');
        add(kx, ky, (a) => {
          I.paint(g, view, m.parts, a);
          sign(kx, ky, 0.62 + Math.abs(Math.sin(t * 3)) * 0.05, '🙋');
        }, 0, 0.45);
      }
      // Someone poorly outside their house (🤒), waiting for the ambulance;
      // or hurt out at the park or the farm (🤕), waiting for the
      // helicopter.
      const sick = this.town.jobs.find((j) => (j.kind === 'patient' || j.kind === 'lift') && j.place === p.id && !this.done.has(j.i));
      if (sick) {
        const out = sick.kind === 'lift' ? 0.15 : 0.42;
        const kx = cx + (p.door.x - p.x) * out + (p.door.y - p.y) * 0.25;
        const ky = cy + (p.door.y - p.y) * out - (p.door.x - p.x) * 0.25;
        const m = I.person(kx, ky, h, t, p.color || '#ffadad');
        add(kx, ky, (a) => {
          I.paint(g, view, m.parts, a);
          sign(kx, ky, 0.62 + Math.abs(Math.sin(t * 3)) * 0.05, sick.kind === 'lift' ? '🤕' : '🤒');
        }, 0, 0.45);
      }
      // Food at the farm, waiting for the truck.
      if (this.town.jobs.some((j) => j.kind === 'crate' && j.place === p.id && !this.done.has(j.i))) {
        const mx = cx + (p.door.x - p.x) * 0.5;
        const my = cy + (p.door.y - p.y) * 0.5;
        add(mx, my, () => sign(mx, my, 0.35 + Math.abs(Math.sin(t * 3)) * 0.05, '🥕'));
      }
      // Money to go to the bank, waiting at the shop (or the café, or the
      // post office).
      if (this.town.jobs.some((j) => j.kind === 'cash' && j.place === p.id && !this.done.has(j.i))) {
        const mx = cx + (p.door.x - p.x) * 0.5;
        const my = cy + (p.door.y - p.y) * 0.5;
        add(mx, my, () => sign(mx, my, 0.35 + Math.abs(Math.sin(t * 3)) * 0.05, '💰'));
      }
    }
    // Trees where there's nothing else -- and a little one on each island.
    for (let x = 0; x < SIZE; x++) {
      for (let y = 0; y < SIZE; y++) {
        if (isRoad(x, y) && atEdge(x, y)) {
          const o = circleAt({ x, y }, this.outOf(x, y));
          model(I.tree(o.x, o.y, 0.55), 0.45);
        }
        if (isRoad(x, y) || taken.has(y * SIZE + x)) continue;
        model(I.tree(x + 0.32, y + 0.36, 1), 0.75);
        model(I.tree(x + 0.7, y + 0.68, 0.8), 0.6);
      }
    }
    // The traffic lights on the corners, and the walk signals by the
    // crosswalks (drawn flat, facing you).
    const flatOn = (x, y, z, draw) => {
      const at = view.at(x, y, z);
      if (at) draw(at, Math.min(220, view.scale(x, y, z)));
    };
    // Each light is on the far right-hand corner for the traffic it's for,
    // facing it (n: the way it faces): its lamps only show from in front.
    const front = (nx, ny, px, py) => {
      const [dx, dy] = view === this.eye ? [view.x - px, view.y - py] : [view.eye[0], view.eye[1]];
      return nx * dx + ny * dy > 0.6 * Math.hypot(dx, dy);
    };
    const POLES = [
      [-0.1, -0.34, 'ew', 1, 0], // going west
      [1.1, -0.34, 'ns', 0, 1], // going north
      [-0.1, 1.24, 'ns', 0, -1], // going south
      [1.1, 1.24, 'ew', -1, 0], // going east
    ];
    for (const { x, y } of this.junctions) {
      if (!isLit(x, y)) continue;
      const l = lights(x, y, t);
      for (const [cx, cy, axis, nx, ny] of POLES) {
        const m = I.pole(x + cx, y + cy, 0.42);
        add(x + cx, y + cy, () => {
          I.paint(g, view, m.parts);
          const back = !front(nx, ny, x + cx, y + cy);
          flatOn(x + cx, y + cy, 0.62, ([sx, sy], s) => D.signal(g, sx, sy, s * 0.8, l[axis], back));
        });
      }
    }
    const ENDS = { n: [[-0.1, -0.62], [1.1, -0.62]], s: [[-0.1, 1.62], [1.1, 1.62]], w: [[-0.62, -0.1], [-0.62, 1.1]], e: [[1.62, -0.1], [1.62, 1.1]] };
    for (const c of this.crossings) {
      if (!isLit(c.ix, c.iy)) continue;
      const sign2 = walkSignal(c, t);
      for (const [cx, cy] of ENDS[c.arm]) {
        const m = I.pole(c.ix + cx, c.iy + cy, 0.3);
        add(c.ix + cx, c.iy + cy, () => {
          I.paint(g, view, m.parts);
          flatOn(c.ix + cx, c.iy + cy, 0.38, ([sx, sy], s) => D.walkSign(g, sx, sy, s * 0.7, sign2, t));
        });
      }
    }
    // Everyone on the move. (Helpers with work to do bob now and then, to
    // say "tap me".)
    for (const m of [...this.ambient, ...this.helpers]) {
      const helper = this.helpers.includes(m);
      const idle = helper && !m.path.length && m.pause <= 0 && this.target(m);
      const lift = Math.sin(m.hop * Math.PI) * 0.35 + (idle && !this.fp ? Math.max(0, Math.sin(t * 4)) * 0.15 : 0);
      const going = m.path.length > 0 && !m.wait;
      const me = this.fp?.h === m;
      if (m.kind === 'walker' && m.fetch) {
        // Fetch: the walker (if it's not you) standing, the dog running for
        // the ball and back, and the ball.
        const q = this.fetchAt(m.fetch);
        if (!me) model(I.person(m.x, m.y, m.head, t, COLORS.walker, { z: lift }), 0, 0.45);
        const o = Play.dogOrigin(q.dog.x, q.dog.y, q.dog.head);
        model(I.dog(o.x, o.y, q.dog.head, t, q.dog.walking), 0, 0);
        model(I.ball(q.ball.x, q.ball.y, q.ball.z), 0, 0);
      } else if (m.kind === 'person' || m.kind === 'walker') {
        const dog = m.kind === 'walker';
        if (me || (dog && m.deliver)) model(I.dog(m.x, m.y, m.head, t, going), 0, 0);
        else model(I.person(m.x, m.y, m.head, t, dog ? COLORS.walker : m.color, { walking: going || m.playing > 0, dog, z: lift }), 0, 0.45);
      } else if (this.ferry.car === m) {
        // (Aboard the ferry: drawn on its deck.)
      } else if (!me || this.fp.away > 0.25) {
        const v = I.vehicle(m.kind, m.x, m.y, m.head, t, m.color, lift + (m.z || 0), !!m.deliver && this.postie(m.deliver).open, !!m.urgent || !!m.flying, m.kind === 'bus' ? m.load : m.kind === 'digger' ? (m.pause > 0 && m.digging ? (Math.sin(t * 5) + 1) / 2 : 0) : m.cargo);
        add(m.x, m.y, (a) => {
          I.paint(g, view, v.parts, a);
          if (m.urgent) this.beacon(view, m, (m.kind === 'police' ? 0.33 : 0.45) + lift + (m.z || 0));
          if (m.kind === 'garbage' && m.load) sign(m.x, m.y, 0.75 + lift, '🗑️'.repeat(Math.min(3, m.load)));
          if (m.kind === 'money' && m.load) sign(m.x, m.y, 0.72 + lift, '💰'.repeat(Math.min(3, m.load)));
          if (m.kind === 'food' && m.load) sign(m.x, m.y, 0.75 + lift, '🥕');
        });
      }
      // The postal worker out of the van, round the back for the letter or
      // parcel, up to the door with it, and back without it -- or anyone out
      // for a treat, into the shop and out with it.
      if (m.deliver?.kid) {
        // (Children, one after another, to the bus or off it into school.)
        const d = m.deliver;
        for (let k = 0; k < d.kids; k++) {
          const tk = d.t - k * d.gap;
          if (tk < 0 || tk >= d.total - (d.kids - 1) * d.gap) continue;
          const p = this.postie({ ...d, t: tk });
          if (!p.hidden) model(I.person(p.x, p.y, p.head, t, k === 0 && d.color ? d.color : ['#4cc9f0', '#ff6b6b', '#06d6a0', '#ffd166'][k % 4], { walking: p.walking, kid: !d.grown, carry: d.kind === 'back' ? 'shop' : null, z: p.z + (d.base || 0) }));
        }
      } else if (m.deliver) {
        const p = this.postie(m.deliver);
        const postie = m.kind === 'mail';
        const police = m.kind === 'police';
        if (!p.hidden) model(I.person(p.x, p.y, p.head, t, postie || police ? '#1d4e89' : m.deliver.color || COLORS[m.kind], { walking: p.walking, postie, police, carry: police ? null : p.carry, z: p.z }));
      }
    }
    // The robber: outside the shop (the 🦹 over them) till the police come;
    // then cuffed, walked to the car, and later into the jail.
    const rb = this.robberAt();
    if (rb) {
      const m = I.person(rb.x, rb.y, rb.head, t, '#212529', { walking: rb.walking, robber: true, cuffed: rb.cuffed, z: rb.z });
      add(rb.x, rb.y, (a) => {
        I.paint(g, view, m.parts, a);
        if (!rb.cuffed) sign(rb.x, rb.y, 0.75, '🦹');
      }, 0, 0.45);
    }
    return list;
  }

  // The level's jobs as pictures, each ticked off when it's done: in the
  // band at the bottom between the two turn buttons -- or, in the driver's
  // seat, small along the top.
  drawTray(seat) {
    const { g } = this;
    // (Along the bottom, from above: everything there is to do. In the
    // driver's seat, small along the top: the jobs of what's under way.)
    const items = seat ? this.activeJobs() : ACTIVITIES;
    const box = seat ? 30 : BOX;
    const gap = seat ? 4 : 5;
    const per = seat ? Math.max(1, Math.floor((this.W - 90) / (box + gap))) : this.per;
    const cols = Math.min(items.length, per);
    const rows = Math.ceil(items.length / per);
    let y0;
    if (seat) {
      y0 = 10;
    } else {
      const top = this.viewH;
      g.fillStyle = '#f1f5f9';
      g.fillRect(0, top, this.W, this.trayH);
      g.fillStyle = 'rgba(0,0,0,0.08)';
      g.fillRect(0, top, this.W, 2);
      y0 = top + (this.trayH - rows * (box + gap) + gap) / 2;
    }
    const x0 = seat ? 70 + (this.W - 70 - cols * (box + gap)) / 2 : (this.W - cols * (box + gap) + gap) / 2;
    if (!seat) this.trayBoxes = [];
    else this.seatBoxes = [];
    items.forEach((it, n) => {
      const x = x0 + (n % per) * (box + gap);
      const y = y0 + Math.floor(n / per) * (box + gap);
      if (!seat) {
        // Something to do: its picture, in a box the colour of its helper --
        // ringed in gold, glowing, while it's under way.
        const a = it;
        this.trayBoxes.push({ x, y, box, a });
        const h = this.helpers.find((m) => m.id === helperFor(a.id, this.towerNow));
        const on = a.id === 'fire' ? !!this.fire : a.id === 'robber' ? !!this.robber && !this.robber.caught : !!h && this.busyWith(h);
        if (on) {
          g.fillStyle = `rgba(255,209,102,${0.55 + 0.35 * Math.sin(this.t * 4)})`;
          g.beginPath();
          g.roundRect(x - 4, y - 4, box + 8, box + 8, 13);
          g.fill();
        }
        g.fillStyle = '#fff';
        g.strokeStyle = h ? COLORS[h.kind] || '#1d3557' : '#1d3557';
        g.lineWidth = 3;
        g.beginPath();
        g.roundRect(x, y, box, box, 10);
        g.fill();
        g.stroke();
        g.font = `${Math.round(box * 0.6)}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        emoji(g, a.icon, x + box / 2, y + box / 2 + 1);
        return;
      }
      const j = it;
      this.seatBoxes.push({ x, y, box, j });
      // (In the driver's seat: your jobs clear, everyone else's faded.)
      const others = seat && this.fp && j.helper !== this.fp.h.id;
      g.globalAlpha = others ? 0.55 : 1;
      const done = this.done.has(j.i);
      const mine = this.helpers.find((h) => h.id === j.helper);
      if (!done && mine && mine.chosen === j.i) {
        g.fillStyle = 'rgba(255,209,102,0.8)';
        g.beginPath();
        g.roundRect(x - 4, y - 4, box + 8, box + 8, 13);
        g.fill();
      }
      g.fillStyle = done ? '#c7f9cc' : '#fff';
      g.strokeStyle = COLORS[mine?.kind] || '#1d3557';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(x, y, box, box, 7);
      g.fill();
      g.stroke();
      g.font = `${Math.round(box * 0.6)}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.globalAlpha = (done ? 0.45 : 1) * (others ? 0.55 : 1);
      emoji(g, j.kind === 'build' && j.stage === 3 ? '🏠' : ICONS[j.kind], x + box / 2, y + box / 2 + 1);
      g.globalAlpha = others ? 0.55 : 1;
      if (done) {
        g.font = `900 ${Math.round(box * 0.55)}px system-ui, sans-serif`;
        g.fillStyle = '#2b9348';
        g.fillText('✓', x + box - box * 0.22, y + box * 0.27);
      }
      g.globalAlpha = 1;
    });
    if (seat) return;
    // The turn buttons: round arrows, anticlockwise and clockwise.
    for (const b of this.buttons) {
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#1d3557';
      g.lineWidth = 3;
      g.beginPath();
      g.arc(b.x, b.y, BTN, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      const r = BTN * 0.5;
      const a0 = -Math.PI * 0.85;
      const a1 = Math.PI * 0.45;
      g.lineWidth = 4;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(b.x, b.y, r, a0, a1, false);
      g.stroke();
      // The arrowhead, at the end it turns toward.
      const end = b.dir > 0 ? a1 : a0;
      const ex = b.x + r * Math.cos(end);
      const ey = b.y + r * Math.sin(end);
      const tx = -Math.sin(end) * b.dir;
      const ty = Math.cos(end) * b.dir;
      g.fillStyle = '#1d3557';
      g.beginPath();
      g.moveTo(ex + tx * 7, ey + ty * 7);
      g.lineTo(ex - ty * 6 - tx * 3, ey + tx * 6 - ty * 3);
      g.lineTo(ex + ty * 6 - tx * 3, ey - tx * 6 - ty * 3);
      g.closePath();
      g.fill();
    }
  }
}
