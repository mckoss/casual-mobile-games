// Carnival Shoot-Out's rules: the rounds' rows, the conveyors, the pull on
// the slingshot as a launch, the arc shown while aiming, and the stars.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  round, figureX, figureVX, inView, boardUp, windowX, CURTAIN, launch, arc, shown, stars, par, record, TOP, BUDDIES,
  ROWS, POUCH, G, SPAN, MIN_PULL, MAX_PULL, HIDE, GOLD,
} from '../games/carnival/model.js';

test('rounds: two rows to start, then three, then four; alternate rows run opposite ways; some rock back and forth', () => {
  assert.equal(round(1).rows.length, 2);
  assert.equal(round(2).rows.length, 3);
  assert.equal(round(3).rows.length, 3);
  for (let n = 4; n <= 30; n++) assert.equal(round(n).rows.length, 4);
  for (let n = 1; n <= 30; n++) {
    const rd = round(n);
    rd.rows.forEach((w, i) => {
      assert.equal(w.dir, i % 2 ? -1 : 1, `round ${n} row ${i}: the way it runs`);
      assert.equal(w.value, ROWS[i].value);
      assert.ok(w.figures.length >= 3);
    });
    const rocking = rd.rows.filter((w) => w.mode === 'rock').length;
    if (n === 1) assert.equal(rocking, 0, 'round 1: just the conveyors');
    else assert.ok(rocking >= 1 && rocking < rd.rows.length, `round ${n}: some rows rock (${rocking})`);
    // From round 3, one golden star.
    const gold = rd.rows.flatMap((w) => w.figures).filter((f) => f.kind === 'gold');
    assert.equal(gold.length, n >= 3 ? 1 : 0);
    if (gold.length) assert.equal(gold[0].value, GOLD);
  }
  // The same round, the same figures.
  assert.deepEqual(round(7), round(7));
  // Quicker as the rounds go on.
  assert.ok(round(12).rows[0].speed > round(1).rows[0].speed);
});

test('the conveyors: a looping row carries its figures round and round, each way; a rocking row swings back and forth', () => {
  const rd = round(5);
  for (const w of rd.rows) {
    for (const f of w.figures) {
      let prev = figureX(w, f, 0);
      for (let t = 0.05; t < 30; t += 0.05) {
        const x = figureX(w, f, t);
        assert.ok(x >= -SPAN - 1e-9 && x <= SPAN + 1e-9, 'on the conveyor');
        if (w.mode === 'loop') {
          const d = x - prev;
          // Moving its way (but for the jump round the back).
          if (Math.abs(d) < 1) assert.ok(Math.sign(d) === w.dir, 'its way');
          assert.equal(figureVX(w, f, t), w.dir * w.speed);
        } else {
          assert.ok(Math.abs(x - f.at) <= w.reach + 1e-9, 'within its swing');
        }
        prev = x;
      }
    }
    // A looping row's figures come out from behind the curtains, and go back.
    if (w.mode === 'loop') {
      const f = w.figures[0];
      const seen = [];
      for (let t = 0; t < (2 * SPAN) / w.speed; t += 0.1) seen.push(inView(figureX(w, f, t)));
      assert.ok(seen.includes(true) && seen.includes(false));
    }
  }
});

test('the slingshot: pull further for more power, to the side to aim the other way; too little a pull is no shot', () => {
  assert.equal(launch(0, MIN_PULL * 0.5), null);
  assert.equal(launch(0, -0.2), null, 'pulled up: no');
  const soft = launch(0, 0.1);
  const hard = launch(0, 0.3);
  assert.ok(hard.power > soft.power);
  assert.ok(Math.hypot(hard.x, hard.y, hard.z) > Math.hypot(soft.x, soft.y, soft.z));
  assert.ok(soft.z < 0 && soft.y > 0, 'forward and up');
  assert.ok(launch(-0.05, 0.15).x > 0, 'pulled left: off to the right');
  assert.ok(launch(0.05, 0.15).x < 0, 'pulled right: off to the left');
  assert.deepEqual(launch(0, MAX_PULL * 2), launch(0, MAX_PULL * 2), 'beyond the limit: as hard as it goes');
});

test('every row can be reached: from the nearest to the furthest, a pull for each', () => {
  for (const R of ROWS) {
    const hits = [];
    for (let len = MIN_PULL; len <= MAX_PULL; len += 0.0025) {
      const v = launch(0, len);
      const t = (R.z - POUCH.z) / v.z;
      const y = POUCH.y + v.y * t - (G * t * t) / 2;
      if (Math.abs(y - (R.y + 0.4 * R.scale)) < 0.25 * R.scale) hits.push(len);
    }
    assert.ok(hits.length >= 4, `row at ${R.z}: ${hits.length} pulls hit`);
  }
});

test('the arc shown while aiming: the start of it, never the end', () => {
  for (const len of [0.06, 0.12, 0.2, 0.3]) {
    const pts = arc(launch(0.02, len));
    const part = shown(pts);
    assert.ok(part.length >= 3 && part.length < pts.length, `pull ${len}: ${part.length} of ${pts.length}`);
    const length = (ps) => ps.slice(1).reduce((a, p, i) => a + Math.hypot(p.x - ps[i].x, p.y - ps[i].y, p.z - ps[i].z), 0);
    const all = length(pts);
    const seen = length(part);
    assert.ok(seen <= all * 0.72 + 0.5, 'no more than about three-quarters');
    if (all > 8) assert.ok(all - seen >= HIDE, 'the last couple of metres left out');
  }
});

test('stars: one for the round, two and three for a good score', () => {
  const rd = round(4);
  const p = par(rd);
  assert.ok(p.two < p.three);
  assert.equal(stars(rd, 0), 1);
  assert.equal(stars(rd, p.two - 1), 1);
  assert.equal(stars(rd, p.two), 2);
  assert.equal(stars(rd, p.three), 3);
});

test('harder as the rounds go on: pop-up boards from round 5, lurching belts from 6, a screen with a sliding window from 7 -- more of each later', () => {
  for (let n = 1; n <= 4; n++) {
    const rd = round(n);
    assert.equal(rd.boards.length, 0);
    assert.equal(rd.screen, null);
    assert.ok(rd.rows.every((w) => !w.jerk), `round ${n}: steady belts`);
  }
  assert.ok(round(5).boards.length >= 2);
  assert.ok(round(15).boards.length > round(5).boards.length, 'more boards later');
  assert.ok(round(6).rows.some((w) => w.jerk) && !round(5).rows.some((w) => w.jerk));
  assert.equal(round(6).screen, null);
  assert.ok(round(7).screen);
  assert.ok(round(15).screen.gap < round(7).screen.gap, 'a narrower window later');
  assert.ok(round(15).screen.period < round(7).screen.period, 'and quicker');
  for (let n = 5; n <= 30; n++) {
    const rd = round(n);
    for (const b of rd.boards) {
      // Each board pops up and drops down again: up some of the time, down
      // some of the time, in between only briefly; in the open.
      const ups = Array.from({ length: 400 }, (_, k) => boardUp(b, (k / 400) * b.period));
      assert.ok(ups.every((u) => u >= 0 && u <= 1));
      const up = ups.filter((u) => u === 1).length / ups.length;
      const down = ups.filter((u) => u === 0).length / ups.length;
      assert.ok(up > 0.3 && down > 0.3, `round ${n}: up ${up}, down ${down}`);
      assert.ok(Math.abs(b.x) + b.w / 2 < CURTAIN, `round ${n}: a board at ${b.x} is in view`);
    }
    if (rd.screen) {
      const s = rd.screen;
      // The window goes from one side to the other.
      const xs = Array.from({ length: 200 }, (_, k) => windowX(s, (k / 200) * s.period));
      assert.ok(Math.min(...xs) < -2 && Math.max(...xs) > 2);
      assert.ok(s.gap > 4 * 0.16 * 1.5, 'room for a buddy through it');
    }
  }
});

test('a lurching belt: its figures speed up and stall, and jerk back a little -- but go on round, no jumps', () => {
  const w = round(8).rows.find((r) => r.jerk);
  const f = w.figures[0];
  const vs = Array.from({ length: 600 }, (_, k) => figureVX(w, f, k / 60));
  assert.ok(vs.some((v) => v * w.dir < 0), 'jerks back');
  assert.ok(Math.max(...vs.map((v) => v * w.dir)) > 2 * w.speed, 'and lurches on');
  // Its velocity is how its position changes (so a hit carries it on).
  for (let k = 1; k < 600; k++) {
    const a = figureX(w, f, (k - 1) / 60);
    const b = figureX(w, f, k / 60);
    if (Math.abs(b - a) > 1) continue; // (round the back)
    assert.ok(Math.abs((b - a) * 60 - figureVX(w, f, (k - 0.5) / 60)) < 0.05);
  }
  assert.ok(figureX(w, f, 120) * w.dir !== figureX(w, f, 0) * w.dir);
});

test('a fixed supply: every round has more figures than buddies, and enough points on the shelves for three stars', () => {
  for (let n = 1; n <= 30; n++) {
    const rd = round(n);
    const figs = rd.rows.flatMap((w) => w.figures);
    assert.ok(figs.length > BUDDIES, `round ${n}: ${figs.length} figures`);
    const all = figs.reduce((s, f) => s + f.value, 0);
    assert.ok(all >= par(rd).three * 1.4, `round ${n}: ${all} on the shelves, ${par(rd).three} for three stars`);
  }
});

test('scoreboard: the best few rounds by points, the most knocked down, and what counts as a new best', () => {
  let r = record(undefined, { score: 0, hits: 0, at: 1 });
  assert.equal(r.rank, 0);
  assert.equal(r.best, false, 'nothing is not a best');
  assert.equal(r.most, false);
  r = record(r.board, { score: 80, hits: 5, at: 2 });
  assert.deepEqual([r.rank, r.best, r.most], [0, true, true]);
  r = record(r.board, { score: 120, hits: 4, at: 3 });
  assert.deepEqual([r.rank, r.best, r.most], [0, true, false]);
  assert.equal(r.board.hits, 5, 'the most knocked down stays, from another round');
  // A tie with the best: not a new best, and the older one stays on top.
  r = record(r.board, { score: 120, hits: 4, at: 4 });
  assert.deepEqual([r.rank, r.best], [1, false]);
  r = record(r.board, { score: 60, hits: 7, at: 5 });
  assert.deepEqual([r.rank, r.best, r.most], [3, false, true]);
  r = record(r.board, { score: 10, hits: 1, at: 6 });
  assert.equal(r.board.runs.length, TOP);
  r = record(r.board, { score: 5, hits: 1, at: 7 });
  assert.equal(r.rank, -1, 'off the board');
  assert.equal(r.board.runs.length, TOP);
  assert.deepEqual(r.board.runs.map((x) => x.score), [120, 120, 80, 60, 10]);
});
