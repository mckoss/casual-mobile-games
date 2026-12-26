import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measure } from '../tools/size-history.mjs';
import { HISTORY } from '../js/history.js';
import { GAMES } from '../js/games.js';
import { everyDay, layers, size } from '../js/history-chart.js';

test('sizes: what games share is shared out among those that use it, and it all adds up', () => {
  const texts = {
    'js/app.js': "import './lib/audio.js'; import('./games.js')",
    'js/games.js': "'../games/a/index.js' '../games/b/index.js'",
    'js/lib/audio.js': '',
    'js/lib/extra.js': '',
    'games/a/index.js': "import '../../js/lib/audio.js'; import '../../js/lib/extra.js'; new URL(`./voice/${x}.mp3`)",
    'games/a/voice/one.mp3': '',
    'games/a/pic.svg': '',
    'games/b/index.js': "import '../a/emoji.js'",
    'games/a/emoji.js': 'new URL(`./emoji/${[...ch].join(`-`)}.svg`)',
    'games/a/emoji/1f600.svg': '',
    'games/c/index.js': '',
    'test/x.test.mjs': '',
  };
  const files = new Map(Object.keys(texts).map((p) => [p, 600]));
  const s = measure(files, (p) => texts[p]);
  // For all three: app.js, games.js and audio.js, 200 each. a and b: emoji.js and its picture.
  assert.deepEqual(s, { a: [1200, 900, 900, 600], b: [600, 900, 300, 0], c: [600, 600, 0, 0] });
  assert.equal(Object.values(s).flat().reduce((x, y) => x + y), 600 * 11);
});

test('the history: every game there is, days in order, and the stack adds up to the whole', () => {
  const last = HISTORY.at(-1)[1];
  assert.deepEqual(Object.keys(last).sort(), GAMES.map((g) => g.id).sort());
  HISTORY.forEach(([d], i) => assert.ok(!i || d > HISTORY[i - 1][0], d));
  const days = everyDay(HISTORY);
  assert.equal(days.length, (Date.parse(HISTORY.at(-1)[0]) - Date.parse(HISTORY[0][0])) / 86400000 + 1);
  for (const d of days) {
    const all = Object.values(d.games).flat().reduce((x, y) => x + y, 0);
    assert.equal(layers(days).reduce((x, l) => x + l.at(d), 0), all);
  }
  assert.equal(layers(days, 'benji').reduce((x, l) => x + l.at(days.at(-1)), 0), last.benji.reduce((x, y) => x + y));
});

test('sizes in words', () => {
  assert.deepEqual([0, 640, 1234, 1560000, 12e6].map(size), ['0 KB', '640 bytes', '1 KB', '1.6 MB', '12 MB']);
});
