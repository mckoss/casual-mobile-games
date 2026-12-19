// Mad Fish's rules: the docks of every level (standing, and growing taller
// and busier as the levels go on), the fishermen and what they're doing
// (walkers walking, running from a fish), the pull on the slingshot as a
// launch, the arc shown while aiming, the fish and their tricks, the
// damage (knocks, not weight), and the stars.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  level, launch, arc, shown, par, stars,
  LEVELS, COUNT, KINDS, FISHERMEN, MATS, ACTS, DECK, POUCH, VMAX, MIN_PULL, WATER, SHORE, SPARE,
} from '../games/mad-fish/model.js';
import { Yard } from '../games/mad-fish/world.js';
import { solve, shotOf, play } from '../tools/mad-fish-solve.mjs';

const all = () => Array.from({ length: COUNT }, (_, i) => level(i + 1));

test('fifteen levels, each with a name, its fish and its fishermen up on docks over the water', () => {
  assert.equal(COUNT, 15);
  assert.equal(new Set(LEVELS.map((d) => d.name)).size, COUNT, 'every name different');
  for (const L of all()) {
    assert.ok(L.fish.length >= 3 && L.fish.length <= 6, `level ${L.n}: ${L.fish.length} fish`);
    for (const k of L.fish) assert.ok(KINDS[k], `level ${L.n}: a fish called ${k}`);
    assert.ok(L.fishermen.length >= 1);
    assert.ok(L.pilings.length >= 2, `level ${L.n}: on pilings`);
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
  const thirds = [ls.slice(0, 5), ls.slice(5, 10), ls.slice(10)];
  const tops = thirds.map((t) => avg(t.map((L) => L.top)));
  const sizes = thirds.map((t) => avg(t.map((L) => L.pieces.length)));
  assert.ok(tops[0] < tops[1] && tops[1] < tops[2], `taller: ${tops.map((x) => x.toFixed(1))}`);
  assert.ok(sizes[0] < sizes[1] && sizes[1] < sizes[2], `busier: ${sizes.map((x) => x.toFixed(1))}`);
  assert.equal(ls[0].pieces.every((p) => p.mat === 'wood'), true, 'level 1: just wood');
  assert.deepEqual(new Set(ls[COUNT - 1].pieces.map((p) => p.mat)), new Set(['wood', 'glass', 'stone']), 'the last: all three');
  assert.ok(ls.some((L) => L.fishermen.some((g) => g.size === 'captain')), 'a captain somewhere');
  // Every fish turns up, a new one now and then, the clownfish first.
  assert.deepEqual(ls[0].fish.every((k) => k === 'bop'), true);
  const first = {};
  ls.forEach((L) => L.fish.forEach((k) => (first[k] ??= L.n)));
  assert.deepEqual(Object.keys(first).sort(), Object.keys(KINDS).sort());
  const firsts = Object.values(first).sort((a, b) => a - b);
  assert.equal(new Set(firsts).size, firsts.length, 'one new fish at a time');
});

test('every level stands up by itself: nothing moves (but the walkers), cracks or falls in the water', () => {
  for (const L of all()) {
    const ev = [];
    const y = new Yard(L, { onDunk: () => ev.push('dunk'), onBreak: () => ev.push('break') });
    const at = y.things.map((t) => t.body.getPosition().clone());
    const walked = new Map();
    for (let k = 0; k < 900; k++) {
      y.step(1 / 60);
      for (const t of y.things.filter((q) => q.range)) {
        const x = t.body.getPosition().x;
        const [lo, hi] = walked.get(t) || [x, x];
        walked.set(t, [Math.min(lo, x), Math.max(hi, x)]);
      }
    }
    assert.deepEqual(ev, [], `level ${L.n}`);
    y.things.forEach((t, i) => {
      const p = t.body.getPosition();
      assert.equal(t.hp, t.max, `level ${L.n}: ${t.kind} hurt`);
      if (t.range) {
        // A walker walks the length of his beat, no further, on his floor.
        const [lo, hi] = walked.get(t);
        assert.ok(lo < t.range[0] + 0.1 && hi > t.range[1] - 0.1, `level ${L.n}: walked ${lo.toFixed(2)}..${hi.toFixed(2)} of ${t.range}`);
        assert.ok(lo > t.range[0] - 0.05 && hi < t.range[1] + 0.05);
        assert.ok(Math.abs(p.y - at[i].y) < 0.02 && !t.stunned, `level ${L.n}: still on his feet`);
        return;
      }
      const d = Math.hypot(p.x - at[i].x, p.y - at[i].y);
      assert.ok(d < 0.05, `level ${L.n}: ${t.kind} moved ${d.toFixed(2)}`);
    });
    assert.equal(y.menLeft(), L.fishermen.length);
    assert.ok(y.still(), 'walkers walking count as still');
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
      assert.equal(!!g.range, g.act === 'walk', `level ${L.n}: walkers (and only walkers) have a beat`);
      if (g.range) assert.ok(g.range[0] < g.x && g.x < g.range[1] && g.range[1] - g.range[0] > 0.4);
    }
  }
  assert.deepEqual([...acts].sort(), [...ACTS].sort(), 'every one of them somewhere');
  // The first walker comes in level 4 (out on the open dock), then more.
  const firstWalker = ls.find((L) => L.fishermen.some((g) => g.act === 'walk')).n;
  assert.equal(firstWalker, 4);
  assert.ok(ls.filter((L) => L.fishermen.some((g) => g.act === 'walk')).length >= 8);
  // In the tackle shop: walking round it, reading upstairs, fishing outside.
  assert.deepEqual(level(5).fishermen.map((g) => g.act).sort(), ['fish', 'read', 'walk']);
});

test('a fish coming: they all panic, and a walker runs for it; knocked, he stops', () => {
  const L = level(4);
  const y = new Yard(L);
  const w = y.things.find((t) => t.range);
  const other = y.things.find((t) => t.kind === 'man' && !t.range);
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
  assert.equal(p.r, KINDS.puff.r * 2);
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
