// Mad Fish's rules: the docks of every level (standing, and growing taller
// and busier as the levels go on), the fishermen and what they're doing
// (walkers walking, up ladders too, running from a fish; casters casting,
// and catching), boats sailing, nets, the crane, ice, the pull on the
// slingshot as a launch, the arc shown while aiming, the fish and their
// tricks, the damage (knocks, not weight), and the stars.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  level, launch, arc, shown, par, stars,
  LEVELS, COUNT, KINDS, FISHERMEN, MATS, ACTS, DECK, CAST, POUCH, VMAX, MIN_PULL, WATER, SHORE, SPARE,
  HUNG, CRADLE, CLACK, SLUNG, HANG,
} from '../games/mad-fish/model.js';
import { Yard, BOOM } from '../games/mad-fish/world.js';
import { solve, shotOf, play } from '../tools/mad-fish-solve.mjs';
import { run, evaluate, difficulty, target, isNew } from '../tools/mad-fish-eval.mjs';

const all = () => Array.from({ length: COUNT }, (_, i) => level(i + 1));

test('thirty-six levels, each with a name, its fish and its fishermen up on docks (or boats) over the water', () => {
  assert.equal(COUNT, 36);
  assert.equal(new Set(LEVELS.map((d) => d.name)).size, COUNT, 'every name different');
  for (const L of all()) {
    assert.ok(L.fish.length >= 3 && L.fish.length <= 7, `level ${L.n}: ${L.fish.length} fish`);
    for (const k of L.fish) assert.ok(KINDS[k], `level ${L.n}: a fish called ${k}`);
    assert.ok(L.fishermen.length >= 1);
    assert.ok(L.pilings.length >= 2 || L.boats.length, `level ${L.n}: on pilings`);
    for (const g of L.fishermen) {
      assert.ok(FISHERMEN[g.size]);
      assert.ok(g.x > SHORE && g.y > WATER, `level ${L.n}: a fisherman out over the water (${g.x}, ${g.y})`);
    }
    for (const p of L.pieces) assert.ok(MATS[p.mat], `level ${L.n}: ${p.mat}`);
  }
});

test('the levels grow: taller, more pieces, more materials, new fish as you go', () => {
  const ls = all();
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const thirds = [ls.slice(0, 5), ls.slice(5, 10), ls.slice(10, 15)];
  const tops = thirds.map((t) => avg(t.map((L) => L.top)));
  const sizes = thirds.map((t) => avg(t.map((L) => L.pieces.length)));
  assert.ok(tops[0] < tops[1] && tops[1] < tops[2], `taller: ${tops.map((x) => x.toFixed(1))}`);
  assert.ok(sizes[0] < sizes[1] && sizes[1] < sizes[2], `busier: ${sizes.map((x) => x.toFixed(1))}`);
  assert.equal(ls[0].pieces.every((p) => p.mat === 'wood'), true, 'level 1: just wood');
  assert.deepEqual(new Set(ls[COUNT - 1].pieces.map((p) => p.mat)), new Set(['wood', 'glass', 'stone', 'iron']), 'the last: all four');
  assert.ok(ls.some((L) => L.fishermen.some((g) => g.size === 'captain')), 'a captain somewhere');
  // Every fish turns up, a new one now and then, the clownfish first.
  assert.deepEqual(ls[0].fish.every((k) => k === 'bop'), true);
  const first = {};
  ls.forEach((L) => L.fish.forEach((k) => (first[k] ??= L.n)));
  assert.deepEqual(Object.keys(first).sort(), Object.keys(KINDS).sort());
  const firsts = Object.values(first).sort((a, b) => a - b);
  assert.equal(new Set(firsts).size, firsts.length, 'one new fish at a time');
});

test('every level stands up by itself: nothing moves (but the walkers, and the boats and what\'s on them), cracks or falls in the water', () => {
  for (const L of all()) {
    const ev = [];
    const y = new Yard(L, { onDunk: () => ev.push('dunk'), onBreak: () => ev.push('break') });
    const hull = (t) => y.boats[t.boat]?.hull.body.getPosition() || { x: 0, y: 0 };
    const rel = (t) => ({ x: t.body.getPosition().x - hull(t).x, y: t.body.getPosition().y - hull(t).y });
    const at = y.things.map((t) => (t.boat != null && !t.piece?.hull ? rel(t) : t.body.getPosition().clone()));
    const walked = new Map();
    const sailed = new Map();
    for (let k = 0; k < 1200; k++) {
      y.step(1 / 60);
      for (const t of y.things.filter((q) => q.path)) {
        const [lo, hi] = walked.get(t) || [t.d, t.d];
        walked.set(t, [Math.min(lo, t.d), Math.max(hi, t.d)]);
      }
      for (const B of y.boats) {
        const x = B.hull.body.getPosition().x;
        const [lo, hi] = sailed.get(B) || [x, x];
        sailed.set(B, [Math.min(lo, x), Math.max(hi, x)]);
      }
    }
    assert.deepEqual(ev, [], `level ${L.n}`);
    y.things.forEach((t, i) => {
      assert.equal(t.hp, t.max, `level ${L.n}: ${t.kind} hurt`);
      if (t.glide) {
        // A walker walks the whole of his route (up ladders too), on his
        // feet; anyone on a boat stays where he is on it.
        const p = t.body.getPosition();
        assert.ok(!t.stunned && Math.hypot(p.x - t.want.x, p.y - t.want.y) < 0.05, `level ${L.n}: on his feet`);
        if (t.path) {
          const [lo, hi] = walked.get(t);
          assert.ok(lo < 0.05 && hi > t.path.len - 0.05, `level ${L.n}: walked ${lo.toFixed(2)}..${hi.toFixed(2)} of ${t.path.len.toFixed(2)}`);
        }
        return;
      }
      if (t.piece?.hull) return;
      const p = t.boat != null ? rel(t) : t.body.getPosition();
      const d = Math.hypot(p.x - at[i].x, p.y - at[i].y);
      // (A tall stack goes on settling a hair -- a few centimetres.)
      assert.ok(d < 0.08, `level ${L.n}: ${t.kind} ${t.piece?.shape || t.act} moved ${d.toFixed(2)}`);
    });
    // The boats sail to and fro (most of the way, in 15 s).
    for (const B of y.boats) {
      const [lo, hi] = sailed.get(B);
      if (!B.d.gate) assert.ok(hi - lo > B.d.sway, `level ${L.n}: boat sailed ${(hi - lo).toFixed(2)}`);
    }
    assert.equal(y.menLeft(), L.fishermen.length);
    assert.ok(y.still(), 'walkers walking (and boats sailing) count as still');
  }
});

test('the fishermen are each doing something: fishing off the end of a dock, walking, tea, the paper, a nap...', () => {
  const ls = all();
  const acts = new Set();
  for (const L of ls) {
    for (const g of L.fishermen) {
      assert.ok(ACTS.includes(g.act), `level ${L.n}: ${g.act}`);
      acts.add(g.act);
      assert.ok(g.face === 1 || g.face === -1);
      assert.equal(!!g.route, g.act === 'walk', `level ${L.n}: walkers (and only walkers) have a route`);
      if (g.route) assert.ok(g.route.length >= 2 && Math.min(...g.route.map((q) => q[0])) <= g.x && g.x <= Math.max(...g.route.map((q) => q[0])));
      assert.equal(!!g.cast, g.act === 'cast');
      // (A caster's float comes down in the sea, not on the beach.)
      if (g.cast) assert.ok(g.x + g.face * g.cast.reach > SHORE + 1, `level ${L.n}: casting at ${g.x + g.face * g.cast.reach}`);
    }
  }
  assert.deepEqual([...acts].sort(), [...ACTS].sort(), 'every one of them somewhere');
  // The first walker comes in level 4 (out on the open dock), then more.
  const firstWalker = ls.find((L) => L.fishermen.some((g) => g.act === 'walk')).n;
  assert.equal(firstWalker, 4);
  assert.ok(ls.filter((L) => L.fishermen.some((g) => g.act === 'walk')).length >= 8);
  // Down the harbour steps from the boulder: reading, tea, a nap, fishing.
  assert.deepEqual(level(5).fishermen.map((g) => g.act).sort(), ['fish', 'nap', 'read', 'tea']);
});

test('a fish coming: they all panic, and a walker runs for it; knocked, he stops', () => {
  const L = level(4);
  const y = new Yard(L);
  const w = y.things.find((t) => t.path);
  const other = y.things.find((t) => t.kind === 'man' && !t.path);
  for (let k = 0; k < 30; k++) y.step(1 / 60);
  assert.equal(w.panic, false);
  const x0 = w.body.getPosition().x;
  // A fish flying at him from the beach side (gently: it won't arrive).
  const f = y.fling('bop', { x: x0 - 4, y: 6, vx: 3, vy: 0 });
  y.step(1 / 60);
  y.step(1 / 60);
  assert.equal(w.panic, true);
  assert.ok(w.body.getLinearVelocity().x > FISHERMEN.deckhand.speed * 1.5, 'running away from it, fast');
  assert.equal(w.face, 1);
  y.drop(f);
  for (let k = 0; k < 10; k++) y.step(1 / 60);
  assert.equal(w.panic, false);
  assert.equal(other.panic, false);
  // Hit (hurt): he stops walking, and falls like anything else.
  w.hp -= 1;
  y.step(1 / 60);
  assert.equal(w.stunned, true);
  assert.equal(w.moving, false);
});

test('up the ladder: a walker climbs it on his rounds, and up it when a fish comes; knock it away and he falls', () => {
  const y = new Yard(level(17));
  const w = y.things.find((t) => t.path);
  const ladder = y.things.find((t) => t.piece?.ladder);
  const y0 = w.body.getPosition().y;
  let top = y0;
  let climbed = false;
  for (let k = 0; k < 60 * 12; k++) {
    y.step(1 / 60);
    top = Math.max(top, w.body.getPosition().y);
    climbed ||= w.climbing;
  }
  assert.ok(climbed && top > y0 + 1.8, `up the ladder to the top of the shack: ${(top - y0).toFixed(2)}`);
  // Back at the bottom (or near it), a fish comes from the beach: up he goes.
  for (let k = 0; k < 60 * 20 && w.d > 0.5; k++) y.step(1 / 60);
  const d0 = w.d;
  const f = y.fling('bop', { x: w.body.getPosition().x - 4, y: 6, vx: 3, vy: 0 });
  for (let k = 0; k < 30; k++) y.step(1 / 60);
  assert.ok(w.d > d0 + 0.5 && w.dir === 1, 'heading up, away from the fish');
  y.drop(f);
  // The ladder knocked over while he's up it: nothing to hold -- down he
  // comes.
  for (let k = 0; k < 60 * 30 && !(w.climbing && w.body.getPosition().y > y0 + 0.6); k++) y.step(1 / 60);
  assert.ok(w.climbing);
  ladder.body.setTransform(ladder.body.getPosition().clone().add({ x: -1.5, y: 0 }), 1.2);
  y.step(1 / 60);
  y.step(1 / 60);
  assert.equal(w.stunned, true);
});

test('casting: the line flies out every so often, and catches a fish it meets -- not one that comes while it\'s in the water', () => {
  const caught = [];
  const y = new Yard(level(16), { onCatch: (f, t) => caught.push([f, t]) });
  const c = y.things.find((t) => t.cast);
  const stages = new Set();
  for (let k = 0; k < 60 * 4; k++) {
    y.step(1 / 60);
    stages.add(c.line.stage);
  }
  assert.deepEqual([...stages].sort(), ['fly', 'out', 'reel', 'wind']);
  // The float comes down out in the sea, towards the beach.
  while (c.line.stage !== 'out') y.step(1 / 60);
  assert.ok(Math.abs(c.line.hook.x - (c.body.getPosition().x - c.cast.reach)) < 0.01 && c.line.hook.y < WATER + 0.1);
  // A fish hanging in the air where the line's about to go: in the water,
  // the line doesn't catch it...
  while (c.line.stage !== 'wind') y.step(1 / 60);
  const mid = { x: (c.line.tip.x + c.body.getPosition().x - c.cast.reach) / 2, y: c.line.tip.y };
  let f = y.fling('bop', { x: mid.x, y: mid.y, vx: 0, vy: 0 });
  f.body.setGravityScale(0);
  y.step(1 / 60);
  assert.equal(caught.length, 0);
  // ...flying out, it does: hooked.
  for (let k = 0; k < 60 && !caught.length; k++) y.step(1 / 60);
  assert.equal(caught.length, 1);
  assert.ok(caught[0][0] === f && caught[0][1] === c);
  assert.equal(f.alive, false);
  // Knocked, he stops casting (and can't catch a thing).
  c.hp -= 1;
  y.step(1 / 60);
  assert.equal(c.stunned, true);
  assert.equal(c.line, null);
  f = y.fling('bop', { x: mid.x, y: mid.y, vx: 0, vy: 0 });
  f.body.setGravityScale(0);
  for (let k = 0; k < 60 * 4; k++) y.step(1 / 60);
  assert.equal(caught.length, 1);
});

test('nets: a fish dropping into them, or flying at them from the side, is caught -- until a post\'s knocked down; one going at them hard rips through', () => {
  const netted = [];
  const y = new Yard(level(19), { onNet: (f) => netted.push(f) });
  const N = y.nets[0];
  const box = y.netBox(N);
  assert.ok(box.x1 - box.x0 > 2 && box.y1 - box.y0 > 1.5, JSON.stringify(box));
  y.step(1 / 60);
  // Lobbed, coming down into them: caught.
  const lob = () => y.fling('bop', { x: box.x0 + 0.8, y: box.y1 + 1.2, vx: 1, vy: -3 });
  let f = lob();
  for (let k = 0; k < 30; k++) y.step(1 / 60);
  assert.equal(netted.length, 1);
  assert.ok(netted[0] === f);
  // Over the top: not.
  f = y.fling('bop', { x: box.x0 - 1.5, y: box.y1 + 1.2, vx: 12, vy: 1 });
  for (let k = 0; k < 25; k++) y.step(1 / 60);
  assert.equal(netted.length, 1);
  assert.ok(f.body.getPosition().x > box.x1, 'clean over');
  y.drop(f);
  // Straight at them from the beach: caught too, before it can knock the
  // post over (the nets go right round their posts).
  f = y.fling('bop', { x: box.x0 - 3, y: (box.y0 + box.y1) / 2, vx: 12, vy: 1 });
  for (let k = 0; k < 60; k++) y.step(1 / 60);
  assert.equal(netted.length, 2);
  assert.ok(netted[1] === f);
  assert.ok(f.at.x > box.x0 + 0.2 && f.at.x < box.x1 - 0.2, `in the nets, past the post (${f.at.x.toFixed(2)}: ${box.x0.toFixed(2)} to ${box.x1.toFixed(2)})`);
  assert.equal(N.up, true, 'the posts still standing');
  assert.ok(Math.abs(N.a.body.getAngle()) < 0.01 && Math.abs(N.b.body.getAngle()) < 0.01, 'not so much as nudged');
  // (As hard as a clownfish can go, even.)
  f = y.fling('bop', { x: box.x0 - 3, y: (box.y0 + box.y1) / 2, vx: 21.5, vy: 1 });
  for (let k = 0; k < 60; k++) y.step(1 / 60);
  assert.equal(netted.length, 3);
  assert.equal(N.up, true);
  // Low, along the deck, or clipping the post's top: caught all the same
  // (the nets hang to the deck).
  for (const h of [box.y0 + 0.5, box.y1 + 0.2]) {
    f = y.fling('bop', { x: box.x0 - 3, y: h, vx: 14, vy: 0.5 });
    for (let k = 0; k < 60; k++) y.step(1 / 60);
    assert.ok(netted.at(-1) === f, `at ${h.toFixed(1)}`);
    assert.equal(N.up, true);
  }
  assert.ok(box.y0 < N.a.body.getPosition().y - N.a.piece.h / 2 + 0.2, 'down to the deck');
  // Straight at them, darting: it rips through, and knocks the post over.
  f = y.fling('zip', { x: box.x0 - 3, y: (box.y0 + box.y1) / 2, vx: 30, vy: 1 });
  for (let k = 0; k < 90; k++) y.step(1 / 60);
  assert.equal(netted.length, 5);
  assert.equal(N.up, false, 'torn, and the post knocked down');
  assert.equal(N.stands, false);
  y.drop(f);
  f = lob();
  for (let k = 0; k < 30; k++) y.step(1 / 60);
  assert.equal(netted.length, 5);
});

test('nets: a heavy fish, or a fast one, rips right through them -- and they catch nothing more', () => {
  const ev = [];
  const y = new Yard(level(19), { onNet: () => ev.push('net'), onTear: () => ev.push('tear') });
  const N = y.nets[0];
  const box = y.netBox(N);
  y.step(1 / 60);
  // An anglerfish, dropping in: straight through, slowed.
  const f = y.fling('dive', { x: box.x0 + 0.8, y: box.y1 + 1.2, vx: 2, vy: -13 });
  for (let k = 0; k < 30 && ev.length === 0; k++) y.step(1 / 60);
  assert.deepEqual(ev, ['tear']);
  assert.ok(N.torn && !N.up);
  assert.ok(f.alive && f.body.getLinearVelocity().length() < 10);
  y.drop(f);
  // Then a clownfish: through the hole.
  y.fling('bop', { x: box.x0 + 0.8, y: box.y1 + 1.2, vx: 1, vy: -3 });
  for (let k = 0; k < 30; k++) y.step(1 / 60);
  assert.deepEqual(ev, ['tear']);
});

test('hoisted nets: hauled up and let down, over and over; down on the deck, they catch nothing', () => {
  const L = level(25);
  const n = L.nets[0];
  assert.ok(n.hoist);
  const y = new Yard(L, { onNet: () => ev.push('net') });
  const ev = [];
  const N = y.nets[0];
  const lifts = [];
  const tops = [];
  for (let k = 0; k < 60 * n.hoist.period; k++) {
    y.step(1 / 60);
    lifts.push(N.lift);
    tops.push(y.netBox(N).y1);
  }
  assert.ok(Math.min(...lifts) === 0 && Math.max(...lifts) === 1, 'all the way down, and up');
  assert.ok(Math.max(...tops) - Math.min(...tops) > 1.5, 'a long way');
  assert.ok(lifts.filter((l) => l === 0).length > lifts.length / 3, 'down a good while');
  // Lob one in while they're down: nothing. (While they're up: caught.)
  const lob = () => {
    const box = y.netBox(N);
    return y.fling('bop', { x: box.x0 + 0.8, y: box.top + 0.6, vx: 1, vy: -3 });
  };
  while (y.lift(N, y.time + 0.6) > 0 || N.lift > 0) y.step(1 / 60);
  let f = lob();
  for (let k = 0; k < 30; k++) y.step(1 / 60);
  assert.deepEqual(ev, []);
  y.drop(f);
  while (N.lift < 1) y.step(1 / 60);
  f = lob();
  for (let k = 0; k < 30; k++) y.step(1 / 60);
  assert.deepEqual(ev, ['net']);
});

test('boats: sail to and fro with all aboard; holed, down they go -- and everyone with them', () => {
  const ev = [];
  const y = new Yard(level(18), { onDunk: (t) => ev.push(t.act), onBreak: (t) => ev.push(t.piece.shape) });
  const B = y.boats[0];
  const man = y.things.find((t) => t.kind === 'man' && t.boat === 0);
  const crate = y.things.find((t) => t.piece && !t.piece.hull && t.boat === 0);
  const gap = () => ({ m: man.body.getPosition().x - B.hull.body.getPosition().x, c: crate.body.getPosition().x - B.hull.body.getPosition().x });
  const g0 = gap();
  const xs = [];
  for (let k = 0; k < 60 * 8; k++) {
    y.step(1 / 60);
    xs.push(B.hull.body.getPosition().x);
  }
  assert.ok(Math.max(...xs) - Math.min(...xs) > 3, 'sails there and back');
  const g1 = gap();
  assert.ok(Math.abs(g1.m - g0.m) < 0.05 && Math.abs(g1.c - g0.c) < 0.05, 'all aboard, going along');
  assert.ok(y.still(), 'sailing along counts as still');
  // Holed: the boat goes, and he goes in.
  B.hull.hp = 0;
  y.gone.push(B.hull);
  for (let k = 0; k < 60 * 4; k++) y.step(1 / 60);
  assert.ok(ev.includes('hull'));
  assert.ok(ev.includes('spyglass'), 'in he goes');
});

test('the crane: a crate hanging off it on its rope swings when it\'s hit (and stays on its rope)', () => {
  const y = new Yard(level(20));
  const load = y.things.find((t) => t.rope);
  const { c } = load.rope;
  const tip = { x: c.x + c.dir * c.arm, y: c.base + c.h };
  const top = () => load.body.getWorldPoint({ x: 0, y: load.piece.h / 2 });
  assert.ok(Math.abs(Math.hypot(top().x - tip.x, top().y - tip.y) - c.rope) < 0.05, 'hanging at the end of its rope');
  const x0 = load.body.getPosition().x;
  load.body.applyLinearImpulse({ x: load.body.getMass() * 4, y: 0 }, load.body.getPosition(), true);
  let most = 0;
  for (let k = 0; k < 40; k++) {
    y.step(1 / 60);
    most = Math.max(most, load.body.getPosition().x - x0);
    assert.ok(Math.hypot(top().x - tip.x, top().y - tip.y) < c.rope + 0.05);
  }
  assert.ok(most > 0.6, `swung ${most.toFixed(2)}`);
});

test('the crane\'s block: several fish heavy; a fish sets it swinging, and it goes on swinging -- one with the swing swings it higher, one against checks it', () => {
  const swing = (again) => {
    const y = new Yard(level(20));
    const load = y.things.find((t) => t.rope);
    const fish = y.fling('bop', { x: -50, y: 30, vx: 0, vy: 0 });
    assert.ok(load.body.getMass() > fish.body.getMass() * 2.5, 'a good deal heavier than a clownfish');
    y.drop(fish);
    const x0 = load.body.getPosition().x;
    const off = () => load.body.getPosition().x - x0;
    const knock = (dir) => load.body.applyLinearImpulse({ x: dir * load.body.getMass() * 1.5, y: 0 }, load.body.getPosition(), true);
    knock(-1); // (out over the water, away from the shop)
    const reach = (from, to) => {
      let most = 0;
      for (let k = from; k < to; k++) {
        y.step(1 / 60);
        if (k >= from) most = Math.max(most, -off());
      }
      return most;
    };
    const first = reach(0, 240);
    assert.ok(first > 0.3, `swung ${first.toFixed(2)}`);
    assert.ok(y.still(), 'the shot can end while it swings');
    if (again) {
      // The next knock, as it comes through the bottom of its swing.
      let was = off();
      for (let k = 0; k < 400; k++) {
        y.step(1 / 60);
        const now = off();
        if (Math.abs(now) < 0.05 && Math.sign(now - was) === -1) break;
        was = now;
      }
      knock(again); // (it's on its way out: -1 with the swing, 1 against)
    }
    return { first, later: reach(240, 1140) };
  };
  const alone = swing(0);
  assert.ok(alone.later > alone.first * 0.6, `still swinging fifteen seconds on: ${alone.later.toFixed(2)} of ${alone.first.toFixed(2)}`);
  assert.ok(swing(-1).later > alone.later * 1.3, 'with the swing: higher');
  assert.ok(swing(1).later < alone.later * 0.7, 'against it: checked');
});

test('a cradle and slings: blocks hung in a row pass a knock along; boats hang in slings with a fisherman in each, and bang together', () => {
  // 22: three blocks off one jib, touching.
  const C = level(22);
  const row = C.pieces.filter((p) => p.hang !== undefined);
  assert.equal(row.length, 3);
  assert.ok(row.every((p) => p.density === CRADLE && p.density < HUNG && p.bounce === CLACK));
  for (let k = 1; k < 3; k++) assert.ok(Math.abs(Math.abs(row[k].x - row[k - 1].x) - row[0].w) < 0.15, 'touching, nearly');
  const y = new Yard(C, {});
  for (let k = 0; k < 240; k++) y.step(1 / 60);
  const hung = y.things.filter((t) => t.rope).sort((a, b) => a.piece.x - b.piece.x);
  hung[0].body.setLinearVelocity({ x: 5, y: 0 });
  let far = 0, first = 0;
  for (let k = 0; k < 90; k++) {
    y.step(1 / 60);
    far = Math.max(far, hung[2].body.getPosition().x - hung[2].piece.x);
    first = Math.max(first, hung[0].body.getPosition().x - hung[0].piece.x);
  }
  assert.ok(far > 0.5, `the last flies out: ${far}`);
  assert.ok(far > first, 'further than the first, which gave its knock away');
  // 27: a block, then two boats in slings, a man in each.
  const B = level(27);
  const boats = B.pieces.filter((p) => p.slung);
  assert.equal(boats.length, 2);
  assert.ok(boats.every((p) => p.shape === 'hull' && p.density === SLUNG && p.hang !== undefined));
  for (const p of boats) assert.ok(B.fishermen.some((m) => Math.abs(m.x - p.x) < 0.1 && m.y > p.y), 'someone aboard');
  const z = new Yard(B, {});
  for (let k = 0; k < 240; k++) z.step(1 / 60);
  assert.equal(z.menLeft(), 3, 'they ride there by themselves');
  const slung = z.things.filter((t) => t.piece?.slung);
  for (const t of slung) assert.ok(Math.abs(t.body.getAngle()) < 0.2, 'hanging nearly level (bow down a little)');
  const block = z.things.find((t) => t.rope && !t.piece.slung);
  block.body.setLinearVelocity({ x: 7, y: 0 });
  let swung = 0;
  for (let k = 0; k < 300; k++) { z.step(1 / 60); for (const t of slung) swung = Math.max(swung, Math.abs(t.body.getPosition().x - t.piece.x)); }
  assert.ok(swung > 0.4, `the block swings into the boats: ${swung}`);
  assert.ok(z.menLeft() < 3, 'and somebody is tipped out');
});

test('the lift: its basket takes two up off the low dock to the tower top and back, goes by in front of the crane, and never breaks', () => {
  const L = level(30);
  const c = L.cranes.find((q) => q.operator);
  assert.ok(c, 'a driver in the cab');
  const b = L.boats.find((q) => q.path);
  assert.equal(b.lift, L.cranes.indexOf(c));
  const y = new Yard(L, {});
  const basket = y.things.find((t) => t.piece?.basket);
  const riders = y.things.filter((t) => t.kind === 'man' && t.boat === b.id);
  assert.equal(riders.length, 2);
  const [lo, hi] = [b.path[0], b.path[b.path.length - 1]];
  let top = -Infinity, over = 0, back = false;
  for (let k = 0; k < 60 * 30; k++) {
    y.step(1 / 60);
    const p = basket.body.getPosition();
    top = Math.max(top, p.y);
    if (Math.abs(p.x - hi[0]) < 0.05) over++;
    if (over && Math.abs(p.x - lo[0]) < 0.05 && Math.abs(p.y - basket.piece.y) < 0.05) back = true;
  }
  assert.ok(top > hi[1] + 1, `up over the tower: ${top}`);
  assert.ok(over > 0 && back, 'there and back');
  assert.equal(y.menLeft(), L.fishermen.length, 'all still aboard, and nobody hurt');
  for (const t of riders) assert.ok(Math.abs(t.body.getPosition().x - basket.body.getPosition().x) < 1, 'riding in it');
  // (Fish hit it as hard as you like: it takes no harm.)
  for (let k = 0; k < 4; k++) {
    const q = basket.body.getPosition();
    y.fling('bop', { x: q.x - 2, y: q.y, vx: 30, vy: 0 });
    for (let j = 0; j < 40; j++) y.step(1 / 60);
  }
  assert.ok(basket.alive && basket.hp === Infinity);
  // (And the crane's in the background: a fish flies through its tower.)
  const f = y.fling('zip', { x: c.x - 2, y: c.base + 1.5, vx: 25, vy: 2 });
  for (let j = 0; j < 20; j++) y.step(1 / 60);
  assert.ok(f.body.getPosition().x > c.x + 1, 'past the tower');
});

test('a knocked fisherman cries out (a deckhand "Oof!", the captain "Oy!"), and the cries are recorded', async () => {
  const fs = await import('node:fs');
  for (const name of ['oof', 'oy']) assert.ok(fs.statSync(new URL(`../games/mad-fish/sounds/${name}.mp3`, import.meta.url)).size > 1000);
  // Fish flung flat across level 9 (the boathouse): someone gets a knock and stays up.
  let hurt = 0, quiet = 0;
  for (let deg = 4; deg <= 50; deg += 3) {
    const y = new Yard(level(9), { onHurt: (t) => { hurt++; assert.ok(t.alive && t.hp > 0 && t.hp < t.max); } });
    // (Nobody cries out while the level settles.)
    for (let k = 0; k < 240; k++) y.step(1 / 60);
    if (!hurt) quiet++;
    const a = deg * Math.PI / 180;
    y.fling('bop', launch(-Math.cos(a), Math.sin(a), 1));
    for (let k = 0; k < 400; k++) y.step(1 / 60);
  }
  assert.ok(hurt > 3, `${hurt} cries`);
  assert.ok(quiet > 0);
});

test('stone cracks under a fish, and breaks under a second; a block on a crane never breaks', () => {
  // A stone block alone on a dock, and a clownfish flung at it as hard as can be, twice.
  const L = { n: 0, name: 't', pieces: [], fishermen: [], pilings: [], boats: [], nets: [], cranes: [], fish: ['bop', 'bop'] };
  L.pilings.push({ x: 13, y: -1, w: 6, h: 2 });
  L.pieces.push({ mat: 'stone', x: 13, y: 0.55, w: 1.1, h: 1.1, shape: 'box' });
  L.start = 10; L.end = 16; L.top = 2;
  const y = new Yard(L, {});
  for (let k = 0; k < 240; k++) y.step(1 / 60);
  const block = y.things.find((t) => t.mat === 'stone');
  const hard = (from) => { const b = block.body.getPosition(); y.fling('bop', { x: b.x - 3, y: b.y + 0.1, vx: 40, vy: 0 }); for (let k = 0; k < 90; k++) y.step(1 / 60); };
  hard();
  assert.ok(block.alive && block.hp < block.max * 0.6, `cracked: ${block.hp.toFixed(1)} of ${block.max.toFixed(1)}`);
  hard();
  assert.ok(!block.alive, 'and through, the second time');
  // The crane's block: hit as hard as you like, it swings and stays whole.
  const z = new Yard(level(20), {});
  for (let k = 0; k < 240; k++) z.step(1 / 60);
  const hung = z.things.find((t) => t.rope);
  for (let n = 0; n < 4; n++) {
    const b = hung.body.getPosition();
    z.fling('bop', { x: b.x - 2, y: b.y, vx: 45, vy: 0 });
    for (let k = 0; k < 60; k++) z.step(1 / 60);
  }
  assert.ok(hung.alive && hung.hp === hung.max);
});

// A fish flung flat at a thing, from just in front of it; then `secs` go by.
function knock(y, t, { kind = 'bop', v = 16, dx = -2, dy = 0, secs = 6 } = {}) {
  const b = t.body.getPosition();
  y.fling(kind, { x: b.x + dx, y: b.y + dy, vx: v, vy: 0 });
  for (let k = 0; k < secs * 60; k++) y.step(1 / 60);
}
const yardOf = (n, hooks = {}) => {
  const y = new Yard(level(n), hooks);
  for (let k = 0; k < 60; k++) y.step(1 / 60);
  return y;
};

test('something to work out on each level: dominoes (2) -- tip the first and they all go, the lookout on the last with them', () => {
  const knocks = [];
  const y = yardOf(2, { onKnock: (a, b, j) => knocks.push([a?.mat, b?.mat, j]) });
  const slabs = y.things.filter((t) => t.mat === 'stone').sort((a, b) => a.piece.x - b.piece.x);
  assert.equal(slabs.length, 5);
  assert.equal(y.menLeft(), 1);
  // A knock near the top of the first.
  knock(y, slabs[0], { dy: 0.7, v: 12, secs: 8 });
  for (const s of slabs) assert.ok(!s.alive || Math.abs(s.body.getAngle()) > 0.5, `the slab at ${s.piece.x} is down`);
  assert.equal(y.menLeft(), 0, 'and he is in');
  // Each slab clacks into the next (the game makes a sound of every knock).
  assert.ok(knocks.filter(([a, b, j]) => a === 'stone' && b === 'stone' && j > 1).length >= 4, `${knocks.length} knocks`);
});

test('the boulder (5): a shove and it rolls down the harbour steps, through whoever is on them', () => {
  const y = yardOf(5);
  const ball = y.things.find((t) => t.piece?.shape === 'ball');
  assert.equal(ball.mat, 'stone');
  const x0 = ball.body.getPosition().x;
  const men = y.menLeft();
  knock(y, ball, { v: 16, secs: 8 });
  assert.ok(!ball.alive || ball.body.getPosition().x > x0 + 5, 'it went a long way');
  assert.ok(y.menLeft() <= men - 2, `${men - y.menLeft()} bowled in`);
});

test('the see-saw (11): come down on the high end and the fisherman on the low end is flung in', () => {
  const y = yardOf(11);
  const plank = y.things.filter((t) => t.piece?.seesaw).sort((a, b) => a.piece.x - b.piece.x)[0];
  const man = y.things.filter((t) => t.kind === 'man').sort((a, b) => a.man.x - b.man.x)[0];
  assert.ok(Math.abs(plank.piece.a) > 0.15 && Math.abs(man.body.getAngle() - plank.piece.a) < 0.05, 'standing on it, leaning with it');
  // An anglerfish, straight down on the high end.
  const p = plank.piece;
  const end = { x: p.x + (p.w / 2 - 0.5) * Math.cos(p.a), y: p.y + (p.w / 2 - 0.5) * Math.sin(p.a) };
  let top = 0;
  y.fling('dive', { x: end.x, y: end.y + 4, vx: 0, vy: -16 });
  for (let k = 0; k < 360; k++) {
    y.step(1 / 60);
    if (man.alive) top = Math.max(top, man.body.getPosition().y);
  }
  assert.ok(top > man.man.y + 1, `up he went (${(top - man.man.y).toFixed(1)} m)`);
  assert.ok(!man.alive, 'and in');
});

test('fireworks (13): a crate knocked goes off -- what is near is flung and broken, stone too; the decking stays', () => {
  const booms = [];
  const y = yardOf(13, { onBoom: (t) => booms.push(t) });
  const crates = y.things.filter((t) => t.piece?.boom).sort((a, b) => a.piece.x - b.piece.x);
  assert.equal(crates.length, 2);
  const wall = y.things.filter((t) => t.mat === 'stone').sort((a, b) => Math.abs(a.piece.x - crates[0].piece.x) - Math.abs(b.piece.x - crates[0].piece.x))[0];
  const far = y.things.filter((t) => t.kind === 'piece' && !t.piece.deck && Math.abs(t.piece.x - crates[0].piece.x) > BOOM.reach + 1);
  const decks = y.things.filter((t) => t.piece?.deck);
  knock(y, crates[0], { v: 14, secs: 3 });
  assert.equal(booms.length, 1, 'one bang (the other crate is too far off)');
  assert.ok(!crates[0].alive && crates[1].alive);
  assert.ok(!wall.alive || wall.hp < wall.max * 0.5, 'the stone wall next to it');
  assert.ok(far.every((t) => t.alive && t.hp === t.max), 'nothing far off');
  assert.ok(decks.every((t) => t.alive), 'the dock stands');
  assert.equal(y.menLeft(), 1, 'the hut came down on the one inside');
});

test('a chain reaction (15): the first domino, the boulder off the crag and down the slope, the fireworks, the captain\'s hut', () => {
  const booms = [];
  const y = yardOf(15, { onBoom: (t) => booms.push(y.time) });
  const first = y.things.filter((t) => t.mat === 'stone' && t.piece.shape === 'box').sort((a, b) => a.piece.x - b.piece.x)[0];
  const ball = y.things.find((t) => t.piece?.boulder);
  const captain = y.things.find((t) => t.size === 'captain');
  knock(y, first, { dy: 0.7, v: 13, secs: 10 });
  assert.ok(ball.body.getPosition().x > ball.piece.x + 5, 'the boulder rolled down');
  assert.ok(booms.length >= 1, 'the fireworks went off');
  assert.ok(!captain.alive, 'and the captain is in');
});

test('the gate (21): iron, up and down for ever; a fish meets it when it is down and goes under it when it is up', () => {
  const L = level(21);
  const tries = (wait) => {
    const y = yardOf(21);
    const gate = y.things.find((t) => t.piece?.gate);
    for (let k = 0; k < wait * 60; k++) y.step(1 / 60);
    const up = gate.body.getPosition().y - gate.piece.y;
    y.fling('bop', { x: gate.piece.x - 3, y: gate.piece.y - 0.5, vx: 16, vy: 1 });
    for (let k = 0; k < 240; k++) y.step(1 / 60);
    assert.ok(gate.alive && gate.hp === gate.max, 'never breaks');
    return { up, left: y.menLeft() };
  };
  // Over a whole cycle: sometimes right down, sometimes right up.
  const B = L.boats.find((b) => b.gate);
  const rise = B.path[1][1] - B.path[0][1];
  const seen = Array.from({ length: 16 }, (_, k) => tries(k * 0.5));
  const down = seen.filter((s) => s.up < 0.1);
  const up = seen.filter((s) => s.up > rise - 0.1);
  assert.ok(down.length >= 3 && up.length >= 2, `${down.length} down, ${up.length} up`);
  assert.ok(down.every((s) => s.left === L.fishermen.length), 'down: nobody touched');
  assert.ok(up.some((s) => s.left < L.fishermen.length), 'up: in it goes');
});

test('a rockslide (24): boulders on the crag, shoved off, come down the slope and along the dock', () => {
  const y = yardOf(24);
  const balls = y.things.filter((t) => t.piece?.boulder).sort((a, b) => a.piece.x - b.piece.x);
  assert.equal(balls.length, 2);
  assert.ok(balls.every((b) => b.density > MATS.stone.density), 'heavier than they look');
  const men = y.menLeft();
  knock(y, balls[0], { v: 15, secs: 10 });
  assert.ok(balls.every((b) => !b.alive || b.body.getPosition().y < b.piece.y - 3), 'both down off the crag');
  assert.ok(y.menLeft() <= men - 2, `${men - y.menLeft()} bowled in`);
});

test('the big wheel (26): its baskets go round and round, level, their riders with them; knocked out of one, a rider falls', () => {
  const L = level(26);
  assert.equal(L.wheels.length, 1);
  const y = yardOf(26);
  const W = L.wheels[0];
  const cars = y.things.filter((t) => t.piece?.basket);
  assert.equal(cars.length, W.cars);
  const riders = y.things.filter((t) => t.kind === 'man' && t.boat != null);
  assert.equal(riders.length, 4);
  const top = new Map();
  const low = new Map();
  for (let k = 0; k < W.period * 60 + 180; k++) {
    y.step(1 / 60);
    for (const c of cars) {
      const p = c.body.getPosition();
      // (Round the hub, a basket's hang below the rim; and level.)
      assert.ok(Math.abs(Math.hypot(p.x - W.x, p.y + HANG - W.y) - W.r) < 0.05);
      assert.ok(Math.abs(c.body.getAngle()) < 0.02);
      top.set(c, Math.max(top.get(c) ?? -9, p.y));
      low.set(c, Math.min(low.get(c) ?? 99, p.y));
    }
  }
  for (const c of cars) assert.ok(top.get(c) - low.get(c) > 2 * W.r - 0.2, 'all the way round');
  assert.equal(y.menLeft(), L.fishermen.length, 'nobody fell out by himself');
  for (const m of riders) {
    const c = y.boats[m.boat].hull.body.getPosition();
    const p = m.body.getPosition();
    assert.ok(Math.abs(p.x - c.x) < 0.3 && p.y > c.y - 0.3 && p.y < c.y + 1.2, 'still in his basket');
  }
  // A fish straight at one of them.
  const m = riders[0];
  const p = m.body.getPosition();
  y.fling('bop', { x: p.x - 1.5, y: p.y + 0.3, vx: 18, vy: 0 });
  for (let k = 0; k < 300; k++) y.step(1 / 60);
  assert.ok(!m.alive, 'out, and in the sea');
  assert.ok(cars.every((c) => c.alive), 'the baskets go on');
});

test('iron: the hardest thing in the harbour, only at the very end', () => {
  assert.ok(MATS.iron.hp > 3 * MATS.stone.hp && MATS.iron.density > MATS.stone.density);
  // (Not counting the gate of level 21: that's a thing of its own.)
  const first = all().findIndex((L) => L.pieces.some((p) => p.mat === 'iron' && !p.gate)) + 1;
  assert.ok(first >= 28, `first iron on ${first}`);
});

test('ice: floats, and slides', () => {
  assert.ok(MATS.ice.density < 1 && MATS.ice.friction < MATS.glass.friction / 2);
  assert.ok(level(23).pieces.some((p) => p.mat === 'ice'));
});

test('the new things come one at a time, each with a word about it (rocks, casting, ladders, boats, nets, the crane, ice, hoisted nets, slings, the lift), then all together', () => {
  const ls = all();
  const has = {
    cast: (L) => L.fishermen.some((g) => g.cast), ladder: (L) => L.pieces.some((p) => p.ladder), boat: (L) => L.boats.some((b) => !b.wheel && !b.gate),
    nets: (L) => L.nets.length > 0, crane: (L) => L.cranes.length > 0, ice: (L) => L.pieces.some((p) => p.mat === 'ice'),
    hoist: (L) => L.nets.some((n) => n.hoist), rock: (L) => L.rocks.length > 0, sling: (L) => L.pieces.some((p) => p.slung),
    lift: (L) => L.boats.some((b) => b.path && !b.gate),
  };
  const first = Object.fromEntries(Object.entries(has).map(([k, f]) => [k, ls.find(f).n]));
  assert.deepEqual(first, { cast: 16, ladder: 17, boat: 18, nets: 19, crane: 20, ice: 23, hoist: 25, rock: 10, sling: 27, lift: 30 });
  for (const n of Object.values(first)) assert.ok(level(n).tip, `level ${n}: a tip`);
  for (const L of ls.slice(0, 15)) assert.ok(!Object.entries(has).some(([k, f]) => k !== 'rock' && f(L)), `level ${L.n}: nothing new yet`);
  // The last: most of them at once.
  assert.ok(Object.values(has).filter((f) => f(ls[COUNT - 1])).length >= 4);
});

test('damage is from knocks, not weight: woken up, every level still stands; the decking is tougher', () => {
  for (const L of all()) {
    const ev = [];
    const y = new Yard(L, { onDunk: () => ev.push('dunk'), onBreak: () => ev.push('break') });
    for (let k = 0; k < 300; k++) {
      if (k % 30 === 0) y.things.forEach((t) => t.alive && t.body.setAwake(true));
      y.step(1 / 60);
    }
    assert.deepEqual(ev, [], `level ${L.n}`);
    assert.ok(y.things.every((t) => t.hp === t.max), `level ${L.n}: nothing hurt by its own weight`);
  }
  const y = new Yard(level(1));
  const deck = y.things.find((t) => t.piece?.deck);
  const crate = y.things.find((t) => t.piece && !t.piece.deck);
  assert.ok(deck.max > MATS.wood.hp * DECK * 0.9, 'decking');
  assert.ok(crate.max < deck.max);
});

test('the pull: back and down flings up and forwards, harder the further; too little is no shot', () => {
  assert.equal(launch(-1, 1, MIN_PULL / 2), null);
  assert.equal(launch(0, 0, 1), null);
  const s = launch(-1, 1, 1); // pulled left and down the screen
  assert.ok(s.vx > 0 && s.vy > 0);
  assert.ok(Math.abs(Math.hypot(s.vx, s.vy) - VMAX) < 1e-9);
  assert.ok(s.x < POUCH.x && s.y < POUCH.y, 'the pouch comes back with the pull');
  const half = launch(-1, 1, 0.5);
  assert.ok(Math.abs(Math.hypot(half.vx, half.vy) - VMAX / 2) < 1e-9);
  // The arc comes down in the water; only its first part is shown.
  const pts = arc(s);
  assert.ok(pts.at(-1).y < WATER);
  assert.ok(pts.some((p) => p.y > s.y + 5), 'up it goes first');
  const sh = shown(pts);
  assert.ok(sh.length < pts.length * 0.5 && sh.length >= 3);
  assert.deepEqual(sh[0], pts[0]);
});

test('the tricks: the school splits into five, the gramma darts, the angler dives, the puffer puffs', () => {
  const L = level(4);
  const y = new Yard(L);
  const go = (kind) => {
    const f = y.fling(kind, shotOf(30, 0.8));
    for (let k = 0; k < 20; k++) y.step(1 / 60);
    return f;
  };
  const sc = go('school');
  const more = y.power(sc);
  assert.equal(more.length, 4);
  assert.equal(y.power(sc).length, 0, 'once only');
  assert.ok(more.every((f) => f.used && f.r < KINDS.school.r));
  const z = go('zip');
  const v0 = z.body.getLinearVelocity().clone();
  y.power(z);
  assert.ok(z.body.getLinearVelocity().length() > v0.length() * 2);
  const d = go('dive');
  y.power(d);
  assert.ok(d.body.getLinearVelocity().y < -20);
  const p = go('puff');
  y.power(p);
  assert.equal(p.r, KINDS.puff.r * 1.5, 'half as big again (it was twice: too much)');
});

test('a good shot knocks the fisherman in, and every early level can be won with the fish it gives you', () => {
  const r = solve(level(1));
  assert.ok(r.won);
  assert.ok(r.shots <= 2);
  for (const n of [2, 3, 4]) assert.ok(solve(level(n)).won, `level ${n}`);
  // A shot straight up comes down on the beach: nobody's dunked.
  assert.equal(play(level(1), [shotOf(89, 0.3)]).left, 1);
});

test('stars: one for every fisherman in, more for a good score, three needs a fish to spare', () => {
  for (const L of all()) {
    const p = par(L);
    const men = L.fishermen.reduce((s, g) => s + FISHERMEN[g.size].points, 0);
    assert.ok(p.two > men && p.three > p.two + SPARE / 2);
    assert.equal(stars(L, men), 1);
    assert.equal(stars(L, p.two), 2);
    assert.equal(stars(L, p.three), 3);
  }
});

test('how hard: the evaluator plays by the game\'s rules, scores 0 to 100, and aims the levels up a line with a dip for each new thing', () => {
  // A good first shot on level 1 wins it, with two fish to spare (and three stars).
  const r = run(level(1), [{ angle: 12, p: 0.75, tap: null }]);
  assert.ok(r.won && r.used === 1 && r.stars === 3, JSON.stringify(r));
  assert.equal(run(level(1), [{ angle: 60, p: 0.3, tap: null }]).left, 1, 'short: nobody in');
  assert.equal(difficulty({ skill: 1, flail: 1, hit: 0.5 }), 0);
  assert.equal(difficulty({ skill: 0, flail: 0, hit: 0 }), 100);
  // The line: up all the way, but for a dip where there's a new fish or a tip.
  const news = Array.from({ length: COUNT }, (_, i) => i + 1).filter(isNew);
  assert.deepEqual(news, [2, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 30]);
  for (let n = 2; n <= COUNT; n++) if (!isNew(n) && !isNew(n - 1)) assert.ok(target(n) > target(n - 1));
  for (const n of news) if (!isNew(n - 1)) assert.ok(target(n) < target(n - 1), `level ${n}: a breather`);
  assert.ok(target(COUNT) > target(1) + 30);
  // The first level, roughly (a tenth of the usual games): easy.
  const e = evaluate(1, 0.1);
  assert.ok(e.D < 35 && e.skill > 0.7 && e.hit > 0.2, JSON.stringify({ D: e.D, skill: e.skill, hit: e.hit }));
});
