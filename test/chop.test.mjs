import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { level, chop, chunkAt, free, left, area, centroid, sizeOf, needs, inBox, inside, SIZE, SURPRISES, W, H } from '../games/chop/model.js';

test('chop: each block is cut into chunks that fill it, with no gaps and no overlaps', () => {
  for (let n = 1; n <= 40; n++) {
    const lv = level(n);
    const { cols, rows } = sizeOf(n);
    assert.equal(lv.chunks.length, cols * rows);
    const total = lv.chunks.reduce((a, c) => a + area(c.pts), 0);
    assert.ok(Math.abs(total - W * H) < 1e-9, `level ${n}: ${total}`);
    // (Every point of the block in exactly one chunk.)
    for (let i = 0; i < 200; i++) {
      const x = ((i * 0.618034) % 1) * W;
      const y = ((i * 0.381966 + 0.05) % 1) * H;
      const hits = lv.chunks.filter((c) => {
        let inside = false;
        for (let a = 0, b = c.pts.length - 1; a < c.pts.length; b = a++) {
          const [xa, ya] = c.pts[a];
          const [xb, yb] = c.pts[b];
          if ((ya > y) !== (yb > y) && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) inside = !inside;
        }
        return inside;
      });
      assert.equal(hits.length, 1, `level ${n} at ${x},${y}`);
    }
    // Not too small to tap.
    for (const c of lv.chunks) assert.ok(area(c.pts) > 0.008, `level ${n}: a sliver`);
  }
});

test('chop: one chop a chunk to begin with, thicker ice (two or three) later, and more chunks', () => {
  for (const n of [1, 2]) assert.ok(level(n).chunks.every((c) => c.hp === 1));
  assert.ok(level(1).chunks.length <= 6);
  assert.ok(level(12).chunks.length > level(1).chunks.length);
  assert.ok(level(12).chunks.length <= 30);
  const late = Array.from({ length: 10 }, (_, k) => level(10 + k).chunks).flat();
  assert.ok(late.some((c) => c.hp === 2) && late.some((c) => c.hp === 3));
  assert.ok(late.every((c) => c.hp >= 1 && c.hp <= 3 && c.max === c.hp));
  // The same block every time, and a new surprise for each.
  assert.deepEqual(level(7), level(7));
  assert.equal(level(1).surprise, SURPRISES[0]);
  assert.equal(level(SURPRISES.length + 1).surprise, SURPRISES[0]);
});

test('chop: a hundred surprises, all different, each with its picture (flat colours: no gradients but a touch)', () => {
  assert.equal(SURPRISES.length, 100);
  assert.equal(new Set(SURPRISES.map((s) => s.emoji)).size, 100);
  assert.equal(new Set(SURPRISES.map((s) => s.name)).size, 100);
  let shaded = 0;
  for (const s of SURPRISES) {
    assert.match(s.name, /^(A|An|Some) [a-z]/, s.name);
    const file = `${[...s.emoji].filter((c) => c !== '\ufe0f').map((c) => c.codePointAt(0).toString(16)).join('-')}.svg`;
    const url = new URL(`../games/benji/emoji/${file}`, import.meta.url);
    assert.ok(existsSync(url), `${s.name}: ${file}`);
    if (/Gradient /.test(readFileSync(url, 'utf8'))) shaded++;
  }
  assert.ok(shaded <= 20, `${shaded} shaded`);
  // (Animals, things that go, to eat and to play with, in turn: never the
  // same picture twice in a row, round the end and back to the start too.)
  assert.notEqual(level(100).surprise, level(101).surprise);
  assert.equal(level(100).surprise, SURPRISES[99]);
});

test('chop: tap every chunk (and again, for thick ice) and the surprise is free', () => {
  const lv = level(11);
  assert.equal(chop(lv, -0.1, 0.5), null, 'off the ice: nothing');
  let chops = 0;
  const need = lv.chunks.reduce((a, c) => a + c.hp, 0);
  while (!free(lv)) {
    const c = lv.chunks.find((k) => k.hp > 0);
    const [x, y] = centroid(c.pts);
    const r = chop(lv, x, y);
    assert.ok(r, 'chopped');
    assert.equal(r.broke, lv.chunks[r.i].hp === 0);
    chops++;
    assert.ok(chops <= need);
  }
  assert.equal(chops, need);
  assert.equal(left(lv), 0);
  assert.equal(chunkAt(lv, 0.5, 0.6), -1, 'nothing left there');
});

test('chop: free once the ice over the surprise is gone -- the chunks out in the corners needn\'t be chopped', () => {
  assert.ok(SIZE >= 0.85, 'the surprise fills most of the block');
  for (const n of [1, 5, 11, 20]) {
    const lv = level(n);
    needs(lv);
    const over = lv.chunks.filter((c) => c.need);
    const corners = lv.chunks.filter((c) => !c.need);
    // (Every bit of the surprise's square is under a chunk that's needed.)
    for (let i = 0; i < 20; i++) {
      for (let j = 0; j < 20; j++) {
        const [x, y] = [((i + 0.5) / 20) * W, ((j + 0.5) / 20) * H];
        if (!inBox(x, y)) continue;
        const c = lv.chunks.find((k) => inside(k.pts, x, y));
        assert.ok(c.need, `level ${n}: ${x.toFixed(2)},${y.toFixed(2)} is over the surprise`);
      }
    }
    assert.equal(left(lv), over.length);
    for (const c of over) {
      while (c.hp > 0) chop(lv, ...centroid(c.pts));
    }
    assert.ok(free(lv), `level ${n}: free`);
    assert.ok(corners.every((c) => c.hp > 0), 'the corners still there, never chopped');
  }
  // (Just which chunks, if the picture says so.)
  const lv = level(11);
  needs(lv, (pts) => inside(pts, W / 2, H / 2));
  assert.equal(left(lv), 1);
});

test('chop: a tap just off a chunk (a little finger, a small piece) still chops it -- but not one well away', () => {
  const lv = level(11);
  for (const c of lv.chunks) c.hp = 0;
  const c = lv.chunks[7];
  c.hp = 1;
  const [x, y] = centroid(c.pts);
  // (Out from its middle, past its edge.)
  let [ox, oy] = [x, y];
  while (inside(c.pts, ox, oy)) ox += 0.005;
  assert.equal(chunkAt(lv, ox + 0.02, oy), -1, 'no reach: missed');
  assert.equal(chunkAt(lv, ox + 0.02, oy, 0.06), 7, 'within reach: chopped');
  assert.equal(chunkAt(lv, ox + 0.2, oy, 0.06), -1, 'well away: not');
  assert.deepEqual(chop(lv, ox + 0.02, oy, 0.06), { i: 7, broke: true });
});
