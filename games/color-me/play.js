// Color Me in play: the coloring-book page on its sheet of paper, and the
// scribbling. A finger down picks the part it's in; the colour goes on
// there, inside its lines, wherever the finger goes after (until it's
// lifted); lifted, the part fills in if it's mostly coloured. Two fingers
// pinch to zoom in (and the brush gets finer) and move about; every
// scribble can be undone, back to the start. (The crayons and the eraser
// are buttons, outside: `pick(k)` picks one.)
import { page, partAt, scribble, finish, progress, render, snapshot, restore, own, sample, clear, unpack, babyPart, magicPart, alike, closest, open, BRUSH, ERASER } from './model.js';
import { emojiURL } from '../benji/emoji.js';

const TAU = Math.PI * 2;
export const ZOOM = 5; // (as far in as two fingers go)
const UNDOS = 60; // (scribbles kept to undo)
// Baby mode's reach round a tap, on the screen (CSS pixels).
const BABY_REACH = 70;
// The magic crayon's reach (CSS pixels): a finger down this near a part
// still to colour -- or coming this near it, scraping round -- colours it.
const MAGIC_REACH = 36;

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
    this.zoom = 1;
    this.undos = [];
    this.lines = hooks.lines ?? true;
    // The magic crayon: no picking -- a finger down on a part colours it in
    // its own colour.
    this.auto = hooks.auto ?? false;
    // Baby mode: a tap fills the part nearest the finger, all of it, in its
    // own colour.
    this.baby = hooks.baby ?? false;
    this.sparks = [];
    this.doneAt = null;
    this.t = 0;
    this.touched = 0;
    this.hinted = 0;
    this.resize();
    // Sized again whenever the canvas is: the crayons only come in under it
    // once the picture's worked out, and the iPad turns round. (Drawn at
    // the old size the paper comes out squashed.)
    this.ro = new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect();
      if (Math.abs(r.width - this.W) > 0.5 || Math.abs(r.height - this.H) > 0.5) this.resize();
    });
    this.ro.observe(canvas);
    // Worked out at about the size it's shown, sharp on the screen (but no
    // more than 720 across: a page that size is quick to work out).
    // (Or the size it was when it was coloured before, to carry on.)
    let n = Math.max(256, Math.min(720, Math.round(this.size * this.dpr)));
    this.ready = Promise.resolve(hooks.saved).then((rec) => {
      if (rec?.n >= 64 && rec.n <= 1024) n = rec.n;
      return pixels(pic.emoji, n).then((rgba) => [rgba, rec]);
    }).then(([rgba, rec]) => {
      if (this.dead) return;
      const P = page(rgba, n);
      // (As it was left; done already, no cheering again.)
      if (unpack(P, rec) && P.done) this.doneAt = -10;
      P.lines = this.lines;
      this.out = new ImageData(n, n);
      render(P, this.out.data);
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
    this.ro.disconnect();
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
    this.view(1);
  }

  // Zoomed in z times (1 to ZOOM), the picture's pixel (qx, qy) at the
  // page's (mx, my) -- as near as it can be with the picture still filling
  // its paper.
  view(z, q = null, m = null) {
    this.zoom = Math.max(1, Math.min(ZOOM, z));
    this.vs = this.size * this.zoom;
    const n = this.P?.n || 1;
    let vx = q ? m[0] - (q[0] / n) * this.vs : this.ox - (this.vs - this.size) / 2;
    let vy = q ? m[1] - (q[1] / n) * this.vs : this.oy - (this.vs - this.size) / 2;
    vx = Math.min(this.ox, Math.max(this.ox + this.size - this.vs, vx));
    vy = Math.min(this.oy, Math.max(this.oy + this.size - this.vs, vy));
    this.vx = vx;
    this.vy = vy;
    this.hooks.onZoom?.(this.zoom);
  }

  // Pick crayon k.
  pick(k) {
    this.k = k;
  }

  // A point on the page in the picture's pixels, and back.
  toPic(px, py) {
    const s = this.P.n / this.vs;
    return [(px - this.vx) * s, (py - this.vy) * s];
  }

  toScreen(x, y) {
    const s = this.vs / this.P.n;
    return [this.vx + (x + 0.5) * s, this.vy + (y + 0.5) * s];
  }

  // Show the lines round the parts, or not.
  setLines(on) {
    this.lines = on;
    if (!this.P) return;
    this.P.lines = on;
    this.show([0, 0, this.P.n - 1, this.P.n - 1]);
  }

  // Before a scribble on part `id`: kept, to undo it.
  // (One undo can be a few parts: the magic crayon's stroke carries on
  // into the parts in its colour -- each kept, as it gets to it.)
  keep(id) {
    this.undos.push([snapshot(this.P, id)]);
    if (this.undos.length > UNDOS) this.undos.shift();
    this.hooks.onUndos?.(this.undos.length);
  }
  keepMore(id) {
    this.undos.at(-1)?.push(snapshot(this.P, id));
  }

  // Start again: a clean page (and undo brings it all back).
  clear() {
    if (!this.P) return;
    this.keep();
    clear(this.P);
    this.show([0, 0, this.P.n - 1, this.P.n - 1]);
    this.doneAt = null;
  }

  // Back a scribble.
  undo() {
    const snaps = this.undos.pop();
    if (!snaps) return false;
    for (const snap of snaps.reverse()) this.show(restore(this.P, snap));
    if (!this.P.done) this.doneAt = null;
    this.hooks.onUndos?.(this.undos.length);
    return true;
  }

  // A finger down at (px, py) on the page: the part it's in (or -1).
  start(px, py) {
    if (!this.P) return -1;
    const [x, y] = this.toPic(px, py);
    if (this.auto) {
      const id = magicPart(this.P, x, y, this.reach());
      const k = own(this.P, id);
      if (k >= 0) this.k = k;
      return id;
    }
    // (Just on a line: the part nearest, a step or two off it.)
    // (A baby's tap: the part nearest, a good way round.)
    let id = partAt(this.P, x, y);
    const far = this.baby ? Math.round(this.P.n * 0.05) : 4;
    for (let d = 1; id < 0 && d <= far; d++) {
      for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, d], [d, -d], [-d, -d]]) {
        id = partAt(this.P, x + dx, y + dy);
        if (id >= 0) break;
      }
    }
    if ((this.auto || this.baby) && id >= 0) {
      const k = own(this.P, id);
      if (k >= 0) this.k = k;
    }
    return id;
  }

  reach() {
    return Math.min(this.P.n * 0.1, (MAGIC_REACH * this.P.n) / this.vs);
  }

  // The magic crayon, scraping round with nothing to colour yet: the part
  // still to colour it's come near enough to (or -1).
  near(px, py) {
    if (!this.P) return -1;
    const id = closest(this.P, ...this.toPic(px, py), this.reach(), (a) => open(this.P, a));
    const k = own(this.P, id);
    if (k >= 0) this.k = k;
    return id;
  }

  // Colour part `id` along a stroke from (ax, ay) to (bx, by), on the page
  // -- and, given `also` (the magic crayon), on into any other part in the
  // same colour it goes over (added to `also`, kept for undo).
  stroke(id, ax, ay, bx, by, also = null) {
    const P = this.P;
    if (!P || id < 0) return;
    const [x0, y0] = this.toPic(ax, ay);
    const [x1, y1] = this.toPic(bx, by);
    const r = (BRUSH * P.n) / this.zoom;
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (r * 0.4)));
    let box = null;
    for (let s = 0; s <= steps; s++) {
      const k = s / steps;
      const cx = x0 + (x1 - x0) * k;
      const cy = y0 + (y1 - y0) * k;
      const ids = [id];
      if (also) {
        for (const a of alike(P, id, cx, cy, r)) {
          if (!also.has(a)) {
            also.add(a);
            this.keepMore(a);
          }
          ids.push(a);
        }
      }
      for (const a of ids) {
        const b = scribble(P, a, this.k, cx, cy, r);
        if (b) box = box ? [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])] : b;
      }
    }
    if (box) this.show(box);
  }

  // The finger lifted off part `id`: does it fill in?
  lift(id) {
    const P = this.P;
    if (!P || id < 0) return;
    const res = finish(P, id, this.k !== ERASER);
    if (!res.filled) return;
    const A = P.parts[id];
    this.show([A.x0, A.y0, A.x1, A.y1]);
    const [cx, cy] = this.toScreen((A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2);
    this.burst(cx, cy, P.crayons[A.with].hex, 6 + Math.min(10, Math.round(Math.sqrt(A.size) / 8)));
    this.hooks.onFill?.();
    if (res.done && this.doneAt === null) {
      this.doneAt = this.t;
      for (let k = 0; k < 40; k++) {
        const c = P.crayons[k % P.crayons.length].hex;
        this.burst(this.ox + Math.random() * this.size, this.oy + Math.random() * this.size, c, 1);
      }
      this.hooks.onDone?.();
    }
  }

  // Baby mode's tap: the whole of part id, in its own colour, straight away.
  fill(id) {
    const P = this.P;
    const A = P.parts[id];
    this.keep(id);
    for (let y = A.y0; y <= A.y1; y++) {
      for (let x = A.x0; x <= A.x1; x++) {
        const i = y * P.n + x;
        if (P.part[i] === id) P.paint[i] = this.k;
      }
    }
    this.show([A.x0, A.y0, A.x1, A.y1]);
    if (A.filled || A.paper) {
      // (Filled already, or the paper: no pop -- but a sparkle all the same.)
      const [cx, cy] = this.toScreen(...(A.spot ??= this.spot(id)));
      this.burst(cx, cy, P.crayons[this.k].hex, 4);
    }
    this.lift(id);
    this.hooks.onStroke?.();
  }

  // Colour in a whole part with crayon k, as a finger would (for tests).
  colorIn(id, k = this.k) {
    const P = this.P;
    const A = P.parts[id];
    const was = this.k;
    this.k = k;
    this.keep(id);
    for (let y = A.y0; y <= A.y1; y++) {
      for (let x = A.x0; x <= A.x1; x++) {
        if (P.part[y * P.n + x] === id) scribble(P, id, k, x, y, 0.5);
      }
    }
    this.show([A.x0, A.y0, A.x1, A.y1]);
    this.lift(id);
    this.k = was;
  }

  // Held down, the picture in the corner: the page as the picture has it,
  // every part in its own colour, in place of yours -- let go, yours again.
  peek(on) {
    if (!this.P) return;
    if (on) {
      const n = this.P.n;
      if (!this.peekSheet) {
        this.peekSheet = document.createElement('canvas');
        this.peekSheet.width = this.peekSheet.height = n;
      }
      const img = new ImageData(n, n);
      sample(this.P, img.data);
      this.peekSheet.getContext('2d').putImageData(img, 0, 0);
    }
    this.peeking = on;
  }

  // Bring a box of the page up to date on the sheet.
  show(box) {
    render(this.P, this.out.data, box);
    this.sg.putImageData(this.out, 0, 0, box[0], box[1], box[2] - box[0] + 1, box[3] - box[1] + 1);
  }

  // The picture as it's been coloured, small (a data URL), for the page of
  // them all.
  thumbnail(px = 120) {
    if (!this.sheet) return null;
    const c = document.createElement('canvas');
    c.width = c.height = px;
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(this.sheet, 0, 0, px, px);
    return c.toDataURL('image/png');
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
    let cur = null; // (a scribble)
    let pinch = null;
    const fingers = new Map();
    const at = (e) => {
      const r = c.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const two = () => {
      const [a, b] = [...fingers.values()];
      return { m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])) };
    };
    const down = (e) => {
      e.preventDefault();
      this.touched = this.t;
      try {
        c.setPointerCapture(e.pointerId);
      } catch {
        // (Not a pointer it can hold on to: fine.)
      }
      fingers.set(e.pointerId, at(e));
      if (!this.P) return;
      if (fingers.size === 2) {
        // A second finger: a pinch, not a scribble -- what the first one
        // did, if only just begun, undone.
        if (cur) {
          if (cur.part >= 0 && this.t - cur.t0 < 0.4 && cur.moved < 30) this.undo();
          else lift(cur);
          cur = null;
        }
        const { m, d } = two();
        pinch = { d, z: this.zoom, q: this.toPic(...m) };
        return;
      }
      if (fingers.size > 2 || pinch) return;
      const p = at(e);
      if (this.baby) {
        // (Generous: anywhere near a part still to colour -- a fingertip and
        // a half on the screen, however far it's zoomed in.)
        const [x, y] = this.toPic(...p);
        const id = babyPart(this.P, x, y, Math.min(this.P.n * 0.2, (BABY_REACH * this.P.n) / this.vs));
        if (id >= 0) {
          const k = own(this.P, id);
          if (k >= 0) this.k = k;
          this.fill(id);
        }
        return;
      }
      cur = { id: e.pointerId, p, part: this.start(...p), t0: this.t, moved: 0, also: this.auto ? new Set() : null };
      if (cur.part >= 0) this.keep(cur.part);
      this.stroke(cur.part, ...p, ...p, cur.also);
    };
    // (A stroke done: each part it coloured, filled in?)
    const lift = (c) => {
      this.lift(c.part);
      c.also?.forEach((a) => this.lift(a));
    };
    const move = (e) => {
      if (!fingers.has(e.pointerId)) return;
      e.preventDefault();
      const p = at(e);
      fingers.set(e.pointerId, p);
      if (pinch && fingers.size >= 2) {
        const { m, d } = two();
        this.view(pinch.z * (d / pinch.d), pinch.q, m);
        return;
      }
      if (!cur || e.pointerId !== cur.id) return;
      cur.moved += Math.hypot(p[0] - cur.p[0], p[1] - cur.p[1]);
      if (cur.part < 0 && this.auto) {
        // (Down with nothing near: the first part still to colour it comes
        // near, that's the one.)
        cur.part = this.near(...p);
        if (cur.part >= 0) this.keep(cur.part);
      }
      this.stroke(cur.part, ...cur.p, ...p, cur.also);
      cur.p = p;
    };
    const up = (e) => {
      fingers.delete(e.pointerId);
      if (fingers.size === 0) pinch = null;
      if (!cur || e.pointerId !== cur.id) return;
      const was = cur;
      cur = null;
      lift(was);
      this.hooks.onStroke?.();
    };
    // (A mouse wheel zooms, too.)
    const wheel = (e) => {
      if (!this.P) return;
      e.preventDefault();
      const m = at(e);
      this.view(this.zoom * Math.exp(-e.deltaY * 0.002), this.toPic(...m), m);
    };
    c.addEventListener('pointerdown', down);
    c.addEventListener('pointermove', move);
    c.addEventListener('pointerup', up);
    c.addEventListener('pointercancel', up);
    c.addEventListener('wheel', wheel, { passive: false });
    this.unbind = () => {
      c.removeEventListener('pointerdown', down);
      c.removeEventListener('pointermove', move);
      c.removeEventListener('pointerup', up);
      c.removeEventListener('pointercancel', up);
      c.removeEventListener('wheel', wheel);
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
    // Nearly done, but a part or two missed (a little one, often): left a
    // while, they twinkle.
    const P = this.P;
    if (P && !P.done && P.left > 0 && P.left <= 3 && this.t - this.touched > 5 && this.t - this.hinted > 2.5) {
      this.hinted = this.t;
      P.parts.forEach((A, id) => {
        if (A.ink || A.paper || A.filled) return;
        // (Where it's still white: a few of those spots.)
        const gaps = [];
        for (let y = A.y0; y <= A.y1; y++) {
          for (let x = A.x0; x <= A.x1; x++) {
            const i = y * P.n + x;
            if (P.part[i] === id && P.core[i] && P.paint[i] < 0) gaps.push([x + 0.5, y + 0.5]);
          }
        }
        if (!gaps.length) gaps.push((A.spot ??= this.spot(id)));
        for (let k = 0; k < 3; k++) this.burst(...this.toScreen(...gaps[Math.floor(Math.random() * gaps.length)]), '#ffd23f', 2);
      });
    }
  }

  // A point well inside part id (the one of it nearest the middle of its box).
  spot(id) {
    const { P } = this;
    const A = P.parts[id];
    const cx = (A.x0 + A.x1) / 2;
    const cy = (A.y0 + A.y1) / 2;
    let best = Infinity;
    let at = [cx, cy];
    for (let y = A.y0; y <= A.y1; y++) {
      for (let x = A.x0; x <= A.x1; x++) {
        const i = y * P.n + x;
        if (P.part[i] !== id || P.line[i]) continue;
        const d = (x - cx) ** 2 + (y - cy) ** 2;
        if (d < best) [best, at] = [d, [x + 0.5, y + 0.5]];
      }
    }
    return at;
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
    if (g.roundRect) g.roundRect(this.ox - m, this.oy - m, this.size + 2 * m, this.size + 2 * m, 14);
    else g.rect(this.ox - m, this.oy - m, this.size + 2 * m, this.size + 2 * m);
    g.fill();
    g.shadowColor = 'transparent';
    if (this.sheet) {
      // (Celebrating: a little bounce.)
      const age = this.doneAt === null ? 1 : this.t - this.doneAt;
      const s = age < 0.6 ? 1 + 0.06 * Math.sin((age / 0.6) * Math.PI) : 1;
      const z = this.vs * s;
      g.save();
      g.beginPath();
      g.rect(this.ox - m, this.oy - m, this.size + 2 * m, this.size + 2 * m);
      g.clip();
      g.imageSmoothingQuality = 'high';
      g.drawImage(this.peeking ? this.peekSheet : this.sheet, this.vx + (this.vs - z) / 2, this.vy + (this.vs - z) / 2, z, z);
      g.restore();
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
