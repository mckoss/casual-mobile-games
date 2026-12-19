// Why the fish are mad: a little picture book, page by page, shown the
// first time you open Mad Fish (and from the level list after that). Each
// page is a scene drawn with the game's own pictures, moving gently, and a
// line or two of story.
import { FISHERMEN, KINDS, WATER, SEABED, BEACH } from './model.js';
import * as D from './draw.js';

const TAU = Math.PI * 2;

// ------------------------------------------------------------ the scenes

// Fit the world box [x0, x1] × [y0, y1] into the picture -- or, if the
// picture's tall and narrow, at least [fx0, fx1] across it (the part of the
// scene where things happen), cropping the sides. Any height to spare goes
// to the sky.
function frame(v, W, H, x0, x1, y0, y1, [fx0, fx1] = [x0, x1]) {
  v.W = W;
  v.H = H;
  v.s = Math.max(Math.min(W / (x1 - x0), H / (y1 - y0)), Math.min(W / (fx1 - fx0), H / (y1 - y0)));
  const span = W / v.s;
  const mid = Math.min(Math.max((x0 + x1) / 2, fx1 - span / 2), fx0 + span / 2);
  v.x0 = mid - span / 2;
  v.y0 = y0 - Math.max(0, H / v.s - (y1 - y0)) * 0.1;
}

const wood = (x, y, w, h, shape = 'box', mat = 'wood') => ({ piece: { mat, shape, x, y, w, h }, mat, hp: 10, max: 10 });

// A dock from x0 to x1, its deck `top` out of the water. Returns the deck's top.
function dock(g, v, x0, x1, top) {
  const n = Math.max(1, Math.round((x1 - x0) / 2.4));
  const gap = (x1 - x0) / n;
  for (let k = 0; k <= n; k++) D.piling(g, v, { x: x0 + k * gap, y: (top + SEABED) / 2, w: 0.4, h: top - SEABED });
  for (let k = 0; k < n; k++) D.piece(g, v, wood(x0 + (k + 0.5) * gap, top + 0.15, gap, 0.3), { x: x0 + (k + 0.5) * gap, y: top + 0.15 }, 0);
  return top + 0.3;
}

// A shack on `base` at x: two walls, a plank, a red roof.
function shack(g, v, x, base, w = 2.4, h = 1.6) {
  for (const d of [-1, 1]) {
    const px = x + d * (w / 2 - 0.15);
    D.piece(g, v, wood(px, base + h / 2, 0.3, h), { x: px, y: base + h / 2 }, 0);
  }
  D.piece(g, v, wood(x, base + h + 0.15, w + 0.2, 0.3), { x, y: base + h + 0.15 }, 0);
  D.piece(g, v, wood(x, base + h + 0.75, w + 0.3, 0.9, 'roof'), { x, y: base + h + 0.75 }, 0);
}

// A fisherman standing on `base`.
function man(g, v, t, x, base, act, face = -1, size = 'deckhand', extra = {}) {
  const k = FISHERMEN[size];
  D.fisherman(g, v, { size, hp: k.hp, max: k.hp, act, face, man: { x, y: base }, ...extra }, { x, y: base + k.h / 2 }, 0, t);
}

// A fish facing left is drawn turned round (and the right way up).
function swim(g, v, kind, x, y, r, left, t, mood) {
  if (!left) return D.fish(g, v, kind, x, y, r, 0, t, { mood });
  return D.fish(g, v, kind, x, y, r, Math.PI, t, { mood, flip: true });
}

function reefFish(g, v, t, mood, x0, x1) {
  ['bop', 'school', 'zip', 'puff', 'school', 'bop'].forEach((kind, k) => {
    const span = x1 - x0;
    const u = (t * 0.12 + k * 0.29) % 2;
    const x = x0 + span * (u < 1 ? u : 2 - u);
    const y = -0.7 - (k % 3) * 0.65 + Math.sin(t * 2 + k) * 0.1;
    swim(g, v, kind, x, y, KINDS[kind].r * 0.85, u >= 1, t + k, mood);
  });
}

// Coral on the seabed.
function coral(g, v, xs) {
  const colors = ['#ff6b81', '#ff9f43', '#f368e0', '#feca57'];
  xs.forEach((x, k) => {
    g.strokeStyle = colors[k % colors.length];
    g.lineWidth = Math.max(3, v.s * 0.18);
    g.lineCap = 'round';
    const bx = v.sx(x);
    const by = v.sy(SEABED);
    for (let j = -1; j <= 1; j++) {
      g.beginPath();
      g.moveTo(bx, by);
      g.quadraticCurveTo(bx + j * v.s * 0.3, by - v.s * 0.5, bx + j * v.s * 0.45, by - v.s * (0.8 + (j === 0 ? 0.35 : 0)));
      g.stroke();
    }
  });
}

// A hook on a line, hanging under a float.
function hook(g, v, x, t, k) {
  const y = -1.3 - Math.sin(t * 1.5 + k) * 0.1;
  g.strokeStyle = 'rgba(255,255,255,0.7)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(v.sx(x), v.sy(WATER));
  g.lineTo(v.sx(x), v.sy(y));
  g.stroke();
  g.strokeStyle = '#b0b7c3';
  g.lineWidth = Math.max(1.5, v.s * 0.05);
  g.beginPath();
  g.arc(v.sx(x) - v.s * 0.08, v.sy(y) + v.s * 0.12, v.s * 0.12, 0, Math.PI);
  g.lineTo(v.sx(x) - v.s * 0.2, v.sy(y) + v.s * 0.02);
  g.stroke();
}

// Rubbish on the seabed: a boot, a tin can, a tyre.
function boot(g, v, x, y, a = 0) {
  g.save();
  g.translate(v.sx(x), v.sy(y));
  g.rotate(a);
  const s = v.s;
  g.fillStyle = '#4e342e';
  g.beginPath();
  g.moveTo(-s * 0.15, -s * 0.45);
  g.lineTo(s * 0.12, -s * 0.45);
  g.lineTo(s * 0.12, -s * 0.12);
  g.quadraticCurveTo(s * 0.45, -s * 0.1, s * 0.45, s * 0.05);
  g.lineTo(-s * 0.15, s * 0.05);
  g.closePath();
  g.fill();
  g.restore();
}
function can(g, v, x, a = 0.3) {
  g.save();
  g.translate(v.sx(x), v.sy(SEABED + 0.12));
  g.rotate(a);
  g.fillStyle = '#9aa5b1';
  g.fillRect(-v.s * 0.2, -v.s * 0.12, v.s * 0.4, v.s * 0.24);
  g.fillStyle = '#e63946';
  g.fillRect(-v.s * 0.12, -v.s * 0.12, v.s * 0.24, v.s * 0.24);
  g.restore();
}
function tyre(g, v, x) {
  g.strokeStyle = '#212121';
  g.lineWidth = v.s * 0.18;
  g.beginPath();
  g.ellipse(v.sx(x), v.sy(SEABED + 0.2), v.s * 0.45, v.s * 0.2, 0, 0, TAU);
  g.stroke();
}

// Words in a bubble or in the air.
function shout(g, v, x, y, text, size = 0.6, color = '#ffffff') {
  g.save();
  g.font = `900 ${Math.round(v.s * size)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.lineWidth = Math.max(2, v.s * 0.12);
  g.strokeStyle = '#0d3b66';
  g.fillStyle = color;
  g.strokeText(text, v.sx(x), v.sy(y));
  g.fillText(text, v.sx(x), v.sy(y));
  g.restore();
}

// The sea, the sky, the beach, front and back.
function backdrop(g, v, t) {
  D.sky(g, v, t);
  D.seaBack(g, v);
  D.seabed(g, v, t);
}
function front(g, v, t, beach = true) {
  if (beach) D.beach(g, v, t);
  D.seaFront(g, v, t);
  D.ground(g, v);
}

export const PAGES = [
  {
    text: 'Out past the beach, under the waves, there’s a reef. That’s where the fish live — and they were very happy there.',
    draw(g, v, t, W, H) {
      frame(v, W, H, 4, 19, -3.4, 4, [7.5, 18]);
      backdrop(g, v, t);
      coral(g, v, [8.5, 11.8, 15.2, 17.6]);
      reefFish(g, v, t, 'happy', 7.5, 18);
      front(g, v, t);
    },
  },
  {
    text: 'Then the fishermen came. They built their docks right over the reef, and sat there all day, dangling hooks into the fish’s home.',
    draw(g, v, t, W, H) {
      frame(v, W, H, 5, 19, -3.4, 5, [8, 16.8]);
      backdrop(g, v, t);
      coral(g, v, [8.5, 11.8, 15.2, 17.6]);
      const top = dock(g, v, 9.5, 16, 1.2);
      reefFish(g, v, t, 'worried', 7.5, 18);
      man(g, v, t, 14.6, top, 'fish', 1);
      man(g, v, t, 12.4, top, 'tea', -1);
      man(g, v, t, 10.6, top, 'fish', -1);
      for (const [x, k] of [[14.6 + 0.28 + 1.5, 0], [10.6 - 0.28 - 1.5, 1]]) hook(g, v, x, t, k);
      front(g, v, t);
    },
  },
  {
    text: 'They threw their old boots and tin cans in the water, and blew their foghorn first thing every morning. TOOOOT!',
    draw(g, v, t, W, H) {
      frame(v, W, H, 6, 19, -3.4, 5, [8.5, 17.8]);
      backdrop(g, v, t);
      const top = dock(g, v, 9.5, 16, 1.2);
      tyre(g, v, 10.8);
      can(g, v, 13.2);
      boot(g, v, 14.6, SEABED + 0.05, 0.4);
      can(g, v, 16.6, -0.5);
      reefFish(g, v, t, 'worried', 7.5, 18);
      man(g, v, t, 11, top, 'nap', 1);
      man(g, v, t, 14.2, top, 'walk', 1, 'deckhand', { moving: true, walk: t * 0.5 });
      // A boot, flying off the end of the dock (round and round, for ever).
      const u = (t * 0.45) % 1;
      boot(g, v, 15.4 + u * 2.4, top + 1.2 + u * 1.6 - u * u * 4.4, u * 6);
      // The foghorn on its post.
      const hx = 12.6;
      D.piece(g, v, wood(hx, top + 0.8, 0.25, 1.6), { x: hx, y: top + 0.8 }, 0);
      g.fillStyle = '#c9a227';
      g.beginPath();
      g.moveTo(v.sx(hx), v.sy(top + 1.62));
      g.quadraticCurveTo(v.sx(hx + 0.6), v.sy(top + 1.62), v.sx(hx + 0.9), v.sy(top + 2.05));
      g.lineTo(v.sx(hx + 0.9), v.sy(top + 1.05));
      g.quadraticCurveTo(v.sx(hx + 0.6), v.sy(top + 1.48), v.sx(hx), v.sy(top + 1.48));
      g.closePath();
      g.fill();
      g.fillStyle = '#7a5c12';
      g.beginPath();
      g.ellipse(v.sx(hx + 0.9), v.sy(top + 1.55), v.s * 0.1, v.s * 0.5, 0, 0, TAU);
      g.fill();
      if ((t % 2.4) < 1.4) shout(g, v, hx + 2.6, top + 2.4 + Math.sin(t * 12) * 0.05, 'TOOOOT!', 0.75, '#ffd60a');
      front(g, v, t);
    },
  },
  {
    text: 'One morning they scooped Granny Puff right up in a net! She puffed up so big that the net burst, and she swam home safe… but now the fish were MAD.',
    draw(g, v, t, W, H) {
      frame(v, W, H, 7, 18, -3, 5.5, [9, 16.8]);
      backdrop(g, v, t);
      const top = dock(g, v, 9, 14.4, 1.2);
      reefFish(g, v, t, 'mad', 8, 17.5);
      man(g, v, t, 12.9, top, null, 1, 'captain', { stunned: true });
      man(g, v, t, 10.5, top, null, 1, 'deckhand', { panic: true });
      // The net on its pole, out over the water, with Granny in it, puffed.
      const hx = 15.8;
      const hy = 2.8 + Math.sin(t * 3) * 0.08;
      g.strokeStyle = '#7b4a1e';
      g.lineWidth = Math.max(2, v.s * 0.07);
      g.beginPath();
      g.moveTo(v.sx(13.3), v.sy(top + 0.7));
      g.lineTo(v.sx(hx - 0.7), v.sy(hy + 0.6));
      g.stroke();
      D.fish(g, v, 'puff', hx, hy - 0.4, KINDS.puff.r * 1.6, Math.sin(t * 4) * 0.15, t, { puffed: true, mood: 'mad' });
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = Math.max(1, v.s * 0.03);
      g.beginPath();
      g.ellipse(v.sx(hx), v.sy(hy + 0.6), v.s * 0.8, v.s * 0.18, 0, 0, TAU);
      g.stroke();
      for (let k = -3; k <= 3; k++) {
        g.beginPath();
        g.moveTo(v.sx(hx + k * 0.23), v.sy(hy + 0.6));
        g.quadraticCurveTo(v.sx(hx + k * 0.3), v.sy(hy - 0.6), v.sx(hx + k * 0.08), v.sy(hy - 1.5));
        g.stroke();
      }
      if (t % 2 < 1.2) shout(g, v, hx, hy + 1.6, 'PUFF!', 0.7, '#e9c46a');
      front(g, v, t);
    },
  },
  {
    text: 'Bop the clownfish found a forked stick and an old fishing line on the beach, and made a slingshot. All the fish lined up to help.',
    draw(g, v, t, W, H) {
      frame(v, W, H, -6.5, 6.5, -1.5, 5.5, [-5.8, 0.8]);
      backdrop(g, v, t);
      front(g, v, t, false);
      D.beach(g, v, t);
      ['dive', 'puff', 'zip', 'school'].forEach((kind, k) => {
        const r = KINDS[kind].r;
        const hop = Math.max(0, Math.sin(t * 4 + k * 1.3)) * 0.25;
        D.fish(g, v, kind, -1.3 - k * 1.25, BEACH + r + hop, r, 0, t + k);
      });
      D.slingBack(g, v);
      const at = { x: -0.25 - Math.sin(t * 1.5) * 0.25, y: 2.5 - Math.abs(Math.sin(t * 1.5)) * 0.2 };
      D.band(g, v, D.FORK.right, at);
      D.fish(g, v, 'bop', at.x, at.y, KINDS.bop.r, 0.3, t);
      D.band(g, v, D.FORK.left, at);
      D.slingFront(g, v);
      D.ground(g, v);
    },
  },
  {
    text: 'Now it’s your turn. Knock down their docks and give every fisherman a dunking! (Don’t worry — fishermen can swim. They just get very wet.)',
    draw(g, v, t, W, H) {
      frame(v, W, H, 6, 19, -2.5, 6, [7, 18.2]);
      backdrop(g, v, t);
      const top = dock(g, v, 10, 17, 1.2);
      shack(g, v, 14.6, top);
      man(g, v, t, 14.6, top, null, -1, 'deckhand', { panic: true });
      man(g, v, t, 11.4, top, null, -1, 'deckhand', { panic: true });
      const u = (t * 0.35) % 1;
      const fx = 6.5 + u * 6;
      const fy = 2.2 + u * 4 - u * u * 3.4;
      D.fish(g, v, 'bop', fx, fy, KINDS.bop.r, Math.atan2(4 - u * 6.8, 6), t);
      g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.lineWidth = Math.max(1.5, v.s * 0.05);
      for (let k = 1; k <= 3; k++) {
        g.beginPath();
        g.moveTo(v.sx(fx - 0.6 - k * 0.15), v.sy(fy - 0.2 + k * 0.2 - 0.2));
        g.lineTo(v.sx(fx - 1.2 - k * 0.3), v.sy(fy - 0.2 + k * 0.2 - 0.35));
        g.stroke();
      }
      D.swimmer(g, v, 'deckhand', 17.6, WATER + 0.15 + Math.sin(t * 6) * 0.08, t, t);
      front(g, v, t);
    },
  },
];

// ------------------------------------------------------------ the book

// Shows the story in `root`; `done()` when it's read (or skipped).
export function showStory(root, ctx, done, { back } = {}) {
  root.innerHTML = `
    <div class="screen mf-story">
      <header class="bar">
        <button class="icon-btn" data-act="back" aria-label="Back">${back}</button>
        <h2>Why the fish are mad</h2>
        <button class="btn mf-skip" data-act="skip">Skip</button>
      </header>
      <div class="mf-story-body">
        <div class="mf-story-pic"><canvas></canvas></div>
        <div class="mf-story-words">
          <p class="mf-story-text" aria-live="polite"></p>
          <div class="mf-story-nav">
            <button class="btn" data-act="prev">‹ Back</button>
            <span class="mf-dots">${PAGES.map(() => '<i></i>').join('')}</span>
            <button class="btn primary" data-act="next">Next ›</button>
          </div>
        </div>
      </div>
    </div>`;
  const canvas = root.querySelector('canvas');
  const g = canvas.getContext('2d');
  const v = new D.View();
  const text = root.querySelector('.mf-story-text');
  const dots = [...root.querySelectorAll('.mf-dots i')];
  const prev = root.querySelector('[data-act=prev]');
  const next = root.querySelector('[data-act=next]');
  let page = 0;
  let dead = false;
  let raf = 0;
  const t0 = performance.now();

  const show = (n) => {
    page = n;
    text.textContent = PAGES[n].text;
    dots.forEach((d, k) => d.classList.toggle('on', k === n));
    prev.disabled = n === 0;
    next.textContent = n === PAGES.length - 1 ? 'Let’s go!' : 'Next ›';
  };
  const finish = () => {
    if (dead) return;
    stop();
    done();
  };
  const stop = () => {
    dead = true;
    cancelAnimationFrame(raf);
  };
  const frame = () => {
    if (dead) return;
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr));
    const h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    PAGES[page].draw(g, v, (performance.now() - t0) / 1000, r.width || 1, r.height || 1);
    raf = requestAnimationFrame(frame);
  };
  next.onclick = () => {
    ctx.sfx('tap');
    if (page < PAGES.length - 1) show(page + 1);
    else finish();
  };
  prev.onclick = () => {
    ctx.sfx('tap');
    if (page > 0) show(page - 1);
  };
  canvas.onclick = () => next.onclick();
  root.querySelector('[data-act=skip]').onclick = () => {
    ctx.sfx('tap');
    finish();
  };
  root.querySelector('[data-act=back]').onclick = () => finish();
  show(0);
  raf = requestAnimationFrame(frame);
  return stop;
}
