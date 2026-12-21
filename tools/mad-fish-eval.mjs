// Scores how hard every Mad Fish level is (or the ones named), by playing
// it thousands of times on the game's own physics, with the game's own
// rules for when a shot is over -- see FISH_README.md for what the numbers
// mean and how the levels were tuned with them.
//
//   node tools/mad-fish-eval.mjs [level ...] [--scale 1] [--jobs 4] [--out dir] [--md] [--report]
//
// Each level is played four ways:
//   1. flailing: every fish flung somewhere that reaches the level, its
//      trick tapped whenever (how often does luck clear it?);
//   2. the first shot's landscape: aims spread evenly over everything that
//      reaches the level (how big is the target?);
//   3. a practised player: knows the level, picks for each fish the aim
//      that does best allowing for an unsteady hand -- and then his hand
//      wobbles (angle, pull, the tap, when he lets go). Four hands, from
//      steady to shaky;
//   4. the key shot: how often his best first aim still dunks someone, with
//      a practised hand and a shaky one (how exact must it be?).
// The difficulty, 0 to 100, is mostly how often the practised player loses,
// plus how unlikely a flail is to win, plus how small the first target is.
//
// A level takes half a minute to ten minutes (--scale 0.5 for a quicker, rougher
// look); levels run side by side (--jobs). Each level's results are kept in
// --out (a folder in the temp directory, unless named) as level-N.json, and
// the table is of every level found there (--report: just the table; --md:
// as Markdown, for FISH_README.md). The dice are seeded: the same level
// scores the same every time.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { level, COUNT, POUCH, VMAX, BAND, G, MATS, FISHERMEN, SPARE, stars } from '../games/mad-fish/model.js';
import { Yard, STEP } from '../games/mad-fish/world.js';
import * as PL from '../games/mad-fish/lib/planck.js';

// Does anything on the level move by itself (so when you let go matters)?
export const timed = (L) => L.boats.length > 0 || L.cranes.length > 0 || L.nets.some((n) => n.hoist) || L.fishermen.some((g) => g.cast || g.route);

// A practised hand (one sigma): degrees of angle, a fraction of a full
// pull, seconds on the tap and on letting go. The four hands are 0.5, 1, 2
// and 3 times this.
export const NOISE = { angle: 2, power: 0.03, tap: 0.07, release: 0.15 };
export const HANDS = [0.5, 1, 2, 3];
const MIN_WAIT = 1.5; // the next fish hopping up (0.5 s), and a second to aim
const WAIT_SPAN = 6;

// What a level should score: up a straight line from the first level, the
// same step each level (so adding levels at the end doesn't move the
// others), with a dip where there's something new to learn -- a fish with
// a new trick, or a level with a tip (casting, ladders, boats ...).
export const LINE = { from: 18, step: 1.4, dip: 6 };
export function isNew(n) {
  const L = level(n);
  const before = new Set(Array.from({ length: n - 1 }, (_, i) => level(i + 1).fish).flat());
  return n > 1 && (!!L.tip || L.fish.some((k) => !before.has(k)));
}
export const target = (n) => LINE.from + LINE.step * (n - 1) - (isNew(n) ? LINE.dip : 0);

export function rng(seed) {
  let a = seed >>> 0;
  const u = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  u.n = () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u());
  return u;
}

// An aim -- { angle (degrees), p (of a full pull), tap (seconds into the
// flight, or null), wait (seconds before letting go) } -- as a launch.
export function launchOf(c) {
  const a = (c.angle * Math.PI) / 180;
  return { x: POUCH.x - Math.cos(a) * BAND * c.p, y: POUCH.y - Math.sin(a) * BAND * c.p, vx: Math.cos(a) * VMAX * c.p, vy: Math.sin(a) * VMAX * c.p };
}
// Its free arc: when it comes down to the water and where, how high it is
// at x, and when it's there.
function arcOf(c) {
  const s = launchOf(c);
  const tw = (s.vy + Math.sqrt(s.vy * s.vy + 2 * G * s.y)) / G;
  return { tw, xr: s.x + s.vx * tw, yAt: (x) => { const t = (x - s.x) / s.vx; return s.y + s.vy * t - (G * t * t) / 2; }, tAt: (x) => (x - s.x) / s.vx };
}
// An aim worth trying at all: it gets as far as the level, and doesn't sail
// clean over it (a dive comes down from up there; a zip goes further).
function reaches(L, kind, c) {
  const A = arcOf(c);
  if (A.xr < L.start - (kind === 'zip' ? 8 : 0.5)) return false;
  if (kind !== 'dive' && A.yAt(L.start) > L.top + 1.5 && A.yAt(L.end) > L.top + 1.5) return false;
  return true;
}

// A game saved between shots, and carried on from there: a fresh copy of
// the level, everything put back where it was (moving as it was, as hurt
// as it was), whatever broke gone. (Not bit for bit what playing it all
// again gives -- a tall stack can come down a little differently -- but
// near enough, and every shot is played only once.)
const NOCOPY = new Set(['body', 'man', 'piece', 'rope', 'path', 'cast', 'blow', 'line', 'through', 'a', 'b', 'n']);
function fields(o) {
  const out = {};
  for (const [k, v] of Object.entries(o)) {
    if (NOCOPY.has(k)) continue;
    if (v == null || typeof v !== 'object') out[k] = v;
    else if (!Array.isArray(v) && Object.values(v).every((x) => typeof x === 'number')) out[k] = { ...v };
  }
  return out;
}
function save(y) {
  return {
    time: y.time, acc: y.acc,
    things: y.things.map((t) => ({
      f: fields(t),
      ...(t.alive ? { p: { ...t.body.getPosition() }, a: t.body.getAngle(), v: { ...t.body.getLinearVelocity() }, w: t.body.getAngularVelocity(), awake: t.body.isAwake() } : {}),
    })),
    nets: y.nets.map(fields),
  };
}
function load(y, s) {
  y.time = s.time;
  y.acc = s.acc;
  s.things.forEach((q, i) => {
    const t = y.things[i];
    if (!q.f.alive && t.alive) y.world.destroyBody(t.body);
    Object.assign(t, q.f);
    if (!q.f.alive) return;
    t.body.setTransform(new PL.Vec2(q.p.x, q.p.y), q.a);
    t.body.setLinearVelocity(new PL.Vec2(q.v.x, q.v.y));
    t.body.setAngularVelocity(q.w);
    t.body.setAwake(q.awake);
  });
  s.nets.forEach((q, i) => Object.assign(y.nets[i], q));
}
// Every game played so far (each level's own), by its shots.
const SAVED = new WeakMap();
const keyOf = (shots) => shots.map((c) => `${c.angle},${c.p},${c.tap},${c.wait}`).join('|');

// Plays the aims in order, as the game does -- carrying on from the longest
// start of them already played: a shot's over once everything's been still
// a moment (or after ten seconds, or everyone's in).
export function run(L, shots) {
  if (!SAVED.has(L)) SAVED.set(L, new Map());
  const saved = SAVED.get(L);
  let from = 0;
  let base = null;
  for (let k = shots.length; k > 0; k--) {
    base = saved.get(keyOf(shots.slice(0, k)));
    if (base) { from = k; break; }
  }
  if (base && (base.won || from === shots.length)) return base.result;
  let score = base ? base.score : 0;
  let broken = base ? base.broken : 0;
  let caught = base ? base.caught : 0;
  const dunked = base ? base.dunked.slice() : [];
  const y = new Yard(L, {
    onDunk: (t) => { dunked.push(L.fishermen.indexOf(t.man)); score += FISHERMEN[t.size].points; },
    onBreak: (t) => { broken++; score += MATS[t.mat].points; },
    onTear: () => { score += 100; },
    onCatch: () => caught++,
    onNet: () => caught++,
  });
  if (base) load(y, base.snap);
  let won = false;
  let used = base ? base.used : 0;
  const per = base ? base.per.slice() : [];
  const result = () => {
    let total = score;
    if (won) total += SPARE * (L.fish.length - used);
    const men = y.things.filter((t) => t.kind === 'man' && t.alive);
    return {
      won, used, left: men.length, dunked: dunked.slice(), broken, score: total, per: per.slice(), caught,
      hurt: men.reduce((s, t) => s + (t.max - t.hp) / t.max, 0),
      men: men.map((t) => ({ x: t.body.getPosition().x, y: t.body.getPosition().y })),
      stars: won ? stars(L, total) : 0,
    };
  };
  if (!shots.length) return result();
  for (let k = from; k < shots.length && !won; k++) {
    const c = shots[k];
    const kind = L.fish[k];
    for (let t = 0; t < (c.wait ?? MIN_WAIT); t += STEP) y.step(STEP);
    // (The last of them knocked in meanwhile, by a crane's block still swinging.)
    if (y.menLeft() === 0) {
      won = true;
      break;
    }
    const before = dunked.length;
    const f = y.fling(kind, launchOf(c));
    used++;
    let tapped = kind === 'bop' || c.tap == null;
    let flyT = 0;
    let stillT = 0;
    let wonAt = null;
    for (;;) {
      if (!tapped && flyT >= c.tap) { y.power(f); tapped = true; }
      y.step(STEP);
      flyT += STEP;
      stillT = flyT > 1.2 && y.still() ? stillT + STEP : 0;
      const allIn = y.menLeft() === 0;
      if (allIn && wonAt == null) wonAt = flyT;
      if (stillT > 0.4 || flyT > 10 || (allIn && flyT - wonAt > 1.6)) break;
    }
    y.fish.forEach((b) => y.drop(b));
    per.push(dunked.length - before);
    if (y.menLeft() === 0) won = true;
    // (Saved, to carry on from next time.)
    if (saved.size > 40000) saved.clear();
    saved.set(keyOf(shots.slice(0, k + 1)), { won, used, score, broken, caught, dunked: dunked.slice(), per: per.slice(), snap: won ? null : save(y), result: result() });
  }
  return result();
}
// What a shot's worth to the player choosing: fishermen in, above all.
const value = (r) => (r.won ? 500 : 0) + 1000 * r.dunked.length + 200 * r.hurt + 5 * r.broken;

// --- aims to try
// The level's useful angles, measured: a plain fish flung at every angle
// (a degree apart) and every pull that gets there, on the game's own
// physics -- the flattest and the steepest that do any damage at all (a
// block cracked, a fisherman hurt), and 3 degrees more each way for slack.
// Every other angle does nothing: into the sea, over the top, or into a
// rock or a lighthouse that's in the way. { min, max } in degrees.
const WINDOWS = new WeakMap();
function damages(L, angle, p) {
  let hit = false;
  const y = new Yard(L, { onDunk: () => (hit = true), onBreak: () => (hit = true), onTear: () => (hit = true), onCatch: () => (hit = true), onNet: () => (hit = true) });
  for (let t = 0; t < MIN_WAIT; t += STEP) y.step(STEP);
  const hp = y.things.map((t) => t.hp);
  y.fling('bop', launchOf({ angle, p }));
  for (let t = 0, still = 0; t < 8 && still < 0.4 && !hit; t += STEP) {
    y.step(STEP);
    still = t > 1.2 && y.still() ? still + STEP : 0;
  }
  return hit || y.things.some((t, i) => !t.alive || t.hp < hp[i] - 1e-6);
}
export function simWindow(L) {
  if (WINDOWS.has(L)) return WINDOWS.get(L);
  const PULLS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1];
  const any = (angle) => PULLS.some((p) => reaches(L, 'bop', { angle, p }) && damages(L, angle, p));
  let lo = 0;
  while (lo < 85 && !any(lo)) lo++;
  let hi = 85;
  while (hi > lo && !any(hi)) hi--;
  const w = { min: Math.max(0, lo - 3), max: Math.min(85, hi + 3) };
  WINDOWS.set(L, w);
  return w;
}
// Where in its flight to use a fish's trick, aimed at x: a dive over it,
// the others some way short of it.
function tapAt(kind, c, x) {
  if (kind === 'bop') return null;
  const back = kind === 'dive' ? 0.4 : kind === 'zip' ? 4 : kind === 'school' ? 3 : 2.5;
  return Math.max(0.1, Math.min(arcOf(c).tw - 0.05, arcOf(c).tAt(x - back)));
}
// Anywhere at all, in the useful angles (a dive can come down from over
// the top).
function uniformAim(L, kind, u) {
  const W = simWindow(L);
  const [lo, hi] = kind === 'dive' ? [Math.min(W.min, 10), Math.max(W.max, 75)] : [W.min, W.max];
  for (let i = 0; i < 1000; i++) {
    const c = { angle: lo + u() * (hi - lo), p: 0.3 + u() * 0.7 };
    if (!reaches(L, kind, c)) continue;
    c.tap = kind === 'bop' || u() < 0.15 ? null : 0.15 + u() * (Math.min(arcOf(c).tw, 4) - 0.15);
    c.wait = MIN_WAIT + (timed(L) ? u() * WAIT_SPAN : 0);
    return c;
  }
  return { angle: 30, p: 0.8, tap: null, wait: MIN_WAIT };
}
// An aim through (about) one of the fishermen: an angle, and the pull whose
// arc passes him; the trick somewhere sensible on the way.
function targetedAim(L, kind, men, u) {
  for (let i = 0; i < 200; i++) {
    const m = men[Math.floor(u() * men.length)];
    const tx = m.x + u.n() * 0.7;
    const ty = Math.max(0.3, m.y + u.n() * 0.7 + (kind === 'dive' ? 0.5 + u() * 5 : 0));
    const angle = 2 + u() * 73;
    let lo = 0.25;
    let hi = 1;
    const over = (p) => arcOf({ angle, p }).yAt(tx) - ty;
    if (over(hi) < 0) continue; // (can't get there at this angle)
    for (let j = 0; j < 22; j++) {
      const mid = (lo + hi) / 2;
      if (over(mid) < 0) lo = mid;
      else hi = mid;
    }
    const c = { angle, p: hi, tap: null };
    if (c.p < 0.3) continue;
    if (kind !== 'bop' && u() >= 0.12) {
      const back = kind === 'dive' ? u() * 0.8 : kind === 'zip' ? 2 + u() * 6 : kind === 'school' ? 1.5 + u() * 5 : 1 + u() * 4;
      c.tap = Math.max(0.1, arcOf(c).tAt(tx - back));
    }
    c.wait = MIN_WAIT + (timed(L) ? u() * WAIT_SPAN : 0);
    return c;
  }
  return uniformAim(L, kind, u);
}
// The hand wobbling, `m` times a practised hand's.
function perturb(L, c, m, u) {
  const d = { ...c };
  d.angle = c.angle + u.n() * NOISE.angle * m;
  d.p = Math.min(1, Math.max(0.1, c.p + u.n() * NOISE.power * m));
  if (c.tap != null) d.tap = Math.max(0.03, c.tap + u.n() * NOISE.tap * m);
  if (timed(L)) d.wait = Math.max(0.6, c.wait + u.n() * NOISE.release * m);
  return d;
}
const apart = (a, b) => Math.abs(a.angle - b.angle) > 2.5 || Math.abs(a.p - b.p) > 0.04 || Math.abs((a.tap ?? -1) - (b.tap ?? -1)) > 0.2 || Math.abs(a.wait - b.wait) > 0.5;
function topDistinct(scored, n) {
  const out = [];
  for (const s of scored.slice().sort((a, b) => b.v - a.v)) {
    if (out.every((o) => apart(o.c, s.c))) out.push(s);
    if (out.length >= n) break;
  }
  return out;
}

// The difficulty: 60% how often the practised player loses (over the four
// hands), 25% how often flailing loses, 15% how small the first target is
// (none at all once half of all aims dunk someone).
export const difficulty = ({ skill, flail, hit }) => 100 * (0.6 * (1 - skill) + 0.25 * (1 - flail) + 0.15 * (1 - Math.min(1, hit / 0.5)));

// Everything about one level.
export function evaluate(n, scale = 1, log = () => {}) {
  const L = level(n);
  const u = rng(1000 + n);
  const t0 = Date.now();
  const secs = () => ((Date.now() - t0) / 1000).toFixed(0);
  const brief = (c) => ({ angle: +c.angle.toFixed(2), p: +c.p.toFixed(3), tap: c.tap == null ? null : +c.tap.toFixed(2), wait: +c.wait.toFixed(2) });
  const out = { n, name: L.name, fish: L.fish, men: L.fishermen.length, scale };

  // 1. Flailing.
  {
    const N = Math.round(100 * scale);
    let wins = 0;
    for (let i = 0; i < N; i++) if (run(L, L.fish.map((k) => uniformAim(L, k, u))).won) wins++;
    out.flail = wins / N;
  }
  log(`level ${n}: flailed (${secs()} s)`);

  // 2. The first shot's landscape: a sweep of the useful angles, 3 degrees
  // apart, at every pull that gets there (the trick aimed at the nearest
  // fisherman; when to let go, for something moving, spread over the
  // sweep) -- then a degree and a little pull either way of the best few.
  const kind0 = L.fish[0];
  const pool = [];
  const men0 = run(L, []).men;
  const nearest = Math.min(...men0.map((m) => m.x));
  {
    const W = simWindow(L);
    const [lo, hi] = kind0 === 'dive' ? [Math.min(W.min, 10), Math.max(W.max, 75)] : [W.min, W.max];
    let N = 0;
    let k = 0;
    const shoot = (angle, p) => {
      const c = { angle, p };
      if (!reaches(L, kind0, c)) return null;
      c.tap = tapAt(kind0, c, nearest);
      c.wait = MIN_WAIT + (timed(L) ? ((k++ * 0.618) % 1) * WAIT_SPAN : 0);
      const r = run(L, [c]);
      const s = { c, v: value(r), d: r.dunked, won: r.won, caught: r.caught };
      pool.push(s);
      return s;
    };
    for (let angle = lo; angle <= hi + 1e-9; angle += 3) {
      for (let p = 0.3; p <= 1.0001; p += 0.1) if (shoot(angle, Math.min(1, p))) N++;
    }
    const grid = pool.slice();
    const hits = grid.filter((s) => s.d.length);
    out.hit = hits.length / N;
    out.clear = grid.filter((s) => s.won).length / N;
    out.caught = grid.filter((s) => s.caught).length / N;
    out.each = L.fishermen.map((g, i) => grid.filter((s) => s.d.includes(i)).length / N);
    // The ways in: which fisherman goes first, by a flat, middling or lobbed shot.
    const way = (s) => `${s.c.angle < 22 ? 'flat' : s.c.angle < 45 ? 'mid' : 'lob'}>${s.d[0] + 1}`;
    const tally = {};
    hits.forEach((s) => (tally[way(s)] = (tally[way(s)] || 0) + 1));
    out.ways = Object.entries(tally).filter(([, k]) => k / hits.length >= 0.08).sort((a, b) => b[1] - a[1]).map(([w, k]) => [w, +(k / hits.length).toFixed(2)]);
    out.arcs = ['flat', 'mid', 'lob'].map((a) => +(hits.filter((s) => way(s).startsWith(a)).length / Math.max(1, hits.length)).toFixed(2));
    // (Then a degree at a time about the sweep's two best high points: an
    // angle doing better than the angles 3 degrees either side, at its
    // best pull -- and that pull a little either way.)
    const best = new Map();
    for (const s of grid) if (!best.has(s.c.angle) || s.v > best.get(s.c.angle).v) best.set(s.c.angle, s);
    const angles = [...best.keys()].sort((a, b) => a - b);
    const peaks = angles.map((a) => best.get(a)).filter((s, i) => s.v > 0 && s.v >= (best.get(angles[i - 1])?.v ?? -1) && s.v >= (best.get(angles[i + 1])?.v ?? -1));
    for (const s of peaks.sort((a, b) => b.v - a.v).slice(0, 2)) {
      for (const da of [-2, -1, 1, 2]) for (const dp of [-0.05, 0, 0.05]) shoot(s.c.angle + da, Math.min(1, Math.max(0.3, s.c.p + dp)));
    }
    out.firstShots = pool.length;
    out.window = W;
  }
  log(`level ${n}: first shots (${secs()} s)`);

  // 3. The practised player. (Of a few good aims, the one that does best
  // on average with the hand wobbling.)
  const robust = (prefix, cands, m, R) => {
    let best = null;
    for (const s of cands) {
      let sum = s.v;
      for (let i = 0; i < R; i++) sum += value(run(L, [...prefix, perturb(L, s.c, m, u)]));
      if (!best || sum > best.sum) best = { c: s.c, sum };
    }
    return best.c;
  };
  const NC = Math.round(48 * scale);
  const T = Math.max(2, Math.round(8 * scale));
  out.hands = {};
  out.firsts = [];
  const trials = [];
  for (const m of HANDS) {
    const first = robust([], topDistinct(pool, 6), m, 10);
    out.firsts.push(brief(first));
    let wins = 0;
    for (let i = 0; i < T; i++) {
      const shots = [perturb(L, first, m, u)];
      let r = run(L, shots);
      while (!r.won && shots.length < L.fish.length) {
        const kind = L.fish[shots.length];
        const base = value(r);
        // (Aims that dunked someone still standing, on the first look, too.)
        const still = pool.filter((s) => s.d.some((j) => !r.dunked.includes(j)));
        const cands = [];
        for (let j = 0; j < NC; j++) {
          let c;
          if (j < 8 && still.length) {
            const s = still[Math.floor(u() * still.length)].c;
            c = { ...targetedAim(L, kind, r.men, u), angle: s.angle, p: s.p };
            if (kind === 'bop') c.tap = null;
          } else c = u() < 0.75 ? targetedAim(L, kind, r.men, u) : uniformAim(L, kind, u);
          cands.push({ c, v: value(run(L, [...shots, c])) - base });
        }
        shots.push(perturb(L, robust(shots, topDistinct(cands, 3), m, 4), m, u));
        r = run(L, shots);
      }
      if (r.won) wins++;
      trials.push({ m, won: r.won, used: r.used, left: r.left, stars: r.stars });
      // (Four games all won, or all lost: the rest would say the same --
      // counted as played, the same again.)
      if (i === 3 && T > 4 && (wins === 0 || wins === 4)) {
        for (let k = 4; k < T; k++) trials.push({ ...trials.at(-1 - ((k - 4) % 4)) });
        wins *= T / 4;
        break;
      }
    }
    out.hands[m] = wins / T;
    log(`level ${n}: hand x${m} won ${wins} of ${T} (${secs()} s)`);
  }
  out.skill = trials.filter((t) => t.won).length / trials.length;
  const won = trials.filter((t) => t.won);
  out.used = won.length ? won.reduce((s, t) => s + t.used, 0) / won.length : null;
  out.stars = won.length ? won.reduce((s, t) => s + t.stars, 0) / won.length : null;
  // (How often he'd have won with only the first k fish.)
  out.budget = L.fish.map((_, k) => trials.filter((t) => t.won && t.used <= k + 1).length / trials.length);

  // 4. The key shot: the best of his first aims, under a practised hand and
  // a shaky one.
  out.key = {};
  for (const m of [1, 3]) {
    let best = 0;
    for (const c of out.firsts) {
      let k = 0;
      const N = Math.max(10, Math.round(40 * scale));
      for (let i = 0; i < N; i++) if (run(L, [perturb(L, c, m, u)]).dunked.length) k++;
      best = Math.max(best, k / N);
    }
    out.key[m] = best;
  }
  out.D = difficulty(out);
  out.target = target(n);
  out.secs = +secs();
  return out;
}

// The table of every level in `dir`.
export function report(dir, md = false) {
  const rows = [];
  for (let n = 1; n <= COUNT; n++) {
    const f = path.join(dir, `level-${n}.json`);
    if (fs.existsSync(f)) rows.push(JSON.parse(fs.readFileSync(f, 'utf8')));
  }
  const pc = (x) => (x == null ? '-' : `${Math.round(100 * x)}%`);
  const cells = (r) => [
    r.n, r.name, r.fish.length, r.men, r.D.toFixed(0), target(r.n).toFixed(0), `${r.D - target(r.n) >= 0 ? '+' : ''}${(r.D - target(r.n)).toFixed(0)}`,
    pc(r.skill), HANDS.map((m) => Math.round(100 * r.hands[m])).join(' '), pc(r.flail), pc(r.hit), `${Math.round(100 * r.key[1])} / ${Math.round(100 * r.key[3])}`,
    r.used == null ? '-' : `${r.used.toFixed(1)} of ${r.fish.length}`, r.ways.length, isNew(r.n) ? 'new' : '',
  ];
  const head = ['#', 'Level', 'Fish', 'Men', 'Difficulty', 'Target', '+/-', 'Practised wins', 'by hand (x0.5 1 2 3)', 'Flail wins', 'First target', 'Key shot (practised / shaky)', 'Fish used', 'Ways in', ''];
  const lines = [];
  if (md) {
    lines.push(`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`);
    for (const r of rows) lines.push(`| ${cells(r).join(' | ')} |`);
  } else {
    const all = [head, ...rows.map((r) => cells(r).map(String))];
    const w = head.map((_, i) => Math.max(...all.map((c) => c[i].length)));
    for (const c of all) lines.push(c.map((s, i) => s.padEnd(w[i])).join('  '));
  }
  const off = rows.map((r) => Math.abs(r.D - target(r.n)));
  if (rows.length) lines.push('', `${rows.length} levels: off the line by ${(off.reduce((s, x) => s + x, 0) / off.length).toFixed(1)} on average, ${Math.max(...off).toFixed(0)} at worst.`);
  return lines.join('\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (name, or) => (args.includes(name) ? args[args.indexOf(name) + 1] : or);
  const flags = ['--scale', '--jobs', '--out', '--one'];
  const which = args.filter((a, i) => /^\d+$/.test(a) && !flags.includes(args[i - 1])).map(Number);
  const scale = Number(opt('--scale', 1));
  const dir = opt('--out', path.join(os.tmpdir(), 'mad-fish-eval'));
  fs.mkdirSync(dir, { recursive: true });
  if (args.includes('--one')) {
    // (One level, in a process of its own.)
    const n = Number(opt('--one'));
    const r = evaluate(n, scale, (s) => console.error(s));
    fs.writeFileSync(path.join(dir, `level-${n}.json`), JSON.stringify(r));
  } else {
    if (!args.includes('--report')) {
      // The longest first, a few at a time.
      const todo = (which.length ? which : Array.from({ length: COUNT }, (_, i) => i + 1)).sort((a, b) => level(b).pieces.length * level(b).fish.length - level(a).pieces.length * level(a).fish.length);
      const jobs = Number(opt('--jobs', Math.max(1, Math.min(os.availableParallelism?.() ?? 4, todo.length))));
      await new Promise((done) => {
        let live = 0;
        const next = () => {
          if (!todo.length) return live || done();
          const n = todo.shift();
          live++;
          const p = spawn(process.execPath, [process.argv[1], '--one', String(n), '--scale', String(scale), '--out', dir], { stdio: ['ignore', 'inherit', args.includes('--quiet') ? 'ignore' : 'inherit'] });
          p.on('exit', (code) => {
            if (code) console.error(`level ${n} failed`);
            live--;
            next();
          });
          if (live < jobs) next();
        };
        next();
      });
    }
    console.log(report(dir, args.includes('--md')));
  }
}
