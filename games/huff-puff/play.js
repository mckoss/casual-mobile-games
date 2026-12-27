// Huff & Puff, in play: building (drag from joint to joint, or tap one and
// then the other; rub pieces out; pinch to look closer), then the test --
// the wolf's huffing, the cart, the snow, the stomping -- with every piece
// coloured by how hard it's working, and the wreck, if that's how it goes.
import { MATS, dist, key, joints, place, refuse, total, unready, grid, costOf } from './model.js';
import { BOAST, Sim } from './engine.js';
import * as D from './draw.js';
import { SAYS } from './voice.js';

const FINGER = 30; // (CSS pixels: how near a joint a press has to be, at least)
const SLOW = 0.3; // when something snaps, time goes this slowly,
const SLOW_FOR = 0.6; // for this long
const BITS = { straw: '#f0c64e', stick: '#a06c42', brick: '#c4573f', rope: '#ecd09a', wall: '#b5764b', roof: '#e2b34d', beam: '#a8764b', road: '#9ba0ac' };
const pieceId = (p) => `${p.mat}:${[key(p.a), key(p.b)].sort().join('/')}`;

export class Play {
  constructor(canvas, L, hooks = {}, { pieces = [] } = {}) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.L = L;
    this.hooks = hooks;
    this.v = new D.View();
    this.S = D.sceneOf(L);
    this.pieces = pieces;
    this.past = [];
    this.mat = L.mats[L.mats.length > 1 && L.mats[0] === 'straw' ? 1 : 0];
    this.erasing = false;
    this.from = null; // the joint a piece is being drawn from
    this.to = null; // where it would go
    this.finger = null;
    this.pointers = new Map();
    this.pinch = null;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.time = 0;
    this.state = 'build'; // 'test', 'after'
    this.sim = null;
    this.last = new Map(); // from the last test: piece -> { peak, pull, broke }
    this.bits = [];
    this.streaks = [];
    this.wolf = { x: 0, hat: 0, side: -1 };
    this.slow = 0;
    this.jolt = 0;
    this.plan = false;
    this.paused = false;
    this.used = pieces.length > 0;
    this.resize();
    this.cam = this.goal();
    Object.assign(this.v, this.cam);
    this.bind();
    this.lastT = performance.now();
    this.frame = this.frame.bind(this);
    this.raf = requestAnimationFrame(this.frame);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointermove', this.onMove);
    c.removeEventListener('pointerup', this.onUp);
    c.removeEventListener('pointercancel', this.onUp);
    this.dead = true;
  }

  // --------------------------------------------------------------- camera

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2.5, globalThis.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.dpr = dpr;
    this.v.W = r.width || 1;
    this.v.H = r.height || 1;
  }

  // What the camera wants: building, where you can build; testing, room for
  // the wolf (or the cart's run-up) too.
  goal() {
    const { W, H } = this.v;
    const L = this.L;
    let [x0, , x1, y1] = L.box;
    const y0 = L.gap ? -L.gap[2] - 0.5 : -0.75;
    x0 -= 0.55;
    x1 += 0.55;
    y1 += L.pigs.some((p) => p[1] >= y1 - 1) ? 1.5 : 0.6;
    if (L.gap) x0 = Math.min(x0, L.gap[0] - 1.95);
    if (this.state !== 'build') {
      if (L.tests.some((t) => t.t === 'puff' && t.dir > 0) || L.tests.some((t) => t.t === 'stomp')) x0 = Math.min(x0, this.wolfHome(-1) - 1);
      if (L.tests.some((t) => t.t === 'puff' && t.dir < 0)) x1 = Math.max(x1, this.wolfHome(1) + 1);
      if (L.gap) {
        x0 = Math.min(x0, L.gap[0] - 2.3);
        x1 = Math.max(x1, L.gap[1] + 2.3);
      }
    }
    const top = 62; // (the coins, and the tip's edge)
    let s = Math.min(W / (x1 - x0), (H - top) / (y1 - y0), 92);
    if (this.state === 'build') s *= this.zoom;
    const cx = (x0 + x1) / 2 + (this.state === 'build' ? this.pan.x : 0);
    const spare = (H - top) / s - (y1 - y0);
    // (Height to spare: a third below ground, the rest sky.)
    const yy = y0 - Math.max(0, spare) * 0.36 + (this.state === 'build' ? this.pan.y : 0);
    return { x0: cx - W / s / 2, y0: yy, s };
  }

  // Where the wolf stands: just outside the plot.
  wolfHome(side) {
    const [x0, , x1] = this.L.box;
    const posts = this.L.anchors.map((a) => a[0]);
    return side < 0 ? Math.min(Math.min(...posts) - 1.7, Math.max(x0 - 0.9, Math.min(...posts) - 2.6)) : Math.max(Math.max(...posts) + 1.7, Math.min(x1 + 0.9, Math.max(...posts) + 2.6));
  }

  // --------------------------------------------------------------- building

  spent() { return total(this.pieces); }

  pick(mat) {
    this.mat = mat;
    this.erasing = false;
    this.from = null;
    this.to = null;
  }

  erase(on) {
    this.erasing = on;
    this.from = null;
    this.to = null;
  }

  keepPast() {
    this.past.push(this.pieces);
    if (this.past.length > 100) this.past.shift();
  }

  change(pieces) {
    this.keepPast();
    this.pieces = pieces;
    this.used = true;
    this.hooks.onChange?.(this);
  }

  undo() {
    if (this.state !== 'build' || !this.past.length) return false;
    this.pieces = this.past.pop();
    this.from = null;
    this.to = null;
    this.hooks.onChange?.(this);
    return true;
  }

  clear() {
    if (this.pieces.length) this.change([]);
    this.last.clear();
  }

  // The joint nearest a point on the screen, if there's one near enough (in
  // free play, any dot will do).
  jointAt(px, py) {
    let best = null;
    let d = Math.max(FINGER, this.v.s * 0.55);
    for (const p of this.L.free ? grid(this.L) : joints(this.L, this.pieces)) {
      const e = Math.hypot(this.v.sx(p[0]) - px, this.v.sy(p[1]) - py);
      if (e < d) {
        d = e;
        best = p;
      }
    }
    return best;
  }

  // Where a piece from `from` would go, for a finger there: the nearest
  // point on the grid it can reach (a finger too far off is drawn in).
  target(from, px, py) {
    let x = this.v.wx(px);
    let y = this.v.wy(py);
    const far = Math.hypot(x - from[0], y - from[1]);
    const max = MATS[this.mat].max;
    if (far > max) {
      x = from[0] + ((x - from[0]) * max) / far;
      y = from[1] + ((y - from[1]) * max) / far;
    }
    let best = null;
    let d = 0.95;
    for (let gx = Math.floor(x) - 1; gx <= Math.ceil(x) + 1; gx++) {
      for (let gy = Math.floor(y) - 1; gy <= Math.ceil(y) + 1; gy++) {
        const p = [gx, gy];
        const e = Math.hypot(gx - x, gy - y);
        if (e >= d || (gx === from[0] && gy === from[1])) continue;
        const no = refuse(this.L, this.pieces, this.mat, from, p);
        if (no && no !== 'coins') continue;
        d = e;
        best = { p, no };
      }
    }
    return best;
  }

  build(from, to) {
    const no = refuse(this.L, this.pieces, this.mat, from, to);
    if (no) {
      this.hooks.onRefuse?.(no, this.mat);
      this.hooks.sfx?.('buzz');
      return false;
    }
    this.change(place(this.L, this.pieces, this.mat, from, to));
    this.hooks.sfx?.(this.mat === 'rope' ? 'twang' : this.mat === 'brick' ? 'clack' : 'stick', this.mat === 'brick' ? { kind: 'stone', vol: 0.5 } : undefined);
    this.hooks.haptic?.(12);
    return true;
  }

  rub(px, py) {
    const x = this.v.wx(px);
    const y = this.v.wy(py);
    let best = -1;
    let d = Math.max(0.32, 20 / this.v.s);
    this.pieces.forEach((p, k) => {
      const dx = p.b[0] - p.a[0];
      const dy = p.b[1] - p.a[1];
      const u = Math.max(0.1, Math.min(0.9, ((x - p.a[0]) * dx + (y - p.a[1]) * dy) / (dx * dx + dy * dy)));
      const e = Math.hypot(x - p.a[0] - dx * u, y - p.a[1] - dy * u);
      if (e < d) {
        d = e;
        best = k;
      }
    });
    if (best < 0) return false;
    const p = this.pieces[best];
    this.burst(p.mat, (p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2, 5);
    this.change(this.pieces.filter((_, k) => k !== best));
    this.hooks.sfx?.('pop');
    return true;
  }

  bind() {
    const c = this.canvas;
    const at = (e) => {
      const r = c.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    this.onDown = (e) => {
      e.preventDefault();
      try { c.setPointerCapture?.(e.pointerId); } catch { /* (gone already) */ }
      const [x, y] = at(e);
      this.pointers.set(e.pointerId, { x, y });
      if (this.state !== 'build') return;
      if (this.pointers.size === 2) {
        // Two fingers: look closer, or along.
        this.drag = null;
        this.to = null;
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoom, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, pan: { ...this.pan } };
        return;
      }
      if (this.pointers.size > 2) return;
      if (this.erasing) {
        this.drag = { rub: true };
        this.rub(x, y);
        return;
      }
      const j = this.jointAt(x, y);
      this.drag = { x, y, moved: false, was: this.from };
      this.finger = { x, y };
      if (j) {
        // (A joint already picked, and this one in reach of it: that's the
        // other end. Else it's a new start.)
        this.drag.joint = j;
        if (this.from && key(j) !== key(this.from) && dist(j, this.from) <= MATS[this.mat].max + 1e-6) this.drag.end = true;
        else {
          this.from = j;
          this.hooks.sfx?.('tap');
        }
      }
    };
    this.onMove = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      const [x, y] = at(e);
      this.pointers.set(e.pointerId, { x, y });
      if (this.state !== 'build') return;
      if (this.pinch && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        this.zoom = Math.min(2.6, Math.max(1, (this.pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / Math.max(20, this.pinch.d)));
        const [w, h] = [this.L.box[2] - this.L.box[0], this.L.box[3] + 2];
        const lim = (q, m) => Math.max(-m, Math.min(m, q));
        this.pan.x = lim(this.pinch.pan.x - ((a.x + b.x) / 2 - this.pinch.x) / this.v.s, (w / 2) * (1 - 1 / this.zoom) + 0.01);
        this.pan.y = lim(this.pinch.pan.y + ((a.y + b.y) / 2 - this.pinch.y) / this.v.s, h * (1 - 1 / this.zoom) + 0.01);
        return;
      }
      const d = this.drag;
      if (!d) return;
      if (d.rub) return void this.rub(x, y);
      this.finger = { x, y };
      if (!d.moved && Math.hypot(x - d.x, y - d.y) > 9) {
        d.moved = true;
        // (Dragging out of a joint starts there, whatever was picked before.)
        if (d.joint) {
          this.from = d.joint;
          d.end = false;
        }
      }
      if (d.moved && this.from && d.joint) {
        const was = this.to && key(this.to.p);
        this.to = Math.hypot(x - this.v.sx(this.from[0]), y - this.v.sy(this.from[1])) < this.v.s * 0.4 ? null : this.target(this.from, x, y);
        if (this.to && key(this.to.p) !== was) this.hooks.haptic?.(6);
      }
    };
    this.onUp = (e) => {
      if (!this.pointers.delete(e.pointerId)) return;
      if (this.pinch) {
        if (this.pointers.size < 2) this.pinch = null;
        this.drag = null;
        return;
      }
      const d = this.drag;
      this.drag = null;
      this.finger = null;
      if (this.state !== 'build' || !d || d.rub || e.type === 'pointercancel') {
        this.to = null;
        return;
      }
      if (d.moved) {
        if (this.to && this.from) this.build(this.from, this.to.p);
        else if (this.from && d.joint) this.missed(...Object.values(at(e)));
        this.from = null;
        this.to = null;
        return;
      }
      // A tap: the first end, or the second.
      if (this.from && d.was) {
        if (d.end) {
          this.build(d.was, d.joint);
          this.from = null;
        } else if (d.joint && key(d.joint) === key(d.was)) this.from = null; // (tapped again: never mind)
        else if (!d.joint) {
          const [x, y] = at(e);
          const t = this.target(d.was, x, y);
          const near = t && Math.hypot(this.v.sx(t.p[0]) - x, this.v.sy(t.p[1]) - y) < Math.max(FINGER, this.v.s * 0.6);
          if (near) this.build(d.was, t.p);
          this.from = null;
        }
      }
      this.to = null;
    };
    c.addEventListener('pointerdown', this.onDown);
    c.addEventListener('pointermove', this.onMove);
    c.addEventListener('pointerup', this.onUp);
    c.addEventListener('pointercancel', this.onUp);
  }

  // Let go somewhere a piece can't go: say why.
  missed(px, py) {
    const p = [Math.round(this.v.wx(px)), Math.round(this.v.wy(py))];
    if (key(p) === key(this.from)) return;
    const no = refuse(this.L, this.pieces, this.mat, this.from, p);
    if (no) this.hooks.onRefuse?.(no, this.mat);
  }

  // ---------------------------------------------------------------- testing

  test() {
    if (this.state !== 'build') return false;
    const missing = unready(this.L, this.pieces);
    if (missing.length) {
      this.hooks.onRefuse?.('pigs');
      this.hooks.sfx?.('buzz');
      this.nag = this.time;
      return false;
    }
    this.from = null;
    this.to = null;
    this.drag = null;
    this.plan = false;
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.state = 'test';
    this.wolf = { x: this.wolfHome(-1) - 3, hat: 0, side: -1, mood: 'sly', to: this.wolfHome(-1) };
    this.say = null;
    this.puffed = '';
    this.bits = [];
    this.streaks = [];
    this.sim = new Sim(this.L, this.pieces, {
      onTest: (t, k) => this.began(t, k),
      onBlow: (t, k) => {
        this.hooks.sfx?.('blow');
        this.wolf.lastBlow = k === t.blows - 1;
      },
      onStomp: () => {
        this.wolf.stomp = 1;
        this.jolt = 1;
        this.hooks.sfx?.('stomp');
        this.hooks.haptic?.(60);
        for (let k = 0; k < 8; k++) this.puffOfDust(this.wolf.x + (Math.random() - 0.5), 0);
      },
      onSnap: (m, x, y) => {
        this.burst(m.mat, x, y, 12);
        this.hooks.sfx?.(m.mat === 'brick' ? 'bump' : m.mat === 'rope' ? 'twang' : 'snap');
        this.hooks.haptic?.(40);
        if (!this.slowed) this.slow = SLOW_FOR;
        this.slowed = true;
      },
      onThud: (n, v) => {
        if (v > 3) this.hooks.sfx?.('bump');
        this.puffOfDust(n.x, n.y);
      },
      onLost: (why) => {
        this.wolf.mood = 'glad';
        if (why === 'cart') this.act(this.now.who === 'wolf' ? 'wolf-whoops' : 'pig-whoops', 2.5);
        else {
          // (The pigs, then the wolf.)
          this.hooks.onAct?.('oh-no');
          this.act('ha', 4.5, 0.65);
        }
      },
      onAcross: () => this.hooks.sfx?.('checkpoint'),
      onEnd: (won) => this.ended(won),
    });
    this.slowed = false;
    this.hooks.onPhase?.('test');
    return true;
  }

  // Someone speaks: out loud, and in a bubble for so many seconds (wait: once
  // whoever's speaking already has finished).
  act(name, secs, wait = 0) {
    this.say = { text: SAYS[name], from: this.time + wait, until: this.time + wait + secs };
    this.hooks.onAct?.(name, { after: wait > 0 });
  }

  began(t, k) {
    this.now = t;
    if (t.t === 'cart' && t.who === 'pigs') this.hooks.onAct?.('whee');
    const w = this.wolf;
    if (t.t === 'puff') {
      const side = t.dir > 0 ? -1 : 1;
      w.side = side;
      w.to = this.wolfHome(side);
    } else if (t.t === 'stomp') {
      w.to = this.wolfHome(-1);
      if (!k) this.act('stomp', 3.4);
    }
  }

  // Back to building: as it was, with what the test showed.
  back() {
    if (this.state === 'build') return;
    this.remember();
    this.sim = null;
    this.state = 'build';
    this.slow = 0;
    this.hooks.onPhase?.('build');
  }

  remember() {
    if (!this.sim) return;
    this.last.clear();
    for (const m of this.sim.members) {
      if (m.stub || (m.piece.fixed && m !== this.sim.first)) continue;
      this.last.set(pieceId(m.piece), { peak: m.peak, pull: m.peakPull, broke: m === this.sim.first });
    }
  }

  ended(won) {
    this.state = 'after';
    this.wolf.mood = won ? 'dizzy' : 'glad';
    this.won = won;
    if (won) {
      this.act(this.now?.t !== 'cart' ? 'phew' : this.now.who === 'wolf' ? 'soup' : 'made-it', 6);
      this.hooks.onAct?.('hooray', { after: true });
      for (let k = 0; k < 70; k++) this.confetti();
    }
    this.hooks.onPhase?.('after');
    this.hooks.onEnd?.({ ...this.sim.result(), won, spent: this.spent() });
  }

  // ---------------------------------------------------------------- effects

  burst(mat, x, y, n) {
    for (let k = 0; k < n; k++) {
      this.bits.push({ x, y, vx: (Math.random() - 0.5) * 5, vy: Math.random() * 4, a: Math.random() * 6, va: (Math.random() - 0.5) * 14, r: 0.04 + Math.random() * 0.07, color: BITS[mat], life: 0.9 + Math.random() * 0.5 });
    }
  }

  puffOfDust(x, y) {
    if (this.bits.length > 160) return;
    this.bits.push({ x, y: y + 0.05, vx: (Math.random() - 0.5) * 1.6, vy: 0.5 + Math.random(), dust: true, r: 0.1 + Math.random() * 0.12, color: '#e9dcc3', life: 0.6 });
  }

  confetti() {
    const { v } = this;
    this.bits.push({ x: v.wx(Math.random() * v.W), y: v.wy(-20 - Math.random() * 160), vx: (Math.random() - 0.5) * 1.5, vy: -1 - Math.random() * 1.5, a: Math.random() * 6, va: (Math.random() - 0.5) * 9, r: 0.07 + Math.random() * 0.05, color: ['#ffc93c', '#e8483f', '#3f8ae0', '#06d6a0', '#ff70a6'][Math.floor(Math.random() * 5)], life: 4, float: true });
  }

  frame(now) {
    if (this.dead) return;
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (now - this.lastT) / 1000));
    this.lastT = now;
    if (!this.paused) this.tick(dt);
    this.draw();
  }

  tick(dt) {
    this.time += dt;
    let ds = dt;
    if (this.slow > 0) {
      this.slow -= dt;
      ds = dt * SLOW;
    }
    if (this.sim && (this.state === 'test' || !this.won)) this.sim.advance(ds);
    this.jolt = Math.max(0, this.jolt - dt * 1.6);
    const w = this.wolf;
    if (this.state !== 'build') {
      const d = (w.to ?? w.x) - w.x;
      const v = Math.min(Math.abs(d), dt * Math.max(4.2, Math.abs(d) * 1.4));
      w.walking = Math.abs(d) > 0.05;
      w.dir = d > 0 ? 1 : -1;
      w.x += Math.sign(d) * v;
      w.stomp = Math.max(0, (w.stomp || 0) - dt * 3);
      if (w.lastBlow && this.sim?.blowing) w.hat = Math.min(1, w.hat + dt * 1.1);
    }
    const wind = this.sim?.wind || 0;
    if (Math.abs(wind) > 0.05 && this.streaks.length < 46) {
      const dir = Math.sign(wind);
      for (let k = 0; k < 2; k++) {
        const u = Math.random();
        const top = Math.max(3, this.L.box[3]);
        this.streaks.push({ x: w.x + dir * 0.9, y: 1.4, ty: 0.2 + u * top, dir, v: 8 + Math.random() * 5, len: 0.5 + Math.random() * 0.9, life: 1.2, leaf: Math.random() < 0.12 });
      }
    }
    for (const q of this.streaks) {
      q.x += q.dir * q.v * dt;
      q.y += (q.ty - q.y) * Math.min(1, dt * 5);
      q.life -= dt;
    }
    this.streaks = this.streaks.filter((q) => q.life > 0);
    for (const b of this.bits) {
      b.vy -= (b.float ? 0.6 : b.dust ? -0.4 : 9) * ds;
      if (b.float) b.vy = Math.max(b.vy, -2.4);
      b.x += (b.vx + (b.dust || b.float ? wind * 0.1 : 0)) * ds;
      b.y += b.vy * ds;
      b.a += (b.va || 0) * ds;
      b.life -= ds;
    }
    this.bits = this.bits.filter((b) => b.life > 0);
    const goal = this.goal();
    const k = this.pinch ? 1 : 1 - Math.exp(-dt * 7);
    const { cam } = this;
    const mid = cam.x0 + this.v.W / cam.s / 2;
    const gm = goal.x0 + this.v.W / goal.s / 2;
    cam.s += (goal.s - cam.s) * k;
    cam.x0 = mid + (gm - mid) * k - this.v.W / cam.s / 2;
    cam.y0 += (goal.y0 - cam.y0) * k;
    Object.assign(this.v, cam);
    // Most of all: what's working hardest, for the meter.
    if (this.sim && this.state === 'test') {
      let most = 0;
      for (const m of this.sim.members) if (!m.stub && !m.gone) most = Math.max(most, m.load);
      this.hooks.onStrain?.(Math.min(1, most));
      this.creak(most, dt);
    }
  }

  creak(most, dt) {
    this.creaked = (this.creaked || 0) - dt;
    if (most > 0.72 && this.creaked <= 0 && !this.sim.lostAt) {
      this.creaked = 0.45 + Math.random() * 0.4;
      this.hooks.sfx?.('creak');
    }
  }

  // ---------------------------------------------------------------- drawing

  // Where a joint is just now: in the test, where it's got to.
  pos(p) {
    const n = this.sim && this.sim.at.has(key(p)) ? this.sim.nodes[this.sim.at.get(key(p))] : null;
    return n || { x: p[0], y: p[1] };
  }

  draw() {
    const { g, v, L, S, sim } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.jolt) g.translate(0, Math.sin(this.time * 60) * this.jolt * 3);
    const t = this.time;
    const wind = sim?.wind || 0;
    D.sky(g, v, S, t, wind);
    const testing = this.state !== 'build';
    const scared = testing && (sim?.lostAt || Math.abs(wind) > 0.3 || sim?.shake || (sim?.breath || 0) > 0.3);
    const cheer = this.state === 'after' && this.won;
    const mood = cheer ? 'cheer' : scared ? 'worried' : 'happy';
    // (Behind: the insides of the houses, and who's in.)
    for (const r of L.rooms || []) {
      if (!sim?.lostAt) D.room(g, v, r.map((p) => this.pos(p)), S);
    }
    D.ground(g, v, L, S, t);
    (L.inside || []).forEach((p, k) => {
      const q = p[1] > 0 ? this.pos([Math.round(p[0]), p[1]]) : { x: p[0], y: 0 };
      D.pig(g, v, p[0] + (q.x - Math.round(q.x0 ?? q.x)) * (p[1] > 0 ? 1 : 0), Math.max(0, q.y + (p[1] > 0 ? 0.08 : 0)), { who: k, mood, t, face: k % 2 ? -1 : 1 });
    });
    if (!testing) {
      this.dots();
      if (!L.free) this.ruler();
    }
    this.structure(mood);
    this.people(mood, testing, wind);
    if (!testing) this.hand();
    this.weather();
    if (testing) this.voice();
  }

  structure() {
    const { g, v, L, sim, state } = this;
    const lay = (list, fn) => ['road', 'beam', 'wall', 'roof', 'brick', 'stick', 'straw', 'rope'].forEach((mat) => list.filter((p) => p.mat === mat).forEach(fn));
    if (!sim) {
      lay([...L.stands, ...this.pieces], (p) => {
        const last = this.last.get(pieceId(p));
        D.piece(g, v, p.mat, ...p.a, ...p.b, { seed: p.a[0] * 3 + p.a[1] * 5, load: last ? Math.min(1, last.peak) : undefined, push: last && !last.pull, arrows: Boolean(last) });
        if (last?.broke) this.cross((p.a[0] + p.b[0]) / 2, (p.a[1] + p.b[1]) / 2);
      });
      if (this.plan) this.ghosts();
      if (this.from && this.to) this.ghost();
    } else {
      lay(sim.members.filter((m) => !m.gone), (m) => {
        let a = sim.nodes[m.a];
        let b = sim.nodes[m.b];
        const flip = a.x > b.x + 1e-6;
        if (flip) [a, b] = [b, a];
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        const u = Math.min(1, m.load);
        const push = m.feel < 0;
        let bend = 0;
        if (m.slack) bend = Math.min(0.5, Math.sqrt(Math.max(0, m.len ** 2 - d ** 2)) * 0.45 + 0.03);
        else if (push && !m.stub && m.len > 1.9 && MATS[m.mat].cost && m.mat !== 'brick') bend = u * u * m.len * 0.05;
        const live = !m.stub && !(state === 'after' && this.won) && !(sim.lostAt && sim.time > sim.lostAt + 0.7);
        D.piece(g, v, m.mat, a.x, a.y, b.x, b.y, { seed: m.piece.a[0] * 3 + m.piece.a[1] * 5, load: live ? u : undefined, push, bend, arrows: live && !sim.lostAt });
      });
    }
    // The joints on top.
    const anchors = new Set(L.anchors.map(key));
    for (const p of L.anchors) {
      const q = this.pos(p);
      D.joint(g, v, q.x + (sim && !sim.at.has(key(p)) ? sim.shake : 0), q.y, 'anchor');
    }
    if (!sim) {
      for (const p of joints(L, this.pieces)) if (!anchors.has(key(p))) D.joint(g, v, p[0], p[1]);
    } else for (const n of sim.nodes) if (!n.fixed && n.mass > 0.4 + 1e-9) D.joint(g, v, n.x, n.y, 'pin', 0.09);
    if (sim?.snow) for (const m of sim.members) if (m.mat === 'roof' && !m.stub && !m.gone) D.snowOn(g, v, sim.nodes[m.a], sim.nodes[m.b], sim.snow / this.L.tests.find((q) => q.t === 'snow').weight);
  }

  cross(x, y) {
    const { g, v } = this;
    const r = Math.max(9, v.s * 0.2);
    const X = v.sx(x);
    const Y = v.sy(y);
    g.fillStyle = '#e22626';
    g.beginPath();
    g.arc(X, Y, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#fff';
    g.lineWidth = r * 0.28;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(X - r * 0.4, Y - r * 0.4);
    g.lineTo(X + r * 0.4, Y + r * 0.4);
    g.moveTo(X + r * 0.4, Y - r * 0.4);
    g.lineTo(X - r * 0.4, Y + r * 0.4);
    g.stroke();
  }

  people(mood, testing, wind) {
    const { g, v, L, sim, time: t } = this;
    if (L.tank.length) D.tank(g, v, this.pos(L.tank[0]), this.pos(L.tank[1]), t);
    if (L.sign) {
      const [a, b] = L.sign.map((p) => this.pos(p));
      g.save();
      const X = v.sx((a.x + b.x) / 2);
      const Y = v.sy((a.y + b.y) / 2);
      g.translate(X, Y);
      g.rotate(Math.atan2(b.x - a.x, b.y - a.y));
      g.translate(-X, -Y);
      D.sign(g, v, (a.x + b.x) / 2, a.y, b.y);
      g.fillStyle = '#c94f3d';
      g.font = `900 ${Math.round(v.s * 0.2)}px ui-rounded, system-ui, sans-serif`;
      g.textAlign = 'center';
      g.fillText('SOUP', X, Y - v.s * 0.33);
      g.fillText('→', X, Y - v.s * 0.1);
      g.restore();
    }
    for (const p of L.flags || []) {
      const q = this.pos(p);
      if (!sim?.lostAt) D.flag(g, v, q.x, q.y, t, wind);
    }
    const built = sim ? null : new Set(joints({ ...L, pigs: [] }, this.pieces).map(key));
    L.pigs.forEach((p, k) => {
      const q = this.pos(p);
      const up = !sim && !built.has(key(p));
      const bob = up ? Math.sin(t * 2 + k) * 0.05 : 0;
      const nag = up && this.nag && t - this.nag < 1 ? Math.sin(t * 40) * 0.05 : 0;
      D.pig(g, v, q.x + nag, q.y + 0.08 + bob, { who: k, mood: up ? 'happy' : mood, t, balloon: up, size: 0.9, face: k % 2 ? -1 : 1 });
    });
    if (L.gap) {
      const c = L.tests.find((q) => q.t === 'cart');
      if (!testing) D.cart(g, v, { x: L.gap[0] - 1, y: 0, tilt: 0, who: c.who }, 0);
      else {
        // Those over already wait on the far side.
        (sim.across || []).forEach((who, k) => D.cart(g, v, { x: L.gap[1] + 1.7 - k * 0.25, y: 0, tilt: 0, who }, 0, 'cheer'));
        if (sim.cart) D.cart(g, v, sim.cart, t, sim.cart.fell ? 'worried' : 'happy');
      }
    }
    const w = this.wolf;
    const his = L.tests.some((q) => q.t === 'puff' || q.t === 'stomp');
    if (testing && his) {
      const puffing = this.now?.t === 'puff' && this.state === 'test' && !sim.lostAt && !w.walking;
      D.wolf(g, v, w.x, 0, {
        t, walk: w.walking ? 1 : 0, face: w.walking ? w.dir : -w.side, hat: w.hat, stomp: w.stomp,
        breath: puffing ? sim.breath : 0, blow: puffing && sim.blowing && Math.abs(sim.wind) > 0, mood: w.mood,
      });
    }
  }

  voice() {
    const { g, v, sim } = this;
    let text = '';
    let puff = '';
    const w = this.wolf;
    if (this.say && this.time < this.say.until) text = this.time < this.say.from ? '' : this.say.text;
    else if (this.state === 'test' && this.now?.t === 'puff' && !sim.lostAt && !w.walking && sim.t > -BOAST) {
      // (From just before he breathes in, so there's time to say it.)
      const k = Math.max(0, Math.floor(sim.t / 2.6));
      if ((!sim.blowing || !sim.wind) && k < this.now.blows) puff = k ? 'puff' : 'huff';
      if (puff) text = SAYS[puff];
    }
    const c = sim?.cart;
    const guest = this.now?.t === 'cart';
    if (guest && !c && !(sim.across || []).length) text = '';
    // (Out loud too, once each.)
    if (puff !== this.puffed) {
      this.puffed = puff;
      if (puff) this.hooks.onAct?.(puff);
    }
    if (!text) return;
    const x = guest ? (c ? c.x : this.L.gap[1] + 1.4) : w.x;
    const y = guest ? (c ? Math.max(c.y, -1) : 0) + 1.8 : 1.95;
    D.speech(g, v, text, Math.max(20, Math.min(v.W - 20, v.sx(x))), Math.max(100, v.sy(y)));
  }

  weather() {
    const { g, v, sim } = this;
    g.lineCap = 'round';
    for (const q of this.streaks) {
      g.globalAlpha = Math.min(0.75, q.life);
      if (q.leaf) {
        g.fillStyle = '#7cab3f';
        g.beginPath();
        g.ellipse(v.sx(q.x), v.sy(q.y), v.s * 0.09, v.s * 0.045, q.x * 3, 0, Math.PI * 2);
        g.fill();
        continue;
      }
      g.strokeStyle = '#ffffff';
      g.lineWidth = Math.max(1.5, v.s * 0.045);
      g.beginPath();
      g.moveTo(v.sx(q.x), v.sy(q.y));
      g.lineTo(v.sx(q.x - q.dir * q.len), v.sy(q.y + (q.y - q.ty) * 0.15));
      g.stroke();
    }
    g.globalAlpha = 1;
    if (sim?.snow) {
      g.fillStyle = '#fff';
      for (let k = 0; k < 60; k++) {
        const x = ((k * 97 + Math.sin(this.time + k) * 12) % v.W + v.W) % v.W;
        const y = (k * 53 + this.time * (46 + (k % 5) * 12)) % v.sy(0);
        g.beginPath();
        g.arc(x, y, 1.6 + (k % 3), 0, Math.PI * 2);
        g.fill();
      }
    }
    for (const b of this.bits) {
      g.globalAlpha = Math.min(1, b.life * 2);
      g.fillStyle = b.color;
      g.save();
      g.translate(v.sx(b.x), v.sy(b.y));
      if (b.dust) {
        g.beginPath();
        g.arc(0, 0, b.r * v.s * (1.6 - b.life), 0, Math.PI * 2);
        g.fill();
      } else {
        g.rotate(b.a || 0);
        g.fillRect(-b.r * v.s, -b.r * v.s * 0.45, b.r * v.s * 2, b.r * v.s * 0.9);
      }
      g.restore();
    }
    g.globalAlpha = 1;
  }

  // The grid: where joints can go; brighter, those in reach of the one picked.
  dots() {
    const { g, v, L } = this;
    const from = this.from;
    const reach = from && MATS[this.mat].max;
    for (const [x, y] of grid(L)) {
      const near = from && dist(from, [x, y]) <= reach + 1e-6;
      // (Easier to see where they're all there is to go by.)
      g.fillStyle = near ? 'rgba(255,255,255,0.95)' : L.free ? 'rgba(40,50,90,0.4)' : 'rgba(40,50,90,0.26)';
      g.beginPath();
      g.arc(v.sx(x), v.sy(y), near ? Math.max(3, v.s * 0.085) : Math.max(L.free ? 2.6 : 1.8, v.s * 0.045), 0, Math.PI * 2);
      g.fill();
    }
  }

  // How long a meter is (what the pieces are priced by): from one dot to the
  // next, marked in the ground.
  ruler() {
    const { g, v } = this;
    const x0 = v.sx(this.L.box[0]);
    const x1 = x0 + v.s;
    const below = v.sy(0) + Math.max(16, v.s * 0.4);
    const low = below + 20 > v.H; // (no room for the words underneath)
    const y = low ? Math.min(below, v.H - 7) : below;
    g.strokeStyle = g.fillStyle = 'rgba(255,255,255,0.9)';
    g.lineWidth = 2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x0, y - 4);
    g.lineTo(x0, y + 4);
    g.moveTo(x0, y);
    g.lineTo(x1, y);
    g.moveTo(x1, y - 4);
    g.lineTo(x1, y + 4);
    g.stroke();
    g.font = '700 12px ui-rounded, system-ui, sans-serif';
    g.textAlign = low ? 'right' : 'center';
    g.fillText('1 meter', low ? x0 - 7 : (x0 + x1) / 2, low ? y + 4 : y + 16);
    g.textAlign = 'left';
  }

  ring(p, r, color, w = 3) {
    const { g, v } = this;
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.arc(v.sx(p[0]), v.sy(p[1]), r, 0, Math.PI * 2);
    g.stroke();
  }

  hand() {
    const { g, v, L, from, to } = this;
    if (from) this.ring(from, Math.max(16, v.s * 0.3) + Math.sin(this.time * 6) * 2, '#ffffff', 3.5);
    if (from && to) {
      this.ring(to.p, Math.max(22, v.s * 0.42), to.no ? '#e22626' : '#ffffff', 4);
    }
    if (from && to && !L.free) {
      const cost = costOf(this.mat, dist(from, to.p));
      const X = v.sx(to.p[0]);
      const Y = Math.max(76, Math.min(v.sy(to.p[1]), (this.finger?.y ?? 1e9)) - 62);
      const text = to.no ? 'Not enough coins' : `${cost} coin${cost === 1 ? '' : 's'}`;
      g.font = '800 15px ui-rounded, system-ui, sans-serif';
      const w = g.measureText(text).width + 20;
      const bx = Math.max(4, Math.min(v.W - w - 4, X - w / 2));
      g.fillStyle = to.no ? '#e22626' : '#23264a';
      g.beginPath();
      g.roundRect(bx, Y - 15, w, 30, 15);
      g.fill();
      g.fillStyle = '#fff';
      g.textBaseline = 'middle';
      g.fillText(text, bx + 10, Y + 1);
      g.textBaseline = 'alphabetic';
    }
    // The very first time: how it's done.
    if (L.n === 1 && !this.used && !from) {
      const u = (this.time * 0.45) % 1;
      const k = Math.max(0, Math.min(1, (u - 0.2) / 0.5));
      const [a, b] = [L.plan[0].a, L.plan[0].b];
      const x = a[0] + (b[0] - a[0]) * k;
      const y = a[1] + (b[1] - a[1]) * k;
      if (k > 0.03) D.piece(g, v, 'stick', ...a, x, y, { alpha: 0.6 });
      this.ring(a, v.s * 0.32, '#ffffff', 3.5);
      this.ring(b, v.s * 0.32, 'rgba(255,255,255,0.75)', 3);
      g.globalAlpha = u > 0.9 ? (1 - u) * 10 : 1;
      g.fillStyle = '#ffffff';
      g.strokeStyle = '#23264a';
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(v.sx(x), v.sy(y), 13, 0, Math.PI * 2);
      g.fill();
      g.stroke();
      g.globalAlpha = 1;
    }
  }

  ghost() {
    const { g, v, from, to } = this;
    D.piece(g, v, this.mat, ...from, ...to.p, { alpha: to.no ? 0.35 : 0.8 });
  }

  // The blueprint: one way to do it, for anyone who asks.
  ghosts() {
    const { g, v, L } = this;
    const have = new Set(this.pieces.map((p) => pieceId(p)));
    g.save();
    g.lineCap = 'round';
    for (const p of L.plan) {
      if (have.has(pieceId(p))) continue;
      const line = (color, w) => {
        g.strokeStyle = color;
        g.lineWidth = w;
        g.beginPath();
        g.moveTo(v.sx(p.a[0]), v.sy(p.a[1]));
        g.lineTo(v.sx(p.b[0]), v.sy(p.b[1]));
        g.stroke();
      };
      g.setLineDash([v.s * 0.16, v.s * 0.14]);
      line('rgba(35,38,74,0.75)', Math.max(5, v.s * 0.15));
      line({ straw: '#ffe48a', stick: '#dfae7c', brick: '#f08a6c', rope: '#ffffff' }[p.mat], Math.max(3, v.s * 0.085));
      g.setLineDash([]);
    }
    g.restore();
  }
}
