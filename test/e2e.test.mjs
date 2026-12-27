// Browser smoke test: serves the app, plays real levels with swipe gestures
// in headless Chromium (phone viewport), and checks for runtime errors.
// Skips itself when Playwright isn't installed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  chromium = null;
}

const root = new URL('..', import.meta.url).pathname;
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json',
};

// overrides: path -> body served instead of the file (to fake a new deploy).
// delays: path -> milliseconds to hold the response (to watch progress).
function serve(overrides = new Map(), delays = new Map()) {
  const server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (delays.has(path)) await new Promise((r) => setTimeout(r, delays.get(path)));
    if (overrides.has(path)) {
      res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' });
      const body = overrides.get(path);
      return res.end(typeof body === 'function' ? body(new URL(req.url, 'http://x')) : body);
    }
    if (path.endsWith('/')) path += 'index.html';
    const file = normalize(join(root, path));
    if (!file.startsWith(root)) return res.writeHead(403).end();
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((resolve) => server.listen(0, () => resolve(server)));
}

// Waits until an async check in the page comes out true. (Not
// page.waitForFunction: it doesn't wait for a promise -- one counts as
// true straight away.)
async function waitUntil(page, check, arg, timeout = 30000) {
  const end = Date.now() + timeout;
  while (!(await page.evaluate(check, arg))) {
    if (Date.now() > end) throw new Error(`timed out waiting for ${check}`);
    await page.waitForTimeout(200);
  }
}

// Swipe a car with the mouse (pointer events) in the given direction.
async function swipe(page, car, sign) {
  const pt = await page.evaluate(([i, s]) => {
    const p = window.__carJamPlay;
    const c = p.cars[i];
    const [x, y] = p.carCenter(c);
    const r = p.canvas.getBoundingClientRect();
    const sx = r.left + p.ox + x * p.T;
    const sy = r.top + p.oy + y * p.T;
    const d = p.T * 0.9 * s;
    return { sx, sy, ex: c.horiz ? sx + d : sx, ey: c.horiz ? sy : sy + d };
  }, [car, sign]);
  await page.mouse.move(pt.sx, pt.sy);
  await page.mouse.down();
  await page.mouse.move((pt.sx + pt.ex) / 2, (pt.sy + pt.ey) / 2, { steps: 2 });
  await page.mouse.move(pt.ex, pt.ey, { steps: 2 });
  await page.mouse.up();
}

// Play the current level by following the built-in hints.
async function solveWithHints(page) {
  for (let guard = 0; guard < 200; guard++) {
    if (await page.locator('.dialog:not([hidden])').count()) return true;
    const hint = await page.evaluate(() => {
      const p = window.__carJamPlay;
      if (p.pos.every((v) => v < 0)) return 'wait';
      p.showHint();
      const h = p.hint;
      if (!h) return null;
      // Wait for the car to come to rest before swiping it.
      return p.cars[h.car].mode === 'lot' ? { car: h.car, sign: h.sign } : 'wait';
    });
    assert.ok(hint, 'hint available');
    if (hint !== 'wait') {
      const before = await page.evaluate(() => window.__carJamPlay.moves);
      await swipe(page, hint.car, hint.sign);
      const after = await page.evaluate(() => window.__carJamPlay.moves);
      if (process.env.E2E_DEBUG) console.log(JSON.stringify(hint), before, after);
    }
    await page.waitForTimeout(hint === 'wait' ? 250 : 120);
  }
  return false;
}

test('hub loads, a level can be played to the win screen', { skip: !chromium, timeout: 120000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=car-jam]').click();
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__carJamPlay);

    assert.ok(await solveWithHints(page), 'level 1 solved');
    assert.match(await page.locator('.dialog h3').textContent(), /!/);
    const moves = Number(await page.locator('[data-moves]').textContent());
    const par = await page.evaluate(() => window.__carJamPlay.level.par);
    assert.equal(moves, par, 'hints give a par solution');

    // On to level 2 via the dialog; progress is saved.
    await page.locator('[data-act=next]').click();
    await page.waitForFunction(() => location.hash === '#/car-jam/2');
    assert.ok(await solveWithHints(page), 'level 2 solved');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:car-jam:progress')));
    assert.equal(saved.unlocked, 3);
    assert.equal(saved.stars['1'], 3);

    // A bigger level with grannies, hedges and trucks runs cleanly too.
    await page.evaluate(() => localStorage.setItem('pocket-arcade:car-jam:progress', JSON.stringify({ unlocked: 25, stars: {} })));
    await page.goto(`http://localhost:${server.address().port}/#/car-jam/22`);
    await page.reload();
    await page.waitForFunction(() => window.__carJamPlay && location.hash === '#/car-jam/22');
    assert.ok(await solveWithHints(page), 'level 22 solved');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('iPhone audio: a tap plays the sound as media (not muted by the silent switch) and wakes it from "interrupted"', { skip: !chromium, timeout: 30000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    // (An iPhone's audio session, and a context the phone has interrupted.)
    await page.addInitScript(() => {
      navigator.audioSession = { type: 'auto' };
      window.__resumed = 0;
      class Fake {
        constructor() {
          this.state = 'interrupted';
          this.sampleRate = 44100;
          this.currentTime = 0;
          this.destination = {};
          window.__ctx = this;
        }
        resume() {
          window.__resumed++;
          this.state = 'running';
          return Promise.resolve();
        }
        createGain() {
          return { gain: { value: 1 }, connect() {} };
        }
        createBuffer(ch, n) {
          const d = new Float32Array(n);
          return { getChannelData: () => d };
        }
        createBufferSource() {
          return { connect() {}, start() { window.__silence = true; } };
        }
      }
      window.AudioContext = Fake;
    });
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('body').click({ position: { x: 5, y: 5 } });
    const r = await page.evaluate(() => ({ session: navigator.audioSession.type, state: window.__ctx?.state, resumed: window.__resumed > 0, silence: !!window.__silence }));
    assert.deepEqual(r, { session: 'playback', state: 'running', resumed: true, silence: true });
    // (Put away, interrupted again, and back: on again.)
    await page.evaluate(() => {
      window.__ctx.state = 'interrupted';
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.equal(await page.evaluate(() => window.__ctx.state), 'running');
  } finally {
    await browser.close();
    server.close();
  }
});

test('after the first visit the app works fully offline', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const url = `http://localhost:${server.address().port}/`;
    await page.goto(url);
    // Wait for the service worker to finish precaching and take control --
    // and, the arcade being browsed, to keep every game.
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
      }
    });
    // (Every file the app has.)
    const { files } = new Function('self', `${await readFile(new URL('../sw-manifest.js', import.meta.url), 'utf8')}; return self.PRECACHE;`)({});
    await waitUntil(page, async (list) => {
      for (const f of list) if (!(await caches.match(f))) return false;
      return true;
    }, files);
    await context.setOffline(true);
    server.close();
    await page.reload();
    await page.locator('[data-game=car-jam]').click();
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__carJamPlay && window.__carJamPlay.cars.length > 0);
    assert.equal(await page.locator('canvas.board').count(), 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('a link to one game: it plays, downloads just that game (offline too), and points to the arcade', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const url = `http://localhost:${server.address().port}/#/water`;
    await page.goto(url);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
      }
    });
    await waitUntil(page, async () => !!(await caches.match('games/water/model.js')));
    await page.waitForTimeout(500);
    const cached = await page.evaluate(async () => ({
      lander: !!(await caches.match('games/lander/audio/eagle-has-landed.mp3')),
      carJam: !!(await caches.match('games/car-jam/play.js')),
      art: !!(await caches.match('games/car-jam/art.js')),
    }));
    assert.deepEqual(cached, { lander: false, carJam: false, art: true }, 'just this game (and the home screen pictures)');
    // Offline, it still plays.
    await context.setOffline(true);
    server.close();
    await page.reload();
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__water);
    // And the arcade's there to find.
    await page.locator('[data-act=levels]').click();
    assert.match(await page.locator('.arcade-link').textContent(), /Pocket Arcade/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

// Tap the middle of an arrow's tail cell in Tap Maze.
async function tapArrow(page, i) {
  const pt = await page.evaluate((i) => {
    const p = window.__tapMazePlay;
    const [x, y] = p.board.arrows[i].cells[0];
    const r = p.canvas.getBoundingClientRect();
    return { x: r.left + p.ox + (x + 0.5) * p.T, y: r.top + p.oy + (y + 0.5) * p.T };
  }, i);
  await page.mouse.click(pt.x, pt.y);
}

test('tap maze: blocked arrows cost a heart, clearing the board wins', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=tap-maze]').click();
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__tapMazePlay);

    // Find an arrow that is blocked right now and tap it.
    const blocked = await page.evaluate(() => {
      const p = window.__tapMazePlay;
      for (let i = 0; i < p.alive.length; i++) {
        const ray = [];
        const { cells, dir } = p.board.arrows[i];
        let [x, y] = cells[cells.length - 1];
        for (x += dir[0], y += dir[1]; x >= 0 && y >= 0 && x < p.board.w && y < p.board.h; x += dir[0], y += dir[1]) ray.push(p.board.occ[y * p.board.w + x]);
        if (ray.some((j) => j >= 0 && j !== i)) return i;
      }
      return -1;
    });
    assert.ok(blocked >= 0, 'level 1 starts with a blocked arrow');
    await tapArrow(page, blocked);
    await page.waitForFunction(() => window.__tapMazePlay.hearts === 2 && window.__tapMazePlay.anims.size === 0);
    assert.equal(await page.locator('.hearts svg.lost').count(), 1, 'a bump costs a heart');
    assert.equal(await page.evaluate(() => window.__tapMazePlay.alive.filter(Boolean).length),
      await page.evaluate(() => window.__tapMazePlay.alive.length), 'blocked arrow stays');

    // Now clear the board using the hint each time.
    for (let guard = 0; guard < 200; guard++) {
      if (await page.locator('.dialog:not([hidden])').count()) break;
      const next = await page.evaluate(() => {
        const p = window.__tapMazePlay;
        if (p.anims.size || p.alive.every((a) => !a)) return -1;
        p.showHint();
        return p.hint ? p.hint.i : -1;
      });
      if (next >= 0) await tapArrow(page, next);
      await page.waitForTimeout(150);
    }
    await page.locator('.dialog:not([hidden])').waitFor();
    assert.equal(await page.locator('.dialog .stars i.on').count(), 2, 'stars = hearts left');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:tap-maze:progress')));
    assert.equal(saved.unlocked, 2);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('huff & puff: a square folds, a brace holds it, the next level opens; the tools fit the screen, upright and sideways; a bridge carries the cart', { skip: !chromium, timeout: 150000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const at = (p) => page.evaluate(([x, y]) => {
      const P = window.__huffPuff;
      const r = P.canvas.getBoundingClientRect();
      return [r.left + P.v.sx(x), r.top + P.v.sy(y)];
    }, p);
    const drag = async (a, b) => {
      const [x0, y0] = await at(a);
      const [x1, y1] = await at(b);
      await page.mouse.move(x0, y0);
      await page.mouse.down();
      await page.mouse.move((x0 + x1) / 2, (y0 + y1) / 2, { steps: 4 });
      await page.mouse.move(x1, y1, { steps: 4 });
      await page.mouse.up();
    };
    // Everything to press is on the screen, big enough for a finger, clear of
    // the picture and of each other, with its words inside it.
    const fits = async (what) => {
      const bad = await page.evaluate(() => {
        const out = [];
        const box = (el) => el.getBoundingClientRect();
        const stage = box(document.querySelector('.hp-screen .stage'));
        const all = [...document.querySelectorAll('.hp-screen .bar button, .hp-build button')];
        if (stage.width < 250 || stage.height < 200) out.push(`stage ${stage.width}x${stage.height}`);
        if (document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight) out.push('the page scrolls');
        for (const el of all) {
          const r = box(el);
          const name = el.textContent.trim() || el.dataset.act;
          if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(`${name} off the screen`);
          if (r.width < 40 || r.height < 40) out.push(`${name} ${r.width}x${r.height}`);
          for (const t of el.querySelectorAll('b, small, canvas')) {
            const q = box(t);
            if (q.left < r.left - 1 || q.right > r.right + 1 || q.top < r.top - 1 || q.bottom > r.bottom + 1) out.push(`${name}: ${t.tagName} sticks out`);
          }
          const over = (q) => Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1;
          if (over(stage)) out.push(`${name} over the picture`);
          for (const other of all) if (other !== el && over(box(other))) out.push(`${name} over ${other.textContent.trim()}`);
        }
        return out;
      });
      assert.deepEqual(bad, [], what);
    };
    const done = () => page.locator('.dialog:not([hidden])').waitFor({ timeout: 40000 });

    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=huff-puff]').click();
    await page.locator('.lvl[data-n="1"]').waitFor();
    assert.equal(await page.locator('.lvl:not(.locked)').count(), 1, 'only the first level is open');
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__huffPuff);
    await page.waitForTimeout(400);
    await fits('upright');

    // As it stands, it folds.
    await page.locator('[data-act=go]').click();
    await done();
    assert.match(await page.locator('.dialog').textContent(), /folded/);
    await page.locator('.dialog [data-act=fix]').click();
    await page.waitForTimeout(700); // (the camera comes back)
    await drag([3, 0], [5, 2]);
    assert.equal(await page.evaluate(() => window.__huffPuff.pieces.length), 1);
    await page.locator('[data-act=go]').click();
    await done();
    assert.equal(await page.locator('.dialog .stars i.on').count(), 3);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:huff-puff:progress')).unlocked), 2);
    await page.locator('.dialog [data-act=next]').click();
    await page.waitForFunction(() => window.__huffPuff.L.n === 2);

    // A bridge, sideways: built piece by piece, and the cart gets over. Then
    // the level with the most to press.
    await page.evaluate(() => localStorage.setItem('pocket-arcade:huff-puff:progress', JSON.stringify({ unlocked: 24, stars: {} })));
    await page.setViewportSize({ width: 844, height: 390 });
    await page.goto(`http://localhost:${server.address().port}/#/huff-puff/11`);
    await page.reload();
    await page.waitForFunction(() => window.__huffPuff?.L.n === 11);
    await page.waitForTimeout(400);
    await fits('sideways');
    await page.locator('[data-mat=stick]').click();
    for (const p of await page.evaluate(() => window.__huffPuff.L.plan)) await drag(p.a, p.b);
    assert.equal(await page.evaluate(() => window.__huffPuff.pieces.length), 7);
    await page.locator('[data-act=go]').click();
    await done();
    assert.equal(await page.locator('.dialog .stars i.on').count(), 3);
    for (const [width, height] of [[360, 640], [412, 780], [844, 390], [820, 1180]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`http://localhost:${server.address().port}/#/huff-puff/22`);
      await page.reload();
      await page.waitForFunction(() => window.__huffPuff?.L.n === 22);
      await page.waitForTimeout(300);
      await fits(`${width}x${height}`);
    }
    // Back to the list: all there, a picture on each.
    await page.locator('[data-act=levels]').click();
    await page.waitForFunction(() => document.querySelectorAll('.hp-thumb').length === 24);
    assert.equal(await page.locator('.hp-chapter').count(), 4);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('huff & puff, free play: there from the start, any dot to any dot, the wolf only when called, and it’s all kept', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/#/huff-puff`);
    await page.locator('.hp-free').click();
    await page.waitForFunction(() => window.__huffPuff?.L.free);
    await page.waitForTimeout(400);
    assert.equal(await page.locator('[data-mat]').count(), 4);
    assert.equal(await page.locator('.hp-coins').count(), 0);
    assert.ok(await page.locator('[data-act=go]').isDisabled(), 'nothing for him to blow at yet');
    const drag = async (a, b) => {
      const [p, q] = await page.evaluate((ps) => {
        const P = window.__huffPuff;
        const r = P.canvas.getBoundingClientRect();
        return ps.map(([x, y]) => [r.left + P.v.sx(x), r.top + P.v.sy(y)]);
      }, [a, b]);
      await page.mouse.move(...p);
      await page.mouse.down();
      await page.mouse.move((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, { steps: 4 });
      await page.mouse.move(...q, { steps: 4 });
      await page.mouse.up();
    };
    // From up in the air, down to the ground.
    await drag([3, 2], [5, 2]);
    await drag([3, 2], [3, 0]);
    await drag([5, 2], [5, 0]);
    await drag([3, 0], [5, 2]);
    assert.equal(await page.evaluate(() => window.__huffPuff.pieces.length), 4);
    for (const [width, height] of [[844, 390], [360, 640]]) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(300);
      const bad = await page.evaluate(() => [...document.querySelectorAll('.hp-screen .bar button, .hp-build button')].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.width < 40 || r.height < 40;
      }).map((b) => b.textContent.trim()));
      assert.deepEqual(bad, [], `${width}x${height}`);
    }
    await page.locator('[data-act=go]').click();
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 45000 });
    assert.match(await page.locator('.dialog').textContent(), /still standing/);
    assert.equal(await page.locator('.dialog .stars').count(), 0);
    await page.locator('.dialog [data-act=fix]').click();
    assert.equal(await page.evaluate(() => window.__huffPuff.pieces.length), 4);
    // Out and back in: still there, and no level any further on for it.
    await page.locator('[data-act=levels]').click();
    assert.equal(await page.locator('.lvl:not(.locked)').count(), 1);
    await page.locator('.hp-free').click();
    await page.waitForFunction(() => window.__huffPuff?.L.free && window.__huffPuff.pieces.length === 4);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('huff & puff reads itself out: the tip, what went wrong; again when asked; not when turned off', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // (A stand-in for the phone's voice: 40 ms a line.)
    await page.addInitScript(() => {
      window.__said = [];
      let timer = 0;
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          getVoices: () => [],
          speak(u) {
            if (!u.text.trim()) return;
            window.__said.push({ text: u.text });
            timer = setTimeout(() => u.onend?.(), 40);
          },
          cancel: () => clearTimeout(timer),
        },
      });
    });
    const said = () => page.evaluate(() => window.__said.map((s) => s.text).join(' '));
    const hears = (text) => page.waitForFunction((t) => window.__said.map((s) => s.text).join(' ').includes(t), text, { timeout: 20000 });
    const forget = () => page.evaluate(() => (window.__said.length = 0));

    // Straight to a level, untouched: it waits for a touch.
    await page.goto(`http://localhost:${server.address().port}/#/huff-puff/1`);
    await page.waitForFunction(() => window.__huffPuff);
    assert.equal(await said(), '');
    await page.locator('canvas.board').click({ position: { x: 20, y: 300 } });
    await hears("The wobbly house. A square folds flat when you push it. A triangle can't!");
    await page.waitForFunction(() => window.__said.at(-1)?.text.startsWith('Drag a stick'));
    await forget();
    await page.locator('.stage [data-act=say]').click();
    await hears('A square folds flat');
    assert.ok(await page.locator('.hp-tip').isVisible(), 'and shows it again');

    await forget();
    // (The characters are recordings: what's asked for, noted.)
    await page.evaluate(() => {
      const { hooks } = window.__huffPuff;
      const act = hooks.onAct;
      window.__acts = [];
      hooks.onAct = (name, o) => {
        window.__acts.push(name);
        act(name, o);
      };
    });
    await page.locator('[data-act=go]').click();
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 40000 });
    await hears('Down it came! Nothing broke: it folded.');
    assert.doesNotMatch(await said(), /huff|Ha!/, 'not the wolf: he’s recorded');
    assert.deepEqual(await page.evaluate(() => window.__acts), ['huff', 'oh-no', 'ha'], 'and he spoke in turn');
    await forget();
    await page.locator('.dialog .hp-say').click();
    await hears('Down it came!');

    // Turned off: not a word, unless it's asked for.
    await page.locator('.dialog [data-act=levels]').click();
    await page.locator('.hp-read').click();
    assert.match(await page.locator('.hp-read').textContent(), /off/);
    await forget();
    await page.locator('.lvl[data-n="1"]').click();
    await page.locator('.hp-tip').waitFor();
    await page.waitForTimeout(300);
    assert.equal(await said(), '');
    await page.locator('.stage [data-act=say]').click();
    await hears('A square folds flat');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('analytics events recorded offline are sent once back online', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    // Stand-in for the mckoss.com analytics loader (which loads Umami), so
    // the test never talks to the real one. It records what's sent.
    let loaderLoads = 0;
    await context.route('https://mckoss.com/js/mk.js', (route) => {
      loaderLoads++;
      route.fulfill({
        contentType: 'text/javascript',
        body: `window.__umami = window.__umami || [];
          window.umami = { track: (a, b) => window.__umami.push(typeof a === 'function' ? ['page_view', a({})] : [a, b]) };`,
      });
    });
    const page = await context.newPage();
    const url = `http://localhost:${server.address().port}/`;
    // First visit installs the offline cache.
    await page.goto(url);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
      }
      localStorage.setItem('pocket-arcade:analytics-test', 'true');
    });
    // Later the app is opened and played with no connection.
    await context.setOffline(true);
    await page.reload();
    await page.locator('[data-game=car-jam]').click();
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__carJamPlay);
    const queued = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:analytics-queue')).map((e) => e.name));
    assert.ok(queued.includes('level_start'), `queued while offline: ${queued}`);

    await context.setOffline(false);
    await page.waitForFunction(() => window.__umami &&
      JSON.parse(localStorage.getItem('pocket-arcade:analytics-queue')).length === 0);
    const sent = await page.evaluate(() => window.__umami);
    const names = sent.map(([n]) => n);
    assert.ok(names.includes('app_open') && names.includes('level_start') && names.includes('page_view'), names.join());
    assert.equal(sent.find(([n]) => n === 'level_start')[1].game, 'car-jam');
    assert.ok(sent.some(([n, p]) => n === 'page_view' && /\/car-jam$/.test(p.url)), JSON.stringify(sent));
    assert.ok(loaderLoads >= 1);
  } finally {
    await browser.close();
    server.close();
  }
});

test('updates: progress on the home screen only, Update installs the newest, nothing switches by itself', { skip: !chromium, timeout: 90000 }, async () => {
  const { readFile: rf } = await import('node:fs/promises');
  const { version } = JSON.parse(await rf(new URL('../package.json', import.meta.url), 'utf8'));
  const manifest = await rf(new URL('../sw-manifest.js', import.meta.url), 'utf8');
  const swSource = await rf(new URL('../sw.js', import.meta.url), 'utf8');
  const overrides = new Map();
  const delays = new Map();
  const server = await serve(overrides, delays);
  // "Deploy" a new version: a new precache manifest and worker, and one
  // file changed (its hash, at least: so it's downloaded, not kept).
  const deploy = (v) => {
    overrides.set('/sw-manifest.js', manifest
      .replace(/"appVersion": "[^"]+"/, `"appVersion": "${v}"`)
      .replace(/"version": "[^"]+"/, `"version": "deploy-${v}"`)
      .replace(/"games\/tap-maze\/model\.js": "[0-9a-f]+"/, `"games/tap-maze/model.js": "${v.replace(/\D/g, '').padStart(12, '0')}"`));
    overrides.set('/sw.js', `${swSource}\n// deploy ${v}\n`);
  };
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const base = `http://localhost:${server.address().port}/`;
    await page.goto(base);
    assert.match(await page.locator('.hub-foot .version').textContent(), new RegExp(`^v${version.replace(/\./g, '\\.')}`));
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
      }
    });
    const active = () => page.evaluate(() => new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => resolve(e.data);
      navigator.serviceWorker.controller.postMessage({ type: 'GET_VERSION', client: 'test' }, [ch.port2]);
    }));
    const waiting = () => page.evaluate(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg.waiting) return null;
      return new Promise((resolve) => {
        const ch = new MessageChannel();
        ch.port1.onmessage = (e) => resolve(e.data);
        reg.waiting.postMessage({ type: 'GET_VERSION', client: 'test' }, [ch.port2]);
      });
    });
    const bar = page.locator('.update-bar');

    // 1. Version 99 downloads (slowly) with a progress bar on the home screen.
    deploy('99.0.0');
    delays.set('/games/tap-maze/model.js', 2500);
    await page.locator('.hub-foot .version').click();
    await page.locator('.update-bar[data-state=downloading] .progress-fill').waitFor({ timeout: 20000 });
    await page.waitForFunction(() => / of \d+ files/.test(document.querySelector('.update-bar .dl-count')?.textContent), null, { timeout: 20000 });
    assert.match(await bar.textContent(), /Downloading update v99\.0\.0/);
    assert.match(await bar.textContent(), new RegExp(`You have v${version.replace(/\./g, '\\.')} · \\d+ of \\d+ files`));
    // The files already on the device count: most of the way there soon
    // (they're copied over first, quickly), short of the one held up.
    await page.waitForFunction(() => {
      const m = document.querySelector('.update-bar .dl-count')?.textContent.match(/(\d+) of (\d+) files/);
      return m && +m[1] > +m[2] / 2;
    }, null, { timeout: 20000 });
    const [, got, of] = (await bar.textContent()).match(/(\d+) of (\d+) files/).map(Number);
    assert.ok(got > of / 2 && got < of, `${got} of ${of}`);
    // ...but never over a game.
    await page.locator('[data-game=breakout]').click();
    await page.locator('.bo-choice').first().waitFor();
    assert.equal(await bar.count(), 0, 'no update bar inside a game');
    await page.locator('[data-act=home]').click();
    await page.locator('.update-bar[data-state=ready]').waitFor({ timeout: 20000 });
    assert.match(await bar.textContent(), /Version 99\.0\.0 is ready/);
    assert.equal(await page.locator('.update-bar .install-now').textContent(), 'Update to v99.0.0');
    assert.doesNotMatch(await bar.textContent(), /install/i);
    delays.clear();

    // 2. A newer version arrives while 99 is waiting. Update must install the
    //    newest one (this used to do nothing).
    deploy('100.0.0');
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    // (Asked while the page might be reloading -- on a slow machine the home
    // screen has been seen to: then just ask again. It must still be on the
    // version it started with, though: nothing switches by itself.)
    const ask = (f) => f().catch((e) => {
      if (!/context was destroyed|navigation/i.test(e.message)) throw e;
      return page.waitForLoadState('load').then(() => null);
    });
    for (let k = 0; k < 100 && (await ask(waiting)) !== '100.0.0'; k++) await page.waitForTimeout(200);
    assert.equal(await waiting(), '100.0.0');
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    assert.equal(await active(), version, 'still on the version it started with');
    await Promise.all([page.waitForEvent('load'), page.locator('.update-bar .install-now').click()]);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    assert.equal(await active(), '100.0.0');

    // 3. A version that downloads while you play never interrupts the game,
    //    and restarting the app doesn't switch either: it waits on the home
    //    screen for you to tap Update.
    await page.locator('[data-game=breakout]').click();
    await page.locator('.bo-choice').first().waitFor();
    await page.evaluate(() => (window.__stillHere = true));
    deploy('101.0.0');
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
    for (let k = 0; k < 100 && (await waiting()) !== '101.0.0'; k++) await page.waitForTimeout(200);
    assert.equal(await waiting(), '101.0.0');
    await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => window.__stillHere), true, 'the game was not reloaded');
    assert.equal(await page.locator('.update-bar').count(), 0);
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.waitForTimeout(800);
    assert.equal(await active(), '100.0.0', 'restarting did not switch versions');
    await page.goto(base);
    await page.locator('.update-bar[data-state=ready]').waitFor({ timeout: 20000 });
    assert.equal(await page.locator('.update-bar .install-now').textContent(), 'Update to v101.0.0');
    await Promise.all([page.waitForEvent('load'), page.locator('.update-bar .install-now').click()]);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    assert.equal(await active(), '101.0.0');
  } finally {
    await browser.close();
    server.close();
  }
});

test('an update from the home screen downloads every game -- new ones too -- before it is ready', { skip: !chromium, timeout: 90000 }, async () => {
  const { readFile: rf } = await import('node:fs/promises');
  const manifest = await rf(new URL('../sw-manifest.js', import.meta.url), 'utf8');
  const swSource = await rf(new URL('../sw.js', import.meta.url), 'utf8');
  const overrides = new Map();
  const server = await serve(overrides);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
      }
    });
    await waitUntil(page, async () => !!(await caches.match('__arcade__')));
    // As if the arcade's download was cut short: a whole game missing.
    await page.evaluate(async () => {
      for (const key of await caches.keys()) {
        const cache = await caches.open(key);
        for (const req of await cache.keys()) if (req.url.includes('/games/car-jam/')) await cache.delete(req);
      }
    });
    // A new version, with a new game in it.
    const next = manifest
      .replace(/"appVersion": "[^"]+"/, '"appVersion": "99.0.0"')
      .replace(/"version": "[^"]+"/, '"version": "deploy-99"')
      .replace('"files": [', '"files": [\n    "games/zzz-new/play.js",');
    overrides.set('/sw-manifest.js', next);
    overrides.set('/sw.js', `${swSource}\n// deploy 99\n`);
    overrides.set('/games/zzz-new/play.js', 'export {};');
    const { files } = new Function('self', `${next}; return self.PRECACHE;`)({});
    await page.locator('.hub-foot .version').click();
    await page.locator('.update-bar[data-state=ready]').waitFor({ timeout: 30000 });
    const missing = await page.evaluate(async (list) => {
      const cache = await caches.open('pocket-arcade-deploy-99');
      const out = [];
      for (const f of list) if (!(await cache.match(f))) out.push(f);
      return out;
    }, files);
    assert.deepEqual(missing, [], 'every file of the new version, before Update');
  } finally {
    await browser.close();
    server.close();
  }
});

test('an update downloads only the files that changed: the rest are copied from the cache already on the device', { skip: !chromium, timeout: 90000 }, async () => {
  const { readFile: rf } = await import('node:fs/promises');
  const manifest = await rf(new URL('../sw-manifest.js', import.meta.url), 'utf8');
  const swSource = await rf(new URL('../sw.js', import.meta.url), 'utf8');
  const overrides = new Map();
  // (Every request the server sees, by way of its delays.)
  const asked = [];
  const delays = new (class extends Map {
    has(path) {
      asked.push(path);
      return super.has(path);
    }
  })();
  const server = await serve(overrides, delays);
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((r) => navigator.serviceWorker.addEventListener('controllerchange', r, { once: true }));
      }
    });
    // (The whole arcade cached: the marker goes in first, then the files.)
    const all = new Function('self', `${manifest}; return self.PRECACHE;`)({}).files;
    await waitUntil(page, async (list) => {
      if (!(await caches.match('__arcade__'))) return false;
      for (const f of list) if (!(await caches.match(f))) return false;
      return true;
    }, all, 60000);
    // A new version: one file changed, one new, the rest the same.
    const changed = '/* changed */ export {};';
    const { createHash } = await import('node:crypto');
    const next = manifest
      .replace(/"appVersion": "[^"]+"/, '"appVersion": "99.0.0"')
      .replace(/"version": "[^"]+"/, '"version": "deploy-99"')
      .replace('"files": [', '"files": [\n    "games/zzz-new/play.js",')
      .replace(/"games\/tap-maze\/model\.js": "[0-9a-f]+"/, `"games/tap-maze/model.js": "${createHash('sha256').update(changed).digest('hex').slice(0, 12)}"`);
    overrides.set('/sw-manifest.js', next);
    overrides.set('/sw.js', `${swSource}\n// deploy 99\n`);
    overrides.set('/games/zzz-new/play.js', 'export {};');
    // (As just after a release: the web server's cache still has the old
    // copy, unless it's asked for under a query it hasn't seen.)
    const old = await rf(new URL('../games/tap-maze/model.js', import.meta.url), 'utf8');
    overrides.set('/games/tap-maze/model.js', (url) => (url.search ? changed : old));
    asked.length = 0;
    await page.locator('.hub-foot .version').click();
    await page.locator('.update-bar[data-state=ready]').waitFor({ timeout: 30000 });
    const got = asked.filter((p) => !/^\/sw(-manifest)?\.js$/.test(p)).sort();
    // (The changed file twice: the stale copy, then past the cache.)
    assert.deepEqual(got, ['/games/tap-maze/model.js', '/games/tap-maze/model.js', '/games/zzz-new/play.js']);
    // ...and the new cache has everything, the changed file as it is now.
    const { files } = new Function('self', `${next}; return self.PRECACHE;`)({});
    const check = await page.evaluate(async (list) => {
      const cache = await caches.open('pocket-arcade-deploy-99');
      const missing = [];
      for (const f of list) if (!(await cache.match(f))) missing.push(f);
      return { missing, model: await (await cache.match('games/tap-maze/model.js')).text(), shell: (await (await cache.match('./')).text()).includes('<html') };
    }, files);
    assert.deepEqual(check.missing, []);
    assert.equal(check.model, changed);
    assert.ok(check.shell);
  } finally {
    await browser.close();
    server.close();
  }
});

test('breakout: locks orientation where possible, pauses on rotation where not', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const url = `http://localhost:${server.address().port}/#/breakout`;
    const errors = [];

    // A phone that allows locking: record what we lock to.
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => {
      window.__locks = [];
      screen.orientation.lock = async (kind) => window.__locks.push(kind);
      screen.orientation.unlock = () => window.__locks.push('unlock');
    });
    await page.goto(url);
    await page.locator('.bo-choice[data-kind=landscape]').click();
    await page.waitForFunction(() => window.__breakout);
    assert.deepEqual(await page.evaluate(() => window.__locks), ['landscape']);
    // The lock turns the screen sideways.
    await page.setViewportSize({ width: 844, height: 390 });
    assert.equal(await page.evaluate(() => window.__breakout.game.L.cols), 14);
    // The paddle sits high enough to leave thumb room (~1.3 cm) below it.
    const gap = async (p) => p.evaluate(() => {
      const b = window.__breakout;
      const r = b.canvas.getBoundingClientRect();
      const bottom = r.top + b.oy + (b.game.paddle.y + b.game.paddle.h) * b.scale;
      return window.innerHeight - bottom;
    });
    await page.waitForFunction(() => {
      const b = window.__breakout;
      const r = b.canvas.getBoundingClientRect();
      return window.innerHeight - (r.top + b.oy + (b.game.paddle.y + b.game.paddle.h) * b.scale) >= 49;
    }, null, { timeout: 5000 }).catch(() => {});
    assert.ok(await gap(page) >= 49, `room below paddle: ${await gap(page)}px`);
    // Play a little on autopilot: bricks break and the score goes up.
    await page.evaluate(() => (window.__breakout.autopilot = true));
    await page.waitForFunction(() => window.__breakout.game.score > 0, null, { timeout: 20000 });
    assert.ok(Number(await page.locator('[data-score]').textContent()) > 0);
    // Leaving the game releases the lock.
    await page.locator('[data-act=menu]').click();
    assert.equal(await page.evaluate(() => window.__locks.at(-1)), 'unlock');
    await page.close();

    // A phone that can't lock (like iOS): rotating mid-game pauses it.
    const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    p2.on('pageerror', (e) => errors.push(e.message));
    await p2.addInitScript(() => {
      screen.orientation.lock = () => Promise.reject(new Error('NotSupportedError'));
    });
    await p2.goto(url);
    await p2.locator('.bo-choice[data-kind=portrait]').click();
    await p2.waitForFunction(() => window.__breakout);
    await p2.evaluate(() => (window.__breakout.autopilot = true));
    await p2.waitForTimeout(500);
    await p2.setViewportSize({ width: 844, height: 390 });
    await p2.locator('.bo-overlay:not([hidden])').waitFor();
    assert.match(await p2.locator('.bo-overlay').textContent(), /Turn your phone back to portrait/);
    assert.equal(await p2.evaluate(() => window.__breakout.paused), true);
    const frozen = await p2.evaluate(() => ({ ...window.__breakout.game.ball }));
    await p2.waitForTimeout(300);
    assert.deepEqual(await p2.evaluate(() => ({ ...window.__breakout.game.ball })), frozen, 'ball frozen while paused');
    // Turn back: tap to carry on.
    await p2.setViewportSize({ width: 390, height: 844 });
    await p2.waitForFunction(() => document.querySelector('.bo-overlay').textContent.includes('Tap to continue'));
    await p2.locator('.bo-overlay').click();
    assert.equal(await p2.evaluate(() => window.__breakout.paused), false);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: fire! it breaks out at a house, and the fire engine goes and puts it out', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => localStorage.setItem('pocket-arcade:benji:town', '{"built":0,"tower":0}'));
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const r = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      const said = [];
      const sounds = [];
      p.hooks.say = (w) => w && said.push(w);
      p.hooks.sfx = (n) => sounds.push(n);
      const run = (secs, until) => {
        for (let i = 0; i < secs * 30 && !until(); i++) p.update(1 / 30);
      };
      p.surpriseAt = Infinity;
      p.startActivity('fire');
      const engine = p.helpers.find((h) => h.kind === 'fire');
      const lit = { fire: !!p.fire, job: p.town.jobs.some((j) => j.kind === 'fire'), ready: p.ready(engine) };
      p.start(engine);
      // On its way: lights and siren on, through any red light.
      let urgent = 0;
      let red = false;
      run(120, () => {
        if (engine.urgent && !engine.spray) urgent += 1 / 30;
        red ||= engine.wait === 'light';
        return p.fire === null;
      });
      run(3, () => false); // (and then, what was done)
      const job = p.town.jobs.find((j) => j.kind === 'fire');
      const out = p.fire === null && p.done.has(job.i);
      // (And home again, out of the road -- not left standing in it.)
      run(40, () => engine.tile.x === engine.at.x && engine.tile.y === engine.at.y && !engine.path.length);
      const home = engine.tile.x === engine.at.x && engine.tile.y === engine.at.y;
      return { lit, out, said, sounds, urgent, red, after: engine.urgent, home };
    });
    assert.deepEqual(r.lit, { fire: true, job: true, ready: true }, 'a fire, its job, and the fire engine ready');
    assert.ok(r.out, 'put out');
    assert.ok(r.said.includes('Fire! Call the fire engine!'));
    assert.ok(r.said.includes('You put out the fire, great job!'));
    for (const s of ['crackle', 'siren', 'spray']) assert.ok(r.sounds.includes(s), s);
    // (The siren the whole way: after the first, round again as it goes.)
    assert.ok(r.urgent < 2.6 || r.sounds.includes('wail'), 'wail');
    assert.ok(r.urgent && !r.red, 'lights flashing on the way, and no stopping for red lights');
    assert.equal(r.after, false, 'lights off once the fire is out');
    assert.ok(r.home, 'back at the firehouse');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: surprises -- now and then, by itself, a fire or a robber (never both at once); and either one any time, from the bar', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const r = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      p.hooks.say = () => {};
      p.hooks.sfx = () => {};
      const kinds = new Set();
      let both = false;
      const gaps = [];
      let last = p.t;
      for (let n = 0; n < 8; n++) {
        // (On to the next surprise, and dealt with at once.)
        for (let i = 0; i < 30 * 400 && !p.fire && !p.robber; i++) p.update(1 / 30);
        if (p.fire && p.robber) both = true;
        if (p.fire) kinds.add('fire');
        if (p.robber) kinds.add('robber');
        gaps.push(p.t - last);
        // (Still going on, the next one waits.)
        const next = p.surpriseAt;
        p.update(1 / 30);
        p.t = Math.max(p.t, next + 0.1);
        p.update(1 / 30);
        if (p.fire && p.robber) both = true;
        p.fire = null;
        p.robber = null;
        p.town.jobs = p.town.jobs.filter((j) => j.helper !== 'fire' && j.helper !== 'police');
        last = p.t;
      }
      // (From the bar: a robber, now.)
      p.startActivity('robber');
      const asked = !!p.robber;
      return { kinds: [...kinds].sort(), both, first: gaps[0], gaps: Math.min(...gaps.slice(1)), asked };
    });
    assert.deepEqual(r.kinds, ['fire', 'robber'], 'both kinds, over a while');
    assert.equal(r.both, false, 'never both at once');
    assert.ok(r.first > 30 && r.gaps > 30, `a while between (${r.first}, ${r.gaps})`);
    assert.ok(r.asked, 'a robber, chosen from the bar');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: a job done -- "Great job!" said first, then the yay and the confetti, one after the other, never over each other', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // (No recordings: everything in the phone's own voice -- here a stand-in
    // that takes 400 ms a line, and notes when each starts and ends.)
    await page.route('**/*.mp3', (r) => r.abort());
    await page.addInitScript(() => {
      window.__voice = [];
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          speak(u) {
            const e = { text: u.text, start: performance.now() };
            window.__voice.push(e);
            setTimeout(() => {
              e.end = performance.now();
              u.onend?.();
            }, 400);
          },
          cancel() {},
        },
      });
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      p.surpriseAt = Infinity;
      const cheer = p.hooks.cheer;
      p.hooks.cheer = (go) => cheer(() => {
        window.__burst = performance.now();
        go();
      });
      window.__voice.length = 0;
      // (Something being said already, and the fire put out.)
      p.hooks.say('Red light stop!');
      p.finished(p.helpers.find((h) => h.kind === 'fire'));
      for (let i = 0; i < 30 * 6 && p.later.length; i++) p.update(1 / 30);
    });
    await page.waitForFunction(() => window.__voice.some((e) => e.text === 'Yay!' && e.end), null, { timeout: 10000 });
    const r = await page.evaluate(() => ({ voice: window.__voice, burst: window.__burst }));
    const texts = r.voice.map((e) => e.text);
    const done = texts.indexOf('You put out the fire, great job!');
    assert.ok(done >= 0 && texts[done + 1] === 'Yay!', `well done, then yay: ${texts}`);
    for (let k = 1; k < r.voice.length; k++) assert.ok(r.voice[k].start >= r.voice[k - 1].end, `one at a time: ${JSON.stringify(r.voice)}`);
    assert.ok(r.burst >= r.voice[done].end - 1 && r.burst <= r.voice[done + 1].start + 50, 'the confetti with the yay, after well done');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: a truck parked at home in someone’s way goes once round the block and back, when asked', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => localStorage.setItem('pocket-arcade:benji:town', '{"built":0,"tower":0}'));
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const r = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      p.hooks.say = () => {};
      p.hooks.sfx = () => {};
      const truck = p.helpers.find((h) => h.kind === 'fire');
      const home = { x: truck.at.x, y: truck.at.y }; // (where it parks)
      const at = { ...truck.tile };
      p.budge(truck);
      const out = { home, at, path: truck.path.length, last: truck.path[truck.path.length - 1], budging: truck.budging, left: false };
      for (let i = 0; i < 30 * 90 && truck.path.length; i++) {
        p.update(1 / 30);
        if (truck.tile.x !== at.x || truck.tile.y !== at.y) out.left = true;
      }
      out.back = { ...truck.tile };
      out.done = !truck.path.length;
      return out;
    });
    assert.deepEqual(r.at, r.home, 'home to begin with');
    assert.ok(r.path > 0 && r.budging, 'asked to move: off it goes');
    assert.deepEqual(r.last, r.home, 'and back home again');
    assert.ok(r.left, 'it left its tile');
    assert.ok(r.done, 'got back');
    assert.deepEqual(r.back, r.home);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: a robber at the shop, and the police car catches them and takes them to jail', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => localStorage.setItem('pocket-arcade:benji:town', '{"built":0,"tower":0}'));
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const r = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      const said = [];
      const sounds = [];
      p.hooks.say = (w) => w && said.push(w);
      p.hooks.sfx = (n) => sounds.push(n);
      const run = (secs, until) => {
        for (let i = 0; i < secs * 30 && !until(); i++) p.update(1 / 30);
      };
      p.surpriseAt = Infinity;
      p.robbery('shop');
      const police = p.helpers.find((h) => h.kind === 'police');
      const lit = { robber: !!p.robber, jobs: p.town.jobs.filter((j) => j.helper === 'police').map((j) => j.kind).join(), ready: p.ready(police) };
      // (Drawn, waiting outside: one frame.)
      p.draw();
      p.start(police);
      let urgent = 0;
      run(60, () => {
        if (police.urgent) urgent += 1 / 30;
        return p.robber?.caught;
      });
      const caught = !!p.robber?.caught;
      p.update(1 / 30);
      const after = police.urgent;
      // On to the jail: send it again.
      run(5, () => p.ready(police));
      p.start(police);
      run(60, () => !p.robber);
      run(3, () => false); // (and then, what was done)
      const done = p.town.jobs.filter((j) => j.helper === 'police').every((j) => p.done.has(j.i));
      run(30, () => police.tile.x === police.at.x && police.tile.y === police.at.y && !police.path.length);
      const home = police.tile.x === police.at.x && police.tile.y === police.at.y;
      return { lit, caught, urgent, after, jailed: !p.robber, done, said, sounds, home };
    });
    assert.deepEqual(r.lit, { robber: true, jobs: 'catch,jail', ready: true }, 'a robber, the jobs, and the police car ready');
    assert.ok(r.caught, 'caught');
    assert.ok(r.urgent > 0 && !r.after, 'lights and siren on the way, off once caught');
    assert.ok(r.jailed && r.done, 'in jail');
    assert.ok(r.home, 'the police car back where it parks');
    for (const w of ['Robber! Call the police!', 'You caught the robber!', 'Time to take the robber to jail!', 'You took the robber to jail! Great job!']) assert.ok(r.said.includes(w), w);
    for (const s of ['alarm', 'siren', 'clink']) assert.ok(r.sounds.includes(s), s);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: the school bus picks up the children and takes them to school; the money truck takes the shops’ money to the bank', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => {
      localStorage.setItem('pocket-arcade:benji:town', '{"built":3,"tower":2}');
      localStorage.setItem('pocket-arcade:benji:drive', 'false');
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const r = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      const said = [];
      p.hooks.say = (w) => w && said.push(w);
      p.hooks.sfx = () => {};
      const run = (secs, kind, until) => {
        for (let i = 0; i < secs * 30 && !until(); i++) {
          p.update(1 / 30);
          const h = p.helpers.find((m) => m.kind === kind);
          if (h && p.ready(h)) p.start(h);
        }
      };
      p.surpriseAt = Infinity;
      let cheers = 0;
      p.hooks.cheer = (go) => {
        cheers++;
        said.push('(yay)');
        go?.();
      };
      p.startActivity('bus');
      const mine = (kind) => p.town.jobs.filter((j) => j.helper === kind);
      const kids = mine('bus').filter((j) => j.kind === 'kid').length;
      const bus = p.helpers.find((h) => h.kind === 'bus');
      let aboard = 0;
      run(120, 'bus', () => {
        aboard = Math.max(aboard, bus.load);
        return mine('bus').every((j) => p.done.has(j.i)) && !bus.deliver;
      });
      const school = { kids, aboard, done: mine('bus').every((j) => p.done.has(j.i)), load: bus.load };
      // And the money truck.
      p.startActivity('money');
      const truck = p.helpers.find((h) => h.kind === 'money');
      const stops = mine('money').filter((j) => j.kind === 'cash').length;
      let bags = 0;
      run(160, 'money', () => {
        bags = Math.max(bags, truck.load);
        return mine('money').every((j) => p.done.has(j.i)) && !truck.deliver;
      });
      const bank = { stops, bags, done: mine('money').every((j) => p.done.has(j.i)), load: truck.load };
      run(3, null, () => false); // (what was done, said a moment after)
      return { school, bank, said, cheers, confetti: p.confetti.length > 0 };
    });
    assert.ok(r.school.kids >= 2, 'children to pick up');
    assert.equal(r.school.aboard, r.school.kids, 'all on the bus at once');
    assert.ok(r.school.done && r.school.load === 0, 'and off at school');
    assert.ok(r.bank.stops >= 2 && r.bank.bags === r.bank.stops && r.bank.done && r.bank.load === 0);
    assert.equal(r.cheers, 2, 'hooray, for each');
    assert.ok(r.confetti, 'and confetti');
    // (Well done said first, then hooray -- in turn.)
    for (const w of ['You took the kids to school! Great job!', 'You took the money to the bank! Great job!']) {
      assert.equal(r.said[r.said.indexOf(w) + 1], '(yay)', `${w}, then yay: ${JSON.stringify(r.said)}`);
    }
    for (const w of ['Hop on the bus!', 'Time to take the kids to school!', 'Have a great day at school!', 'You took the kids to school! Great job!', 'Here’s the money!', 'Time to take the money to the bank!', 'The money is safe in the bank!', 'You took the money to the bank! Great job!']) {
      assert.ok(r.said.includes(w), w);
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: fetch at the park -- throw the ball, the dog runs for it and brings it back, as often as you like', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => {
      localStorage.setItem('pocket-arcade:benji:town', '{"built":0,"tower":0}');
      localStorage.setItem('pocket-arcade:benji:drive', 'false');
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const at = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      window.__said = [];
      p.hooks.say = (w) => w && window.__said.push(w);
      p.hooks.sfx = () => {};
      // (The dog walked to the park.)
      p.surpriseAt = Infinity;
      p.startActivity('dog');
      const w = p.helpers.find((h) => h.kind === 'walker');
      for (let i = 0; i < 30 * 90 && !p.canFetch(w); i++) {
        p.update(1 / 30);
        if (p.ready(w) && !w.atPark) p.start(w);
      }
      p.draw();
      const q = p.fetchButton();
      const r = p.canvas.getBoundingClientRect();
      return q && [r.left + q.x, r.top + q.y];
    });
    assert.ok(at, 'the ball button, at the park');
    for (let k = 0; k < 2; k++) {
      // (Where the ball button is now: the camera may have moved.)
      const now = await page.evaluate(() => {
        const p = window.__benji;
        p.draw();
        const q = p.fetchButton();
        const r = p.canvas.getBoundingClientRect();
        return q && [r.left + q.x, r.top + q.y];
      });
      await page.mouse.click(...now);
      const r = await page.evaluate(() => {
        const p = window.__benji;
        const w = p.helpers.find((h) => h.kind === 'walker');
        const out = { fetching: !!w.fetch, ready: p.ready(w), button: !!p.fetchButton(), far: 0 };
        for (let i = 0; i < 30 * 10 && w.fetch; i++) {
          const q = p.fetchAt(w.fetch);
          out.far = Math.max(out.far, Math.hypot(q.dog.x - w.x, q.dog.y - w.y));
          p.update(1 / 30);
        }
        for (let i = 0; i < 3; i++) p.update(1 / 30);
        return { ...out, back: !w.fetch, again: p.canFetch(w), home: p.ready(w) };
      });
      assert.deepEqual({ ...r, far: r.far > 0.5 }, { fetching: true, ready: false, button: false, far: true, back: true, again: true, home: true });
    }
    // And walking the dog yourself (in their shoes, at the park): the ball
    // button there too -- thrown out ahead, the way you're looking.
    const seat = await page.evaluate(() => {
      const p = window.__benji;
      const w = p.helpers.find((h) => h.kind === 'walker');
      p.enter(w);
      for (let i = 0; i < 3; i++) p.update(1 / 30);
      p.draw();
      const q = p.seatButtons().find((b) => b.act === 'ball');
      const r = p.canvas.getBoundingClientRect();
      return q && [r.left + q.x, r.top + q.y];
    });
    assert.ok(seat, 'the ball button, walking the dog yourself');
    await page.mouse.click(...seat);
    const fp = await page.evaluate(() => {
      const p = window.__benji;
      const w = p.helpers.find((h) => h.kind === 'walker');
      const f = w.fetch;
      // (Turned to watch: the ball in front of you as it flies, and the
      // dog as it runs for it and brings it back -- till it's by you.)
      const ahead = (q) => Math.cos(Math.atan2(q.y - w.y, q.x - w.x) - (p.fp.head + p.fp.look));
      let worst = 1;
      for (let i = 0; i < 30 * 10 && w.fetch; i++) {
        p.update(1 / 30);
        if (!w.fetch || w.fetch.t < 0) continue;
        const { dog, ball } = p.fetchAt(w.fetch);
        if (Math.hypot(ball.x - w.x, ball.y - w.y) > 0.5) worst = Math.min(worst, ahead(ball));
        if (Math.hypot(dog.x - w.x, dog.y - w.y) > 0.7) worst = Math.min(worst, ahead(dog));
      }
      const out = { fetching: !!f, ahead: worst > 0.8 };
      for (let i = 0; i < 3; i++) p.update(1 / 30);
      p.draw();
      return { ...out, back: !w.fetch, again: !!p.seatButtons().find((b) => b.act === 'ball') };
    });
    assert.deepEqual(fp, { fetching: true, ahead: true, back: true, again: true });
    const said = await page.evaluate(() => window.__said);
    assert.equal(said.filter((w) => w === 'Fetch!').length, 3);
    assert.equal(said.filter((w) => w === 'Good dog!').length, 3);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: the taxi takes someone to the grocery store and home with their shopping; at night, the food truck brings food from the farm', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => {
      localStorage.setItem('pocket-arcade:benji:town', '{"built":3,"tower":2}');
      localStorage.setItem('pocket-arcade:benji:drive', 'false');
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const r = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      const said = [];
      p.hooks.say = (w) => w && said.push(w);
      p.hooks.sfx = () => {};
      const run = (secs, until) => {
        for (let i = 0; i < secs * 30 && !until(); i++) {
          p.update(1 / 30);
          for (const h of p.helpers) if (p.ready(h)) p.start(h);
        }
      };
      const done = (id) => p.town.jobs.filter((j) => j.helper === id).every((j) => p.done.has(j.i));
      p.surpriseAt = Infinity;
      p.startActivity('taxi');
      const order = [];
      const taxi = p.helpers.find((h) => h.kind === 'taxi');
      run(200, () => {
        const j = p.town.jobs.filter((q) => q.helper === 'taxi' && p.done.has(q.i)).map((q) => q.kind);
        if (j.length > order.length) order.push(j[j.length - 1]);
        return done('taxi') && !taxi.deliver;
      });
      // (On to the night: the food truck, in the dark.)
      p.clock = 0.75;
      run(30, () => p.shown === 'night');
      p.startActivity('food');
      const night = { part: p.shown, dark: p.dark(), jobs: p.town.jobs.filter((j) => !p.done.has(j.i)).map((j) => j.kind).join() };
      run(200, () => done('food') && !p.helpers.find((h) => h.kind === 'food').deliver);
      run(5, () => false);
      return { order, night, food: done('food'), said, asleep: p.night };
    });
    assert.deepEqual(r.order, ['fare', 'shop', 'back'], 'picked up, shopping, home');
    assert.deepEqual(r.night, { part: 'night', dark: true, jobs: 'crate,store' });
    assert.ok(r.food, 'the food at the store');
    for (const w of ['Hop in!', 'Where would you like to go?', 'To the store, please!', 'I got the groceries!', 'Thank you!', 'You took them shopping! Great job!', 'It’s night time! Turn on your headlights!', 'Fresh food from the farm!', 'Fresh food for the store!', 'You brought food to the store! Great job!']) {
      assert.ok(r.said.includes(w), w);
    }
    assert.ok(r.said.indexOf('Hop in!') < r.said.indexOf('Where would you like to go?') && r.said.indexOf('Where would you like to go?') < r.said.indexOf('To the store, please!'), 'in, then where to, then the store');
    assert.ok(!r.said.includes('Goodnight!'), 'no going to bed: the night goes on, and then the morning');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: driving the taxi yourself, the driver turns round to the fare in the back to ask where to, and back again', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => {
      localStorage.setItem('pocket-arcade:benji:town', '{"built":3,"tower":2}');
      localStorage.setItem('pocket-arcade:benji:drive', 'false');
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const r = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      const said = [];
      p.hooks.say = (w) => w && said.push(w);
      p.hooks.sfx = () => {};
      const taxi = p.helpers.find((h) => h.kind === 'taxi');
      p.surpriseAt = Infinity;
      p.startActivity('taxi');
      for (let i = 0; i < 30 * 600 && taxi.deliver?.kind !== 'fare'; i++) {
        p.update(1 / 30);
        for (const h of p.helpers) if (p.ready(h)) p.start(h);
      }
      if (!taxi.deliver) return null;
      // (In the driver's seat as the fare comes out to the taxi.)
      taxi.deliver.t = 0;
      p.enter(taxi);
      let most = 0;
      let inCab = false;
      for (let i = 0; i < 30 * 12 && taxi.deliver; i++) {
        p.update(1 / 30);
        const k = p.lookBack(taxi);
        if (k > most) most = k;
        // (Turned right round: the camera back in the cab, not out on the street.)
        if (k === 1) inCab = p.fp.away === 0;
        p.draw();
      }
      return { most, inCab, after: p.lookBack(taxi), still: p.fp?.h === taxi, said: said.filter((w) => ['Hop in!', 'Where would you like to go?', 'To the store, please!'].includes(w)) };
    });
    assert.ok(r, 'the taxi picks someone up');
    assert.deepEqual(r, { most: 1, inCab: true, after: 0, still: true, said: ['Hop in!', 'Where would you like to go?', 'To the store, please!'] });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: the helicopter flies over the town to someone hurt and flies them to the hospital roof; the ambulance takes someone sick to the hospital', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => {
      localStorage.setItem('pocket-arcade:benji:town', '{"built":3,"tower":3}');
      localStorage.setItem('pocket-arcade:benji:drive', 'false');
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const r = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      const said = [];
      const sounds = [];
      p.hooks.say = (w) => w && said.push(w);
      p.hooks.sfx = (n, k) => sounds.push(`${n}:${k}`);
      const done = (id) => p.town.jobs.filter((j) => j.helper === id).every((j) => p.done.has(j.i));
      const run = (secs, kind, until) => {
        for (let i = 0; i < secs * 30 && !until(); i++) {
          p.update(1 / 30);
          for (const h of p.helpers) if ((kind === '*' ? h.kind !== 'ambulance' : h.kind === kind) && p.ready(h)) p.start(h);
        }
      };
      p.surpriseAt = Infinity;
      p.startActivity('heli');
      const heli = p.helpers.find((h) => h.kind === 'heli');
      const roof = heli.z;
      let high = 0;
      let streets = true;
      run(120, 'heli', () => {
        high = Math.max(high, heli.z);
        return done('heli') && !heli.deliver;
      });
      const flew = { roof, high, back: heli.z, done: done('heli') };
      p.startActivity('ambulance');
      const amb = p.helpers.find((h) => h.kind === 'ambulance');
      let urgent = false;
      run(150, 'ambulance', () => {
        urgent ||= amb.urgent;
        return done('ambulance') && !amb.deliver;
      });
      run(3, null, () => false);
      return { flew, drove: { urgent, done: done('ambulance'), sirens: sounds.filter((x) => x.endsWith(':ambulance')).length }, said };
    });
    assert.ok(r.flew.roof > 0.9 && r.flew.high > 1.5 && r.flew.back > 0.9 && r.flew.done, `up, high over the town, and back on the roof: ${JSON.stringify(r.flew)}`);
    assert.ok(r.drove.urgent && r.drove.done && r.drove.sirens > 2, JSON.stringify(r.drove));
    for (const w of ['Up into the helicopter!', 'You flew them to the hospital! Great job!', 'Into the ambulance!', 'The doctors will help you feel better!', 'You took them to the hospital! Great job!']) assert.ok(r.said.includes(w), w);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: the big building site -- the excavator digs, the steel truck brings a storey at a time; what’s built is kept, to the next visit', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // (The tower's next step, chosen from the bar, done.)
    const step = () => page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      const said = [];
      p.hooks.say = (w) => w && said.push(w);
      p.hooks.sfx = () => {};
      p.surpriseAt = Infinity;
      const before = p.towerNow;
      const h = p.startActivity('tower');
      for (let i = 0; i < 30 * 300 && p.busyWith(h); i++) {
        p.update(1 / 30);
        if (p.ready(h)) p.start(h);
      }
      return { before, after: p.towerNow, who: h.kind, said: said.filter((w) => /tower|dig|hole|floor|steel/i.test(w)) };
    });
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:benji:town')));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => {
      localStorage.setItem('pocket-arcade:benji:town', '{"built":2,"tower":0}');
      localStorage.setItem('pocket-arcade:benji:drive', 'false');
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const dug = await step();
    assert.deepEqual({ before: dug.before, after: dug.after, who: dug.who }, { before: 0, after: 1, who: 'digger' }, 'the hole dug');
    assert.ok(dug.said.includes('Dig, dig, dig!') && dug.said.includes('The hole is dug!'));
    assert.deepEqual(await saved(), { built: 2, tower: 1 }, 'kept');
    const up = await step();
    assert.deepEqual({ before: up.before, after: up.after, who: up.who }, { before: 1, after: 2, who: 'steel' }, 'a storey up');
    assert.ok(up.said.includes('Steel for the tower!') && up.said.includes('Another floor on the tower!'));
    // (Next time: as it was left.)
    await page.reload();
    await page.waitForFunction(() => window.__benji);
    assert.equal(await page.evaluate(() => window.__benji.towerNow), 2);
    // The last storey and the roof; and then -- all done -- again from the
    // ground up.
    await page.evaluate(() => localStorage.setItem('pocket-arcade:benji:town', '{"built":2,"tower":7}'));
    await page.reload();
    await page.waitForFunction(() => window.__benji);
    const top = await step();
    assert.deepEqual({ before: top.before, after: top.after }, { before: 7, after: 8 }, 'finished');
    assert.ok(top.said.includes('The tower is finished!'));
    const again = await step();
    assert.deepEqual({ before: again.before, after: again.after, who: again.who }, { before: 8, after: 1, who: 'digger' }, 'a new tower');
    assert.deepEqual(await saved(), { built: 2, tower: 1 });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: driving, who you are shows top left -- tap it to pick anyone else, or tap a job along the top to switch to it', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => {
      localStorage.setItem('pocket-arcade:benji:town', '{"built":3,"tower":2}');
      localStorage.setItem('pocket-arcade:benji:drive', 'true');
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const at = (q) => page.evaluate(([x, y]) => {
      const r = window.__benji.canvas.getBoundingClientRect();
      return [r.left + x, r.top + y];
    }, [q.x, q.y]);
    const first = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      window.__said = [];
      p.hooks.say = (w) => w && window.__said.push(w);
      p.hooks.sfx = () => {};
      p.drive = false;
      // (Each one sent off from above: what it's off to do, said.)
      p.surpriseAt = Infinity;
      for (const a of ['garbage', 'mail', 'bus', 'money', 'taxi', 'food', 'plane']) p.startActivity(a);
      const starts = [];
      for (let i = 0; i < 30 * 30; i++) {
        p.update(1 / 30);
        for (const h of p.helpers) {
          if (!p.ready(h) || h.kind === 'plane') continue;
          starts.push(p.startLine(h));
          p.start(h);
        }
      }
      const unsaid = starts.filter((w) => !w || !window.__said.includes(w));
      p.drive = true;
      p.setDrive(true);
      const entered = p.fp && window.__said[window.__said.length - 1] === p.startLine(p.fp.h);
      p.update(1 / 30);
      p.draw();
      return { kind: p.fp?.h.kind, badge: p.badge(), starts: starts.length, unsaid, entered };
    });
    assert.ok(first.kind, 'in a driver’s seat');
    assert.ok(first.starts > 0 && !first.unsaid.length, `said as they start: ${first.unsaid}`);
    assert.ok(first.entered, 'said, getting in');
    await page.mouse.click(...(await at(first.badge)));
    const pick = await page.evaluate(() => {
      const p = window.__benji;
      p.draw();
      const list = p.pickerButtons();
      const other = list.find((q) => q.h !== p.fp.h && q.h.kind !== 'plane');
      return { open: p.picker, kinds: list.map((q) => q.h.kind), me: list.some((q) => q.h === p.fp.h), other: other && { x: other.x, y: other.y, kind: other.h.kind, line: p.startLine(other.h) } };
    });
    assert.equal(pick.open, true, 'the picker opens');
    assert.ok(pick.me && pick.kinds.includes('plane'), `you and the airplane among them: ${pick.kinds}`);
    assert.ok(pick.other, 'someone else to be');
    await page.mouse.click(...(await at(pick.other)));
    // (What they're off to do, said -- someone with nothing to do, picked,
    // starts on what they do: that, said.)
    const now = await page.evaluate(() => ({ kind: window.__benji.fp?.h.kind, open: window.__benji.picker, said: window.__said.slice(-3), line: window.__benji.startLine(window.__benji.fp.h) }));
    assert.deepEqual({ kind: now.kind, open: now.open }, { kind: pick.other.kind, open: false });
    assert.ok(now.line && now.said.includes(now.line), `what you're off to do, said: ${now.line} in ${now.said}`);
    // (A job along the top -- someone else's: into their seat.)
    const box = await page.evaluate(() => {
      const p = window.__benji;
      p.update(1 / 30);
      p.draw();
      const b = p.seatBoxes.find((q) => q.j.helper !== p.fp.h.id && !p.done.has(q.j.i) && p.targetPlace(p.helpers.find((h) => h.id === q.j.helper)) && q.j.helper !== 'plane');
      return b && { x: b.x + b.box / 2, y: b.y + b.box / 2, helper: b.j.helper };
    });
    assert.ok(box, 'someone else’s job along the top');
    await page.mouse.click(...(await at(box)));
    assert.equal(await page.evaluate(() => window.__benji.fp?.h.id), box.helper);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: driving, the airplane takes you along in the cockpit, there and back -- and again, as often as you like', { skip: !chromium, timeout: 120000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => {
      localStorage.setItem('pocket-arcade:benji:town', '{"built":3,"tower":2}');
      localStorage.setItem('pocket-arcade:benji:drive', 'true');
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const r = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      const said = [];
      p.hooks.say = (w) => w && said.push(w);
      p.hooks.sfx = () => {};
      p.surpriseAt = Infinity;
      p.drive = true;
      const plane = p.helpers.find((h) => h.kind === 'plane');
      // (Chosen from the bar along the bottom: off it goes, you in it.)
      const ride = () => {
        p.tapActivity('plane');
        const out = { ride: !!p.fp?.ride && p.fp.h === plane, high: 0, west: 99, inside: true };
        for (let i = 0; i < 30 * 70 && plane.trip; i++) {
          p.update(1 / 30);
          if (i % 10 === 0) {
            p.draw();
            out.high = Math.max(out.high, p.eye.z);
            if (p.fp?.h !== plane) out.inside = false;
          }
          out.west = Math.min(out.west, plane.x);
        }
        for (let i = 0; i < 30 * 3; i++) p.update(1 / 30);
        return { ...out, home: !plane.trip, out: !p.fp };
      };
      const first = ride();
      const trips = () => p.town.jobs.filter((j) => j.helper === 'plane' && p.done.has(j.i)).length;
      const doneFirst = trips();
      const again = !p.busyWith(plane);
      const second = ride();
      return { first, doneFirst, again, second, doneSecond: trips(), homes: said.filter((w) => w === 'Home again!').length };
    });
    const trip = { ride: true, high: true, west: true, inside: true, home: true, out: true };
    const seen = (q) => ({ ...q, high: q.high > 1.5, west: q.west < -8 });
    assert.deepEqual(seen(r.first), trip, 'riding along there and back');
    assert.equal(r.doneFirst, 1, 'the trip done');
    assert.equal(r.again, true, 'it can fly again');
    assert.deepEqual(seen(r.second), trip, 'and again');
    assert.equal(r.doneSecond, 2);
    assert.equal(r.homes, 2);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: the steering wheel puts you in the one you’re watching -- the airplane in the air, the dog walker at the park -- not the last one you drove', { skip: !chromium, timeout: 120000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const go = async () => {
      await page.goto(`http://localhost:${server.address().port}/`);
      await page.evaluate(() => {
        localStorage.setItem('pocket-arcade:benji:town', '{"built":3,"tower":2}');
        localStorage.setItem('pocket-arcade:benji:drive', 'false');
      });
      await page.goto(`http://localhost:${server.address().port}/#/benji`);
      await page.reload();
      await page.waitForFunction(() => window.__benji);
    };
    // (The airplane, up and away -- having driven someone else before.)
    await go();
    const plane = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      p.hooks.say = () => {};
      p.hooks.sfx = () => {};
      p.surpriseAt = Infinity;
      for (const a of ['garbage', 'mail', 'plane']) p.startActivity(a);
      for (let i = 0; i < 30 * 10; i++) {
        p.update(1 / 30);
        for (const h of p.helpers) if (p.ready(h) && h.kind !== 'plane') p.start(h);
      }
      const other = p.helpers.find((h) => h.kind !== 'plane' && h.kind !== 'heli' && p.targetPlace(h));
      p.enter(other);
      p.update(1 / 30);
      p.leave();
      const a = p.helpers.find((h) => h.kind === 'plane');
      p.start(a);
      for (let i = 0; i < 30 * 5; i++) p.update(1 / 30);
      const flying = !!a.trip;
      p.drive = true;
      p.setDrive(true);
      return { flying, last: p.lastFp?.kind, now: p.fp?.h.kind, ride: !!p.fp?.ride };
    });
    assert.equal(plane.flying, true);
    assert.ok(plane.last && plane.last !== 'plane', 'drove someone else before');
    assert.deepEqual({ now: plane.now, ride: plane.ride }, { now: 'plane', ride: true });
    // (The dog walker, at the park -- having driven the garbage truck before.)
    await go();
    const dog = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      p.hooks.say = () => {};
      p.hooks.sfx = () => {};
      p.surpriseAt = Infinity;
      p.startActivity('garbage');
      p.startActivity('dog');
      const truck = p.helpers.find((h) => h.kind === 'garbage');
      p.enter(truck);
      p.update(1 / 30);
      p.leave();
      const w = p.helpers.find((h) => h.kind === 'walker');
      for (let i = 0; i < 30 * 90 && !p.canFetch(w); i++) {
        p.update(1 / 30);
        if (p.ready(w) && !w.atPark) p.start(w);
      }
      const atPark = p.canFetch(w);
      p.drive = true;
      p.setDrive(true);
      for (let i = 0; i < 3; i++) p.update(1 / 30);
      p.draw();
      return { atPark, now: p.fp?.h.kind, ball: !!p.seatButtons().find((b) => b.act === 'ball') };
    });
    assert.deepEqual(dog, { atPark: true, now: 'walker', ball: true });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: a treat tapped right by the shop -- stopped there in the driver’s seat, or busy there a moment -- is had at once', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => {
      localStorage.setItem('pocket-arcade:benji:town', '{"built":0,"tower":0}');
      localStorage.setItem('pocket-arcade:benji:drive', 'false');
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const r = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      const said = [];
      p.hooks.say = (w) => w && said.push(w);
      p.hooks.sfx = () => {};
      p.surpriseAt = Infinity;
      const cafe = p.town.places.find((q) => q.kind === 'cafe');
      const door = cafe.doors[0];
      const park = (h) => Object.assign(h, { tile: { ...door }, x: door.x + 0.5, y: door.y + 0.5, path: [] });
      // (In the driver's seat, stopped right outside: in for it at once.)
      // (The cement mixer: nothing of its own to do at the café.)
      // (Parked there first: getting in starts its own job -- concrete,
      // if it were still at the yard.)
      const h = p.helpers.find((m) => m.kind === 'mixer');
      park(h);
      p.enter(h);
      p.update(1 / 30);
      p.treat(cafe);
      const seat = { kind: h.deliver?.kind, stopped: !p.fp.go };
      for (let i = 0; i < 30 * 12 && h.deliver; i++) p.update(1 / 30);
      p.leave();
      // (From above: busy a moment right there -- then in for it.)
      const o = h;
      park(o);
      o.pause = 1;
      p.treat(cafe);
      const waiting = { treat: o.treat?.place, deliver: !!o.deliver };
      for (let i = 0; i < 30 * 1.5; i++) p.update(1 / 30);
      return { seat, waiting, after: o.deliver?.kind, yum: said.filter((w) => w === 'Yum! Ice cream!').length };
    });
    assert.deepEqual(r.seat, { kind: 'cone', stopped: true }, 'in the seat, stopped there: at once');
    assert.deepEqual(r.waiting, { treat: 'cafe', deliver: false }, 'busy a moment: it waits');
    assert.equal(r.after, 'cone', 'then in for it');
    assert.ok(r.yum >= 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: up in the airplane, hold ◀ or ▶ to steer it about -- let go and the autopilot takes it round to the runway and lands', { skip: !chromium, timeout: 120000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => {
      localStorage.setItem('pocket-arcade:benji:town', '{"built":3,"tower":2}');
      localStorage.setItem('pocket-arcade:benji:drive', 'true');
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const pad = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      window.__said = [];
      p.hooks.say = (w) => w && window.__said.push(w);
      p.hooks.sfx = () => {};
      p.surpriseAt = Infinity;
      const a = p.helpers.find((h) => h.kind === 'plane');
      p.tapActivity('plane');
      const before = `${p.padList().map((q) => q.act).join()}:${p.can('left')}`;
      for (let i = 0; i < 30 * 30 && !p.steerable(a); i++) p.update(1 / 30);
      p.draw();
      const left = p.padList().find((q) => q.act === 'left');
      const r = p.canvas.getBoundingClientRect();
      window.__head = a.head;
      return { before, acts: p.padList().map((q) => q.act).join(), at: left && [r.left + left.x, r.top + left.y] };
    });
    assert.equal(pad.before, 'left,right:false', '◀ and ▶ on the runway, faded -- not yet');
    assert.equal(pad.acts, 'left,right', '◀ and ▶, up in the air');
    await page.mouse.move(...pad.at);
    await page.mouse.down();
    const held = await page.evaluate(() => {
      const p = window.__benji;
      const a = p.fp.h;
      const turn = a.trip.turn;
      for (let i = 0; i < 30 * 1.5; i++) p.update(1 / 30);
      return { turn, turned: window.__head - a.head };
    });
    await page.mouse.up();
    const r = await page.evaluate(() => {
      const p = window.__benji;
      const a = p.helpers.find((h) => h.kind === 'plane');
      const job = p.town.jobs.find((j) => j.helper === 'plane');
      const turn = a.trip?.turn ?? null;
      const free = !!a.trip?.free;
      let t = 0;
      for (; t < 30 * 90 && a.trip; t++) p.update(1 / 30);
      return { turn, free, home: !a.trip, done: p.done.has(job.i), at: [Math.round(a.x), Math.round(a.y)], told: window.__said.includes('Steer left or right!') };
    });
    assert.equal(held.turn, -1, '◀ held: turning left');
    assert.ok(held.turned > 1.5, `turned: ${held.turned}`);
    assert.deepEqual(r, { turn: null, free: true, home: true, done: true, at: [23, 6], told: true });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: the family goes out to dinner on Island City -- drive onto the ferry, across, off along the island’s road to the restaurant, and back the same way home', { skip: !chromium, timeout: 180000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const trip = async (drive) => {
      await page.goto(`http://localhost:${server.address().port}/`);
      await page.evaluate(() => {
        localStorage.setItem('pocket-arcade:benji:town', '{"built":3,"tower":3}');
        localStorage.setItem('pocket-arcade:benji:drive', 'false');
      });
      await page.goto(`http://localhost:${server.address().port}/#/benji`);
      await page.reload();
      await page.waitForFunction(() => window.__benji);
      return page.evaluate((drive) => {
        const p = window.__benji;
        cancelAnimationFrame(p.raf);
        const said = [];
        p.hooks.say = (w) => w && said.push(w);
        p.hooks.sfx = () => {};
        p.surpriseAt = Infinity;
        p.startActivity('dinner');
        const c = p.helpers.find((h) => h.kind === 'family');
        if (!c) return null;
        const home = [c.x, c.y];
        p.drive = drive;
        const seen = { deck: false, island: false, restaurant: false, outOfTraffic: true, inSeat: !drive };
        const mine = () => p.town.jobs.filter((j) => j.helper === 'family');
        for (let i = 0; i < 30 * 240; i++) {
          p.update(1 / 30);
          if (!p.fp && p.ready(c)) p.start(c);
          const f = p.fp;
          if (f && f.h === c) {
            seen.inSeat = true;
            // (Pressing on, the way to go -- as a child would.)
            if (p.choosing() && f.hint && p.can(f.hint === 'straight' ? 'go' : f.hint)) p.choose(f.hint === 'straight' ? 'go' : f.hint);
            else if (p.can('go')) {
              if (c.isle) c.isle.go = true;
              else p.choose('go');
            }
          }
          if (c.ferry?.phase === 'aboard' && Math.abs(c.z - 0.115) < 0.01 && Math.hypot(c.x - p.ferry.x, c.y - p.ferry.y) < 0.01) seen.deck = true;
          if (c.isle) seen.island = true;
          if (c.deliver?.kind === 'eat') seen.restaurant = true;
          if ((c.ferry || c.isle) && p.traffic.cars.includes(c)) seen.outOfTraffic = false;
          if (i % 30 === 0) p.draw();
          if (mine().every((j) => p.done.has(j.i)) && !c.deliver && c.pause <= 0) break;
        }
        return { ...seen, done: mine().every((j) => p.done.has(j.i)), back: Math.hypot(c.x - home[0], c.y - home[1]) < 0.3, traffic: p.traffic.cars.includes(c), said };
      }, drive);
    };
    for (const drive of [false, true]) {
      const r = await trip(drive);
      assert.ok(r, 'a family going out to dinner');
      assert.deepEqual({ ...r, said: undefined }, { deck: true, island: true, restaurant: true, outOfTraffic: true, inSeat: true, done: true, back: true, traffic: true, said: undefined }, drive ? 'driving it yourself' : 'from above');
      for (const w of ['All aboard the ferry!', 'Welcome to Island City!', 'Yum! Dinner was delicious!']) assert.ok(r.said.includes(w), `${w} (${drive ? 'driving' : 'from above'})`);
      assert.equal(r.said.filter((w) => w === 'All aboard the ferry!').length, 2, 'there, and back');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: the family’s car -- tap it and they’re off to dinner on Island City and home; or drive it about yourself, right onto the ferry', { skip: !chromium, timeout: 150000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const go = async (drive) => {
      await page.goto(`http://localhost:${server.address().port}/`);
      await page.evaluate((d) => {
        localStorage.setItem('pocket-arcade:benji:town', '{"built":0,"tower":0}');
        localStorage.setItem('pocket-arcade:benji:drive', String(d));
      }, drive);
      await page.goto(`http://localhost:${server.address().port}/#/benji`);
      await page.reload();
      await page.waitForFunction(() => window.__benji);
    };
    // (From above: tap the family's car -- off to dinner on Island City,
    // a tap at each stop.)
    await go(false);
    const tap = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      window.__said = [];
      p.hooks.say = (w) => w && window.__said.push(w);
      p.hooks.sfx = () => {};
      p.surpriseAt = Infinity;
      const c = p.helpers.find((h) => h.kind === 'family');
      p.focus = c;
      for (let i = 0; i < 30 * 3; i++) p.update(1 / 30);
      p.draw();
      const [x, y] = p.view.at(c.x, c.y, 0.25);
      const r = p.canvas.getBoundingClientRect();
      return { at: [r.left + x, r.top + y], idle: !p.busyWith(c), go: p.goButtons().some((q) => q.h === c) };
    });
    assert.deepEqual({ idle: tap.idle, go: tap.go }, { idle: true, go: false }, 'nothing to do, and no button over it');
    await page.mouse.click(...tap.at);
    const outing = await page.evaluate(() => {
      const p = window.__benji;
      const said = window.__said;
      const c = p.helpers.find((h) => h.kind === 'family');
      const jobs = () => p.town.jobs.filter((j) => j.helper === 'family');
      const started = jobs().map((j) => j.kind).join();
      const home = [c.x, c.y];
      const seen = { deck: false, dinner: false };
      for (let i = 0; i < 30 * 200; i++) {
        p.update(1 / 30);
        if (p.ready(c)) p.start(c);
        if (c.ferry?.phase === 'aboard') seen.deck = true;
        if (c.deliver?.kind === 'eat') seen.dinner = true;
        if (jobs().every((j) => p.done.has(j.i)) && !c.deliver && c.pause <= 0 && !c.path.length) break;
      }
      for (let i = 0; i < 30 * 3; i++) p.update(1 / 30);
      return { started, ...seen, home: Math.hypot(c.x - home[0], c.y - home[1]) < 0.3, done: jobs().every((j) => p.done.has(j.i)), said };
    });
    assert.deepEqual({ ...outing, said: undefined }, { started: 'ferry,eat,ferry,home', deck: true, dinner: true, home: true, done: true, said: undefined });
    for (const w of ['All aboard the ferry!', 'Welcome to Island City!', 'Yum! Dinner was delicious!', 'You took them to dinner on Island City! Great job!']) assert.ok(outing.said.includes(w), w);
    // (Driving it yourself: it's yours as long as you like, nothing to do
    // or not -- and driven down to the terminal, onto the ferry.)
    await go(true);
    const free = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      p.hooks.say = () => {};
      p.hooks.sfx = () => {};
      p.surpriseAt = Infinity;
      const c = p.helpers.find((h) => h.kind === 'family');
      p.drive = true;
      const picker = p.choosable().includes(c);
      p.takeOver(c);
      for (let i = 0; i < 30 * 4; i++) p.update(1 / 30);
      const stayed = p.fp?.h === c;
      p.leave();
      Object.assign(c, { tile: { x: 3, y: 6 }, dir: { x: -1, y: 0 }, x: 3.5, y: 6.38, head: Math.PI, path: [] });
      p.takeOver(c);
      for (let i = 0; i < 30 * 30 && !c.ferry; i++) {
        p.update(1 / 30);
        if (p.can('go')) p.choose('go');
      }
      const boarded = !!c.ferry;
      for (let i = 0; i < 30 * 15 && !c.isle; i++) p.update(1 / 30);
      return { picker, stayed, boarded, island: !!c.isle, seat: p.fp?.h === c };
    });
    assert.deepEqual(free, { picker: true, stayed: true, boarded: true, island: true, seat: true });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: the airplane flies over the town and the sea to Island City, lands, and flies home', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => {
      localStorage.setItem('pocket-arcade:benji:town', '{"built":3,"tower":2}');
      localStorage.setItem('pocket-arcade:benji:drive', 'false');
    });
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const r = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      const said = [];
      p.hooks.say = (w) => w && said.push(w);
      p.hooks.sfx = () => {};
      p.surpriseAt = Infinity;
      p.startActivity('plane');
      const plane = p.helpers.find((h) => h.kind === 'plane');
      const home = { x: plane.x, y: plane.y };
      const job = p.town.jobs.find((j) => j.helper === 'plane');
      p.start(plane);
      const out = { home, high: 0, west: plane.x, doneEarly: false, button: true };
      for (let i = 0; i < 30 * 60 && plane.trip; i++) {
        p.update(1 / 30);
        out.high = Math.max(out.high, plane.z);
        out.west = Math.min(out.west, plane.x);
        out.doneEarly ||= p.done.has(job.i) && !!plane.trip;
        if (i === 60) out.button = p.goButtons().some((b) => b.h === plane);
      }
      return { ...out, back: { x: plane.x, y: plane.y, z: plane.z }, done: p.done.has(job.i), said };
    });
    assert.ok(r.high > 2, 'high over the town');
    assert.ok(r.west < -8, `out to the island (x ${r.west})`);
    assert.deepEqual(r.back, { ...r.home, z: 0 }, 'home again, at the end of the runway');
    assert.ok(r.done && !r.doneEarly, 'ticked off only once it\'s home');
    assert.equal(r.button, false, 'no button while it\'s away');
    for (const w of ['All aboard!', 'Up we go!', 'Welcome to Island City!', 'Home again!']) assert.ok(r.said.includes(w), w);
    assert.equal(r.said.filter((w) => w === 'All aboard!').length, 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town, driving: a big button to be the fire engine (or the police car) when there\'s a fire (or a robber); held up behind a car, ▲ honks; the horn button always', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => localStorage.setItem('pocket-arcade:benji:town', '{"built":0,"tower":0}'));
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    // Driving the mail van; a fire and a robber.
    const sos = await page.evaluate(() => {
      const p = window.__benji;
      p.surpriseAt = Infinity;
      p.setDrive(true);
      if (p.fp?.h.kind !== 'mail') {
        p.leave();
        p.enter(p.helpers.find((h) => h.kind === 'mail'));
      }
      const before = p.emergencies().length;
      p.startActivity('fire');
      p.robbery('shop');
      p.update(1 / 30);
      return { before, icons: p.emergencies().map((q) => q.icon).join() };
    });
    assert.deepEqual(sos, { before: 0, icons: '🚒,🚓' }, 'a big button for each, only then');
    // Tapped: into the fire engine's seat.
    const at = await page.evaluate(() => {
      const p = window.__benji;
      const r = p.canvas.getBoundingClientRect();
      const q = p.emergencies()[0];
      return [r.left + q.x, r.top + q.y];
    });
    await page.mouse.click(...at);
    await page.waitForFunction(() => window.__benji.fp?.h.kind === 'fire');
    assert.equal(await page.evaluate(() => window.__benji.emergencies().map((q) => q.icon).join()), '🚓');
    // Held up behind a car: the arrows do nothing, ▲ honks.
    const honk = await page.evaluate(() => {
      const p = window.__benji;
      cancelAnimationFrame(p.raf);
      const f = p.fp;
      f.go = true;
      f.h.wait = 'car';
      const live = ['left', 'go', 'right'].filter((a) => p.can(a)).join();
      const did = p.choose('go');
      return { live, did, honking: f.h.honk > p.t, again: p.can('go') };
    });
    assert.deepEqual(honk, { live: 'go', did: true, honking: true, again: false });
    // The horn button: there all the time, every press a honk (a truck's
    // horn, for the fire engine) -- and a helper parked just ahead with
    // nothing to do drives off out of the way.
    const horn = await page.evaluate(() => {
      const p = window.__benji;
      const f = p.fp;
      f.h.honk = -1;
      f.h.wait = null;
      const sounds = (window.__sounds = []);
      p.hooks.sfx = (n, arg) => sounds.push(`${n}:${arg}`);
      // (The mail van, parked just in front.)
      const van = p.helpers.find((h) => h.kind === 'mail');
      if (p.fp.h === van) return null;
      Object.assign(van, { path: [], pause: 0, deliver: null });
      const a = f.h.head ?? Math.atan2(f.h.dir.y, f.h.dir.x);
      van.x = f.h.x + Math.cos(a) * 0.9;
      van.y = f.h.y + Math.sin(a) * 0.9;
      const q = p.hornButton();
      const r = p.canvas.getBoundingClientRect();
      return { at: [r.left + q.x, r.top + q.y], sounds };
    });
    assert.ok(horn, 'driving the fire engine, not the van');
    await page.mouse.click(...horn.at);
    const after = await page.evaluate(() => {
      const p = window.__benji;
      const van = p.helpers.find((h) => h.kind === 'mail');
      return { honking: p.fp.h.honk > p.t, van: van.path.length > 0 && van.budging };
    });
    assert.deepEqual(after, { honking: true, van: true });
    await page.mouse.click(...horn.at);
    assert.deepEqual(await page.evaluate(() => window.__sounds), ['honk:fire', 'honk:fire'], 'a truck horn, every press');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town, driving with the pedals: the switch in the top bar; a steering wheel for one thumb, the gas pedal for the other', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => localStorage.setItem('pocket-arcade:benji:town', '{"built":3,"tower":2}'));
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    // Watching: no switch for the buttons. Driving: there it is, and the
    // simple buttons to begin with.
    assert.equal(await page.locator('[data-act=mode]').isVisible(), false);
    await page.evaluate(() => {
      const p = window.__benji;
      p.surpriseAt = Infinity;
    });
    await page.locator('[data-act=drive]').click();
    await page.waitForFunction(() => window.__benji.fp);
    assert.equal(await page.evaluate(() => window.__benji.padList().map((q) => q.act).join()), 'left,go,right');
    await page.locator('[data-act=mode]').click();
    assert.equal(await page.evaluate(() => window.__benji.padList().map((q) => q.act).join()), 'wheel,lamp,horn,gas');
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-arcade:benji:pedal')), 'true');
    const at = await page.evaluate(() => {
      const p = window.__benji;
      const r = p.canvas.getBoundingClientRect();
      const o = {};
      for (const q of p.carPads) o[q.act] = [r.left + q.x, r.top + q.y];
      return o;
    });
    // The right thumb on the gas (held), and off you go, speeding up.
    await page.evaluate(([x, y]) => window.__benji.canvas.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 7, clientX: x, clientY: y, bubbles: true })), at.gas);
    await page.waitForFunction(() => window.__benji.fp.v > 0.5, null, { timeout: 10000 });
    // The left thumb on the wheel, slid the way there's a turn: that's the
    // way at the next corner -- and let go, the wheel springs back, the
    // way still chosen.
    const way = await page.evaluate(() => ['left', 'right'].find((w) => window.__benji.can(w)));
    assert.ok(way, 'a corner coming up to turn at');
    const side = way === 'left' ? -1 : 1;
    await page.mouse.move(...at.wheel);
    await page.mouse.down();
    for (let i = 1; i <= 6; i++) await page.mouse.move(at.wheel[0] + side * i * 10, at.wheel[1]);
    assert.equal(await page.evaluate(() => window.__benji.fp.intent), way);
    await page.mouse.up();
    await page.waitForFunction(() => Math.abs(window.__benji.fp.steerA) < 0.05, null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => window.__benji.fp.intent), way, 'still chosen');
    // Off the gas: slowing down to a stop.
    await page.evaluate(([x, y]) => window.__benji.canvas.dispatchEvent(new PointerEvent('pointerup', { pointerId: 7, clientX: x, clientY: y, bubbles: true })), at.gas);
    await page.waitForFunction(() => window.__benji.fp.v === 0, null, { timeout: 10000 });
    // And back to the simple buttons.
    await page.locator('[data-act=mode]').click();
    assert.equal(await page.evaluate(() => window.__benji.padList().map((q) => q.act).join()), 'left,go,right');
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-arcade:benji:pedal')), 'false');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town, from above: zoom in and out (the buttons, a pinch, a mouse wheel), and drag to look round', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => localStorage.setItem('pocket-arcade:benji:drive', 'false'));
    await page.goto(`http://localhost:${server.address().port}/#/benji`);
    await page.waitForFunction(() => window.__benji);
    const zoomAt = (act) => page.evaluate((act) => {
      const p = window.__benji;
      const r = p.canvas.getBoundingClientRect();
      const q = p.zoomButtons().find((b) => b.act === act);
      return [r.left + q.x, r.top + q.y];
    }, act);
    const zoom = () => page.evaluate(() => window.__benji.zoom);
    await page.mouse.click(...(await zoomAt('in')));
    assert.ok((await zoom()) > 1.3, 'zoomed in');
    // (All the way in: ＋ faded, and does nothing.)
    for (let i = 0; i < 12 && (await page.evaluate(() => window.__benji.canZoom('in'))); i++) await page.mouse.click(...(await zoomAt('in')));
    const most = await zoom();
    assert.equal(await page.evaluate(() => window.__benji.canZoom('in')), false);
    await page.mouse.click(...(await zoomAt('in')));
    assert.equal(await zoom(), most);
    // A pinch: fingers together, zoomed out.
    const ev = (type, id, x, y) => page.evaluate(([type, id, x, y]) => {
      const c = window.__benji.canvas;
      const r = c.getBoundingClientRect();
      c.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: r.left + x, clientY: r.top + y, bubbles: true }));
    }, [type, id, x, y]);
    await ev('pointerdown', 11, 135, 400);
    await ev('pointerdown', 12, 255, 400);
    for (let i = 1; i <= 5; i++) {
      await ev('pointermove', 11, 135 + i * 10, 400);
      await ev('pointermove', 12, 255 - i * 10, 400);
    }
    await ev('pointerup', 11, 185, 400);
    await ev('pointerup', 12, 205, 400);
    assert.ok((await zoom()) < most / 2, 'pinched: zoomed out');
    // A mouse wheel, rolled away from you: in again.
    const before = await zoom();
    await page.mouse.move(195, 400);
    await page.mouse.wheel(0, -400);
    await page.waitForFunction((b) => window.__benji.zoom > b, before, { timeout: 5000 });
    // Following a helper at work, close in: zoom all the way out to the
    // whole town -- and it stays out, as the camera goes on following.
    const whole = await page.evaluate(() => {
      const p = window.__benji;
      p.surpriseAt = Infinity;
      p.zoom = 1;
      p.manual = 0;
      p.tapActivity('mail');
      const h = p.helpers.find((m) => m.id === 'mail');
      for (let i = 0; i < 30 * 4; i++) p.update(1 / 30);
      const close = p.cam.k > p.kFit * 1.5 && p.focus === h;
      for (let i = 0; i < 30 && p.canZoom('out'); i++) p.zoomBy(1 / 1.4);
      const out = p.cam.k;
      p.manual = 0;
      // (Followed for as long as it's at work -- its round can end, and the
      // camera go on to someone else, still out.)
      const busy = () => h.path.length > 0 || h.pause > 0 || !!h.deliver;
      let following = true;
      let most = 0;
      for (let i = 0; i < 30 * 6; i++) {
        p.update(1 / 30);
        if (busy() && p.focus !== h) following = false;
        most = Math.max(most, p.cam.k / p.kFit);
      }
      return { close, out: out / p.kFit, after: most, following };
    });
    assert.ok(whole.close, 'close in on the mail van at work');
    assert.ok(whole.out < 0.75, `zoomed right out: ${whole.out.toFixed(2)} of the whole town`);
    assert.ok(whole.after < 0.8 && whole.following, `and kept out, still following: ${whole.after.toFixed(2)}`);
    // Dragged: the town moves with the finger, and stays a while.
    const cam = await page.evaluate(() => ({ ...window.__benji.cam }));
    await page.mouse.move(100, 300);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(100 + i * 20, 300);
    await page.mouse.up();
    const after = await page.evaluate(() => ({ cam: { ...window.__benji.cam }, manual: window.__benji.manual }));
    assert.ok(Math.hypot(after.cam.x - cam.x, after.cam.y - cam.y) > 0.5, 'moved');
    assert.ok(after.manual > 5, 'and stays put for a look round');
    // On a touchscreen (every finger a new pointer): a tap on a helper's
    // button that puts you in its driver's seat -- the finger lifting in the
    // seat, not on the town -- then back out: the helpers' buttons still
    // work (that finger isn't still "down", making every tap after it the
    // second finger of a pinch).
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    phone.on('pageerror', (e) => errors.push(e.message));
    await phone.goto(`http://localhost:${server.address().port}/#/benji`);
    await phone.waitForFunction(() => window.__benji);
    await phone.evaluate(() => {
      const p = window.__benji;
      p.drive = true;
      p.surpriseAt = Infinity;
      // (Two things to do: a button over each helper.)
      p.startActivity('garbage');
      p.startActivity('mail');
    });
    const go = () => phone.evaluate(() => {
      const p = window.__benji;
      const r = p.canvas.getBoundingClientRect();
      const b = p.goButtons()[0];
      return b && { id: b.h.id, x: r.left + b.x, y: r.top + b.y };
    });
    await phone.waitForFunction(() => window.__benji.goButtons().length > 0, null, { timeout: 15000 });
    const first = await go();
    await phone.touchscreen.tap(first.x, first.y);
    assert.equal(await phone.evaluate(() => window.__benji.fp?.h.id), first.id, 'in its driver\'s seat');
    await phone.evaluate(() => window.__benji.setDrive(false));
    await phone.waitForFunction(() => window.__benji.goButtons().length > 0, null, { timeout: 15000 });
    const next = await go();
    await phone.touchscreen.tap(next.x, next.y);
    const state = await phone.evaluate((id) => {
      const p = window.__benji;
      const h = p.helpers.find((m) => m.id === id);
      return {
        started: h.path.length > 0 || h.pause > 0 || !!h.deliver,
        // (What there was to see, if not: for working out why.)
        fp: p.fp?.h.id || null,
        buttons: p.goButtons().map((b) => [b.h.id, Math.round(b.x), Math.round(b.y), Math.round(b.r)]),
        helpers: p.helpers.map((m) => [m.id, m.path.length, m.pause, !!m.deliver, p.ready(m)]),
        touches: p.touches.size,
        pinch: !!p.pinch,
        pan: !!p.pan,
        quality: p.scene.quality,
        ms: p.scene.ms,
      };
    }, next.id);
    assert.ok(state.started, `the next tap starts a helper: ${JSON.stringify({ next, ...state })}`);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('benji’s town: free play -- tap a picture along the bottom (or a helper) and off it goes to do it, again whenever you like; the day and the night go round; a treat on the way; later, drive them from the driver\'s seat', { skip: !chromium, timeout: 240000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    // Straight into the town (no levels, no days).
    await page.locator('[data-game=benji]').click();
    await page.waitForFunction(() => window.__benji);
    assert.match(await page.locator('.bt-screen h2').textContent(), /^Benji’s Town/);
    await page.evaluate(() => (window.__benji.surpriseAt = Infinity));
    // The turn buttons turn the town a quarter at a time.
    const turn = await page.evaluate(() => {
      const p = window.__benji;
      const r = p.canvas.getBoundingClientRect();
      return { x: r.left + p.buttons[1].x, y: r.top + p.buttons[1].y };
    });
    await page.mouse.click(turn.x, turn.y);
    await page.waitForFunction(() => window.__benji.rot === 1 && !window.__benji.spin);
    // Nothing to do till you choose: no buttons over anyone; along the
    // bottom, a picture for everything there is to do.
    const buttons = () => page.evaluate(() => {
      const p = window.__benji;
      const r = p.canvas.getBoundingClientRect();
      return p.goButtons().map((b) => ({ id: b.h.id, x: r.left + b.x, y: r.top + b.y }));
    });
    assert.deepEqual(await buttons(), []);
    const bar = await page.evaluate(() => {
      const p = window.__benji;
      const r = p.canvas.getBoundingClientRect();
      return Object.fromEntries(p.trayBoxes.map((q) => [q.a.id, [r.left + q.x + q.box / 2, r.top + q.y + q.box / 2]]));
    });
    for (const id of ['garbage', 'mail', 'bus', 'plane', 'dinner', 'fire', 'robber', 'build', 'tower']) assert.ok(bar[id], `${id} in the bar`);
    await page.evaluate(() => {
      window.__said = [];
      const p = window.__benji;
      const say = p.hooks.say;
      p.hooks.say = (w) => (window.__said.push(w), say?.(w));
    });
    // The garbage truck's picture: off it goes; tap its button, again and
    // again, till it's all picked up -- and then again, if you like.
    const truck = () => page.evaluate(() => {
      const p = window.__benji;
      const h = p.helpers.find((m) => m.id === 'garbage');
      const mine = p.town.jobs.filter((j) => j.helper === 'garbage');
      return { off: h.path.length > 0 || h.pause > 0 || !!h.deliver, jobs: mine.length, done: mine.filter((j) => p.done.has(j.i)).length, busy: p.busyWith(h), home: !h.path.length && !h.deliver && h.pause <= 0 };
    });
    for (const round of [1, 2]) {
      await page.mouse.click(...bar.garbage);
      const t = await truck();
      assert.ok(t.off && t.jobs === 3 * round && t.busy, `round ${round}: off it goes (${JSON.stringify(t)})`);
      let pressed = 0;
      for (let k = 0; k < 150 && (await truck()).busy; k++) {
        for (const b of await buttons()) {
          if (b.id !== 'garbage') continue;
          await page.mouse.click(b.x, b.y);
          pressed++;
        }
        await page.waitForTimeout(400);
      }
      const done = await truck();
      assert.ok(!done.busy && done.done === 3 * round, `round ${round}: all picked up`);
      assert.ok(pressed >= 2, `a press for each job (${pressed})`);
      await page.waitForFunction(() => window.__benji.helpers.find((m) => m.id === 'garbage').pause <= 0 && !window.__benji.helpers.find((m) => m.id === 'garbage').path.length, null, { timeout: 20000 });
    }
    await page.waitForFunction(() => window.__said.filter((w) => w === 'You picked up all the garbage! Great job!').length === 2, null, { timeout: 10000 });
    // On through the day and the night (faster, for the test): no new day,
    // no going home to bed -- just round again to the morning.
    await page.evaluate(() => {
      window.__benji.speed = 12;
      window.__parts = [];
      const p = window.__benji;
      const on = p.hooks.onPart;
      p.hooks.onPart = (w) => (window.__parts.push(w), on?.(w));
    });
    await page.waitForFunction(() => {
      const q = window.__parts;
      return q.includes('night') && q.indexOf('morning', q.indexOf('night')) > 0;
    }, null, { timeout: 90000, polling: 250 });
    const parts = await page.evaluate(() => window.__parts);
    for (const part of ['midday', 'evening', 'night', 'dawn', 'morning']) assert.ok(parts.includes(part), `${part} came (${parts})`);
    assert.match(await page.locator('.bt-screen h2').textContent(), /^Benji’s Town/);
    assert.ok(!(await page.evaluate(() => window.__said.includes('Goodnight!'))), 'no going to bed');
    await page.evaluate(() => (window.__benji.speed = 1));
    // A treat on the way: a helper out on a trip, and the café's sign
    // tapped -- off it goes for an ice cream, in and out, "Yum!", and on.
    await page.evaluate(() => (window.__said = []));
    await page.mouse.click(...bar.mail);
    await page.waitForFunction(() => {
      const p = window.__benji;
      const h = p.helpers.find((m) => m.kind === 'mail');
      if (h && p.ready(h)) p.start(h);
      return h && h.path.length > 2 && h.pause <= 0;
    }, null, { timeout: 30000, polling: 250 });
    await page.evaluate(() => {
      const p = window.__benji;
      const cafe = p.town.places.find((q) => q.kind === 'cafe');
      const [x, y, z] = p.signOf(cafe);
      const [sx, sy] = p.view.at(x, y, z);
      if (sx > 0 && sx < p.W && sy > 0 && sy < p.viewH && p.signAt(p.view, sx, sy) !== cafe) throw new Error('the sign, under the finger');
      p.treat(cafe);
    });
    assert.ok(await page.evaluate(() => window.__benji.helpers.some((h) => h.treat?.place === 'cafe')), 'off for an ice cream');
    await page.waitForFunction(() => window.__said.includes('Yum! Ice cream!'), null, { timeout: 45000 });
    // Driving: tap a helper and you're in the driver's seat. Any
    // arrow and you're off (it goes the way to the job by itself, unless you
    // choose); every press is answered -- at the job you stop till the next.
    // (Driving's yours to choose: the car button, top right -- kept.)
    // (The steering wheel: on, and you're straight into a driver's seat;
    // off and on again, back into the same one.)
    const work = await page.evaluate(() => window.__benji.helpers.some((h) => window.__benji.targetPlace(h)));
    await page.locator('.bt-screen [data-act=drive]').click();
    const seat = await page.evaluate(() => window.__benji.fp?.h.id);
    if (work) {
      assert.ok(seat, 'into a driver\'s seat at once');
      await page.locator('.bt-screen [data-act=drive]').click();
      assert.equal(await page.evaluate(() => window.__benji.fp), null, 'out again');
      await page.locator('.bt-screen [data-act=drive]').click();
      assert.equal(await page.evaluate(() => window.__benji.fp?.h.id), seat, 'back in the same one');
    }
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-arcade:benji:drive')), 'true');
    await page.reload();
    await page.waitForFunction(() => window.__benji?.drive);
    await page.evaluate(() => {
      window.__said = [];
      const p = window.__benji;
      p.surpriseAt = Infinity;
      const say = p.hooks.say;
      p.hooks.say = (w) => (window.__said.push(w), say?.(w));
      // (The garbage again -- chosen while driving: into its seat.)
      p.tapActivity('garbage');
    });
    const pad = (act) => page.evaluate((act) => {
      const p = window.__benji;
      const r = p.canvas.getBoundingClientRect();
      const b = p.pads.find((q) => q.act === act);
      return { x: r.left + b.x, y: r.top + b.y };
    }, act);
    let seated = false;
    let turned = false;
    let faded = false;
    // (All picked up: done.)
    const won = () => page.evaluate(() => {
      const p = window.__benji;
      const mine = p.town.jobs.filter((j) => j.helper === 'garbage');
      return mine.length > 0 && mine.every((j) => p.done.has(j.i));
    });
    assert.equal(await page.evaluate(() => window.__benji.fp?.h.id), 'garbage', 'in the garbage truck');
    for (let k = 0; k < 400 && !(await won()); k++) {
      const st = await page.evaluate(() => {
        const p = window.__benji;
        const h = p.fp?.h || p.helpers.find((m) => p.targetPlace(m));
        return h && { fp: !!p.fp, go: p.fp?.go, honk: !!p.fp && h.kind !== 'walker' && p.honkable(h), hint: p.fp?.hint, walker: h.kind === 'walker', live: p.fp && ['left', 'go', 'right'].filter((a) => p.can(a)), busy: h.pause > 0 || !!h.deliver, stale: !!p.fp && !p.fp.go && p.fp.intent !== null, at: p.screenOf(h.x, h.y, 0.25) };
      });
      if (!st) {
        await page.waitForTimeout(300);
        continue;
      }
      if (!st.fp) {
        await page.mouse.click(st.at.x, st.at.y);
        await page.waitForTimeout(300);
        continue;
      }
      if (!seated) {
        // (A finger across the windshield looks round.)
        const r = await page.evaluate(() => { const c = window.__benji.canvas.getBoundingClientRect(); return { x: c.left + 300, y: c.top + 300 }; });
        await page.mouse.move(r.x, r.y);
        await page.mouse.down();
        for (let i = 1; i <= 6; i++) await page.mouse.move(r.x - i * 25, r.y);
        assert.ok(await page.evaluate(() => window.__benji.fp.look > 0.3), 'looked round');
        await page.mouse.up();
      }
      seated = true;
      // (Stopped, nothing's left chosen; busy with a job, the arrows are
      // faded, and pressing one does nothing.)
      assert.ok(!st.stale, 'no arrow left chosen while stopped');
      if (st.busy) {
        assert.deepEqual(st.live, [], 'no arrows while busy with a job');
        const b = await pad('left');
        await page.mouse.click(b.x, b.y);
        faded = await page.evaluate(() => !window.__benji.fp || window.__benji.fp.intent === null);
      } else if (st.go && !st.walker) {
        // (Driving along: nothing to press till you stop -- but ▲, the horn,
        // held up behind a car.)
        assert.deepEqual(st.live, st.honk ? ['go'] : [], 'no buttons while driving along');
      } else if (!st.go) {
        // (Stopped -- at a corner, one block at a time: the way to the job;
        // the way through it shows on the road at once, and it's said.)
        const way = st.hint === 'left' || st.hint === 'right' ? st.hint : 'go';
        const act = st.live.includes(way) ? way : 'go';
        const was = await page.evaluate(() => JSON.stringify(window.__benji.fp?.corner?.out));
        const go = await pad(act);
        await page.mouse.click(go.x, go.y);
        if (!turned && act !== 'go' && !st.walker) {
          turned = await page.evaluate(([w, was]) => {
            const p = window.__benji;
            return !!p.fp?.corner && JSON.stringify(p.fp.corner.out) !== was && window.__said.includes(w);
          }, [act === 'left' ? 'Left!' : 'Right!', was]);
        }
      }
      await page.waitForTimeout(250);
    }
    assert.ok(turned, 'a turn chosen, shown and said');
    assert.ok(faded, 'a press during a job does nothing');
    assert.ok(seated, 'drove it from the driver\'s seat');
    assert.ok(await won(), 'all the garbage picked up');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('lunar lander, Apollo 11: the computer flies down from orbit, hands over, and a landing on clear ground counts', { skip: !chromium, timeout: 120000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/#/lander`);
    // Open to everyone, from the mission list.
    await page.locator('.ll-apollo').click();
    await page.locator('.ll-start[data-start=low]').click();
    await page.waitForFunction(() => window.__lander?.level.apollo);
    const start = await page.evaluate(() => ({ computer: window.__lander.computer, warp: window.__lander.timeScale, alt: window.__lander.L.y }));
    assert.ok(start.computer && start.warp === 16 && start.alt > 15000, JSON.stringify(start));
    assert.match(await page.locator('.ll-warp').textContent(), /16×/);
    // The real voices come in at their moments (listened for from here on).
    await page.evaluate(() => {
      const p = window.__lander;
      const say = p.hooks.voice;
      window.__voices = [];
      p.hooks.voice = (name) => (window.__voices.push(name), say(name));
    });
    // Fast-forward: the computer flies it to Low Gate, then it's yours.
    await page.evaluate(() => window.__lander.setWarp(64));
    await page.waitForFunction(() => !window.__lander.computer, null, { timeout: 90000 });
    const handed = await page.evaluate(() => ({ prog: window.__lander.L.prog, warp: window.__lander.timeScale, msg: window.__lander.message?.text }));
    assert.equal(handed.prog, 66);
    assert.equal(handed.warp, 1);
    assert.match(handed.msg, /boulders/);
    // Set it down gently on clear ground, where Eagle landed.
    await page.evaluate(() => {
      const p = window.__lander;
      const b = p.level.base;
      Object.assign(p.L, { x: (b.x0 + b.x1) / 2, y: b.y + 1.5, vx: 0, vy: -0.6, angle: 0, omega: 0 });
    });
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 15000 });
    assert.match(await page.locator('.dialog h3').textContent(), /Eagle has landed/);
    const voices = await page.evaluate(() => window.__voices);
    for (const v of ['alarm-1202', 'alarm-1201', 'contact-light']) assert.ok(voices.includes(v), `${v} in ${voices}`);
    // ...and each clip decodes.
    const lengths = await page.evaluate(async () => {
      const a = await import('/js/lib/audio.js');
      const names = ['go-for-pdi', 'alarm-1202', 'alarm-1201', 'sixty-seconds', 'thirty-seconds', 'contact-light'];
      return Promise.all(names.map(async (n) => (await a.loadClip(new URL(`/games/lander/audio/a11-${n}.mp3`, location.href).href))?.duration));
    });
    assert.ok(lengths.every((d) => d > 0.8 && d < 6), JSON.stringify(lengths));
    assert.match(await page.locator('.dialog').textContent(), /Fuel left: \d+ s/);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:lander:progress')));
    assert.ok(saved.apollo.low >= 1);
    // Back on the chooser, the stars show.
    await page.locator('.dialog [data-act=levels]').click();
    await page.locator('.ll-start[data-start=low] i').filter({ hasText: '★' }).waitFor();
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('lunar lander: thrust button lifts off, a landing scores, a crash explodes', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=lander]').click();
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__lander);

    // Hold THRUST with a real pointer: the lander leaves the pad.
    const btn = await page.locator('.ll-thrust').boundingBox();
    await page.mouse.move(btn.x + btn.width / 2, btn.y + btn.height / 2);
    await page.mouse.down();
    await page.waitForFunction(() => window.__lander.L.landed === null && window.__lander.L.y > window.__lander.level.startPad.y + 2);
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__lander.input.thrust), false, 'releasing stops the engine');

    // Climb hard: the view keeps the lander below the instrument panel.
    const hidden = await page.evaluate(async () => {
      const p = window.__lander;
      p.L.fuel = p.L.fuelMax;
      p.timeScale = 4;
      p.input.thrust = true;
      let worst = Infinity;
      for (let i = 0; i < 40; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const cam = p.camera();
        const top = p.cssH - (p.L.y + 5.2 - cam.bottom) * cam.scale;
        worst = Math.min(worst, top - p.panelBottom);
      }
      p.input.thrust = false;
      return worst;
    });
    assert.ok(hidden >= 0, `lander stays clear of the panel (${hidden.toFixed(1)} px)`);

    // Pause: the lander holds still mid-air until you tap to carry on.
    await page.locator('[data-act=pause]').click();
    const y0 = await page.evaluate(() => window.__lander.L.y);
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.__lander.L.y), y0, 'frozen while paused');
    assert.ok(await page.locator('.ll-paused:not([hidden])').count());
    await page.locator('.ll-paused').click();
    assert.equal(await page.evaluate(() => window.__lander.paused), false);

    // Let the autopilot fly the rest, fast-forwarded. Top the tank back up
    // first: on a slow test machine the button may have been held a long
    // time, and this test is about landing, not fuel.
    await page.evaluate(async () => {
      const m = await import('/games/lander/engine.js');
      const p = window.__lander;
      p.L.fuel = p.L.fuelMax;
      p.timeScale = 6;
      p.pilot = m.autopilot;
    });
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 60000 });
    assert.match(await page.locator('.dialog h3').textContent(), /landed|landing|piece/i);
    assert.ok(await page.locator('.dialog .ll-score').count());
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:lander:progress')));
    assert.equal(saved.unlocked, 2);
    // Flown with assist on (part of the way): noted on the card and saved,
    // for the A on the level grid.
    assert.ok(await page.locator('.dialog .ll-assisted').count());
    assert.equal(saved.assisted?.['1'], true);
    // "The Eagle has landed" plays (it decodes), until you leave the score card.
    const clip = await page.evaluate(async () => {
      const a = await import('/js/lib/audio.js');
      const buf = await a.loadClip(new URL('/games/lander/audio/eagle-has-landed.mp3', location.href).href);
      return { playing: a.clipCount(), seconds: buf?.duration };
    });
    assert.equal(clip.playing, 1);
    assert.ok(clip.seconds > 14 && clip.seconds < 16, `clip is ${clip.seconds} s`);

    // Fly again (which stops the clip) and crash on purpose.
    await page.evaluate(() => (window.__lander.pilot = null));
    await page.locator('[data-act=replay]').click();
    assert.equal(await page.evaluate(async () => (await import('/js/lib/audio.js')).clipCount()), 0);
    await page.evaluate(() => {
      const p = window.__lander;
      p.L.landed = null;
      p.L.y += 60;
      p.L.vy = -20;
    });
    await page.waitForFunction(() => window.__lander.L.crashed);
    assert.ok(await page.evaluate(() => window.__lander.debris.length > 5 && window.__lander.particles.length > 20), 'fireball and wreckage');
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 10000 });
    assert.match(await page.locator('.dialog h3').textContent(), /Crashed/);
    // Try again: the fly-over replays, with the path just flown (ending in
    // the crash) drawn on it, then the mission starts over.
    await page.locator('[data-act=retry]').click();
    const replay = await page.evaluate(() => {
      const p = window.__lander;
      return { intro: !!p.intro, points: p.lastTry?.path.length, reason: p.lastTry?.reason, landed: p.L.landed };
    });
    assert.ok(replay.intro && replay.points > 1 && /Impact/.test(replay.reason) && replay.landed === 'start', JSON.stringify(replay));
    await page.waitForFunction(() => !window.__lander.intro, null, { timeout: 15000 });

    // Crash again and ask to be shown: the autopilot flies it (fast-forwarded
    // here) and lands, and that doesn't count toward your progress.
    await page.evaluate(() => {
      const p = window.__lander;
      p.L.landed = null;
      p.L.y += 60;
      p.L.vy = -20;
    });
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 10000 });
    await page.locator('[data-act=showme]').click();
    assert.ok(await page.evaluate(() => window.__lander.demo));
    assert.ok(await page.locator('.ll-demo:not([hidden])').count());
    await page.evaluate(() => (window.__lander.timeScale = 6));
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 60000 });
    assert.match(await page.locator('.dialog h3').textContent(), /how it/);
    // Its best flight, exactly as worked out: the same score.
    const planned = await page.evaluate(() => window.__lander.level.best.res.score.total);
    assert.match(await page.locator('.dialog').textContent(), new RegExp(`scored ${planned},`));
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:lander:progress')));
    assert.deepEqual(after, saved);
    await page.locator('[data-act=retry]').click();
    assert.equal(await page.evaluate(() => window.__lander.demo), false);
    assert.equal(await page.locator('.ll-demo:not([hidden])').count(), 0);
    // The level grid: mission 1 marked A (landed with assist), explained.
    await page.locator('[data-act=levels]').click();
    assert.equal(await page.locator('.lvl[data-n="1"] .lvl-badge').textContent(), 'A');
    assert.match(await page.locator('.levels-intro').last().textContent(), /landed with ASSIST on/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('jigsaw: pick a photo, it is saved, pieces snap into place, progress resumes', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    // A test "photo": render a colourful picture to PNG.
    const shot = await browser.newPage({ viewport: { width: 640, height: 480 } });
    await shot.setContent('<body style="margin:0;background:linear-gradient(45deg,#f72585,#4361ee,#4cc9f0)"><h1 style="font:80px sans-serif;color:#fff;margin:150px 60px">Hello!</h1></body>');
    const png = await shot.screenshot();
    await shot.close();

    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=jigsaw]').click();
    await page.locator('.jg-sizes button[data-n="24"]').click();
    await page.locator('input[data-src=gallery]').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png });
    await page.waitForFunction(() => window.__jigsaw && window.__jigsaw.pieces.length > 0);
    const n = await page.evaluate(() => window.__jigsaw.pieces.length);
    assert.ok(n >= 20 && n <= 30, `about 24 pieces (${n})`);

    // Pieces start scrambled and turned (each a random quarter turn, so
    // about three in four -- at least a quarter of them, all but never).
    const turned = await page.evaluate(() => window.__jigsaw.pieces.filter((p) => p.rot !== 0).length);
    assert.ok(turned >= n / 4, `pieces start turned (${turned}/${n})`);

    // A turned piece dropped on its spot doesn't fit; tapping turns it, and
    // once it's the right way up it snaps in.
    const geo = () => page.evaluate(() => {
      const p = window.__jigsaw;
      const piece = p.pieces.find((q) => q.rot !== 0 && !q.placed);
      const idx = p.pieces.indexOf(piece);
      p.order = [...p.order.filter((i) => i !== idx), idx]; // on top
      const at = p.pos(piece);
      const home = p.home(piece);
      const r = p.canvas.getBoundingClientRect();
      return { idx, rot: piece.rot, from: [r.left + at.x + p.pw / 2, r.top + at.y + p.ph / 2], to: [r.left + home.x + p.pw / 2 + 4, r.top + home.y + p.ph / 2 - 3] };
    });
    const drag = await geo();
    await page.mouse.move(...drag.from);
    await page.mouse.down();
    await page.mouse.move(...drag.to, { steps: 8 });
    await page.mouse.up();
    assert.equal(await page.locator('[data-placed]').textContent(), '0', 'turned piece does not fit');
    for (let k = drag.rot; k < 4; k++) {
      await page.mouse.click(...drag.to);
      await page.waitForTimeout(80);
    }
    assert.equal(await page.locator('[data-placed]').textContent(), '1');
    assert.equal(await page.evaluate((i) => window.__jigsaw.pieces[i].placed, drag.idx), true);

    // Two neighbours put together away from their spot (turned the same
    // way) lock into one piece...
    const pair = await page.evaluate(() => {
      const p = window.__jigsaw;
      const a = p.pieces.find((q) => !q.placed && q.col + 1 < p.cols && !p.at(q.row, q.col + 1).placed);
      const b = p.at(a.row, a.col + 1);
      for (const q of [a, b]) {
        q.rot = q.turn = 1;
        p.renderPiece(q);
      }
      p.setCentre(a, p.W * 0.35, p.H * 0.25);
      const want = p.beside(a, b);
      p.setCentre(b, want.x + 50, want.y + 60);
      const ia = p.pieces.indexOf(a);
      const ib = p.pieces.indexOf(b);
      p.order = [...p.order.filter((i) => i !== ia && i !== ib), ia, ib];
      p.dirty = true;
      const r = p.canvas.getBoundingClientRect();
      const cb = p.centre(b);
      return { ia, ib, from: [r.left + cb.x, r.top + cb.y], to: [r.left + want.x + 5, r.top + want.y - 4] };
    });
    await page.mouse.move(...pair.from);
    await page.mouse.down();
    await page.mouse.move(...pair.to, { steps: 8 });
    await page.mouse.up();
    const grouped = await page.evaluate(({ ia, ib }) => {
      const p = window.__jigsaw;
      return p.pieces[ia].group !== 0 && p.pieces[ia].group === p.pieces[ib].group;
    }, pair);
    assert.equal(grouped, true, 'locked together');
    // ...and then drag as one.
    const grab = await page.evaluate(({ ia }) => {
      const p = window.__jigsaw;
      const r = p.canvas.getBoundingClientRect();
      const c = p.centre(p.pieces[ia]);
      return [r.left + c.x, r.top + c.y];
    }, pair);
    await page.mouse.move(...grab);
    await page.mouse.down();
    await page.mouse.move(grab[0] + 40, grab[1] + 30, { steps: 6 });
    await page.mouse.up();
    const together = await page.evaluate(({ ia, ib }) => {
      const p = window.__jigsaw;
      const a = p.pieces[ia];
      const b = p.pieces[ib];
      const want = p.beside(a, b);
      const c = p.centre(b);
      return Math.hypot(c.x - want.x, c.y - want.y);
    }, pair);
    assert.ok(together < 0.5, `still locked together after the drag (${together})`);

    // Pinch with two fingers to zoom the table.
    const box = await page.locator('.jg-screen canvas').boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    const at = (d) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(30) });
    for (const d of [45, 60, 75, 90]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(d) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const zoom = await page.evaluate(() => window.__jigsaw.view.s);
    assert.ok(zoom > 2.5 && zoom < 3.5, `zoomed in about 3x (${zoom})`);
    // ...and back out.
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(90) });
    for (const d of [60, 40, 25]) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(d) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal(await page.evaluate(() => window.__jigsaw.view.s), 1);

    // The clock only counts time you're actually at it: it pauses after
    // 30 seconds without a touch.
    const paused = await page.evaluate(async () => {
      const p = window.__jigsaw;
      p.lastTouch = performance.now() - 31000;
      const t0 = p.time();
      await new Promise((r) => setTimeout(r, 400));
      const still = p.time() === t0 && p.idle();
      p.touch();
      await new Promise((r) => setTimeout(r, 400));
      return still && p.time() > t0;
    });
    assert.equal(paused, true);

    // The picture is hidden; Peek shows it only while held.
    const peekBox = await page.locator('[data-act=peek]').boundingBox();
    await page.mouse.move(peekBox.x + peekBox.width / 2, peekBox.y + peekBox.height / 2);
    await page.mouse.down();
    assert.equal(await page.evaluate(() => window.__jigsaw.peek), true);
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__jigsaw.peek), false);

    // Leave and come back: the photo is saved and the puzzle can be continued.
    await page.locator('[data-act=menu]').click();
    await page.locator('[data-list=photos] .jg-tile').first().waitFor();
    assert.equal(await page.locator('[data-list=photos] .jg-tile').count(), 1);
    await page.locator('.jg-continue button').click();
    await page.waitForFunction(() => window.__jigsaw && window.__jigsaw.placedCount() === 1);

    // Finish it.
    await page.evaluate(() => {
      const p = window.__jigsaw;
      for (const piece of p.pieces) if (!piece.placed) p.place(piece);
    });
    await page.locator('.dialog:not([hidden])').waitFor();
    assert.match(await page.locator('.dialog h3').textContent(), /Puzzle complete/);
    assert.equal(await page.locator('.dialog .jg-chart path').count(), 2, 'a chart of progress over time');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('night driver: two thumbs at once, a fork read right, a wrong turn, game over', { skip: !chromium, timeout: 120000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 412, height: 860 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=night-driver]').click();
    await page.locator('.dialog [data-act=start]').click();

    // Right thumb holds GAS while the left thumb drags the wheel: real
    // multi-touch, through the browser's touch input.
    const gas = await page.locator('.nd-gas').boundingBox();
    const wheel = await page.locator('.nd-steer').boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const g = { x: gas.x + gas.width / 2, y: gas.y + gas.height / 2, id: 1 };
    const w = { x: wheel.x + wheel.width / 2, y: wheel.y + wheel.height / 2, id: 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [g] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [g, w] });
    for (let i = 1; i <= 6; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [g, { ...w, x: w.x + i * 12 }] });
    }
    const held = await page.evaluate(() => ({ ...window.__nightDriver.input }));
    assert.equal(held.gas, true);
    assert.ok(held.steer > 0.5, `steering right (${held.steer})`);
    await page.waitForFunction(() => window.__nightDriver.car.v > 3);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(() => !window.__nightDriver.input.gas && window.__nightDriver.input.steer === 0);

    // Let it drive itself (fast) to the first fork: it reads the sign right.
    await page.evaluate(() => {
      const p = window.__nightDriver;
      p.car.time = 900;
      p.car.x = p.road.center(p.car.z);
      p.autopilot = true;
      p.timeScale = 6;
    });
    await page.waitForFunction(() => window.__nightDriver.road.forks[0]?.side, null, { timeout: 60000 });
    assert.equal(await page.evaluate(() => window.__nightDriver.road.forks[0].side === window.__nightDriver.road.forks[0].safe), true);
    assert.equal(await page.evaluate(() => window.__nightDriver.car.goodCalls), 1);

    // Now take the wrong road: it ends in the hazard the sign warned of.
    const hazard = await page.evaluate(() => {
      const p = window.__nightDriver;
      p.pilotOpts = { wrong: true, speed: 25 }; // (too slow to jump a drawbridge)
      p.road.extend(p.car.z + 6000);
      return p.road.forks[1].hazard;
    });
    await page.waitForFunction(() => window.__nightDriver.car.crashes > 0, null, { timeout: 60000 });
    const { CRASH_LINES } = await import('../games/night-driver/signs.js');
    // (After a fall, the line shows once you hit the bottom.)
    await page.waitForFunction((t) => window.__nightDriver.message?.title === t, CRASH_LINES[hazard][0], { timeout: 30000 });

    // Out of time: coast to a stop and see the score.
    await page.evaluate(() => {
      const p = window.__nightDriver;
      p.autopilot = false;
      p.car.time = 0.5;
    });
    await page.locator('.dialog:not([hidden]) [data-act=again]').waitFor({ timeout: 60000 });
    assert.match(await page.locator('.dialog p').textContent(), /Score \d+/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('car jam: sending a car at a granny costs 2 moves', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`http://localhost:${server.address().port}/#/car-jam/1`);
    await page.waitForFunction(() => window.__carJamPlay);
    await page.evaluate(async () => {
      const p = window.__carJamPlay;
      const { solve } = await import('/games/car-jam/model.js');
      // Make a granny step out in front of every car that leaves the lot.
      let once = true;
      const real = p.mergeBlocked.bind(p);
      p.mergeBlocked = (car) => (once ? ((once = false), 'granny') : real(car));
      const sol = solve(p.m, p.pos, 40000);
      for (const mv of sol.moves) {
        p.tryMove(mv.car, mv.sign);
        if (p.cars[mv.car].mode === 'exit') break;
      }
    });
    await page.waitForFunction(() => window.__carJamPlay.scares === 1);
    assert.equal((await page.locator('[data-penalty]').textContent()).trim(), '+2');
  } finally {
    await browser.close();
    server.close();
  }
});

test('about box: the version history, newest first', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const { readFile: rf } = await import('node:fs/promises');
    const { version } = JSON.parse(await rf(new URL('../package.json', import.meta.url), 'utf8'));
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-act=about]').click();
    // (Drawn once it's open: wait for it.)
    await page.locator('.about-ver h5').first().waitFor();
    const heads = await page.locator('.about-ver h5').allTextContents();
    assert.match(heads[0], new RegExp(`^v${version.replace(/\./g, '\\.')}`));
    assert.match(heads[0], /you have this/);
    assert.equal(heads.at(-1), 'v1.0.0');
    assert.ok(heads.length > 20);
    // How it's grown: every game's size, a week to three months across.
    const rows = page.locator('.hist-row');
    assert.match(await page.locator('.hist-now').innerText(), /MB now, in \d+ games/);
    assert.equal(await rows.count(), 8);
    const strip = page.locator('.hist-scroll');
    const atEnd = () => strip.evaluate((e) => e.scrollWidth - e.clientWidth - e.scrollLeft < 2);
    assert.ok(await atEnd(), 'opens at today');
    for (const width of [700, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.waitForTimeout(200);
      assert.ok(await atEnd(), `still at today, ${width} wide`);
    }
    await page.locator('[data-span="7"]').click();
    assert.ok(await atEnd(), 'and stays there');
    await strip.evaluate((e) => { e.scrollLeft = 0; });
    // (Every other day has its date, back from the last: so the first, or the next.)
    await page.locator('.hist-area text', { hasText: /Oct 1[56]/ }).first().waitFor({ state: 'attached' });
    await strip.click({ position: { x: 3, y: 80 } });
    assert.match(await page.locator('.hist-now').innerText(), /on October 15, in 6 games/);
    // One game: what it's made of.
    await page.locator('#hist-game').selectOption('benji');
    assert.deepEqual(await page.locator('.hist-row span').allTextContents(), ['Its own code and data', 'Its share of shared code', 'Pictures', 'Sounds']);
    await page.locator('#hist-game').selectOption('');
    await rows.last().click(); // (the small ones, one by one)
    assert.ok(await rows.count() > 15);
    await rows.last().click();
    assert.notEqual(await page.locator('#hist-game').inputValue(), '');
    await page.locator('.about [data-act=close]').click();
    assert.equal(await page.locator('.about').count(), 0);
  } finally {
    await browser.close();
    server.close();
  }
});

test('water lab: drag a beaker onto another to pour, and measure the amount asked for', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=water]').click();
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__water);
    assert.match(await page.locator('.wl-goal').textContent(), /Measure exactly \d+/);
    // The lab's in 3D (a canvas of its own under the words); and the water
    // in a glass tipped just a hair stands where it does upright -- the
    // same volume, found by slicing the glass up.
    assert.equal(await page.locator('canvas.wl-3d').count(), 1);
    const tipped = await page.evaluate(() => {
      const lab = window.__water.lab;
      return lab.glasses.map((G) => [0.25, 0.5, 1].map((lvl) => lab.levelIn(G, 0, 0.004, lvl) - (lvl * G.H - G.H / 2)));
    });
    for (const d of tipped.flat()) assert.ok(Math.abs(d) < 1.5, JSON.stringify(tipped));
    // The first pour of a shortest solution, by really dragging a beaker.
    const { from, to } = await page.evaluate(async () => {
      const p = window.__water;
      const { solve } = await import('/games/water/model.js');
      const [i, j] = solve(p.level.caps, p.state, p.level.goal)[0];
      const r = p.canvas.getBoundingClientRect();
      const at = (k) => [r.left + p.slots[k].x, r.top + p.slots[k].y - p.slots[k].h / 2];
      return { from: at(i), to: at(j) };
    });
    await page.mouse.move(...from);
    await page.mouse.down();
    await page.mouse.move(...to, { steps: 10 });
    await page.mouse.up();
    // (Tipped right over to pour, its water lies level in it: lower than
    // the glass's own middle is high.)
    await page.waitForFunction(() => window.__water.anim?.phase === 'pour');
    const lying = await page.evaluate(() => {
      const p = window.__water;
      const G = p.lab.glasses[p.anim.i];
      return { surface: G.plane.constant, middle: G.group.position.y, turn: G.group.rotation.z, H: G.H };
    });
    assert.ok(Math.abs(lying.turn) > 1.5 && Number.isFinite(lying.surface) && Math.abs(lying.surface - lying.middle) < lying.H, JSON.stringify(lying));
    await page.waitForFunction(() => window.__water.moves === 1 && !window.__water.anim);
    // The map of every way the water can go: you're one pour from the start,
    // and the shortest way on is drawn.
    await page.locator('[data-act=map]').click();
    await page.locator('.wl-map').waitFor();
    const map = await page.evaluate(() => {
      const v = window.__waterMap;
      return { states: v.graph.nodes.length, mine: v.mine.length, ahead: v.ahead.length, par: window.__water.level.par, drawn: v.canvas.width > 0 };
    });
    assert.ok(map.states > 2 && map.drawn);
    assert.equal(map.mine, 2, 'start, then here');
    assert.equal(map.ahead, map.par, 'here, and the rest of a shortest way');
    await page.locator('.wl-map [data-act=close]').click();
    assert.equal(await page.locator('.wl-map').count(), 0);
    // The rest of it, one pour at a time.
    const par = await page.evaluate(() => window.__water.level.par);
    for (let k = 1; k < par; k++) {
      await page.evaluate(async () => {
        const p = window.__water;
        const { solve } = await import('/games/water/model.js');
        const [i, j] = solve(p.level.caps, p.state, p.level.goal)[0];
        p.tryPour(i, j);
      });
      await page.waitForFunction((m) => window.__water.moves === m && !window.__water.anim, k + 1);
    }
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 10000 });
    assert.match(await page.locator('.dialog p').textContent(), new RegExp(`${par} pours`));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:water:progress')));
    assert.equal(saved.unlocked, 2);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('tangram: tap a piece to turn it, drag it into place, flip the parallelogram, and finish the house', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    // (Last on the home screen: a link to suggest the next game.)
    assert.equal(await page.locator('a.card.soon').getAttribute('href'), 'https://forms.gle/c4VowgiYLaTZehYG7');
    await page.locator('[data-game=tangram]').click();
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__tangram);
    // Where on the page a point on the board is.
    const at = (pt) => page.evaluate((pt) => {
      const p = window.__tangram;
      const r = p.canvas.getBoundingClientRect();
      const [x, y] = p.toScreen(pt);
      return [r.left + x, r.top + y];
    }, pt);
    // A large triangle, and its place in the roof the fewest turns away.
    const { turns, rot, from, to } = await page.evaluate(() => {
      const p = window.__tangram;
      const piece = p.pieces[0];
      const [best] = p.fig.slots.filter((s) => s.t === 'L').map((s) => ({ s, d: (s.rot - piece.rot + 8) % 8 })).sort((a, b) => a.d - b.d);
      return { turns: best.d, rot: best.s.rot, from: [piece.x, piece.y], to: [best.s.x, best.s.y] };
    });
    assert.ok(turns > 0);
    for (let k = 0; k < turns; k++) {
      await page.mouse.click(...(await at(from)));
      await page.waitForTimeout(200);
    }
    assert.equal(await page.evaluate(() => window.__tangram.pieces[0].rot), rot);
    // Dragged to its place and dropped a little off, it snaps in.
    const a = await at(from);
    const b = await at(to);
    await page.mouse.move(...a);
    await page.mouse.down();
    await page.mouse.move(b[0] + 6, b[1] - 5, { steps: 12 });
    await page.mouse.up();
    assert.ok(await page.evaluate(() => window.__tangram.slotOf(window.__tangram.pieces[0]) >= 0), 'snapped into place');
    // Flip turns the parallelogram over, and back.
    await page.locator('[data-act=flip]').click();
    assert.equal(await page.evaluate(() => window.__tangram.pieces[6].flip), 1);
    await page.locator('[data-act=flip]').click();
    assert.equal(await page.evaluate(() => window.__tangram.pieces[6].flip), 0);
    // Hints put the rest in, one at a time.
    for (let k = 0; k < 6; k++) {
      await page.locator('[data-act=hint]').click();
      await page.waitForFunction(() => !window.__tangram.pieces.some((p) => p.glide));
    }
    assert.equal(await page.evaluate(() => window.__tangram.placed()), 7);
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 10000 });
    assert.match(await page.locator('.dialog p').textContent(), /house, with 6 hints/);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:tangram:progress')));
    assert.equal(saved.unlocked, 2);
    assert.equal(saved.stars[1], 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('morse rain: a cloud of letters; tap the one whose code you hear, and clear the screen', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=morse]').click();
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__morse);
    // The lesson's letters, to hear.
    assert.equal(await page.locator('.mr-key').count(), 5);
    await page.locator('[data-act=start]').click();
    await page.waitForFunction(() => window.__morse.target);
    // Really tap a tile with the letter played (holding the cloud still).
    const at = await page.evaluate(() => {
      const p = window.__morse;
      p.timeScale = 0;
      const tile = p.tiles.find((t) => t.ch === p.target);
      const r = p.canvas.getBoundingClientRect();
      return { x: r.left + tile.x, y: r.top + tile.y, n: p.tiles.length };
    });
    await page.touchscreen.tap(at.x, at.y);
    assert.equal(await page.evaluate(() => window.__morse.right), 1);
    assert.equal(await page.evaluate(() => window.__morse.tiles.length), at.n - 1);
    // The rest, answered.
    await page.evaluate(() => {
      const p = window.__morse;
      p.timeScale = 6;
      setInterval(() => {
        const tile = p.target && p.tiles.find((t) => t.ch === p.target);
        if (tile) p.answer(tile);
      }, 50);
    });
    await page.locator('.dialog:not([hidden]) .stars').waitFor({ timeout: 60000 });
    assert.match(await page.locator('.dialog p').textContent(), /All \d+ cleared/);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:morse:progress')));
    assert.equal(saved.unlocked, 2);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('morse rain, sending: key a letter by tapping, and the cannon shoots it down', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=morse]').click();
    // The Send tab: its own levels.
    await page.locator('.mr-tabs [data-mode=send]').click();
    await page.waitForFunction(() => location.hash === '#/morse/send');
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__morseSend);
    await page.locator('[data-act=start]').click();
    await page.waitForFunction(() => window.__morseSend.tiles.length > 0);
    // Key the lowest tile's letter with the mouse, held for real: a short
    // press for a dit, a long one for a dah.
    const { code, box } = await page.evaluate(async () => {
      const { CODE } = await import('/games/morse/code.js');
      const p = window.__morseSend;
      p.timeScale = 0.2; // (slow the rain while we key)
      const low = p.tiles.slice().sort((a, b) => b.y - a.y)[0];
      const r = p.canvas.getBoundingClientRect();
      return { code: CODE[low.ch], box: { x: r.left + r.width / 2, y: r.top + r.height / 2 } };
    });
    await page.mouse.move(box.x, box.y);
    for (const s of code) {
      await page.mouse.down();
      await page.waitForTimeout(s === '.' ? 70 : 280);
      await page.mouse.up();
      await page.waitForTimeout(90);
    }
    await page.waitForFunction(() => window.__morseSend.hits === 1 || window.__morseSend.shots.length === 1, null, { timeout: 5000 });
    // The rest, fired at for us.
    await page.evaluate(() => {
      const p = window.__morseSend;
      p.timeScale = 4;
      setInterval(() => {
        for (const a of p.tiles) if (!p.shots.some((s) => s.tile === a)) p.fire(a.ch);
      }, 100);
    });
    await page.locator('.dialog:not([hidden]) .stars').waitFor({ timeout: 60000 });
    assert.match(await page.locator('.dialog p').textContent(), /shot down/);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:morse:send-progress')));
    assert.equal(saved.unlocked, 2);
    assert.match(await page.locator('.dialog p').textContent(), /Sent at \d+ wpm/);
    assert.ok(saved.wpm[1] > 0, 'best effective speed kept');
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-arcade:morse:progress')), null, 'listening progress apart');
    // ...and shown on the level's tile.
    await page.evaluate(() => { location.hash = '#/morse/send'; });
    assert.equal(await page.locator('.lvl[data-n="1"] .lvl-note').textContent(), `${saved.wpm[1]} wpm`);
    assert.equal(await page.locator('.lvl[data-n="2"] .lvl-note').count(), 0);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('15: tap tiles to slide them (several at once), solve with hints, and see the walk', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=fifteen]').click();
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__fifteen?.play);
    const tap = async (cell) => {
      const [x, y] = await page.evaluate((c) => {
        const p = window.__fifteen.play;
        const r = p.canvas.getBoundingClientRect();
        const [cx, cy] = p.cellCenter(c);
        return [r.left + cx, r.top + cy];
      }, cell);
      await page.mouse.click(x, y);
    };
    // A tile two along the gap's row: both slide.
    const far = await page.evaluate(() => {
      const p = window.__fifteen.play;
      const g = p.board.indexOf(0);
      const x = g % p.w;
      return x <= p.w - 3 ? g + 2 : g - 2;
    });
    await tap(far);
    assert.equal(await page.evaluate(() => window.__fifteen.play.moves.length), 2);
    assert.equal(await page.locator('[data-moves]').textContent(), '2');
    // The Hint button: the tile to move glows.
    await page.locator('[data-act=hint]').click();
    await page.waitForFunction(() => window.__fifteen.play.glow);
    // Then the hints, home.
    for (let k = 0; k < 40 && !(await page.evaluate(() => window.__fifteen.play.won)); k++) {
      const c = await page.evaluate(() => window.__fifteen.coach().hint());
      await tap(c);
    }
    assert.ok(await page.evaluate(() => window.__fifteen.play.won), 'solved');
    await page.locator('.dialog:not([hidden]) .ff-graph').waitFor({ timeout: 10000 });
    const text = await page.locator('.dialog .ff-stats').textContent();
    assert.match(text, /\d+ moves, best possible \d+|the best possible/);
    assert.match(text, /with a hint/);
    assert.ok((await page.locator('.dialog .stars i.on').count()) <= 2, 'a hint: two stars at most');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:fifteen:progress')));
    assert.equal(saved.unlocked, 2);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('15: a 4x4 level gets its tables from the server, and follows every move exactly', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const tables = [];
    page.on('request', (r) => r.url().includes('tables-4x4') && tables.push(r.url()));
    const base = `http://localhost:${server.address().port}/`;
    await page.goto(base);
    await page.evaluate(() => localStorage.setItem('pocket-arcade:fifteen:progress', JSON.stringify({ unlocked: 11, stars: {} })));
    await page.goto(`${base}#/fifteen/11`);
    await page.waitForFunction(() => window.__fifteen?.play?.w === 4);
    const t0 = Date.now();
    const first = await page.evaluate(() => window.__fifteen.coach().hint());
    assert.ok(Date.now() - t0 < 15000, 'the first hint in good time');
    assert.equal(tables.length, 1, 'the ready-made tables, downloaded');
    // Follow three hints: each one step nearer.
    let c = first;
    for (let k = 0; k < 3; k++) {
      await page.evaluate((cell) => window.__fifteen.play.slide(cell), c);
      c = await page.evaluate(() => window.__fifteen.coach().hint());
    }
    const ds = await page.evaluate(() => window.__fifteen.coach().ds);
    assert.equal(ds.length, 4);
    assert.deepEqual(ds.slice(1), [ds[0] - 1, ds[0] - 2, ds[0] - 3]);
    // One the wrong way: one further.
    const wrong = await page.evaluate((best) => {
      const p = window.__fifteen.play;
      const g = p.board.indexOf(0);
      const near = [g - 1, g + 1, g - 4, g + 4].filter((x) => x >= 0 && x < 16 && (x === g - 4 || x === g + 4 || Math.floor(x / 4) === Math.floor(g / 4)));
      return near.find((x) => x !== best);
    }, c);
    await page.evaluate((cell) => window.__fifteen.play.slide(cell), wrong);
    const after = await page.evaluate(() => window.__fifteen.coach().done());
    assert.equal(Math.abs(after[4] - after[3]), 1);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('15: choose the tiles -- for any level, mid-game too; a photo whose tiles look alike gets numbered', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/#/fifteen`);
    // The level page: the chooser, and each level's size.
    await page.locator('.ff-style[data-style="pic:wheel"]').click();
    assert.equal(await page.locator('.lvl[data-n="1"] .lvl-note').textContent(), '3×2');
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__fifteen?.play);
    assert.equal(await page.evaluate(() => window.__fifteen.play.style.key), 'pic:wheel');
    // Mid-game: the board stays, the tiles change.
    await page.evaluate(() => window.__fifteen.play.slide(window.__fifteen.play.board.indexOf(0) - 1));
    const board = await page.evaluate(() => window.__fifteen.play.board.join());
    await page.locator('[data-act=tiles]').click();
    await page.locator('.ff-sheet .ff-style[data-style="seq:clock"]').click();
    await page.waitForFunction(() => window.__fifteen.play.style.key === 'seq:clock');
    assert.equal(await page.evaluate(() => window.__fifteen.play.board.join()), board);
    // A photo all one colour: every tile alike, so numbered.
    const shot = await browser.newPage({ viewport: { width: 300, height: 200 } });
    await shot.setContent('<body style="margin:0;background:#3a7bd5"></body>');
    const png = await shot.screenshot();
    await shot.close();
    await page.locator('.ff-sheet .ff-add input').setInputFiles({ name: 'sky.png', mimeType: 'image/png', buffer: png });
    await page.waitForFunction(() => window.__fifteen.play.style.kind === 'photo', null, { timeout: 10000 });
    assert.equal(await page.evaluate(() => window.__fifteen.play.alike), true);
    assert.equal(await page.evaluate(() => window.__fifteen.play.labelled), true);
    // Remembered for the next level.
    await page.locator('[data-act=done]').click();
    assert.match(await page.evaluate(() => localStorage.getItem('pocket-arcade:fifteen:style')), /photo:/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('morse rain: letters to work on -- ranked, decaying after each ordinary game (not practice), listening and sending', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const base = `http://localhost:${server.address().port}/`;
    await page.goto(base);
    const weights = { K: 9, Q: 8, Y: 7, G: 6, W: 5, D: 4, R: 3, U: 2, S: 1 };
    await page.evaluate((w) => {
      localStorage.setItem('pocket-arcade:morse:trouble', JSON.stringify(w));
      localStorage.setItem('pocket-arcade:morse:progress', JSON.stringify({ unlocked: 12, stars: {} }));
    }, weights);
    await page.goto(`${base}#/morse`);
    assert.match(await page.locator('.mr-work-btn').textContent(), /K Q Y/);
    await page.locator('.mr-work-btn').click();
    await page.waitForFunction(() => location.hash === '#/morse/work');
    assert.equal(await page.locator('.mr-trouble li').count(), 9);
    assert.equal(await page.locator('.mr-trouble li.top').count(), 7);
    assert.match(await page.locator('.mr-practise').textContent(), /K Q Y G W D R/);
    // Practice: just those seven.
    await page.locator('.mr-practise').click();
    await page.waitForFunction(() => window.__morse?.spec.practice);
    const letters = await page.evaluate(() => window.__morse.tiles.map((t) => t.ch));
    assert.ok(letters.every((ch) => 'KQYGWDR'.includes(ch)), letters.join(''));
    await page.locator('[data-act=start]').click();
    // Play it through: find each at once.
    await page.evaluate(async () => {
      const p = window.__morse;
      p.timeScale = 4;
      for (let k = 0; k < 600 && !p.over; k++) {
        await new Promise((r) => setTimeout(r, 50));
        const t = p.target && p.tiles.find((x) => x.ch === p.target);
        if (t) p.answer(t);
      }
    });
    await page.locator('.dialog:not([hidden]) [data-act=work]').waitFor({ timeout: 20000 });
    assert.match(await page.locator('.dialog h3').textContent(), /Practice done/);
    // Practice changes nothing: it only drills the hardest.
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:morse:trouble'))), weights);
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-arcade:morse:listen-stats')), null);
    // An ordinary level does: every old weight fades by 0.9 (found at once:
    // no new points).
    await page.goto(`${base}#/morse/1`);
    await page.waitForFunction(() => window.__morse?.spec.n === 1);
    await page.locator('[data-act=start]').click();
    await page.evaluate(async () => {
      const p = window.__morse;
      p.timeScale = 4;
      for (let k = 0; k < 600 && !p.over; k++) {
        await new Promise((r) => setTimeout(r, 50));
        const t = p.target && p.tiles.find((x) => x.ch === p.target);
        if (t) p.answer(t);
      }
    });
    await page.locator('.dialog:not([hidden]) .stars').waitFor({ timeout: 20000 });
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:morse:trouble')));
    for (const [ch, w] of Object.entries(weights)) assert.ok(Math.abs(after[ch] - w * 0.9) < 0.01, `${ch}: ${after[ch]}`);
    const stats = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:morse:listen-stats')));
    assert.equal(stats.games, 1);
    // Sending has its own list, and its own practice.
    await page.evaluate(() => localStorage.setItem('pocket-arcade:morse:send-trouble', JSON.stringify({ X: 6, Z: 5, B: 4 })));
    await page.goto(`${base}#/morse/send`);
    assert.match(await page.locator('.mr-work-btn').textContent(), /X Z B/);
    await page.locator('.mr-work-btn').click();
    await page.waitForFunction(() => location.hash === '#/morse/send/work');
    assert.match(await page.locator('.levels-intro').first().textContent(), /reached the ground/);
    await page.locator('.mr-practise').click();
    await page.waitForFunction(() => window.__morseSend?.spec.practice);
    assert.ok((await page.evaluate(() => window.__morseSend.queue.concat(window.__morseSend.tiles.map((t) => t.ch)))).every((ch) => 'XZB'.includes(ch)));
    // No unlocking from practice.
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:morse:progress')).unlocked), 12);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('jigsaw: patterns from the shared library -- each a puzzle, the same again when resumed', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 412, height: 915 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/#/jigsaw`);
    await page.locator('.jg-sizes button[data-n="24"]').click();
    const tiles = page.locator('[data-list=patterns] .jg-tile');
    await tiles.first().waitFor();
    assert.equal(await tiles.count(), 9);
    await page.locator('[data-list=patterns] [data-pattern=wheel]').click();
    await page.waitForFunction(() => window.__jigsaw && window.__jigsaw.pieces.length > 0, null, { timeout: 20000 });
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:jigsaw:current') || 'null'));
    // Back to the menu (saved), and resume: the same pattern, drawn again.
    await page.locator('[data-act=menu]').click();
    const first = await saved();
    assert.match(first.id, /^pattern:wheel:\d+$/);
    await page.locator('.jg-continue button').click();
    await page.waitForFunction(() => window.__jigsaw && window.__jigsaw.pieces.length > 0, null, { timeout: 20000 });
    await page.locator('[data-act=menu]').click();
    assert.equal((await saved()).id, first.id);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('elevator operator: tap a shaft to send a lift, deliver everyone, scored against the dispatcher', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=elevator]').click();
    await page.locator('.lvl[data-n="1"]').click();
    await page.locator('[data-act=start]').click();
    await page.waitForFunction(() => window.__elevator && !window.__elevator.paused);

    // The first day has one lift. Tap its shaft at the 5th floor: that's where it goes.
    // (The game's own canvas: the building in 3D and the sky are under it.)
    const box = await page.locator('.stage canvas').last().boundingBox();
    const at = await page.evaluate(() => {
      const t = window.__elevator.towers[0];
      return { x: t.ox + t.shaftX[0] + t.shaftW / 2, y: t.rowY(5) + t.rowH / 2, lifts: t.sim.cars.length };
    });
    assert.equal(at.lifts, 1);
    await page.touchscreen.tap(box.x + at.x, box.y + at.y);
    assert.equal(await page.evaluate(() => window.__elevator.sim.cars[0].target), 5);
    await page.waitForFunction(() => window.__elevator.sim.cars[0].pos > 1.5);

    // Pause holds the clock.
    await page.locator('[data-act=pause]').click();
    const t0 = await page.evaluate(() => window.__elevator.sim.t);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__elevator.sim.t), t0);
    await page.locator('.pause-card').click();

    // Someone walks in from their office, presses the button and waits.
    await page.evaluate(() => (window.__elevator.timeScale = 8));
    await page.waitForFunction(() => [...window.__elevator.towers[0].people.values()].some((v) => v.mode === 'wait'), null, { timeout: 30000 });

    // A finger sliding up the shaft is no swipe: the stops lined up are
    // kept, and the floor it came down on is one more, after them.
    await page.evaluate(() => (window.__elevator.timeScale = 1));
    const sw = await page.evaluate(() => {
      const p = window.__elevator;
      const t = p.towers[0];
      const car = p.sim.cars[0];
      const here = p.sim.floorOf(car);
      const n = p.sim.floors;
      const far = here < n / 2 ? n - 1 : 0;
      const mid = far ? far - 1 : 1;
      const press = far ? far - 2 : 2;
      p.sim.request(0, far);
      p.sim.request(0, mid);
      return { x: t.ox + t.shaftX[0] + t.shaftW / 2, y: t.rowY(press) + t.rowH / 2, far, mid, press };
    });
    await page.mouse.move(box.x + sw.x, box.y + sw.y);
    await page.mouse.down();
    await page.mouse.move(box.x + sw.x, box.y + sw.y - 60, { steps: 6 });
    await page.mouse.up();
    const went = await page.evaluate(() => {
      const car = window.__elevator.sim.cars[0];
      return [car.target, ...car.queue];
    });
    assert.deepEqual(went, [sw.far, sw.mid, sw.press], 'nothing lined up is lost');

    // Run the rest fast, sending the lifts the way a player would (one stop
    // at a time, by hand rather than on autopilot), until everyone's there.
    await page.evaluate(async () => {
      const m = await import('/games/elevator/engine.js');
      const p = window.__elevator;
      p.timeScale = 30;
      window.__drive = setInterval(() => m.dispatch(p.sim), 20);
    });
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 40000 });
    await page.evaluate(() => clearInterval(window.__drive));
    const text = await page.locator('.dialog').innerText();
    assert.match(text, /Average trip\s+\d+ s\s+\d+ s/);
    assert.match(text, /Median trip/);
    assert.match(text, /RMS trip\s+\d+ s\s+\d+ s/);
    assert.match(text, /RMS trip over yours: \d+%/);
    assert.ok(await page.locator('.dialog .el-hist rect').count(), 'a histogram of trip times');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:elevator:progress')));
    assert.equal(saved.unlocked, 2);

    // Watch the dispatcher run the same level.
    await page.locator('[data-act=watch]').click();
    assert.ok(await page.evaluate(() => !!window.__elevator.autopilot));
    await page.evaluate(() => (window.__elevator.timeScale = 40));
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 40000 });
    assert.match(await page.locator('.dialog h3').textContent(), /computer/i);

    // Level 17: two towers, apartments and offices, four lifts.
    await page.evaluate(() => localStorage.setItem('pocket-arcade:elevator:progress', JSON.stringify({ unlocked: 17, stars: {} })));
    await page.goto(`http://localhost:${server.address().port}/#/elevator/17`);
    await page.reload();
    await page.locator('[data-act=start]').click();
    await page.waitForFunction(() => window.__elevator && window.__elevator.towers.length === 2 && !window.__elevator.paused);
    const twin = await page.evaluate(() => {
      const t = window.__elevator.towers[1];
      return { x: t.ox + t.shaftX[0] + t.shaftW / 2, y: t.oy + t.rowY(4) + t.rowH / 2, types: window.__elevator.towers.map((q) => q.B.type) };
    });
    assert.deepEqual(twin.types, ['residential', 'office']);
    await page.touchscreen.tap(box.x + twin.x, box.y + twin.y);
    assert.equal(await page.evaluate(() => window.__elevator.day.sims[1].cars[0].target), 4, 'the office tower\'s lift A');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('trial bike: gas and lean with two thumbs, a crash and the tap that goes again, the finish scored against par', { skip: !chromium, timeout: 120000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    // (Credited to whoever contributed it, on its card and its course list.)
    assert.equal(await page.locator('[data-game=trial-bike] .credit-link').getAttribute('data-href'), 'https://github.com/garnett-ui');
    await page.locator('[data-game=trial-bike] .card-title').click();
    assert.match(await page.locator('.levels-credit').textContent(), /Contributed by Garnett Callis/);
    assert.equal(await page.locator('.levels-credit a').getAttribute('href'), 'https://github.com/garnett-ui');
    await page.locator('.lvl[data-n="1"]').click();
    // (The course is test-ridden in a worker first.)
    await page.waitForFunction(() => window.__trialBike, null, { timeout: 30000 });
    const level = await page.evaluate(() => ({ par: window.__trialBike.level.par, checked: window.__trialBike.level.checked, flags: window.__trialBike.level.flags.length }));
    assert.ok(level.checked && level.par > 5, `course 1 was ridden by the computer (par ${level.par})`);

    // Right thumb holds GAS while the left thumb drags back: the bike moves
    // off, nose up. Real multi-touch, through the browser's touch input.
    const gas = await page.locator('.tb-gas').boundingBox();
    const lean = await page.locator('.tb-lean').boundingBox();
    const cdp = await page.context().newCDPSession(page);
    const g = { x: gas.x + gas.width / 2, y: gas.y + gas.height / 2, id: 1 };
    const l = { x: lean.x + lean.width / 2, y: lean.y + lean.height / 2, id: 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [g] });
    await page.waitForFunction(() => window.__trialBike.B.vx > 2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [g, l] });
    for (let i = 1; i <= 6; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [g, { ...l, x: l.x - i * 14 }] });
    }
    const held = await page.evaluate(() => ({ ...window.__trialBike.input }));
    assert.equal(held.gas, true);
    assert.ok(held.lean > 0.5, `leaning back (${held.lean})`);
    await page.waitForFunction(() => window.__trialBike.B.angle > 0.2 && window.__trialBike.B.front === null, null, { timeout: 5000 });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForFunction(() => !window.__trialBike.input.gas && window.__trialBike.input.lean === 0);

    // Pause: the bike holds still until you tap to carry on.
    await page.locator('[data-act=pause]').click();
    const x0 = await page.evaluate(() => window.__trialBike.B.x);
    await page.waitForTimeout(400);
    assert.equal(await page.evaluate(() => window.__trialBike.B.x), x0, 'frozen while paused');
    assert.ok(await page.locator('.tb-paused:not([hidden])').count());
    await page.locator('.tb-paused').click();
    assert.equal(await page.evaluate(() => window.__trialBike.paused), false);

    // Tip it onto its helmet: a crash. The clock keeps running, the first
    // touch on the stage goes again from the start (no flag passed yet).
    await page.evaluate(() => {
      const p = window.__trialBike;
      p.B.angle = Math.PI;
      p.B.y += 2;
    });
    await page.waitForFunction(() => window.__trialBike.waiting, null, { timeout: 10000 });
    const crashed = await page.evaluate(() => ({ crashes: window.__trialBike.crashes, msg: window.__trialBike.message?.text, time: window.__trialBike.time }));
    assert.equal(crashed.crashes, 1);
    assert.match(crashed.msg, /HANDLEBARS/);
    assert.ok(await page.locator('.tb-showme:not([hidden])').count(), 'offered a demo');
    await page.locator('.stage').dispatchEvent('pointerdown');
    const again = await page.evaluate(() => ({ waiting: window.__trialBike.waiting, x: window.__trialBike.B.x, time: window.__trialBike.time, crashed: window.__trialBike.B.crashed }));
    assert.ok(!again.waiting && !again.crashed && again.x < 6 && again.time >= crashed.time, JSON.stringify(again));

    // Let the computer rider ride the rest, fast-forwarded: the finish card
    // scores against par, notes the crash, and saves progress and the time.
    await page.evaluate(async () => {
      const m = await import('/games/trial-bike/engine.js');
      const p = window.__trialBike;
      p.timeScale = 6;
      p.pilot = (level, B) => m.rider(level, B, level.pace);
    });
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 60000 });
    assert.match(await page.locator('.dialog h3').textContent(), /Made it|Over the line|Clean ride/);
    assert.match(await page.locator('.dialog p').textContent(), /par .*1 crash/s);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:trial-bike:progress')));
    assert.equal(saved.unlocked, 2);
    assert.ok(saved.stars['1'] >= 1 && saved.stars['1'] <= 2, 'one crash caps it at two stars');
    assert.ok(saved.times['1'] > 5, 'best time saved');

    // Ride again, crash, and ask to be shown: the computer rider does the
    // course (fast-forwarded here), and that doesn't count toward progress.
    await page.evaluate(() => (window.__trialBike.pilot = null));
    await page.locator('[data-act=replay]').click();
    await page.evaluate(() => {
      const p = window.__trialBike;
      p.B.angle = Math.PI;
      p.B.y += 2;
    });
    await page.waitForFunction(() => window.__trialBike.waiting, null, { timeout: 10000 });
    await page.locator('.tb-showme').dispatchEvent('pointerdown');
    assert.ok(await page.evaluate(() => window.__trialBike.demo));
    assert.ok(await page.locator('.tb-demo:not([hidden])').count());
    await page.evaluate(() => (window.__trialBike.timeScale = 6));
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 60000 });
    assert.match(await page.locator('.dialog h3').textContent(), /how it/);
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:trial-bike:progress')));
    assert.deepEqual(after, saved);
    await page.locator('[data-act=retry]').click();
    assert.equal(await page.evaluate(() => window.__trialBike.demo), false);
    // The course grid shows the best time under course 1.
    await page.locator('[data-act=levels]').click();
    assert.match(await page.locator('.lvl[data-n="1"] .lvl-note').textContent(), /\d+\.\d s/);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('crystal cave: aim with a drag and fire, a roof cleared scored against par, and a cave-in', { skip: !chromium, timeout: 120000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.locator('[data-game=crystal-cave] .card-title').click();
    // The level list first.
    await page.locator('.lvl[data-n="1"]').waitFor();
    assert.equal(await page.locator('.lvl').first().getAttribute('data-n'), '1');
    await page.locator('.lvl[data-n="1"]').click();
    // (The roof is cleared by the computer miner in a worker first.)
    await page.waitForFunction(() => window.__crystalCave, null, { timeout: 30000 });
    const level = await page.evaluate(() => ({ n: window.__crystalCave.level.n, par: window.__crystalCave.level.par, checked: window.__crystalCave.level.checked }));
    assert.equal(level.n, 1);
    assert.ok(level.checked && level.par > 0, `level 1 was cleared by the computer miner (par ${level.par})`);

    // The first touch only puts the tip away; then a thumb drags to the left
    // to aim, and lets go to fire. Real touch, through the browser's input.
    await page.touchscreen.tap(195, 500);
    assert.ok(await page.locator('.tip[hidden]').count(), 'the tip is put away');
    assert.equal(await page.evaluate(() => window.__crystalCave.game.shots), 0, 'the first touch fired nothing');
    assert.equal(await page.evaluate(() => window.__crystalCave.aim), 0);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: 500, id: 1 }] });
    for (let i = 1; i <= 5; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195 - i * 15, y: 500, id: 1 }] });
    }
    const aim = await page.evaluate(() => window.__crystalCave.aim);
    assert.ok(aim < 0, `aimed to the left (${aim})`);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.equal(await page.evaluate(() => window.__crystalCave.game.shots), 1, 'letting go fired');

    // A roof that falls to one shot: two of a colour, and a third fired
    // straight up beside them. All three shatter, and the roof is clear --
    // in two shots, under par: three stars.
    await page.waitForFunction(() => window.__crystalCave.ready, null, { timeout: 10000 });
    await page.evaluate(() => {
      const p = window.__crystalCave;
      const row = (s) => [...s].map((ch) => (ch === '.' ? null : { kind: 'gem', colour: Number(ch) }));
      p.game.cells = [row('..00....')];
      p.shown = p.game.cells;
      p.game.loaded = { kind: 'gem', colour: 0 };
      p.game.next = { kind: 'gem', colour: 0 };
      p.game.cart = 10;
      p.fire(0);
    });
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 10000 });
    assert.equal(await page.evaluate(() => window.__crystalCave.outcome), 'cleared');
    assert.equal(await page.locator('.dialog h3').textContent(), 'Roof cleared!');
    assert.match(await page.locator('.dialog').innerText(), new RegExp(`2 shots.*${level.par - 2} under par`, 's'));
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:crystal-cave:progress')));
    assert.ok(saved.unlocked >= 2);
    assert.equal(saved.stars['1'], 3);
    assert.equal(saved.shots['1'], 2);

    // On to level 2.
    await page.locator('[data-act=next]').click();
    await page.waitForFunction(() => window.__crystalCave?.level.n === 2, null, { timeout: 30000 });
    assert.match(page.url(), /#\/crystal-cave\/2$/);

    // A cave-in: the roof crept all but down to the line, and a crystal that
    // matches nothing sticks under it and crosses it.
    await page.evaluate(() => {
      const p = window.__crystalCave;
      const row = (s) => [...s].map((ch) => (ch === '.' ? null : { kind: 'gem', colour: Number(ch) }));
      p.game.cells = [row('...0....')];
      p.shown = p.game.cells;
      p.game.loaded = { kind: 'gem', colour: 1 };
      p.game.next = { kind: 'gem', colour: 1 };
      p.game.shift = 11;
      p.shift = 11;
      p.fire(0);
    });
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 10000 });
    assert.equal(await page.locator('.dialog h3').textContent(), 'Cave-in!');
    assert.equal(await page.evaluate(() => window.__crystalCave.outcome), 'cavein');
    assert.ok(await page.locator('.dialog [data-act=showme]').count(), 'offered a demo');
    await page.locator('.dialog [data-act=retry]').click();
    assert.ok(await page.locator('.dialog[hidden]').count());
    assert.equal(await page.evaluate(() => window.__crystalCave.game.shots), 0, 'a fresh go');

    // SHOW ME: the computer miner clears the roof (fast-forwarded here) in
    // par, and that doesn't count toward progress.
    await page.evaluate(() => {
      const p = window.__crystalCave;
      p.timeScale = 8;
      p.showMe();
    });
    await page.locator('.dialog:not([hidden])').waitFor({ timeout: 60000 });
    assert.equal(await page.locator('.dialog h3').textContent(), 'That’s how it’s done');
    const par2 = await page.evaluate(() => window.__crystalCave.level.par);
    assert.match(await page.locator('.dialog').innerText(), new RegExp(`cleared the roof in ${par2} shots`));
    const after = await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:crystal-cave:progress')));
    assert.deepEqual(after, saved);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('the chopping game: a big surprise -- free once the ice over it is gone, the chunks out in the corners falling away by themselves', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/`);
    await page.evaluate(() => localStorage.setItem('pocket-arcade:chop:level', '11'));
    await page.goto(`http://localhost:${server.address().port}/#/chop`);
    // (Its picture loaded, and which chunks it's under worked out.)
    await page.waitForFunction(() => window.__chop?.fitted);
    const box = await page.locator('canvas.board').boundingBox();
    const r = await page.evaluate(() => {
      const p = window.__chop;
      const c = p.lv.chunks;
      return { over: c.filter((k) => k.need).length, corners: c.filter((k) => !k.need).length, wide: (p.s * 0.9) / (p.W * 1) };
    });
    assert.ok(r.corners > 0 && r.over > 0, `some chunks over it, some not (${JSON.stringify(r)})`);
    assert.ok(r.wide > 0.7, `big on the screen: ${r.wide.toFixed(2)} of its width`);
    // Chop just the ice over it.
    for (let k = 0; k < 6 && (await page.evaluate(() => window.__chop.freedAt === null)); k++) {
      const spots = await page.evaluate(() => window.__chop.lv.chunks.map((c, i) => c.need && window.__chop.screenOf(i)).filter(Boolean));
      for (const [x, y] of spots) await page.mouse.click(box.x + x, box.y + y);
    }
    const after = await page.evaluate(() => ({ free: window.__chop.freedAt !== null, left: window.__chop.lv.chunks.filter((c) => c.hp > 0).length, falling: window.__chop.shards.length }));
    assert.deepEqual({ free: after.free, left: after.left }, { free: true, left: 0 }, 'free, and the rest of the block gone');
    assert.ok(after.falling >= r.corners, 'the corners falling away');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('color me: a coloring-book page -- scribble inside the lines with any crayon, rub out, undo; every part coloured in, it\'s done', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/#/color-me`);
    await page.locator('.cm-tile').first().waitFor();
    assert.equal(await page.locator('.cm-tile').count(), 100);
    assert.equal(await page.locator('.cm-tile.done').count(), 0);
    // The whole screen, and back; it stays on from the page of pictures to
    // a picture.
    const full = page.locator('[data-act=full]:visible');
    await full.click();
    await page.waitForFunction(() => document.fullscreenElement);
    assert.equal(await full.getAttribute('aria-label'), 'Leave full screen');
    await page.locator('.cm-tile[data-k="2"]').click();
    await page.waitForFunction(() => window.__colorme?.P);
    assert.equal(await page.evaluate(() => Boolean(document.fullscreenElement)), true);
    assert.equal(await full.getAttribute('aria-pressed'), 'true');
    await full.click();
    await page.waitForFunction(() => !document.fullscreenElement);
    assert.equal(await full.getAttribute('aria-label'), 'Full screen');
    // The crayons: the picture's own, big, then a few more, small; the eraser.
    const { own, more } = await page.evaluate(() => ({ own: window.__colorme.P.crayons.filter((c) => c.own).length, more: window.__colorme.P.crayons.filter((c) => !c.own).length }));
    assert.ok(own >= 3 && more >= 1 && more <= 4, `${own} + ${more}`);
    assert.equal(await page.locator('.cm-own .cm-swatch').count(), own);
    assert.equal(await page.locator('.cm-more .cm-swatch.extra').count(), more);
    assert.equal(await page.locator('.cm-swatch.eraser').count(), 1);
    assert.equal(await page.locator('.cm-swatch.on').count(), 1, 'one picked');
    assert.equal(await page.locator('[data-act=undo]').isDisabled(), true);
    // A scribble with one of the others, over the biggest part's middle and
    // well past it: just that part gets coloured.
    await page.locator('.cm-more .cm-swatch').first().click();
    const box = await page.locator('canvas.board').boundingBox();
    const spot = await page.evaluate(() => {
      const pl = window.__colorme;
      const P = pl.P;
      let id = -1;
      P.parts.forEach((A, i) => { if (!A.ink && (id < 0 || A.size > P.parts[id].size)) id = i; });
      const A = P.parts[id];
      const cx = (A.x0 + A.x1) / 2;
      const cy = (A.y0 + A.y1) / 2;
      let best = Infinity;
      let at = 0;
      for (let j = 0; j < P.n * P.n; j++) {
        if (P.part[j] !== id || P.line[j]) continue;
        const d = (j % P.n - cx) ** 2 + (Math.floor(j / P.n) - cy) ** 2;
        if (d < best) [best, at] = [d, j];
      }
      return { id, xy: pl.toScreen(at % P.n, Math.floor(at / P.n)) };
    });
    await page.mouse.move(box.x + spot.xy[0], box.y + spot.xy[1]);
    await page.mouse.down();
    await page.mouse.move(box.x + spot.xy[0] + 30, box.y + spot.xy[1] + 10, { steps: 4 });
    await page.mouse.move(box.x + box.width - 2, box.y + spot.xy[1] + 10, { steps: 8 });
    await page.mouse.up();
    const painted = () => page.evaluate((id) => {
      const P = window.__colorme.P;
      let mine = 0;
      let other = 0;
      for (let i = 0; i < P.n * P.n; i++) if (P.paint[i] >= 0) (P.part[i] === id ? mine++ : other++);
      return { mine, other };
    }, spot.id);
    const p1 = await painted();
    assert.ok(p1.mine > 0 && p1.other === 0, JSON.stringify(p1));
    assert.equal(await page.locator('[data-act=undo]').isDisabled(), false);
    // Rubbed out a bit, then undone, and undone again: nothing.
    await page.locator('.cm-swatch.eraser').click();
    await page.mouse.move(box.x + spot.xy[0], box.y + spot.xy[1]);
    await page.mouse.down();
    await page.mouse.up();
    assert.ok((await painted()).mine < p1.mine, 'rubbed out');
    await page.locator('[data-act=undo]').click();
    assert.equal((await painted()).mine, p1.mine);
    await page.locator('[data-act=undo]').click();
    assert.equal((await painted()).mine, 0);
    assert.equal(await page.locator('[data-act=undo]').isDisabled(), true);
    // The lines off (and kept off).
    await page.locator('[data-act=lines]').click();
    assert.equal(await page.locator('[data-act=lines]').getAttribute('aria-pressed'), 'false');
    assert.equal(await page.evaluate(() => window.__colorme.P.lines), false);
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-arcade:color-me:lines')), 'false');
    // Two fingers spread apart: zoomed in -- and no colour put on by them.
    await page.evaluate(({ x, y }) => {
      const c = document.querySelector('canvas.board');
      const r = c.getBoundingClientRect();
      const ev = (type, id, dx) => c.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: r.left + x + dx, clientY: r.top + y, bubbles: true, cancelable: true, pointerType: 'touch' }));
      ev('pointerdown', 11, -20);
      ev('pointerdown', 12, 20);
      for (let k = 1; k <= 10; k++) {
        ev('pointermove', 11, -20 - k * 8);
        ev('pointermove', 12, 20 + k * 8);
      }
      ev('pointerup', 11, -100);
      ev('pointerup', 12, 100);
    }, { x: spot.xy[0], y: spot.xy[1] });
    assert.ok(await page.evaluate(() => window.__colorme.zoom) > 2.5);
    assert.equal((await painted()).mine, 0);
    assert.equal(await page.locator('[data-act=undo]').isDisabled(), true);
    // And out.
    await page.evaluate(() => window.__colorme.view(3));
    await page.locator('[data-act=zoomout]').waitFor();
    await page.locator('[data-act=zoomout]').click();
    assert.equal(await page.evaluate(() => window.__colorme.zoom), 1);
    // The picture in the corner held down: its own colours on the page; let
    // go: back to yours (nothing coloured by it).
    const ref = await page.locator('[data-act=peek]').boundingBox();
    await page.mouse.move(ref.x + ref.width / 2, ref.y + ref.height / 2);
    await page.mouse.down();
    assert.equal(await page.evaluate(() => window.__colorme.peeking), true);
    assert.ok(await page.locator('.cm-ref.on').count());
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__colorme.peeking), false);
    assert.equal((await painted()).mine, 0);
    // The magic crayon: no crayons to pick; a finger down on a part colours
    // it its own colour.
    await page.locator('[data-act=mode]').click();
    await page.locator('.cm-modes [data-mode=magic]').click();
    // (The crayons gone, the picture's resized -- a frame or two later.)
    const settle = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50)))));
    await settle();
    assert.equal(await page.locator('.cm-modes').isVisible(), false);
    assert.equal(await page.locator('.cm-modes [data-mode=magic]').getAttribute('aria-checked'), 'true');
    assert.equal(await page.locator('.cm-swatches').isVisible(), false);
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-arcade:color-me:mode')), '"magic"');
    const box2 = await page.locator('canvas.board').boundingBox();
    const at = await page.evaluate((id) => window.__colorme.toScreen(...(() => {
      const P = window.__colorme.P;
      for (let j = 0; j < P.n * P.n; j++) if (P.part[j] === id && !P.line[j] && P.part[j + 3] === id && P.part[j + 3 * P.n] === id && P.part[j - 3] === id) return [j % P.n, Math.floor(j / P.n)];
      return [0, 0];
    })()), spot.id);
    await page.mouse.move(box2.x + at[0], box2.y + at[1] + 2);
    await page.mouse.down();
    await page.mouse.move(box2.x + at[0] + 3, box2.y + at[1] + 3, { steps: 2 });
    await page.mouse.up();
    const magic = await page.evaluate((id) => {
      const P = window.__colorme.P;
      const want = P.crayons.findIndex((c) => c.own && c.hex === P.colors[P.parts[id].color].hex);
      const got = new Set();
      for (let i = 0; i < P.n * P.n; i++) if (P.paint[i] >= 0) got.add(P.paint[i]);
      return { want, got: [...got] };
    }, spot.id);
    assert.ok(magic.want >= 0);
    assert.deepEqual(magic.got, [magic.want]);
    await page.locator('[data-act=undo]').click();
    assert.equal((await painted()).mine, 0);
    // A stroke across a line into another part the same colour colours that
    // one too (and one undo takes both back); not the parts in between.
    const pair = await page.evaluate(() => {
      const pl = window.__colorme;
      const P = pl.P;
      const { n, part, parts } = P;
      const ok = (a) => a >= 0 && !parts[a].ink && !parts[a].paper;
      for (let y = 4; y < n - 4; y += 3) {
        for (let x = 4; x < n - 30; x++) {
          const a = part[y * n + x];
          if (!ok(a) || P.line[y * n + x]) continue;
          for (let k = 2; k < 30; k++) {
            const b = part[y * n + x + k];
            if (b === a) break;
            if (ok(b) && parts[b].color === parts[a].color && !P.line[y * n + x + k]) {
              return { a, b, from: pl.toScreen(x - 1, y), to: pl.toScreen(x + k + 1, y) };
            }
          }
        }
      }
      return null;
    });
    assert.ok(pair, 'two parts the same colour, side by side');
    await page.mouse.move(box2.x + pair.from[0], box2.y + pair.from[1]);
    await page.mouse.down();
    await page.mouse.move(box2.x + pair.to[0], box2.y + pair.to[1], { steps: 8 });
    await page.mouse.up();
    const across = await page.evaluate(({ a, b }) => {
      const P = window.__colorme.P;
      const got = new Set();
      for (let i = 0; i < P.n * P.n; i++) if (P.paint[i] >= 0) got.add(P.part[i]);
      return { got: [...got], undos: window.__colorme.undos.length };
    }, pair);
    assert.deepEqual(across.got.sort(), [pair.a, pair.b].sort());
    await page.locator('[data-act=undo]').click();
    assert.equal((await painted()).mine, 0);
    // Down on nothing at all, out of reach of any part: nothing; scraping
    // round, the first part still to colour it comes near is the one.
    const scrape = await page.evaluate(async () => {
      const m = await import('/games/color-me/model.js');
      const pl = window.__colorme;
      const c = pl.canvas || document.querySelector('canvas.board');
      const W = c.clientWidth;
      const H = c.clientHeight;
      for (let sy = 4; sy < H - 4; sy += 6) {
        for (let sx = 4; sx < W - 4; sx += 6) {
          const [x, y] = pl.toPic(sx, sy);
          if (m.magicPart(pl.P, x, y, pl.reach()) < 0) return { at: [sx, sy] };
        }
      }
      return null;
    });
    assert.ok(scrape, "somewhere out of reach of any part");
    {
      await page.mouse.move(box2.x + scrape.at[0], box2.y + scrape.at[1]);
      await page.mouse.down();
      assert.equal((await painted()).mine, 0, 'nothing near: nothing');
      await page.mouse.move(box2.x + pair.from[0], box2.y + pair.from[1], { steps: 12 });
      await page.mouse.up();
      assert.ok((await painted()).mine > 0, 'came near one: coloured');
      await page.locator('[data-act=undo]').click();
    }
    assert.equal((await painted()).mine, 0);
    // Start again: a clean page; undo, and it's back.
    await page.mouse.move(box2.x + at[0], box2.y + at[1] + 2);
    await page.mouse.down();
    await page.mouse.up();
    assert.ok((await painted()).mine > 0);
    await page.locator('[data-act=clear]').click();
    assert.equal((await painted()).mine, 0);
    await page.locator('[data-act=undo]').click();
    assert.ok((await painted()).mine > 0);
    await page.locator('[data-act=undo]').click();
    assert.equal((await painted()).mine, 0);
    // Baby mode: a tap -- even just off a part, on its line -- fills the
    // whole part, its own colour; one undo takes it back.
    await page.locator('[data-act=mode]').click();
    await page.locator('.cm-modes [data-mode=baby]').click();
    await settle();
    const edge = await page.evaluate((id) => {
      const pl = window.__colorme;
      const P = pl.P;
      for (let j = 0; j < P.n * P.n; j++) if (P.line[j] && P.part[j] === id) return pl.toScreen(j % P.n, Math.floor(j / P.n));
      return null;
    }, spot.id);
    await page.mouse.click(box2.x + edge[0], box2.y + edge[1]);
    const baby = await page.evaluate(() => {
      const P = window.__colorme.P;
      const id = P.parts.findIndex((A) => A.filled);
      let all = 0;
      let got = 0;
      for (let i = 0; i < P.n * P.n; i++) if (P.part[i] === id) { all++; if (P.paint[i] >= 0) got++; }
      return { id, all, got, k: P.paint[P.part.indexOf(id)], want: P.crayons.findIndex((c) => c.own && c.hex === P.colors[P.parts[id]?.color]?.hex) };
    });
    assert.ok(baby.id >= 0 && baby.got === baby.all, JSON.stringify(baby));
    assert.equal(baby.k, baby.want);
    await page.locator('[data-act=undo]').click();
    assert.equal(await page.evaluate(() => window.__colorme.P.paint.some((k) => k >= 0)), false);
    // ...and back to the box.
    await page.locator('[data-act=mode]').click();
    await page.locator('.cm-modes [data-mode=box]').click();
    assert.equal(await page.locator('.cm-swatches').isVisible(), true);
    assert.equal(await page.locator('.cm-swatch.on').count(), 1);
    // Every part coloured in (any crayon): done.
    const next = page.locator('[data-act=next]');
    assert.equal(await next.isVisible(), false);
    await page.evaluate(() => {
      const pl = window.__colorme;
      pl.P.parts.forEach((A, id) => { if (!A.ink && !A.filled) pl.colorIn(id, id % pl.P.crayons.length); });
    });
    assert.equal(await page.evaluate(() => window.__colorme.P.done), true);
    assert.equal(await page.evaluate(() => window.__colorme.progress()), 1);
    const sig = () => page.evaluate(() => window.__colorme.P.paint.reduce((h, k, i) => (h * 31 + k + 2 + (i & 7)) >>> 0, 7));
    const coloured = await sig();
    await next.waitFor({ state: 'visible', timeout: 5000 });
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:color-me:done'))), ['🐶']);
    assert.match(await page.evaluate(() => JSON.parse(localStorage.getItem('pocket-arcade:color-me:art:🐶'))), /^data:image\/png/);
    // Next: the next picture.
    await next.click({ force: true });
    await page.waitForFunction(() => location.hash === '#/color-me/3' && window.__colorme?.P && !window.__colorme.P.done);
    // And back to them all: the puppy, as it was coloured.
    await page.locator('[data-act=back]').click();
    await page.locator('.cm-tile[data-k="2"].done').waitFor();
    assert.match(await page.locator('.cm-tile[data-k="2"] img').getAttribute('src'), /^data:image\/png/);
    assert.equal(await page.locator('.cm-tile.done').count(), 1);
    // Back into it: just as it was left, every bit (and no cheering again).
    await page.locator('.cm-tile[data-k="2"]').click();
    await page.waitForFunction(() => location.hash === '#/color-me/2' && window.__colorme?.P);
    assert.equal(await sig(), coloured);
    assert.equal(await page.evaluate(() => window.__colorme.P.done), true);
    assert.equal(await page.evaluate(() => window.__colorme.doneAt), -10);
    assert.equal(await next.isVisible(), true);
    // Half coloured and left: half coloured when it's opened again.
    await page.locator('[data-act=clear]').click();
    const part = await page.evaluate(() => {
      const pl = window.__colorme;
      const id = pl.P.parts.findIndex((A) => !A.ink && !A.paper);
      pl.colorIn(id, 1);
      pl.hooks.onStroke();
      return id;
    });
    const half = await sig();
    await page.locator('[data-act=back]').click();
    await page.locator('.cm-tile[data-k="2"].started').waitFor();
    await page.locator('.cm-tile[data-k="2"]').click();
    await page.waitForFunction(() => location.hash === '#/color-me/2' && window.__colorme?.P);
    assert.equal(await sig(), half);
    assert.equal(await page.evaluate((id) => window.__colorme.P.parts[id].filled, part), true);
    // Printing: pick two, one of them coloured -- asked which way; the
    // sheet, each with its name.
    await page.locator('[data-act=back]').click();
    await page.locator('.cm-tile[data-k="2"].started').waitFor();
    const tile = await page.locator('.cm-tile').first().boundingBox();
    assert.ok(Math.abs(tile.width - tile.height) < 1, `square tiles: ${tile.width} x ${tile.height}`);
    await page.evaluate(() => { window.print = () => { window.__printed = true; }; });
    await page.locator('[data-act=print]').click();
    assert.equal(await page.locator('[data-act=go]').isDisabled(), true);
    await page.locator('.cm-tile[data-k="2"]').click();
    await page.locator('.cm-tile[data-k="5"]').click();
    assert.equal(await page.locator('[data-act=go]').textContent(), 'Print 2');
    assert.equal(await page.locator('.cm-tile.picked').count(), 2);
    await page.locator('[data-act=go]').click();
    await page.locator('[data-print=coloured]').click();
    await page.waitForFunction(() => window.__printed, null, { timeout: 30000 });
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.cm-print .cm-sheet figcaption')].map((f) => f.textContent)), ['Puppy', 'Turtle']);
    assert.equal(await page.locator('.cm-print .cm-sheet').count(), 1);
    assert.equal(await page.locator('.cm-screen.choosing').count(), 0, 'out of picking');
    // Started again with nothing on it: nothing kept.
    await page.locator('.cm-tile[data-k="2"]').click();
    await page.waitForFunction(() => location.hash === '#/color-me/2' && window.__colorme?.P);
    await page.locator('[data-act=clear]').click();
    await page.locator('[data-act=back]').click();
    await page.locator('.cm-tile[data-k="2"]:not(.started)').waitFor();
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-arcade:color-me:art:🐶')), 'null');
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('the chopping game: tap the ice away, chunk by chunk, to free the surprise -- then the next block', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/#/chop`);
    await page.waitForFunction(() => window.__chop);
    const next = page.locator('[data-act=next]');
    assert.equal(await next.isVisible(), false, 'no Next button till the surprise is out');
    const box = await page.locator('canvas.board').boundingBox();
    const where = () => page.evaluate(() => window.__chop.lv.chunks.map((_, i) => window.__chop.screenOf(i)).filter(Boolean));
    const start = (await where()).length;
    assert.ok(start >= 4, `a block in chunks (${start})`);
    // A tap on the ice: one chunk the less.
    const [x0, y0] = (await where())[0];
    await page.mouse.click(box.x + x0, box.y + y0);
    assert.equal((await where()).length, start - 1);
    // A tap off the ice: nothing chopped.
    await page.mouse.click(box.x + 8, box.y + box.height - 8);
    assert.equal((await where()).length, start - 1);
    // The rest.
    for (let k = 0; k < 20 && (await page.evaluate(() => window.__chop.left())); k++) {
      for (const [x, y] of await where()) await page.mouse.click(box.x + x, box.y + y);
    }
    assert.equal(await page.evaluate(() => window.__chop.freedAt !== null), true, 'the surprise is free');
    assert.ok(await page.evaluate(() => window.__chop.glass.length >= 60), 'bits of ice showering down');
    await next.waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await page.locator('.ch-screen .pill').textContent(), '1');
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-arcade:chop:level')), '2');
    await next.click({ force: true }); // (it pulses: never still)
    await page.waitForFunction(() => window.__chop?.lv.n === 2 && window.__chop.freedAt === null);
    assert.equal(await next.isVisible(), false);
    // A finger held down (and slid onto the next chunk) is one chop, not
    // more: every chop is a tap.
    const [[x1, y1], [x2, y2]] = await where();
    const before = await page.evaluate(() => window.__chop.lv.chunks.reduce((a, c) => a + c.hp, 0));
    await page.mouse.move(box.x + x1, box.y + y1);
    await page.mouse.down();
    await page.waitForTimeout(200);
    await page.mouse.move(box.x + x2, box.y + y2);
    await page.waitForTimeout(1200);
    await page.mouse.up();
    const after = await page.evaluate(() => window.__chop.lv.chunks.reduce((a, c) => a + c.hp, 0));
    assert.equal(before - after, 1, 'held: one chop');
    // Its sounds -- the axe into the ice, a chunk breaking off, the glass
    // breaking and tinkling down at the end -- play, and
    // about as loud as the rest (the hammer's hits, a win), no louder.
    const loud = await page.evaluate(async () => {
      const m = await import('/js/lib/audio.js');
      const out = {};
      for (const name of ['chop', 'icebreak', 'glassfall', 'hammer']) {
        const d = (await m.renderSfx(name, undefined, 2)).getChannelData(0);
        out[name] = d.reduce((a, x) => Math.max(a, Math.abs(x)), 0);
      }
      return out;
    });
    for (const name of ['chop', 'icebreak', 'glassfall']) assert.ok(loud[name] > 0.05 && loud[name] <= loud.hammer, `${name}: ${JSON.stringify(loud)}`);
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('carnival shoot-out: pull the slingshot down and let go -- a buddy flies, knocks a figure off its conveyor, and the round ends with stars', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/#/carnival`);
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__carnival?.loaded?.state === 'pouch', null, { timeout: 30000 });
    assert.equal(await page.locator('.cv-hint').isVisible(), true, 'round 1: how to shoot');
    assert.equal(await page.evaluate(() => window.__carnival.rd.rows.length), 2);
    // A real pull: down (and a little to the side), the arc shown while
    // aiming -- the start of it -- and let go.
    const box = await page.locator('canvas.cv-board').boundingBox();
    const x0 = box.x + box.width / 2;
    const y0 = box.y + box.height * 0.75;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    await page.mouse.move(x0 - 15, y0 + 110, { steps: 6 });
    await page.waitForTimeout(200);
    const aiming = await page.evaluate(() => ({ dots: window.__carnival.dots.count, pull: window.__carnival.pull }));
    assert.ok(aiming.dots >= 3, `the arc's dots (${aiming.dots})`);
    assert.ok(aiming.pull.dy > 0.1);
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__carnival.shots), 1);
    assert.equal(await page.evaluate(() => window.__carnival.dots.count), 0, 'no arc once it’s gone');
    assert.equal(await page.locator('.cv-hint').isVisible(), false);
    assert.equal(await page.locator('.cv-left i.used').count(), 1);
    // A pull too small is no shot: back it goes.
    await page.waitForFunction(() => window.__carnival.loaded?.state === 'pouch', null, { timeout: 10000 });
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    await page.mouse.move(x0, y0 + 10, { steps: 2 });
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__carnival.shots), 1);
    // Aimed at a figure (the conveyors held still): down it goes, for points.
    const before = await page.evaluate(() => window.__carnival.score);
    await page.evaluate(() => {
      const P = window.__carnival;
      P.freeze = true;
      // (One on the nearest row, near the middle: nothing in the way.)
      const f = P.figs.filter((g) => g.up && g.row.row === 0 && Math.abs(g.body.position.x) < 1.2)
        .sort((g, h) => Math.abs(g.body.position.x) - Math.abs(h.body.position.x))[0];
      const a = P.aimAt(f);
      P.shoot(a.dx, a.dy);
    });
    await page.waitForFunction((n) => window.__carnival.score > n, before, { timeout: 5000 });
    await page.evaluate(() => (window.__target = window.__carnival.figs.findIndex((g) => !g.up)));
    const after = await page.evaluate(() => ({ score: window.__carnival.score, hud: document.querySelector('.cv-score b').textContent }));
    assert.ok(after.score > before, 'points');
    assert.equal(after.hud, String(after.score));
    // It tumbles off (it's in the physics now) -- and it's gone for good.
    await page.waitForTimeout(600);
    assert.ok(await page.evaluate(() => {
      const f = window.__carnival.figs[window.__target];
      return f.body.type === 1 && (Math.abs(f.body.position.z - f.row.z) > 0.05 || f.body.position.y < f.row.y + f.cy - 0.05);
    }), 'knocked off');
    await page.waitForFunction(() => window.__carnival.figs[window.__target].gone, null, { timeout: 5000 });
    await page.waitForTimeout(1500);
    assert.ok(await page.evaluate(() => {
      const f = window.__carnival.figs[window.__target];
      return f.gone && !f.up && !f.mesh.visible && !window.__carnival.world.bodies.includes(f.body);
    }), 'never back');
    // The rest of the buddies, and the round's over: stars, and round 2 open.
    for (let k = 0; k < 8; k++) {
      await page.waitForFunction(() => window.__carnival.loaded?.state === 'pouch', null, { timeout: 10000 });
      await page.evaluate(() => {
        const P = window.__carnival;
        const f = P.figs.find((g) => g.up && Math.abs(g.body.position.x) < 1.5);
        const a = f ? P.aimAt(f) : { dx: 0, dy: 0.15 };
        P.shoot(a.dx, a.dy);
      });
    }
    await page.locator('.dialog:not([hidden]) h3').waitFor({ timeout: 20000 });
    assert.ok(await page.locator('.dialog .stars i.on').count() >= 1);
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('pocket-arcade:carnival:progress'))).unlocked, 2);
    // The round's scoreboard: this round on it (the first, so a new best).
    const final = await page.evaluate(() => window.__carnival.score);
    const board = JSON.parse(await page.evaluate(() => localStorage.getItem('pocket-arcade:carnival:scores')))[1];
    assert.equal(board.runs.length, 1);
    assert.equal(board.runs[0].score, final);
    assert.equal(board.hits, await page.evaluate(() => window.__carnival.hits));
    assert.equal(await page.locator('.dialog .cv-new').textContent(), 'New best score!');
    assert.equal(await page.locator('.dialog .cv-scores .me b').textContent(), String(final));
    // Again: the best shows while you play, and the scoreboard has two.
    await page.locator('[data-act=replay]').click();
    await page.waitForFunction(() => window.__carnival?.loaded?.state === 'pouch' && window.__carnival.shots === 0, null, { timeout: 30000 });
    assert.equal(await page.locator('.cv-best').textContent(), `best ${final}`);
    await page.evaluate(() => {
      const P = window.__carnival;
      P.freeze = true;
      for (const f of P.figs) if (f.up) { f.up = false; P.queued.push({ fig: f, b: P.loaded }); }
      P.loaded.body = { velocity: { x: 0, y: 0, z: -1 } };
    });
    // (Every figure down at once: the round ends there, with all ten left.)
    await page.locator('.dialog:not([hidden]) h3').waitFor({ timeout: 10000 });
    assert.match(await page.locator('.dialog p').textContent(), /every figure knocked down with 10 buddies to spare/);
    assert.equal(await page.locator('.dialog .cv-scores > span').count(), 2);
    assert.equal(await page.locator('.dialog .cv-scores > span:first-child.me').count(), 1, 'all down: the new best');
    await page.evaluate(() => (location.hash = '#/carnival'));
    assert.match(await page.locator('.lvl[data-n="1"] .lvl-note').textContent(), /\d+ pts/);
    await page.locator('.lvl[data-n="2"]').click();
    await page.waitForFunction(() => window.__carnival?.rd.n === 2 && window.__carnival.rd.rows.length === 3, null, { timeout: 30000 });
    // The calliope: a waltz on steam whistles, about as loud as the lift music.
    const loud = await page.evaluate(async () => {
      const m = await import('/js/lib/audio.js');
      const peak = async (name) => (await m.renderMusic(name, 2)).getChannelData(0).reduce((a, x) => Math.max(a, Math.abs(x)), 0);
      return { calliope: await peak('calliope'), muzak: await peak('muzak') };
    });
    assert.ok(loud.calliope > 0.05 && loud.calliope < 1 && loud.calliope < loud.muzak * 2.5, JSON.stringify(loud));
    // Played as a recording of the tune once round, looped (so a busy page
    // can't make it stutter): sixteen bars of waltz, joined up seamlessly.
    const loop = await page.evaluate(async () => {
      const m = await import('/js/lib/audio.js');
      m.unlockAudio();
      const buf = await m.musicLoop('calliope');
      const d = buf.getChannelData(0);
      let step = 0;
      for (let i = 1; i < d.length; i++) step = Math.max(step, Math.abs(d[i] - d[i - 1]));
      return { secs: buf.duration, seam: Math.abs(d[0] - d[d.length - 1]), step };
    });
    assert.ok(Math.abs(loop.secs - (96 * 60) / 168 / 2) < 0.01, JSON.stringify(loop));
    assert.ok(loop.seam <= loop.step, JSON.stringify(loop));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('the games for little ones take the whole screen and give it back: the Chopping Game and Benji\'s Town too', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 760 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    for (const g of ['chop', 'benji']) {
      await page.goto(`http://localhost:${server.address().port}/#/${g}`);
      const full = page.locator('[data-act=full]');
      await full.waitFor({ timeout: 30000 });
      await full.click();
      await page.waitForFunction(() => document.fullscreenElement);
      assert.equal(await full.getAttribute('aria-pressed'), 'true', g);
      await full.click();
      await page.waitForFunction(() => !document.fullscreenElement);
      // Leaving the game leaves the whole screen.
      await full.click();
      await page.waitForFunction(() => document.fullscreenElement);
      await page.locator('[data-act=home]').click();
      await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 5000 });
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('mad fish: the fish talk -- "Oh no, wrong way!", "A little stronger!", a sad trombone when they\'re out, and a cheer from every fish left over', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem('pocket-arcade:mad-fish:story', 'true'));
    const open = async (n) => {
      await page.goto(`http://localhost:${server.address().port}/#/mad-fish/${n}`);
      await page.waitForFunction((n) => window.__madfish?.L.n === n, n, { timeout: 30000 });
      await page.evaluate(() => {
        const P = window.__madfish;
        P.said = [];
        const { voice, sfx } = P.hooks;
        P.hooks.voice = (name) => (P.said.push(name), voice(name));
        P.hooks.sfx = (name, ...a) => (name === 'womp' && P.said.push('womp'), sfx(name, ...a));
        P.skipIntro();
      });
      await page.waitForFunction(() => window.__madfish.state === 'aim' && window.__madfish.loaded, null, { timeout: 10000 });
    };
    const said = () => page.evaluate(() => window.__madfish.said);
    await open(1);
    // Backwards, up the beach.
    await page.evaluate(() => window.__madfish.shoot(1, 0.3, 0.6));
    assert.deepEqual(await said(), ['wrong-way']);
    await page.waitForFunction(() => window.__madfish.state === 'aim' && window.__madfish.loaded, null, { timeout: 15000 });
    // A gentle one, down on the beach: a little stronger (next time).
    await page.evaluate(() => (window.__madfish.saidAt = {}, window.__madfish.lastSaid = -1e9, window.__madfish.shoot(-1, 0.4, 0.2)));
    await page.waitForFunction(() => window.__madfish.said.includes('stronger'), null, { timeout: 15000 });
    // Out of fish: wah wah wah waaah.
    await page.waitForFunction(() => window.__madfish.state === 'aim' && window.__madfish.loaded, null, { timeout: 15000 });
    await page.evaluate(() => window.__madfish.shoot(-1, 0.4, 0.2));
    await page.waitForFunction(() => window.__madfish.said.includes('womp'), null, { timeout: 20000 });
    // A win with two fish left over: two different cheers.
    await open(1);
    await page.evaluate(() => {
      const P = window.__madfish;
      const m = P.yard.things.find((t) => t.kind === 'man' && t.alive).body.getPosition();
      const a = P.aimAt(m.x, m.y);
      P.shoot(a.dx, a.dy, a.p);
    });
    await page.waitForFunction(() => window.__madfish.said.filter((n) => n.startsWith('cheer')).length === 2, null, { timeout: 20000 });
    const cheers = (await said()).filter((n) => n.startsWith('cheer'));
    assert.notEqual(cheers[0], cheers[1]);
    // And with none left over, just the one "Yay!".
    await open(1);
    await page.evaluate(() => { const P = window.__madfish; P.queue.length = 0; P.win(); });
    await page.waitForFunction(() => window.__madfish.said.includes('yay'), null, { timeout: 5000 });
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});

test('mad fish: on a phone it wants to be sideways -- held there where the phone lets it, and upright, a word to turn it (tapped away)', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    // (What the game asks of the phone.)
    await page.addInitScript(() => {
      window.__locks = [];
      screen.orientation.lock = (kind) => (window.__locks.push(kind), Promise.reject(new DOMException('not here', 'NotSupportedError')));
      localStorage.setItem('pocket-arcade:mad-fish:story', 'true');
    });
    await page.goto(`http://localhost:${server.address().port}/#/mad-fish/1`);
    await page.waitForFunction(() => window.__madfish?.L.n === 1, null, { timeout: 30000 });
    const turn = page.locator('.mf-turn');
    await turn.waitFor({ state: 'visible', timeout: 5000 });
    assert.match(await turn.textContent(), /sideways/);
    assert.ok((await page.evaluate(() => window.__locks)).includes('landscape'));
    await page.setViewportSize({ width: 844, height: 390 });
    await turn.waitFor({ state: 'hidden', timeout: 5000 });
    await page.setViewportSize({ width: 390, height: 844 });
    await turn.waitFor({ state: 'visible', timeout: 5000 });
    await turn.click();
    await turn.waitFor({ state: 'hidden', timeout: 5000 });
    await context.close();
    // Not a phone (a tablet, a computer): no word about it.
    const big = await browser.newPage({ viewport: { width: 800, height: 1000 } });
    await big.addInitScript(() => localStorage.setItem('pocket-arcade:mad-fish:story', 'true'));
    await big.goto(`http://localhost:${server.address().port}/#/mad-fish/1`);
    await big.waitForFunction(() => window.__madfish?.L.n === 1, null, { timeout: 30000 });
    await big.waitForTimeout(1000);
    assert.equal(await big.locator('.mf-turn').isVisible(), false);
  } finally {
    await browser.close();
    server.close();
  }
});

test('mad fish: stuck on a level -- after three goes out of fish, it offers to skip it, and the next one opens', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
    await page.addInitScript(() => localStorage.setItem('pocket-arcade:mad-fish:story', 'true'));
    await page.goto(`http://localhost:${server.address().port}/#/mad-fish/1`);
    const lose = async () => {
      await page.waitForFunction(() => window.__madfish?.L.n === 1 && window.__madfish.state !== 'done', null, { timeout: 30000 });
      // (Out of fish, as the game says it.)
      await page.evaluate(() => window.__madfish.hooks.onEnd({ won: false, score: 0, left: 1 }));
      await page.locator('.dialog:not([hidden]) h3').waitFor();
      assert.match(await page.locator('.dialog h3').textContent(), /Out of fish/);
    };
    for (let k = 1; k <= 2; k++) {
      await lose();
      assert.equal(await page.locator('.dialog [data-act=skip]').count(), 0, `go ${k}: no skipping yet`);
      await page.locator('.dialog [data-act=retry]').click();
    }
    await lose();
    assert.equal(await page.locator('.dialog [data-act=skip]').count(), 1, 'the third go: skip it');
    await page.locator('.dialog [data-act=skip]').click();
    await page.waitForFunction(() => window.__madfish?.L.n === 2, null, { timeout: 30000 });
    const progress = JSON.parse(await page.evaluate(() => localStorage.getItem('pocket-arcade:mad-fish:progress')));
    assert.equal(progress.unlocked, 2);
    assert.equal(progress.stars[1], undefined, 'no stars for the one skipped');
  } finally {
    await browser.close();
    server.close();
  }
});

test('mad fish: a fish flung way up, or way on, is never off the screen -- the camera goes out to see its whole way', { skip: !chromium, timeout: 60000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    for (const [w, h, deg] of [[844, 390, 84], [844, 390, 28], [390, 760, 80]]) {
      const page = await browser.newPage({ viewport: { width: w, height: h } });
      await page.addInitScript(() => localStorage.setItem('pocket-arcade:mad-fish:story', 'true'));
      await page.goto(`http://localhost:${server.address().port}/#/mad-fish/1`);
      await page.waitForFunction(() => window.__madfish?.L.n === 1, null, { timeout: 30000 });
      await page.evaluate(() => window.__madfish.skipIntro());
      await page.waitForFunction(() => window.__madfish.state === 'aim' && window.__madfish.loaded, null, { timeout: 10000 });
      await page.evaluate((deg) => { const a = (deg * Math.PI) / 180; window.__madfish.shoot(-Math.cos(a), Math.sin(a), 1); }, deg);
      // (Watched frame by frame while it flies: always in sight.)
      const worst = await page.evaluate(() => new Promise((done) => {
        const P = window.__madfish;
        const f = P.flying[0];
        let out = 0, least = Infinity, most = 0;
        const look = () => {
          if (!f.alive || P.state !== 'fly') return done({ out, least, most });
          const q = f.body.getPosition();
          const x = P.v.sx(q.x), y = P.v.sy(q.y);
          if (x < 0 || x > P.v.W || y < 0 || y > P.v.H) out++;
          least = Math.min(least, P.v.s);
          most = Math.max(most, P.v.s);
          requestAnimationFrame(look);
        };
        look();
      }));
      assert.equal(worst.out, 0, `${w}x${h} at ${deg} degrees: off the screen ${worst.out} frames`);
      if (deg > 60) assert.ok(worst.least < worst.most * 0.7, `went out: ${JSON.stringify(worst)}`);
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
});

test('mad fish: the story, then pull the slingshot and let go -- a fish flies, a fisherman goes in the water, the school splits, and the level ends with stars', { skip: !chromium, timeout: 90000 }, async () => {
  const server = await serve();
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://localhost:${server.address().port}/#/mad-fish`);
    // The first time: why the fish are mad, a page at a time, then the levels.
    await page.locator('.mf-story').waitFor({ timeout: 30000 });
    assert.match(await page.locator('.mf-story-text').textContent(), /reef/);
    for (let k = 0; k < 5; k++) {
      assert.equal(await page.locator('.mf-dots i.on').count(), 1);
      await page.locator('.mf-story [data-act=next]').click();
    }
    assert.match(await page.locator('.mf-story [data-act=next]').textContent(), /Let.s go/);
    assert.match(await page.locator('.mf-story-text').textContent(), /your turn/);
    await page.locator('.mf-story [data-act=next]').click();
    await page.locator('.lvl[data-n="1"]').waitFor({ timeout: 10000 });
    assert.equal(await page.evaluate(() => localStorage.getItem('pocket-arcade:mad-fish:story')), 'true');
    // Each level open has a picture of it on its tile (the locked ones, none).
    await page.waitForFunction(() => document.querySelector('.lvl[data-n="1"] .mf-thumb')?.src.startsWith('data:image'), null, { timeout: 15000 });
    assert.equal(await page.locator('.lvl.locked .mf-thumb').count(), 0);
    // And it's there to read again.
    await page.locator('.mf-story-link [data-act=story]').click();
    await page.locator('.mf-story [data-act=skip]').click();
    await page.locator('.lvl[data-n="1"]').click();
    await page.waitForFunction(() => window.__madfish?.state === 'intro', null, { timeout: 30000 });
    const box = await page.locator('canvas.mf-board').boundingBox();
    // A tap skips the look along the docks; the first fish hops in.
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForFunction(() => window.__madfish.state === 'aim' && window.__madfish.loaded, null, { timeout: 10000 });
    assert.equal(await page.locator('.mf-tip').isVisible(), true, 'level 1: how to shoot');
    // (The whole screen, and back.)
    await page.locator('[data-act=full]').click();
    await page.waitForFunction(() => document.fullscreenElement);
    await page.locator('[data-act=full]').click();
    await page.waitForFunction(() => !document.fullscreenElement);
    assert.equal(await page.locator('.mf-men i').count(), 1);
    // A real pull, back and a little down (a gentle one: it lands on the
    // beach), and let go.
    // (A press far from the slingshot is no pull at all...
    await page.mouse.move(box.x + box.width * 0.85, box.y + box.height * 0.25);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.85 - 45, box.y + box.height * 0.25 + 12, { steps: 3 });
    assert.equal(await page.evaluate(() => window.__madfish.pull), null, 'a press far from the slingshot');
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__madfish.state), 'aim');
    // ...and a poke at the score has the fish turn a backflip, back into
    // the pouch.)
    await page.locator('.mf-score').click();
    assert.equal(await page.evaluate(() => typeof window.__madfish.loaded.flip), 'number');
    assert.equal(await page.evaluate(() => window.__madfish.state), 'aim');
    const sling = await page.evaluate(() => {
      const P = window.__madfish;
      const at = P.pouchAt();
      return P.screenOf(at.x, at.y);
    });
    const x0 = sling.x + 50;
    const y0 = sling.y - 10;
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    await page.mouse.move(x0 - 45, y0 + 12, { steps: 5 });
    const pull = await page.evaluate(() => window.__madfish.pull);
    assert.ok(pull.p > 0.2 && pull.p < 0.5, JSON.stringify(pull));
    await page.mouse.up();
    assert.equal(await page.evaluate(() => window.__madfish.state), 'fly');
    assert.equal(await page.locator('.mf-tip').isVisible(), false);
    await page.waitForFunction(() => window.__madfish.state === 'aim' && window.__madfish.loaded, null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => window.__madfish.yard.menLeft()), 1, 'nobody wet yet');
    // Aimed at the fisherman: in he goes, for points, and that's the level --
    // with a fish to spare.
    await page.evaluate(() => {
      const P = window.__madfish;
      // (Listening for what he cries out.)
      const cry = P.hooks.cry;
      P.cries = [];
      P.hooks.cry = (name) => (P.cries.push(name), cry(name));
      const m = P.yard.things.find((t) => t.kind === 'man' && t.alive).body.getPosition();
      const a = P.aimAt(m.x, m.y);
      P.shoot(a.dx, a.dy, a.p);
    });
    await page.waitForFunction(() => window.__madfish.yard.menLeft() === 0, null, { timeout: 10000 });
    await page.waitForFunction(() => document.querySelector('.mf-men i.in'), null, { timeout: 5000 });
    assert.deepEqual(await page.evaluate(() => [...new Set(window.__madfish.cries)]), ['oof'], 'a deckhand: "Oof!"');
    assert.deepEqual(await page.evaluate(async () => (await Promise.all(['oof', 'oy'].map((n) => fetch(`/games/mad-fish/sounds/${n}.mp3`)))).map((r) => r.ok)), [true, true]);
    await page.locator('.dialog:not([hidden]) h3').waitFor({ timeout: 20000 });
    const end = await page.evaluate(() => ({ score: window.__madfish.score, hud: document.querySelector('.mf-score b').textContent }));
    assert.ok(end.score >= 500 + 1000, JSON.stringify(end));
    assert.equal(end.hud, String(end.score));
    assert.ok(await page.locator('.dialog .stars i.on').count() >= 1);
    assert.match(await page.locator('.dialog').textContent(), /1 fish to spare/);
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('pocket-arcade:mad-fish:progress'))).unlocked, 2);
    await page.locator('[data-act=next]').click();
    await page.waitForFunction(() => window.__madfish?.L.n === 2, null, { timeout: 30000 });
    // Level 4: a new fish (and what it does); a tap in the air and the
    // school's five.
    await page.evaluate(() => localStorage.setItem('pocket-arcade:mad-fish:progress', JSON.stringify({ unlocked: 4, stars: {} })));
    await page.goto(`http://localhost:${server.address().port}/#/mad-fish/4`);
    await page.reload();
    await page.waitForFunction(() => window.__madfish?.L.n === 4, null, { timeout: 30000 });
    await page.evaluate(() => window.__madfish.skipIntro());
    await page.waitForFunction(() => window.__madfish.state === 'aim' && window.__madfish.loaded?.kind === 'school', null, { timeout: 10000 });
    assert.match(await page.locator('.mf-tip').textContent(), /New fish: School/);
    await page.evaluate(() => window.__madfish.shoot(-0.8, 0.6, 0.8));
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => window.__madfish.poke()), true);
    assert.equal(await page.evaluate(() => window.__madfish.state), 'load', 'no fish in the pouch: a poke and the next hops in');
    await page.waitForFunction(() => window.__madfish.state === 'aim' && window.__madfish.loaded?.kind === 'school', null, { timeout: 10000 });
    await page.evaluate(() => window.__madfish.shoot(-0.8, 0.6, 0.8));
    await page.waitForTimeout(300);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(await page.evaluate(() => window.__madfish.flying.length), 5);
    assert.equal(await page.locator('.mf-tip').isVisible(), false);
    assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('pocket-arcade:mad-fish:seen'))).school, true);
    // The hornpipe: a squeezebox and a tuba, about as loud as the lift music.
    const loud = await page.evaluate(async () => {
      const m = await import('/js/lib/audio.js');
      const peak = async (name) => (await m.renderMusic(name, 2)).getChannelData(0).reduce((a, x) => Math.max(a, Math.abs(x)), 0);
      return { hornpipe: await peak('hornpipe'), muzak: await peak('muzak') };
    });
    assert.ok(loud.hornpipe > 0.05 && loud.hornpipe < 1 && loud.hornpipe < loud.muzak * 2.5, JSON.stringify(loud));
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
    server.close();
  }
});
