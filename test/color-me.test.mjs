import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PICTURES, palette, page, grey, paint, progress, distance, SAME, FILL, BRUSH } from '../games/color-me/model.js';
import { SURPRISES } from '../games/chop/model.js';

// A test picture, n x n: a red disc on a blue square, a yellow dot in the
// disc, a soft (blended) edge round the disc, two shades of the blue (its
// shading), a speck of the yellow, and see-through corners.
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
      else if (d < n * 0.3) set(i, [220, 30, 40]);
      else if (d < n * 0.3 + 1.5) {
        // (Blended, as an edge is drawn smooth.)
        const t = (d - n * 0.3) / 1.5;
        set(i, [220 + (blue[0] - 220) * t, 30 + (blue[1] - 30) * t, 40 + (blue[2] - 40) * t].map(Math.round));
      }
      else set(i, blue);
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
  assert.equal(cs.length, 3, JSON.stringify(cs));
  const near = (c) => cs.some((q) => distance(q.rgb, c) < SAME);
  assert.ok(near([220, 30, 40]) && near([46, 95, 224]) && near([250, 210, 30]));
  assert.ok(cs.every((c) => /^#[0-9a-f]{6}$/.test(c.hex)));
  // (Darkest first.)
  const lum = (c) => 0.299 * c.rgb[0] + 0.587 * c.rgb[1] + 0.114 * c.rgb[2];
  for (let k = 1; k < cs.length; k++) assert.ok(lum(cs[k]) >= lum(cs[k - 1]));
});

test('color me: a page -- every pixel a colour (or none, see-through), areas of touching pixels, specks marked', () => {
  const n = 120;
  const rgba = picture(n);
  const P = page(rgba, n);
  assert.equal(P.label[0], -1, 'see-through');
  const at = (x, y) => P.areas[P.area[y * n + x]];
  const disc = at(60, 70);
  const square = at(5, 60);
  const dot = at(60, 54);
  assert.ok(disc !== square && disc !== dot && square !== dot);
  assert.ok(!disc.speck && !square.speck && !dot.speck);
  assert.equal(at(60, 8).speck, true, 'the yellow speck');
  assert.equal(P.colors[square.color].rgb.join(), P.colors[at(5, 100).color].rgb.join(), 'the blue\'s shading: one colour');
  assert.ok(square === at(5, 100), 'one area, top and bottom');
  // Something to do of each colour.
  assert.deepEqual(P.left.map((m) => m > 0), [true, true, true]);
  // The coloring-book page: greys, and dark lines between the areas.
  const g = grey(P, rgba);
  for (let i = 0; i < n * n; i++) assert.ok(g[i * 4] === g[i * 4 + 1] && g[i * 4 + 1] === g[i * 4 + 2]);
  assert.equal(g[3], 0, 'see-through stays so');
  const line = [...Array(n).keys()].filter((x) => g[(60 * n + x) * 4] === 70);
  assert.ok(line.length >= 2, 'the disc\'s edge drawn');
  assert.ok(g[(70 * n + 60) * 4] > 150, 'inside light');
});

test('color me: swipe a colour -- only its own parts colour in; most of an area and the rest fills; all done, done', () => {
  const n = 120;
  const P = page(picture(n), n);
  const at = (x, y) => P.areas[P.area[y * n + x]];
  const red = at(60, 70).color;
  const blue = at(5, 60).color;
  const yellow = at(60, 54).color;
  const r = BRUSH * n;
  // Blue over the disc: nothing -- and the disc's colour's the one wanted.
  let res = paint(P, blue, 60, 80, r);
  assert.equal(res.box, null);
  assert.equal(res.wrong, red);
  assert.equal(progress(P), 0);
  // Red over it: colours in, just the red.
  res = paint(P, red, 60, 80, r);
  assert.ok(res.box);
  assert.equal(res.wrong, null);
  assert.ok(P.shown[80 * n + 60] && !P.shown[54 * n + 60]);
  assert.ok(progress(P) > 0 && progress(P) < 0.2);
  assert.ok(!at(60, 80).filled);
  // Over the edge of it, red: the blue beyond stays grey.
  paint(P, red, 60, 60 + n * 0.3, r);
  assert.ok(!P.shown[(60 + Math.round(n * 0.3) + 3) * n + 60]);
  // Most of the disc, and the rest of it fills in.
  const disc = at(60, 80);
  for (let y = 30; y <= 90 && !disc.filled; y += r) for (let x = 30; x <= 90 && !disc.filled; x += r) res = paint(P, red, x, y, r);
  assert.ok(disc.filled && disc.done === disc.size);
  assert.ok(disc.done >= disc.size * FILL);
  assert.deepEqual(res.finished, [red], 'red done');
  assert.equal(P.left[red], 0);
  // The yellow dot.
  res = paint(P, yellow, 60, 54, r);
  assert.deepEqual(res.finished, [yellow]);
  assert.equal(P.done, false);
  // And the blue, all round: done -- the speck and the soft edge too.
  for (let y = 0; y < n && !P.done; y += r) for (let x = 0; x < n && !P.done; x += r) res = paint(P, blue, x, y, r);
  assert.ok(P.done && res.done);
  assert.equal(progress(P), 1);
  for (let i = 0; i < n * n; i++) if (P.label[i] >= 0) assert.equal(P.shown[i], 1);
  // (And nothing more to do.)
  assert.equal(paint(P, red, 60, 60, r).box, null);
});

test('color me: specks colour in under any colour', () => {
  const n = 120;
  const P = page(picture(n), n);
  const speck = P.areas[P.area[8 * n + 60]];
  assert.ok(speck.speck);
  const red = P.areas[P.area[70 * n + 60]].color;
  paint(P, red, 60, 8, 2);
  assert.ok(P.shown[8 * n + 60]);
});
