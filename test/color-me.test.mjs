import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PICTURES, palette, crayons, page, partAt, scribble, finish, progress, render, distance, snapshot, restore, own, sample, clear, pack, unpack, sheets, PER_SHEET, babyPart, magicPart, alike, SAME, FILL, EMPTY, EXTRA, BRUSH, ERASER } from '../games/color-me/model.js';
import { SURPRISES } from '../games/chop/model.js';

// A test picture, n x n: a red disc on a blue square, a yellow dot in the
// disc, a little black eye on the square, a smooth (blended) edge round the
// disc, two shades of the blue (its shading), a speck of yellow on the
// blue, and see-through corners.
function picture(n = 120) {
  const px = new Uint8ClampedArray(n * n * 4);
  const set = (i, [r, g, b], a = 255) => {
    px[i * 4] = r;
    px[i * 4 + 1] = g;
    px[i * 4 + 2] = b;
    px[i * 4 + 3] = a;
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = y * n + x;
      if ((x < 6 || x >= n - 6) && (y < 6 || y >= n - 6)) continue; // (corners)
      const d = Math.hypot(x - n / 2, y - n / 2);
      const blue = y < n / 2 ? [40, 90, 220] : [52, 100, 228];
      if (Math.hypot(x - n / 2, y - n * 0.45) < 5) set(i, [250, 210, 30]);
      else if (Math.hypot(x - 13, y - 60) < 5.5) set(i, [10, 10, 10]);
      else if (d < n * 0.3) set(i, [220, 30, 40]);
      else if (d < n * 0.3 + 1.5) {
        // (Blended, as an edge is drawn smooth.)
        const t = (d - n * 0.3) / 1.5;
        set(i, [220 + (blue[0] - 220) * t, 30 + (blue[1] - 30) * t, 40 + (blue[2] - 40) * t].map(Math.round));
      } else set(i, blue);
    }
  }
  set(8 * n + 60, [250, 210, 30]);
  return px;
}

test('color me: the hundred pictures are the Chopping Game\'s', () => {
  assert.equal(PICTURES.length, 100);
  assert.equal(PICTURES, SURPRISES);
});

test('color me: a picture\'s colours -- its flat ones, its shading counted in with them, and specks left out', () => {
  const cs = palette(picture());
  assert.equal(cs.length, 4, JSON.stringify(cs));
  const near = (c) => cs.some((q) => distance(q.rgb, c) < SAME);
  assert.ok(near([220, 30, 40]) && near([46, 95, 224]) && near([250, 210, 30]) && near([10, 10, 10]));
  assert.ok(cs.every((c) => /^#[0-9a-f]{6}$/.test(c.hex)));
});

test('color me: the box of crayons -- the picture\'s own colours first, in rainbow order, then a few others', () => {
  const cs = palette(picture());
  const box = crayons(cs);
  const own = box.filter((c) => c.own);
  const more = box.filter((c) => !c.own);
  assert.equal(own.length, cs.length);
  assert.deepEqual(box.slice(0, own.length), own, 'its own first');
  for (const c of cs) assert.ok(own.some((q) => q.hex === c.hex), c.hex);
  assert.ok(more.length >= 1 && more.length <= EXTRA, `${more.length}`);
  // No two alike.
  for (let a = 0; a < box.length; a++) for (let b = a + 1; b < box.length; b++) assert.ok(distance(box[a].rgb, box[b].rgb) > SAME, `${box[a].hex} ${box[b].hex}`);
  // Red first (then round the rainbow), black last.
  assert.ok(distance(own[0].rgb, [220, 30, 40]) < SAME);
  assert.ok(distance(own.at(-1).rgb, [10, 10, 10]) < SAME);
});

test('color me: the page -- parts to colour (specks joined to the next part), dark bits printed in ink, lines round them', () => {
  const n = 120;
  const P = page(picture(n), n);
  const at = (x, y) => P.part[y * n + x];
  assert.equal(at(0, 0), -1, 'see-through');
  const disc = at(60, 70);
  const square = at(20, 60);
  const dot = at(60, 54);
  const eye = at(12, 60);
  assert.equal(new Set([disc, square, dot, eye]).size, 4);
  assert.equal(at(60, 8), square, 'the speck joins the blue');
  assert.equal(at(20, 100), square, 'the blue\'s shading: one part');
  // (The smooth edge, joined to one side or the other.)
  for (let x = 0; x < n; x++) assert.ok([disc, square, -1].includes(at(x, 60)) || Math.abs(x - 13) < 7, `x ${x}`);
  assert.equal(P.parts.length, 4);
  assert.ok(P.parts[eye].ink && !P.parts[disc].ink && !P.parts[square].ink && !P.parts[dot].ink);
  assert.equal(P.left, 3, 'three parts to colour');
  assert.equal(partAt(P, 12, 60), -1, 'not the ink');
  assert.equal(partAt(P, 60, 70), disc);
  // Lines: round the disc, and round the outside; not in the middle of
  // anything.
  const row = [...Array(n).keys()].filter((x) => P.line[60 * n + x]);
  assert.ok(row.some((x) => Math.abs(x - 60 + n * 0.3) < 3) && row.some((x) => Math.abs(x - 60 - n * 0.3) < 3), JSON.stringify(row));
  assert.ok(P.line[60 * n] && P.line[60 * n + n - 1], 'round the outside');
  assert.ok(!P.line[70 * n + 60] && !P.line[100 * n + 20]);
});

test('color me: scribbling stays inside the lines; mostly coloured, a part fills in -- with the colour there\'s most of', () => {
  const n = 120;
  const P = page(picture(n), n);
  const disc = P.part[70 * n + 60];
  const square = P.part[60 * n + 20];
  const r = BRUSH * n;
  // On the disc's edge: just the disc.
  const box = scribble(P, disc, 3, 60, 60 + n * 0.3, r);
  assert.ok(box);
  for (let i = 0; i < n * n; i++) if (P.paint[i] >= 0) assert.equal(P.part[i], disc);
  assert.deepEqual(finish(P, disc), { filled: false, emptied: false, done: false }, 'not enough yet');
  // Half of it: still not.
  for (let y = 30; y <= 95; y += r) for (let x = 30; x <= 60; x += r) scribble(P, disc, 3, x, y, r);
  assert.equal(finish(P, disc).filled, false, 'half is not enough');
  // Nearly all of it, crayon 3, a bit of crayon 5: the gaps fill with 3,
  // the 5 left as it is.
  for (let y = 30; y <= 95; y += r) for (let x = 30; x <= 95; x += r) if (Math.hypot(x - 80, y - 70) > 2 * r) scribble(P, disc, 3, x, y, r);
  scribble(P, disc, 5, 80, 70, r);
  assert.equal(finish(P, disc).filled, true);
  const A = P.parts[disc];
  assert.ok(A.filled && A.with === 3);
  for (let i = 0; i < n * n; i++) if (P.part[i] === disc) assert.ok(P.paint[i] === 3 || P.paint[i] === 5);
  assert.equal(P.paint[70 * n + 80], 5);
  assert.equal(P.left, 2);
  assert.ok(Math.abs(progress(P) - 1 / 3) < 1e-9);
  // Coloured over again: it changes (filled stays filled).
  scribble(P, disc, 7, 45, 60, r);
  assert.equal(P.paint[60 * n + 45], 7);
  assert.deepEqual(finish(P, disc), { filled: false, emptied: false, done: false });
  // The ink can't be coloured; nothing outside the picture.
  assert.equal(scribble(P, P.part[60 * n + 12], 2, 12, 60, r), null);
  // The rest: done.
  for (let y = 0; y < n; y += r) for (let x = 0; x < n; x += r) scribble(P, square, 1, x, y, r);
  assert.deepEqual(finish(P, square), { filled: true, emptied: false, done: false });
  const dot = P.part[54 * n + 60];
  scribble(P, dot, 0, 60, 54, r);
  assert.deepEqual(finish(P, dot), { filled: true, emptied: false, done: true });
  assert.ok(P.done);
  assert.equal(progress(P), 1);
  for (let i = 0; i < n * n; i++) if (P.part[i] >= 0 && !P.parts[P.part[i]].ink) assert.ok(P.paint[i] >= 0);
  assert.ok(FILL >= 0.85 && EMPTY < FILL, 'only the last little bits fill in by themselves');
  // The magic crayon: each part's own colour.
  const Q = page(picture(n), n);
  const red = own(Q, Q.part[70 * n + 60]);
  assert.ok(Q.crayons[red].own && distance(Q.crayons[red].rgb, [220, 30, 30]) < SAME, Q.crayons[red].hex);
  assert.ok(distance(Q.crayons[own(Q, Q.part[60 * n + 20])].rgb, [46, 95, 224]) < SAME);
  assert.equal(own(Q, Q.part[60 * n + 12]), -1, 'not the ink');
});

test('color me: the page drawn -- white paper, black lines, crayon (a little grainy), see-through round it', () => {
  const n = 120;
  const P = page(picture(n), n);
  const out = new Uint8ClampedArray(n * n * 4);
  render(P, out);
  const px = (x, y) => [...out.slice((y * n + x) * 4, (y * n + x) * 4 + 4)];
  assert.deepEqual(px(60, 70), [255, 255, 255, 255], 'white');
  assert.equal(px(0, 0)[3], 0, 'see-through');
  assert.ok(px(12, 60)[0] < 60, 'ink');
  const edge = [...Array(n).keys()].find((x) => P.line[60 * n + x] && x > 20);
  assert.ok(px(edge, 60)[0] < 60, 'a line');
  scribble(P, P.part[70 * n + 60], 4, 60, 70, 6);
  render(P, out, [50, 60, 70, 80]);
  const c = P.crayons[4].rgb;
  const got = px(60, 70);
  assert.ok(Math.abs(got[0] - c[0]) <= 10 && Math.abs(got[1] - c[1]) <= 10 && Math.abs(got[2] - c[2]) <= 10, `${got} ~ ${c}`);
});

test('color me: the eraser rubs colour out (a part rubbed mostly out isn\'t coloured in any more); every scribble can be undone', () => {
  const n = 120;
  const P = page(picture(n), n);
  const disc = P.part[70 * n + 60];
  const r = BRUSH * n;
  const before = P.paint.slice();
  const s1 = snapshot(P, disc);
  for (let y = 30; y <= 95; y += r) for (let x = 30; x <= 95; x += r) scribble(P, disc, 2, x, y, r);
  assert.equal(finish(P, disc).filled, true);
  const after = P.paint.slice();
  const left = P.left;
  // Rubbed out, a bit: still coloured in.
  const s2 = snapshot(P, disc);
  scribble(P, disc, ERASER, 60, 70, r);
  assert.equal(P.paint[70 * n + 60], -1);
  assert.deepEqual(finish(P, disc, false), { filled: false, emptied: false, done: false });
  // Mostly: not, and the eraser doesn't fill it in again.
  const s3 = snapshot(P, disc);
  for (let y = 30; y <= 95; y += r) for (let x = 30; x <= 80; x += r) scribble(P, disc, ERASER, x, y, r);
  assert.equal(finish(P, disc, false).emptied, true);
  assert.equal(P.left, left + 1);
  assert.equal(finish(P, disc, false).filled, false);
  // Undo, undo, undo: back as it was.
  restore(P, s3);
  assert.equal(P.left, left);
  assert.ok(P.parts[disc].filled);
  restore(P, s2);
  assert.deepEqual(P.paint, after);
  restore(P, s1);
  assert.deepEqual(P.paint, before);
  assert.ok(!P.parts[disc].filled);
});

test('color me: the sample -- every part in its own colour, the page left as it is', () => {
  const n = 120;
  const P = page(picture(n), n);
  const paint = P.paint.slice();
  const out = sample(P, new Uint8ClampedArray(n * n * 4));
  const px = (x, y) => [...out.slice((y * n + x) * 4, (y * n + x) * 4 + 3)];
  const near = (a, b) => a.every((v, k) => Math.abs(v - b[k]) <= 10);
  assert.ok(near(px(60, 70), P.crayons[own(P, P.part[70 * n + 60])].rgb), 'the disc, its red');
  assert.ok(near(px(20, 60), P.crayons[own(P, P.part[60 * n + 20])].rgb), 'round it, its blue');
  assert.ok(px(12, 60)[0] < 60, 'the ink, black');
  assert.deepEqual(P.paint, paint, 'your colouring untouched');
});

test('color me: what counts is the colour you can see -- a little part coloured all but under its line is coloured in', () => {
  const n = 120;
  const P = page(picture(n), n);
  const dot = P.part[54 * n + 60];
  let lined = 0;
  for (let i = 0; i < n * n; i++) {
    if (P.part[i] !== dot) continue;
    if (P.line[i]) lined++;
    else P.paint[i] = 0;
  }
  assert.ok(lined > 0);
  assert.equal(finish(P, dot).filled, true);
  for (let i = 0; i < n * n; i++) if (P.part[i] === dot) assert.equal(P.paint[i], 0, 'under the line too');
});

test('color me: a white part is the paper -- nothing to colour', () => {
  const n = 120;
  const px = new Uint8ClampedArray(n * n * 4);
  for (let i = 0; i < n * n; i++) {
    const x = i % n;
    const y = Math.floor(i / n);
    const c = Math.hypot(x - 60, y - 60) < 25 ? [250, 250, 248] : [40, 90, 220];
    px.set([...c, 255], i * 4);
  }
  const P = page(px, n);
  const white = P.parts[P.part[60 * n + 60]];
  assert.ok(white.paper && !P.parts[P.part[5 * n + 5]].paper);
  assert.equal(P.left, 1);
  const blue = P.part[5 * n + 5];
  for (let i = 0; i < n * n; i++) if (P.part[i] === blue) P.paint[i] = own(P, blue);
  assert.deepEqual(finish(P, blue), { filled: true, emptied: false, done: true });
  assert.equal(progress(P), 1);
});

test('color me: start again -- a clean page, and undo brings it all back', () => {
  const n = 120;
  const P = page(picture(n), n);
  const disc = P.part[70 * n + 60];
  for (let i = 0; i < n * n; i++) if (P.part[i] === disc) P.paint[i] = 2;
  finish(P, disc);
  const was = P.paint.slice();
  const snap = snapshot(P);
  clear(P);
  assert.ok(P.paint.every((k) => k === -1));
  assert.equal(P.left, 3);
  assert.equal(P.parts[disc].filled, false);
  assert.deepEqual(restore(P, snap), [0, 0, n - 1, n - 1]);
  assert.deepEqual(P.paint, was);
  assert.equal(P.left, 2);
  assert.ok(P.parts[disc].filled);
});

test('color me: a colouring kept and brought back, just as it was -- on the same page only', () => {
  const n = 120;
  const P = page(picture(n), n);
  const disc = P.part[70 * n + 60];
  for (let i = 0; i < n * n; i++) if (P.part[i] === disc) P.paint[i] = 2;
  scribble(P, P.part[60 * n + 20], 5, 20, 60, 6);
  finish(P, disc);
  const s = pack(P);
  assert.ok(s.vals.length < 2000, `${s.vals.length} runs`);
  const Q = page(picture(n), n);
  assert.equal(unpack(Q, structuredClone(s)), true);
  assert.deepEqual(Q.paint, P.paint);
  assert.equal(Q.left, P.left);
  assert.ok(Q.parts[disc].filled && Q.parts[disc].with === 2);
  // Worked out another size: not.
  assert.equal(unpack(page(picture(100), 100), s), false);
  assert.equal(unpack(Q, null), false);
});

test('color me: printing -- eight to a sheet at most, laid out by how many', () => {
  const shape = (c) => sheets(c).map((s) => [s.count, s.cols, s.rows]);
  assert.equal(PER_SHEET, 8);
  assert.deepEqual(shape(1), [[1, 1, 1]]);
  assert.deepEqual(shape(2), [[2, 1, 2]]);
  assert.deepEqual(shape(3), [[3, 2, 2]]);
  assert.deepEqual(shape(6), [[6, 2, 3]]);
  assert.deepEqual(shape(8), [[8, 2, 4]]);
  assert.deepEqual(shape(11), [[8, 2, 4], [3, 2, 2]]);
  assert.deepEqual(sheets(0), []);
});

test('color me: baby mode -- a tap in a part still to colour fills it; anywhere near one, the nearest; and always something', () => {
  const n = 120;
  const P = page(picture(n), n);
  const disc = P.part[70 * n + 60];
  const blue = P.part[60 * n + 20];
  const dot = P.part[54 * n + 60];
  // Right in it: that one (even the little dot, inside the disc's middle).
  assert.equal(babyPart(P, 60, 54, 20), dot);
  assert.equal(babyPart(P, 60, 80, 20), disc);
  // On the disc's edge, the disc done: the blue next to it.
  P.parts[disc].filled = true;
  assert.equal(babyPart(P, 60, 102, 30), blue);
  assert.equal(babyPart(P, 60, 66, 30), dot, "the nearest: the dot");
  // Off the picture altogether (a corner), near the blue: the blue.
  assert.equal(babyPart(P, 1, 1, 20), blue);
  // On the ink (the eye): the nearest still to colour.
  assert.equal(babyPart(P, 13, 60, 20), blue);
  // Everything near done: what's under the finger, all the same.
  P.parts[blue].filled = true;
  P.parts[dot].filled = true;
  assert.equal(babyPart(P, 60, 80, 20), disc);
  // Nothing near at all: nothing.
  const Q = page(picture(n), n);
  assert.equal(babyPart(Q, -500, -500, 10), -1);
});

// Two blue halves, either side of a black line, a yellow dot in the left
// one, and white paper round the edge.
function halves(n = 100) {
  const px = new Uint8ClampedArray(n * n * 4);
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      const c = x < 10 || x >= n - 10 || y < 10 || y >= n - 10 ? [255, 255, 255]
        : Math.abs(x - n / 2) < 3 ? [10, 10, 10]
          : Math.hypot(x - 28, y - 50) < 7 ? [250, 210, 30] : [40, 90, 220];
      px.set([...c, 255], i);
    }
  }
  return px;
}

test('color me: the magic crayon -- a finger down near a part still to colour picks it; a stroke carries on into parts the same colour', () => {
  const n = 100;
  const P = page(halves(n), n);
  const left = P.part[30 * n + 20];
  const right = P.part[30 * n + 80];
  const dot = P.part[50 * n + 28];
  const paper = P.part[3 * n + 3];
  assert.ok(left >= 0 && right >= 0 && left !== right, 'two halves');
  assert.equal(P.parts[left].color, P.parts[right].color, 'the same blue');
  assert.ok(P.parts[paper].paper);
  // In a part: that one, done or not.
  assert.equal(magicPart(P, 28, 50, 8), dot);
  P.parts[dot].filled = true;
  assert.equal(magicPart(P, 28, 50, 8), dot);
  // On the paper near the picture: the nearest still to colour.
  assert.equal(magicPart(P, 20, 6, 8), left);
  // Nothing near: nothing (yet).
  assert.equal(magicPart(P, 2, 2, 4), -1);
  // Across the line, from the left half: the right half's the same blue;
  // the yellow dot isn't, nor the paper.
  assert.deepEqual([...alike(P, left, 50, 30, 6)], [right]);
  assert.deepEqual([...alike(P, left, 28, 50, 9)], []);
  assert.deepEqual([...alike(P, left, 12, 12, 6)], []);
  assert.deepEqual([...alike(P, paper, 50, 30, 6)], [], 'the paper carries on into nothing');
});
