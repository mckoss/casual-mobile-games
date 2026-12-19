// Mad Fish's rules: the docks of every level (standing, and growing taller
// and busier as the levels go on), the pull on the slingshot as a launch,
// the arc shown while aiming, the fish and their tricks, and the stars.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  level, launch, arc, shown, par, stars,
  LEVELS, COUNT, KINDS, FISHERMEN, MATS, POUCH, VMAX, MIN_PULL, WATER, SHORE, SPARE,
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

test('every level stands up by itself: nothing moves, cracks or falls in the water', () => {
  for (const L of all()) {
    const ev = [];
    const y = new Yard(L, { onDunk: () => ev.push('dunk'), onBreak: () => ev.push('break') });
    const at = y.things.map((t) => t.body.getPosition().clone());
    for (let k = 0; k < 240; k++) y.step(1 / 60);
    assert.deepEqual(ev, [], `level ${L.n}`);
    y.things.forEach((t, i) => {
      const d = Math.hypot(t.body.getPosition().x - at[i].x, t.body.getPosition().y - at[i].y);
      assert.ok(d < 0.05, `level ${L.n}: ${t.kind} moved ${d.toFixed(2)}`);
      assert.equal(t.hp, t.max, `level ${L.n}: ${t.kind} hurt`);
    });
    assert.equal(y.menLeft(), L.fishermen.length);
    assert.ok(y.still());
  }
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
