// Color Me in play: the picture, a coloring-book page, filling with colour
// wherever the colour picked is swiped over its own parts of it. (The
// swatches are buttons, outside: `color(k)` picks one.)
import { page, grey, paint, progress, BRUSH } from './model.js';
import { emojiURL } from '../benji/emoji.js';

const TAU = Math.PI * 2;

// The picture's pixels, n across: drawn from its SVG.
export function pixels(ch, n) {
  const img = new Image();
  img.src = emojiURL(ch);
  return img.decode().then(() => {
    const c = document.createElement('canvas');
    c.width = c.height = n;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, n, n);
    return g.getImageData(0, 0, n, n).data;
  });
}

export class Play {
  constructor(canvas, pic, hooks) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.pic = pic;
    this.hooks = hooks;
    this.k = 0;
    this.P = null; // (till the picture's in)
    this.sparks = [];
    this.dabs = [];
    this.doneAt = null;
    this.t = 0;
    this.resize();
    // Worked out at about the size it's shown, sharp on the screen (but no
    // more than 720 across: a page that size is quick to work out).
    const n = Math.max(256, Math.min(720, Math.round(this.size * this.dpr)));
    this.ready = pixels(pic.emoji, n).then((rgba) => {
      if (this.dead) return;
      const P = page(rgba, n);
      this.color = rgba;
      this.paper = grey(P, rgba);
      this.out = new ImageData(new Uint8ClampedArray(this.paper), n, n);
      this.sheet = document.createElement('canvas');
      this.sheet.width = this.sheet.height = n;
      this.sg = this.sheet.getContext('2d');
      this.sg.putImageData(this.out, 0, 0);
      this.P = P;
      this.hooks.onReady?.(P);
    });
    this.bind();
    let last = performance.now();
    const loop = (now) => {
      this.update(Math.min(0.05, (now - last) / 1000));
      last = now;
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.unbind?.();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(1, rect.width);
    this.H = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    // The picture: a square, as big as fits.
    this.size = Math.max(40, Math.min(this.W, this.H) * 0.92);
    this.ox = (this.W - this.size) / 2;
    this.oy = (this.H - this.size) / 2;
    this.bg = null;
  }

  // Pick colour k.
  pick(k) {
    this.k = k;
  }

  // A point on the page in the picture's pixels, and back.
  toPic(px, py) {
    const s = this.P.n / this.size;
    return [(px - this.ox) * s, (py - this.oy) * s];
  }

  toScreen(x, y) {
    const s = this.size / this.P.n;
    return [this.ox + (x + 0.5) * s, this.oy + (y + 0.5) * s];
  }

  // Colour along a swipe from (ax, ay) to (bx, by), on the page.
  swipe(ax, ay, bx, by) {
    const P = this.P;
    if (!P || P.done) return;
    const [x0, y0] = this.toPic(ax, ay);
    const [x1, y1] = this.toPic(bx, by);
    const r = BRUSH * P.n;
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (r * 0.4)));
    let box = null;
    const filled = [];
    const finished = [];
    let wrong = null;
    let any = false;
    for (let s = 0; s <= steps; s++) {
      if (s === 0 && (ax !== bx || ay !== by)) continue; // (the start's done already)
      const k = s / steps;
      const res = paint(P, this.k, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, r);
      if (res.box) {
        any = true;
        box = box ? [Math.min(box[0], res.box[0]), Math.min(box[1], res.box[1]), Math.max(box[2], res.box[2]), Math.max(box[3], res.box[3])] : res.box;
      }
      filled.push(...res.filled);
      finished.push(...res.finished);
      if (res.wrong !== null) wrong = res.wrong;
      if (res.done) break;
    }
    if (box) this.show(box);
    for (const id of filled) {
      const A = P.areas[id];
      if (A.speck) continue;
      const [cx, cy] = this.toScreen((A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2);
      this.burst(cx, cy, P.colors[A.color].hex, 6 + Math.min(10, Math.round(Math.sqrt(A.size) / 8)));
    }
    if (filled.some((id) => !P.areas[id].speck)) this.hooks.onFill?.();
    for (const c of finished) this.hooks.onFinish?.(c);
    if (P.done && this.doneAt === null) {
      this.doneAt = this.t;
      for (let k = 0; k < 40; k++) {
        const c = P.colors[k % P.colors.length].hex;
        this.burst(this.ox + Math.random() * this.size, this.oy + Math.random() * this.size, c, 1);
      }
      this.hooks.onDone?.();
    } else if (!any && wrong !== null) this.hooks.onWrong?.(wrong);
  }

  // Bring the coloured-in pixels in a box up on the sheet.
  show([x0, y0, x1, y1]) {
    const { n, shown } = this.P;
    const d = this.out.data;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = y * n + x;
        if (!shown[i]) continue;
        const j = i * 4;
        d[j] = this.color[j];
        d[j + 1] = this.color[j + 1];
        d[j + 2] = this.color[j + 2];
        d[j + 3] = this.color[j + 3];
      }
    }
    this.sg.putImageData(this.out, 0, 0, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
  }

  burst(x, y, color, m) {
    for (let k = 0; k < m; k++) {
      const a = Math.random() * TAU;
      const v = 40 + Math.random() * 120;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, color, t: 0, life: 0.6 + Math.random() * 0.5, r: 3 + Math.random() * 4 });
    }
  }

  progress() {
    return this.P ? progress(this.P) : 0;
  }

  bind() {
    const c = this.canvas;
    let last = null;
    const at = (e) => {
      const r = c.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const down = (e) => {
      e.preventDefault();
      c.setPointerCapture?.(e.pointerId);
      last = { id: e.pointerId, p: at(e) };
      this.swipe(...last.p, ...last.p);
      this.dabs.push({ x: last.p[0], y: last.p[1], t: 0 });
    };
    const move = (e) => {
      if (!last || e.pointerId !== last.id) return;
      e.preventDefault();
      const p = at(e);
      this.swipe(...last.p, ...p);
      last.p = p;
      if (this.dabs.length < 40) this.dabs.push({ x: p[0], y: p[1], t: 0 });
    };
    const up = (e) => {
      if (last && e.pointerId === last.id) last = null;
    };
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    this.unbind = () => {
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
    };
  }

  update(dt) {
    this.t += dt;
    for (const s of this.sparks) {
      s.t += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 260 * dt;
    }
    this.sparks = this.sparks.filter((s) => s.t < s.life);
    for (const d of this.dabs) d.t += dt;
    this.dabs = this.dabs.filter((d) => d.t < 0.35);
  }

  draw() {
    const { g, W, H } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.bg) {
      this.bg = g.createLinearGradient(0, 0, 0, H);
      this.bg.addColorStop(0, '#fff8ec');
      this.bg.addColorStop(1, '#ffe9cc');
    }
    g.fillStyle = this.bg;
    g.fillRect(0, 0, W, H);
    // The paper.
    g.fillStyle = '#ffffff';
    g.shadowColor = 'rgba(120,80,40,0.18)';
    g.shadowBlur = 16;
    g.shadowOffsetY = 4;
    const m = this.size * 0.03;
    g.beginPath();
    g.roundRect?.(this.ox - m, this.oy - m, this.size + 2 * m, this.size + 2 * m, 14);
    if (!g.roundRect) g.rect(this.ox - m, this.oy - m, this.size + 2 * m, this.size + 2 * m);
    g.fill();
    g.shadowColor = 'transparent';
    if (this.sheet) {
      // (Celebrating: a little bounce.)
      const age = this.doneAt === null ? 1 : this.t - this.doneAt;
      const s = age < 0.6 ? 1 + 0.06 * Math.sin((age / 0.6) * Math.PI) : 1;
      const z = this.size * s;
      g.imageSmoothingQuality = 'high';
      g.drawImage(this.sheet, this.ox + (this.size - z) / 2, this.oy + (this.size - z) / 2, z, z);
    }
    // Where the finger's been: a soft dab of the colour.
    const color = this.P?.colors[this.k]?.hex;
    if (color && !this.P.done) {
      const r = BRUSH * this.size;
      for (const d of this.dabs) {
        g.globalAlpha = 0.35 * (1 - d.t / 0.35);
        g.fillStyle = color;
        g.beginPath();
        g.arc(d.x, d.y, r, 0, TAU);
        g.fill();
      }
      g.globalAlpha = 1;
    }
    for (const s of this.sparks) {
      g.globalAlpha = Math.max(0, 1 - s.t / s.life);
      g.fillStyle = s.color;
      star(g, s.x, s.y, s.r * (1 + s.t));
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 1;
      g.stroke();
    }
    g.globalAlpha = 1;
  }
}

function star(g, x, y, r) {
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}
