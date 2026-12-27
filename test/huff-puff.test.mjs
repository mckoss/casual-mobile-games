import { test } from 'node:test';
import assert from 'node:assert/strict';
import { level, freePlay, grid, adrift, stars, COUNT, LEVELS, CHAPTERS, MATS, parse, place, refuse, total, unready, squeezeLimit, costOf, joints, key, dist } from '../games/huff-puff/model.js';
import { Sim, trial } from '../games/huff-puff/engine.js';
import { spoken, sentences, SAYS, clipFor } from '../games/huff-puff/voice.js';
import { readdirSync, existsSync } from 'node:fs';

// Built piece by piece, as a player would: each from a joint that's there.
function build(L, plan) {
  let ps = [];
  for (const p of plan) {
    const has = new Set(joints(L, ps).map(key));
    const [a, b] = has.has(key(p.a)) ? [p.a, p.b] : [p.b, p.a];
    assert.ok(has.has(key(a)), `${L.n}: ${p.mat} ${p.a}-${p.b} starts from a joint`);
    assert.equal(refuse(L, ps, p.mat, a, b), '', `${L.n}: ${p.mat} ${p.a}-${p.b}`);
    ps = place(L, ps, p.mat, a, b);
  }
  return ps;
}

// Cheap ones found by a computer search: they show that three stars can be
// had (where the blueprint doesn't get them).
const CHEAP = {
  7: 's 5,1 4,3; s 4,3 3,1; s 5,1 6,0; w 3,0 3,1; s 2,0 3,1; w 5,0 5,1',
  8: 'b 2,2 1,0; b 6,0 6,2; b 4,2 5,0',
  9: 's 3,0 4,-1',
  10: 's 5,0 6,-1; s 3,0 2,-1; s 6,-2 5,-1; s 5,-1 4,0; w 5,0 5,-1',
  12: 'r 3,0 3,1; r 2,3 3,1; r 4,0 3,1; r 5,0 6,3',
  13: 'b 2,0 4,1; b 4,1 6,0; r 4,0 4,1; r 3,0 4,1; r 5,0 4,1',
  16: 'b 3,-1 3,0; b 7,-1 7,0; b 3,0 3,1; s 7,0 7,1; r 3,1 1,0; r 3,1 2,0; r 3,1 4,0; r 3,1 5,0; r 7,1 5,0; r 7,1 6,0; r 7,1 8,0',
  17: 's 3,0 3,2; s 3,2 4,4; s 3,0 4,2; s 4,4 4,2; s 3,2 4,2; s 4,2 5,0',
  18: 's 2,0 3,2; s 4,0 5,2; s 4,0 3,2; s 6,0 5,2; s 3,2 3,4; s 3,4 5,4; s 3,2 5,4; s 3,4 4,6; s 5,4 4,6; s 5,4 5,2; w 5,0 6,0; s 2,0 3,0',
  19: 'r 4,6 0,0; r 4,6 6,3; r 6,2 6,3; r 6,2 8,0; r 4,3 6,2; r 0,0 4,3',
  20: 'b 3,0 3,2; s 3,2 3,4; b 5,0 5,2; b 5,2 5,4; s 3,2 5,4; s 6,0 5,2; s 5,2 3,2',
  21: 's 3,0 3,2; s 3,2 3,4; s 3,4 5,4; s 5,4 5,2; s 4,0 5,2; r 5,2 3,4; r 2,0 5,4; r 3,2 5,0',
  22: 'b 2,0 3,2; s 3,2 5,2; s 3,2 3,4; s 5,2 5,4; s 3,4 5,4; s 5,2 3,4; s 3,4 3,7; s 5,4 5,6; r 3,7 5,6; s 3,4 5,6; s 3,7 4,8; s 5,6 4,8; s 5,2 5,0; r 2,0 3,0; b 5,2 6,0; r 5,2 2,0',
  23: 's 2,0 3,1; s 3,1 4,0; s 3,1 5,2; s 4,0 5,2; s 6,0 5,2; s 5,2 7,1; s 6,0 7,1; s 7,1 8,0',
  24: 'b 1,0 2,2; r 2,2 2,0; b 2,2 4,2; r 2,2 3,0; s 3,0 4,2; r 4,2 4,1; r 4,1 4,0; b 4,2 6,2; s 4,2 5,0; s 5,0 6,2; r 6,2 6,0; s 6,2 8,2; s 6,2 7,0; s 7,0 8,2; r 8,2 8,0; b 8,2 9,0; r 1,0 0,0',
};

test('there are at least twenty levels, in chapters, each with something to say', () => {
  assert.ok(COUNT >= 20);
  assert.equal(new Set(LEVELS.map((d) => d.name)).size, COUNT);
  assert.equal(CHAPTERS[0].from, 1);
  for (const d of LEVELS) for (const k of ['tip', 'hint', 'fact', 'plan']) assert.ok(d[k], `${d.name}: ${k}`);
});

for (let n = 1; n <= COUNT; n++) {
  test(`level ${n}, ${LEVELS[n - 1].name}: the blueprint passes, nothing at all doesn't, three stars can be had`, () => {
    const L = level(n);
    const ps = build(L, L.plan);
    const cost = total(ps);
    assert.ok(cost <= L.coins, 'within the coins');
    assert.ok(cost <= L.stars[1], 'the blueprint is good for two stars');
    assert.ok(L.stars[0] <= L.stars[1] && L.stars[1] <= L.coins);
    assert.deepEqual(unready(L, ps), []);
    assert.equal(trial(L, ps).won, true, 'the blueprint stands');
    assert.equal(trial(L, []).won, false, 'left alone, it falls');
    if (CHEAP[n]) {
      const best = build(L, parse(CHEAP[n]));
      assert.equal(stars(L, total(best)), 3, `${total(best)} coins`);
      assert.equal(trial(L, best).won, true, 'the cheap one stands');
    } else assert.equal(stars(L, cost), 3);
  });
}

// Every test k times as hard.
const harder = (L, k) => ({
  ...L,
  tests: L.tests.map((t) => Object.fromEntries(Object.entries(t).map(([name, v]) => [name, ['force', 'weight', 'size'].includes(name) ? v * k : v]))),
});

test('the blueprints have something in hand: they pass with every test an eighth harder', () => {
  for (let n = 1; n <= COUNT; n++) {
    const L = level(n);
    assert.equal(trial(harder(L, 1.125), L.plan).won, true, L.name);
  }
});

test('three stars don’t hang by a thread: those pass a twentieth harder, with nothing broken', () => {
  for (const [n, plan] of Object.entries(CHEAP)) {
    const L = level(Number(n));
    const res = trial(harder(L, 1.05), parse(plan));
    assert.equal(res.won, true, L.name);
    assert.equal(res.first, null, `${L.name}: nothing broke`);
  }
});

test('the same building always does the same', () => {
  const L = level(18);
  const [a, b] = [trial(L, L.plan), trial(L, L.plan)];
  assert.equal(a.peak, b.peak);
  assert.equal(a.time, b.time);
});

test('however the frames fall, it comes out the same', () => {
  const L = level(17);
  const run = (fps) => {
    const s = new Sim(L, L.plan);
    while (s.state === 'on') s.advance(1 / fps);
    return Math.max(...s.members.map((m) => m.peak));
  };
  assert.ok(Math.abs(run(60) - run(24)) < 0.01);
});

test('a square folds with nothing broken; one brace holds it', () => {
  const L = level(1);
  const res = trial(L, []);
  assert.equal(res.won, false);
  assert.equal(res.first, null);
  assert.equal(trial(L, parse('s 3,0 5,2')).won, true);
});

test('straw snaps where a stick holds', () => {
  const L = level(2);
  const res = trial(L, parse('w 3,0 5,2'));
  assert.equal(res.won, false);
  assert.equal(res.first.mat, 'straw');
  assert.equal(res.first.how, 'pulled');
});

test('rope only pulls: the wrong way round, it goes slack', () => {
  const L = { ...level(1), mats: ['rope'] };
  // (Held from falling towards the wolf, and not from falling away.)
  const res = trial(L, parse('r 5,0 3,2'));
  assert.equal(res.won, false);
  assert.equal(res.first, null);
});

test('bricks are strong squeezed and weak pulled; sticks bend when they’re long', () => {
  assert.ok(MATS.brick.squeeze > 3 * MATS.stick.squeeze);
  assert.ok(MATS.brick.pull < MATS.straw.pull);
  assert.ok(squeezeLimit('stick', 3) < 0.6 * squeezeLimit('stick', 2));
});

test('building: what goes where', () => {
  const L = level(1);
  assert.equal(refuse(L, [], 'stick', [3, 0], [5, 2]), '');
  assert.equal(refuse(L, [], 'stick', [3, 0], [3, 2]), 'taken');
  assert.equal(refuse(L, [], 'stick', [3, 0], [3, 1]), 'solid', 'half way up a wall is no joint');
  assert.equal(refuse(L, [], 'stick', [3, 0], [2, 0]), 'buried');
  assert.equal(refuse(L, [], 'stick', [3, 2], [6, 4]), 'long');
  const one = place(L, [], 'stick', [3, 0], [5, 2]);
  assert.equal(refuse(L, one, 'stick', [5, 0], [3, 2]), '');
  const two = place(L, one, 'stick', [5, 0], [3, 2]);
  assert.equal(total(two), 12);
  assert.equal(refuse(L, two, 'stick', [3, 2], [2, 3]), 'coins');
});

test('a piece through a joint is joined there, and one ending on another cuts it in two', () => {
  const L = level(7);
  let ps = place(L, [], 'stick', [2, 0], [2, 1]);
  ps = place(L, ps, 'stick', [2, 1], [4, 1]);
  assert.equal(ps.length, 2);
  ps = place(L, ps, 'stick', [3, 0], [3, 1]);
  assert.equal(ps.length, 4, 'the long one is two now');
  ps = place(L, ps, 'stick', [3, 0], [3, 2]);
  assert.equal(ps.length, 5, 'only the new half is added');
  assert.deepEqual(ps.at(-1).a, [3, 1]);
});

test('two short pieces never cost less than one long one', () => {
  for (const m of ['straw', 'stick', 'brick', 'rope']) {
    for (const p of [[2, 2], [4, 2], [2, 4], [4, 4], [6, 2]]) {
      const len = dist([0, 0], p);
      assert.ok(2 * costOf(m, len / 2) >= costOf(m, len));
    }
  }
});

test('read out loud: words for the signs, no capitals, nothing left a voice would trip on, in short pieces', () => {
  assert.equal(spoken('…and I’ll **PUFF**!<br><small>The red ✕</small>'), "and I'll puff! The red cross");
  assert.equal(spoken('it <b>folded</b>. You spent <b>6</b> coins.'), 'it folded. You spent 6 coins.');
  assert.match(spoken(level(13).tip), /arrows pointing in is squeezed, arrows pointing out is pulled/);
  assert.deepEqual(sentences('A **triangle** can’t! Drag a stick.'), ["A triangle can't!", 'Drag a stick.']);
  for (const d of LEVELS) {
    for (const k of ['name', 'tip', 'hint', 'fact']) {
      assert.match(spoken(d[k]), /^[\w\s.,:;!?'()-]+$/, `${d.name}: ${k}`);
      assert.equal(sentences(d[k]).join(' '), spoken(d[k]), 'all of it is said');
      for (const s of sentences(d[k])) assert.ok(s.length < 180, s);
    }
  }
});

test('everything a character says is recorded, and nothing else is', () => {
  for (const name of Object.keys(SAYS)) assert.ok(existsSync(new URL(clipFor(name))), `${name}.mp3`);
  assert.equal(readdirSync(new URL('../games/huff-puff/sounds', import.meta.url)).length, Object.keys(SAYS).length);
});

test('free play: any dot will do, nothing costs too much, and the wolf judges fairly', () => {
  const L = freePlay();
  assert.equal(grid(L).length, 81);
  // (Up in the air, joined to nothing: it's allowed, and it comes down.)
  assert.equal(refuse(L, [], 'brick', [3, 5], [5, 5]), '');
  const air = parse('b 3,5 5,5');
  assert.equal(adrift(L, air).length, 1);
  assert.equal(trial(L, air).won, false);
  // Everything everywhere: never "not enough coins".
  let ps = [];
  for (const [x, y] of grid(L)) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) if (!refuse(L, ps, 'brick', [x, y], [x + dx, y + dy])) ps = place(L, ps, 'brick', [x, y], [x + dx, y + dy]);
  assert.ok(total(ps) > 500);
  assert.equal(adrift(L, ps).length, 0);
  // The house on its button stands; an open square folds; a brace holds it.
  assert.equal(trial(L, L.plan).won, true);
  const square = 's 3,0 3,2; s 5,0 5,2; s 3,2 5,2';
  assert.equal(trial(L, parse(square)).won, false);
  assert.equal(trial(L, parse(`${square}; s 3,0 5,2`)).won, true);
  // A rope left dangling isn't something fallen down; one loose stick on a
  // good house doesn't bring it all down.
  assert.equal(trial(L, parse(`${square}; s 3,0 5,2; r 5,2 7,2`)).fell, 0);
  const most = trial(L, [...L.plan, ...parse('s 8,0 8,2')]);
  assert.equal(most.won, true);
  assert.equal(most.fell, 1);
});
