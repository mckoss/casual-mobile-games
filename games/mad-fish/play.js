// Mad Fish, in play: the camera (a look at the docks, then back to the
// slingshot; following each fish out; pinch to zoom and pan), pulling and
// letting go, the trick on a tap in flight, the turns -- fish after fish
// till every fisherman's in the sea, or the fish have all gone -- and the
// splashes, splinters and points.
import { POUCH, BAND, WATER, BEACH, SEABED, SHORE, KINDS, MATS, FISHERMEN, SPARE, MIN_PULL, launch, arc, shown } from './model.js';
import { Yard } from './world.js';
import * as D from './draw.js';

const SETTLED = 1.2; // (a shot is over once everything's still, this long after)
const MAX_FLIGHT = 10;
const FLY_MARGIN = 1; // (metres kept round a fish's way when the camera fits it in)
const EDGE = 24; // (and pixels at the sides,
const TOP = 72; // at the top, clear of the score,
const SKY = 0.88; // and the waterline no higher than this far down)
// Each kind of fish cheers in its own voice (tools/mad-fish-voice.py): two
// lines each, with how long each is (s); and how fast it bounces while it
// cheers -- the little ones quick, the big ones slow.
const CHEERS = {
  bop: [['cheer-bop-1', 0.46], ['cheer-bop-2', 0.7]],
  zip: [['cheer-zip-1', 0.58], ['cheer-zip-2', 0.43]],
  school: [['cheer-school-1', 0.48], ['cheer-school-2', 0.5]],
  puff: [['cheer-puff-1', 0.82], ['cheer-puff-2', 2.59]],
  dive: [['cheer-dive-1', 0.91], ['cheer-dive-2', 1.75]],
};
const BOUNCE = { school: 0.17, zip: 0.19, bop: 0.24, puff: 0.32, dive: 0.38 };
const FLIP = 0.8; // (a poked fish: its hop and backflip, seconds)
const HEARD = 1.1; // (things knock aloud only when they meet faster than this, m/s)

export class Play {
  constructor(canvas, L, hooks = {}) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.L = L;
    this.hooks = hooks;
    this.v = new D.View();
    this.time = 0;
    this.score = 0;
    this.effects = []; // splinters, splashes, points ...
    this.trail = []; // the last shot's way
    this.lastTrail = [];
    this.yard = new Yard(L, {
      onBreak: (t) => this.broke(t),
      onBoom: (t) => this.boomed(t),
      onPlop: (t, v) => this.plopped(t, v),
      onKnock: (a, b, j, v) => this.knocked(a, b, j, v),
      onDunk: (t) => this.dunked(t),
      onHurt: (t) => this.cry(t),
      onSplash: (f) => this.splash(f.at.x, Math.max(f.at.y, WATER), 0.6, true),
      onCatch: (f, t) => this.caught(f, t),
      onNet: (f) => this.netted(f),
      onTear: (f) => this.tore(f),
    });
    this.queue = L.fish.map((kind, k) => ({ kind, k, x: -1.3 - k * 1.05, hop: 0 }));
    this.loaded = null; // { kind, t0 }: in the pouch
    this.flying = []; // fish in the air (the first is the one the trick's for)
    this.state = 'intro';
    this.pull = null;
    this.pointers = new Map();
    this.pinch = null;
    this.zoom = 1; // (you, pinching)
    this.pan = 0;
    this.paused = false;
    this.resize();
    this.cam = { ...this.goal() };
    this.introT = 0;
    this.bind();
    this.last = performance.now();
    this.frame = this.frame.bind(this);
    this.raf = requestAnimationFrame(this.frame);
  }

  // --------------------------------------------------------------- camera

  resize() {
    const r = this.canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.max(1, Math.round(r.width * dpr));
    this.canvas.height = Math.max(1, Math.round(r.height * dpr));
    this.dpr = dpr;
    this.v.W = r.width || 1;
    this.v.H = r.height || 1;
    const { W, H } = this.v;
    // The whole thing, beach to the last dock, if that's not too small;
    // never smaller than about fourteen metres across the narrow way.
    const spanX = this.L.end + 4.5;
    const spanY = Math.max(this.L.top + 2.5, 8) + 1.4;
    this.sFit = Math.min(W / spanX, H / spanY);
    this.sMin = Math.min(W, H) / 14;
  }

  // Where the camera wants to be: { x0, y0, s }. Aiming (and between
  // shots), the whole level, beach to the last dock; following a fish, in
  // closer. Height to spare (a phone held upright) goes partly below the
  // waves, down to the seabed, and the rest to the sky.
  goal() {
    const { W, H } = this.v;
    const L = this.L;
    const close = this.state === 'fly' || (this.state === 'intro' && this.introT < 1.4);
    let s = (close ? Math.max(this.sFit, this.sMin) : this.sFit) * this.zoom;
    s = Math.min(400, s);
    // A fish flying: out as far as it takes to see the whole of its way
    // so far -- however high, however far on (or back). (Needing the
    // height, the waterline goes down the screen: see updateCamera.)
    const fit = this.state === 'fly' && this.flight;
    if (fit) s = Math.min(s, this.fitScale(fit));
    const span = W / s;
    const tall = H / s;
    const need = Math.max(L.top + 2.5, 8) + 1.4;
    // Spare height lifts the waterline towards a third of the way up, with
    // the sea and the sand under it below; the rest is sky.
    const y0 = Math.max(-tall * 0.3, -1.4 - Math.max(0, tall - need) * 0.45);
    let centre;
    if (this.state === 'intro' && this.introT < 1.4) centre = (L.start + L.end) / 2;
    else if (this.state === 'fly' && this.flying.length) {
      const lead = this.flying.filter((f) => f.alive).reduce((m, f) => Math.max(m, f.body.getPosition().x), -Infinity);
      centre = Number.isFinite(lead) ? lead + span * 0.12 : (L.start + L.end) / 2;
    } else centre = (-4 + L.end) / 2;
    centre += this.pan;
    // Not off the ends.
    const lo = -6 + span / 2;
    const hi = Math.max(lo, L.end + 1 - span / 2);
    centre = Math.min(hi, Math.max(lo, centre));
    // ...but the whole of a fish's way, however far off the ends it goes.
    if (fit) {
      const pad = FLY_MARGIN + EDGE / s;
      centre = Math.min(fit.x0 - pad + span / 2, Math.max(fit.x1 + pad - span / 2, centre));
    }
    return { x0: centre - span / 2, y0, s };
  }

  // How close the camera can be and still see the box round a fish's way.
  fitScale(B) {
    const { W, H } = this.v;
    return Math.min((W - 2 * EDGE) / (B.x1 - B.x0 + 2 * FLY_MARGIN), (H * SKY - TOP) / (B.top + FLY_MARGIN));
  }

  updateCamera(dt) {
    const g = this.goal();
    const k = 1 - Math.exp(-dt * (this.state === 'fly' ? 5 : 3));
    this.cam.s += (g.s - this.cam.s) * k;
    // (Pan in the middle of the screen, so a zoom doesn't swing it about.)
    const mid = (c) => c.x0 + this.v.W / c.s / 2;
    const m = mid(this.cam) + (mid(g) - mid(this.cam)) * k;
    this.cam.x0 = m - this.v.W / this.cam.s / 2;
    this.cam.y0 += (g.y0 - this.cam.y0) * k;
    // (Eased in, the camera lags a fast fish: but it's never let off the
    // screen. Out at once, as far as it takes.)
    const B = this.state === 'fly' && this.flight;
    if (B) {
      const { W, H } = this.v;
      const c = this.cam;
      c.s = Math.min(c.s, this.fitScale(B));
      let m = mid(c);
      const pad = FLY_MARGIN + EDGE / c.s;
      m = Math.min(B.x0 - pad + W / c.s / 2, Math.max(B.x1 + pad - W / c.s / 2, m));
      c.x0 = m - W / c.s / 2;
      c.y0 = Math.max(c.y0, B.top + FLY_MARGIN + TOP / c.s - H / c.s);
    }
    Object.assign(this.v, this.cam);
  }

  // ---------------------------------------------------------------- input

  bind() {
    const c = this.canvas;
    this.onDown = (e) => {
      e.preventDefault();
      c.setPointerCapture?.(e.pointerId);
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pointers.size === 2) {
        // Two fingers: pinch and pan (and no shot).
        this.pull = null;
        const [a, b] = [...this.pointers.values()];
        this.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: this.zoom, mid: (a.x + b.x) / 2, pan: this.pan };
        return;
      }
      if (this.state === 'intro') return this.skipIntro();
      if (this.state === 'fly') return this.trick();
      // A pull starts at the slingshot (a press anywhere else is no shot).
      if (this.state === 'aim' && this.loaded && this.nearSling(e.clientX, e.clientY)) {
        this.loaded.flip = null;
        this.pull = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, p: 0, R: this.reach() };
        this.hooks.sfx?.('stick');
      }
    };
    this.onMove = (e) => {
      if (!this.pointers.has(e.pointerId)) return;
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.pinch && this.pointers.size >= 2) {
        const [a, b] = [...this.pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        this.zoom = Math.min(2.5, Math.max(0.55, (this.pinch.zoom * d) / this.pinch.d));
        this.pan = this.pinch.pan - ((a.x + b.x) / 2 - this.pinch.mid) / this.v.s;
        return;
      }
      if (this.pull && e.pointerId === this.pull.id) {
        const dx = e.clientX - this.pull.x0;
        const dy = e.clientY - this.pull.y0;
        const R = this.pull.R;
        this.pull.dx = dx;
        this.pull.dy = dy;
        this.pull.p = Math.min(1, Math.hypot(dx, dy) / R);
      }
    };
    this.onUp = (e) => {
      this.pointers.delete(e.pointerId);
      if (this.pointers.size < 2) this.pinch = null;
      if (this.pull && e.pointerId === this.pull.id) {
        const { dx, dy, p } = this.pull;
        this.pull = null;
        if (!this.shoot(dx, dy, p)) {
          this.hooks.sfx?.('tap');
          // (Pulled, but not far enough to count: say so -- not for a tap.)
          if (p > MIN_PULL * 0.4) this.say('stronger');
        }
      }
    };
    c.addEventListener('pointerdown', this.onDown);
    c.addEventListener('pointermove', this.onMove);
    c.addEventListener('pointerup', this.onUp);
    c.addEventListener('pointercancel', this.onUp);
  }

  // Is that press (CSS pixels) on the slingshot, or near enough? Near
  // enough is generous, and more so to the right of it: the pouch is at
  // the left edge of an upright screen (a phone, an iPad), so a full pull
  // back has to start well to the right of the fish to have the room.
  nearSling(x, y) {
    const at = this.screenOf(POUCH.x, POUCH.y);
    const g = this.grab();
    const dx = x - at.x;
    const dy = y - at.y;
    if (Math.hypot(dx, dy) <= g) return true;
    return dx > 0 && dx <= Math.max(g, this.reach() * 1.3) && Math.abs(dy) <= g;
  }

  grab() {
    return Math.min(220, Math.max(130, Math.min(this.v.W, this.v.H) * 0.45));
  }

  // A full pull, in CSS pixels: the finger goes half as far again as the
  // pouch comes back on the screen (so the fish is drawn back nearly as
  // far as the finger goes, and isn't under it) -- but never so short a
  // way that there's no aiming it.
  reach() {
    return Math.min(260, Math.max(100, BAND * this.v.s * 1.5));
  }

  // A poke (the score, tapped): the fish in the pouch hops up, turns a
  // backflip and lands back in it; no fish in the pouch, and the next one
  // hops in right now (whatever's still flying is done). False: nothing.
  poke() {
    if (this.state === 'intro') return this.skipIntro(), true;
    if (this.state === 'fly' && this.queue.length) return this.shotOver(), true;
    if (this.state !== 'aim' || !this.loaded || this.pull) return false;
    if (this.loaded.flip != null && this.time - this.loaded.flip < FLIP) return false;
    this.loaded.flip = this.time;
    this.hooks.sfx?.('whoosh');
    this.hooks.haptic?.(10);
    return true;
  }

  skipIntro() {
    if (this.state !== 'intro') return;
    this.state = 'load';
    this.loadNext();
  }

  // Let go of the slingshot pulled back (dx, dy) on the screen, p of the
  // way: off goes the fish. False if that's no shot.
  shoot(dx, dy, p) {
    if (this.state !== 'aim' || !this.loaded) return false;
    const s = launch(dx, dy, p);
    if (!s) return false;
    const kind = this.loaded.kind;
    this.loaded = null;
    const f = this.yard.fling(kind, s);
    this.flying = [f];
    this.state = 'fly';
    this.flyT = 0;
    this.stillT = 0;
    this.lastTrail = this.trail;
    this.trail = [];
    // (From the pouch: the box round the fish's way so far.)
    this.flight = { x0: s.x, x1: s.x, top: s.y };
    this.zoom = 1;
    this.pan = 0;
    this.hooks.sfx?.('twang');
    this.hooks.sfx?.('whoosh');
    this.hooks.haptic?.(20);
    this.hooks.onShot?.(this.queue.length);
    // (Flung backwards, up the beach: oh no!)
    if (s.vx < 0) this.say('wrong-way');
    return true;
  }

  // A tap while it flies: the fish's trick.
  trick() {
    const f = this.flying[0];
    if (!f || f.used || !f.alive || f.type === 'bop') return;
    const more = this.yard.power(f);
    this.flying.push(...more);
    const p = f.body.getPosition();
    this.burst(p.x, p.y, 14, ['#ffffff', KINDS[f.type].colors[0], KINDS[f.type].colors[1]], 3);
    this.hooks.sfx?.(f.type === 'puff' ? 'pop' : 'whoosh');
    this.hooks.haptic?.(15);
    this.hooks.onTrick?.(f.type);
  }

  // The next fish hops up into the pouch (or, none left, that's that).
  loadNext() {
    const next = this.queue.shift();
    if (!next) return;
    this.loaded = { kind: next.kind, t0: this.time, from: next.x };
    this.state = 'load';
    this.hooks.onLoad?.(next.kind);
  }

  // ------------------------------------------------------------ happenings

  broke(t) {
    const pts = MATS[t.mat].points;
    this.score += pts;
    const colors = t.mat === 'wood' ? ['#c98b55', '#8a5a2b', '#e0b080'] : t.mat === 'glass' ? ['#bfeaff', '#ffffff', '#8fd3ef'] : t.mat === 'ice' ? ['#dff6ff', '#ffffff', '#a8dcf5'] : t.mat === 'iron' ? ['#4a5260', '#20252d', '#8a93a3'] : ['#a7b0bb', '#6c757d', '#d0d6dc'];
    this.burst(t.at.x, t.at.y, t.mat === 'glass' || t.mat === 'ice' ? 16 : 10, colors, t.mat === 'glass' ? 4 : 3);
    if (t.piece.hull) {
      // A boat holed: down she goes.
      this.splash(t.at.x, WATER, 1.6);
      this.popup(t.at.x, WATER + 1.6, 'SUNK!', true);
    } else this.popup(t.at.x, t.at.y, `${pts}`, false);
    this.hooks.sfx?.(t.mat === 'glass' ? 'shatter' : t.mat === 'stone' || t.mat === 'iron' ? 'tile' : 'bump');
    this.hooks.onScore?.(this.score);
  }

  // Two things knock together -- slabs toppling into each other, a boulder
  // coming down a step, a wall falling on the deck: a clack, a clonk or a
  // clink by what they're made of, louder the harder (and not too many at
  // once: a few a second, the hardest first heard).
  knocked(a, b, j, speed = 9) {
    // (Only a real knock: two things coming together at some speed -- not
    // a boulder sat rumbling on the planks -- and the same two things no
    // more than twice a second.)
    if (speed < HEARD) return;
    const pair = a && b && (this.heard ||= new WeakMap());
    if (pair) {
      const [p, q] = [a, b];
      const m = pair.get(p) || pair.set(p, new WeakMap()).get(p);
      if (this.time - (m.get(q) ?? -9) < 0.5) return;
      m.set(q, this.time);
      const n = pair.get(q) || pair.set(q, new WeakMap()).get(q);
      n.set(p, this.time);
    }
    // (A fish is soft: it thuds, on whatever it hits.)
    const mat = (u) => (u?.kind === 'piece' ? u.mat : u?.kind === 'land' ? 'stone' : u?.kind === 'fish' ? 'wood' : null);
    const ma = mat(a);
    const mb = mat(b);
    if (!ma || !mb || this.state === 'intro') return;
    const now = this.time;
    if (now - (this.lastKnock || -1) < 0.07) return;
    this.lastKnock = now;
    const hard = ['iron', 'stone'].find((m) => ma === m || mb === m);
    const kind = ma === 'glass' || mb === 'glass' || ma === 'ice' || mb === 'ice' ? 'glass' : hard && (ma !== 'wood' && mb !== 'wood') ? hard : hard ? 'thud' : 'wood';
    this.hooks.sfx?.('clack', { kind, vol: Math.min(1, 0.5 + j / 10) });
  }

  // A crate of fireworks goes off: a flash, a shower of coloured sparks,
  // rockets whizzing off -- and the bang.
  boomed(t) {
    const { x, y } = t.at;
    this.effects.push({ type: 'flash', x, y, t0: this.time });
    this.burst(x, y, 46, ['#ffd60a', '#f72585', '#4cc9f0', '#ffffff', '#80ed99', '#ff9e00'], 9);
    this.popup(x, y + 1.2, 'BANG!', true);
    this.hooks.sfx?.('bang');
    this.hooks.haptic?.(60);
  }

  dunked(t) {
    const pts = FISHERMEN[t.size].points;
    this.score += pts;
    this.splash(t.at.x, Math.max(WATER, Math.min(t.at.y, WATER + 0.5)), t.size === 'captain' ? 1.4 : 1);
    // (He goes in -- and pops up, swimming for the shore, his hat floating.)
    this.effects.push({ type: 'swimmer', x: t.at.x, y: WATER, size: t.size, t0: this.time });
    this.popup(t.at.x, Math.max(t.at.y, WATER) + 1, `SPLASH! ${pts}`, true);
    this.hooks.sfx?.('splash');
    this.cry(t, true);
    this.hooks.haptic?.(40);
    this.hooks.onScore?.(this.score);
    this.hooks.onDunk?.(this.yard.menLeft(), t);
  }

  // A fisherman cries out -- "Oof!", or the captain's "Oy!" -- when he's
  // knocked or goes in. Not over and over: once a second each, and not
  // two at once (going in, he says it even if he's just been knocked).
  cry(t, dunk = false) {
    const now = this.time;
    if (!dunk && now - (t.cried ?? -9) < 1) return;
    if (now - (this.lastCry ?? -9) < 0.25) return;
    if (dunk && now - (t.cried ?? -9) < 0.5) return;
    t.cried = now;
    this.lastCry = now;
    this.hooks.cry?.(t.size === 'captain' ? 'oy' : 'oof');
  }

  // A word from the fish (the children's voices): not over each other, and
  // not the same thing again and again.
  say(name) {
    const now = performance.now();
    if (now - (this.saidAt?.[name] ?? -1e9) < 5000 || now - (this.lastSaid ?? -1e9) < 1200) return;
    this.saidAt = { ...this.saidAt, [name]: now };
    this.lastSaid = now;
    this.hooks.voice?.(name);
  }

  // A fish caught on a line: reeled in, and tossed back in the sea.
  caught(f, t) {
    this.effects.push({ type: 'caught', kind: f.type, r: f.r, man: t, x: f.at.x, y: f.at.y, t0: this.time });
    this.popup(f.at.x, f.at.y + 0.8, 'Hooked!', false);
    this.hooks.sfx?.('twang');
    this.hooks.haptic?.(20);
  }

  // A fish ripping right through the nets.
  tore(f) {
    this.score += 100;
    this.popup(f.at.x, f.at.y + 0.8, 'RIPPED! 100', false);
    this.hooks.onScore?.(this.score);
    this.hooks.sfx?.('bump');
    this.hooks.haptic?.(25);
  }

  // A fish caught in the nets: it wriggles free and drops in the sea.
  netted(f) {
    this.effects.push({ type: 'netted', kind: f.type, r: f.r, x: f.at.x, y: f.at.y, vy: 0, t0: this.time });
    this.popup(f.at.x, f.at.y + 0.8, 'Netted!', false);
    this.hooks.sfx?.('stick');
  }

  splash(x, y, k = 1, quiet = false) {
    for (let i = 0; i < 18 * k; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const sp = (3 + Math.random() * 4) * Math.sqrt(k);
      this.effects.push({ type: 'drop', x, y, vx: Math.cos(a) * sp * 0.6, vy: -Math.sin(a) * sp, t0: this.time, life: 0.9, r: 0.06 + Math.random() * 0.08 });
    }
    this.effects.push({ type: 'ring', x, y, t0: this.time, k });
    if (quiet) this.hooks.sfx?.('plop', { size: 0.5 });
  }

  // A piece of the docks falling in the sea: a splash its own size (and no
  // more than a few at once, when a whole shack goes in).
  plopped(t, v) {
    const p = t.piece;
    const big = Math.min(1.6, 0.35 + Math.sqrt(p.w * p.h) * 0.5 + v * 0.03);
    const at = t.body.getPosition();
    this.splash(at.x, WATER, big * 0.7);
    if (this.time - (this.lastPlop || -1) < 0.09) return;
    this.lastPlop = this.time;
    this.hooks.sfx?.('plop', { size: big, heavy: t.mat === 'stone' || t.mat === 'iron' });
  }

  burst(x, y, n, colors, sp) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = sp * (0.4 + Math.random());
      this.effects.push({ type: 'bit', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s + 2, a: Math.random() * 6, va: (Math.random() - 0.5) * 12, t0: this.time, life: 1.1, c: colors[i % colors.length], w: 0.1 + Math.random() * 0.15 });
    }
  }

  popup(x, y, text, big) {
    this.effects.push({ type: 'text', x, y, text, big, t0: this.time });
  }

  // ------------------------------------------------------------ each frame

  frame(now) {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (!this.paused) this.update(dt);
    this.draw();
  }

  update(dt) {
    this.time += dt;
    if (this.state === 'intro') {
      this.introT += dt;
      if (this.introT > 2.8) this.skipIntro();
    }
    if (this.state === 'load' && this.loaded && this.time - this.loaded.t0 > 0.5) this.state = 'aim';
    if (this.state === 'fly') {
      this.flyT += dt;
      this.yard.step(dt);
      for (const f of this.flying) {
        if (!f.alive) continue;
        const p = f.body.getPosition();
        if (f === this.flying[0] && (!this.trail.length || Math.hypot(p.x - this.trail.at(-1).x, p.y - this.trail.at(-1).y) > 0.5)) this.trail.push({ x: p.x, y: p.y });
        // (The whole way it's been, for the camera: up, back or on.)
        if (p.y > WATER - 1) {
          const B = this.flight;
          B.x0 = Math.min(B.x0, p.x);
          B.x1 = Math.max(B.x1, p.x);
          B.top = Math.max(B.top, p.y);
        }
      }
      // Over once everything's still (or it's gone on long enough), or
      // every fisherman's in.
      this.stillT = this.flyT > SETTLED && this.yard.still() ? this.stillT + dt : 0;
      const allIn = this.yard.menLeft() === 0;
      if (allIn) this.wonAt ??= this.time;
      if (this.stillT > 0.4 || this.flyT > MAX_FLIGHT || (allIn && this.time - this.wonAt > 1.6)) this.shotOver();
    } else if (this.state !== 'done') {
      this.yard.step(dt); // (floating things bob on; a crane's block swings on)
      // (The last of them knocked in while you were aiming: that's it.)
      if ((this.state === 'aim' || this.state === 'load') && this.yard.menLeft() === 0) {
        if (this.loaded) this.queue.unshift({ kind: this.loaded.kind, k: 0, x: this.loaded.from, hop: 0 });
        this.loaded = null;
        this.pull = null;
        return this.win();
      }
    }
    this.effects = this.effects.filter((e) => this.tickEffect(e, dt));
    this.updateCamera(dt);
  }

  shotOver() {
    for (const f of this.yard.fish) {
      if (f.alive) {
        const p = f.body.getPosition();
        this.burst(p.x, p.y, 8, ['#ffffff', '#bde0fe'], 2);
        this.yard.drop(f);
      }
    }
    // (Forwards, but down short of the docks: a little stronger next time.)
    const B = this.flight;
    if (B && B.x0 >= POUCH.x - 1 && B.x1 < this.L.start - 0.5 && this.yard.menLeft() > 0 && this.queue.length) this.say('stronger');
    this.flying = [];
    if (this.yard.menLeft() === 0) return this.win();
    if (!this.queue.length) {
      this.state = 'done';
      // Wah, wah, wah, waaah.
      this.hooks.sfx?.('womp');
      this.hooks.onEnd?.({ won: false, score: this.score, left: this.yard.menLeft() });
      return;
    }
    this.loadNext();
  }

  // Every fisherman's in: a bonus for each fish not needed (they hop for
  // joy), and the end.
  win() {
    this.state = 'done';
    const spare = this.queue.length;
    // The fish left over cheer, each in its own voice, bouncing as long as
    // it's saying it -- a crowd of them, over each other. (Two of a kind say
    // different things.) None left: just the one "Yay!"
    if (!spare) setTimeout(() => !this.dead && this.hooks.voice?.('yay'), 500);
    const first = Math.floor(Math.random() * 2);
    const seen = {};
    let last = 0;
    this.queue.forEach((q, k) => {
      const n = (seen[q.kind] = (seen[q.kind] ?? first - 1) + 1);
      const [line, secs] = CHEERS[q.kind][n % 2];
      last = Math.max(last, 400 + k * 450 + secs * 1000);
      setTimeout(() => {
        if (this.dead) return;
        this.hooks.voice?.(line);
        q.hop = this.time;
        q.hopFor = secs;
        this.score += SPARE;
        this.popup(q.x, BEACH + 1.4, `${SPARE}`, true);
        this.hooks.sfx?.('star');
        this.hooks.onScore?.(this.score);
      }, 400 + k * 450);
    });
    this.hooks.sfx?.('win');
    setTimeout(() => {
      if (!this.dead) this.hooks.onEnd?.({ won: true, score: this.score, spare });
    }, Math.max(600 + spare * 450, last) + 500);
  }

  tickEffect(e, dt) {
    const age = this.time - e.t0;
    if (e.type === 'drop' || e.type === 'bit') {
      e.vy -= 10 * dt;
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.type === 'bit') e.a += e.va * dt;
      if (e.type === 'drop' && e.y < WATER && e.vy < 0) return false;
      return age < e.life;
    }
    if (e.type === 'swimmer') {
      e.x -= dt * 1.2; // (off to the shore)
      return age < 3.2;
    }
    if (e.type === 'caught') {
      // (Reeled in to his rod's tip, then flung back over the water.)
      const m = e.man;
      const tip = m.alive ? m.line?.tip || m.body.getPosition() : { x: e.x, y: e.y };
      if (age < 0.7) {
        const k = age / 0.7;
        e.px = e.x + (tip.x - e.x) * k;
        e.py = e.y + (tip.y - 0.5 - e.y) * k;
      } else {
        e.from ??= { x: e.px, y: e.py, to: Math.max(SHORE + 1, e.px + (m.face || -1) * 2.5) };
        const k = (age - 0.7) / 0.7;
        e.px = e.from.x + (e.from.to - e.from.x) * k;
        e.py = e.from.y + (WATER - e.from.y) * k + Math.sin(k * Math.PI) * 1.5;
        if (k >= 1) {
          this.splash(e.px, WATER, 0.6, true);
          return false;
        }
      }
      return true;
    }
    if (e.type === 'netted') {
      if (age > 1.2) {
        e.vy -= 10 * dt;
        e.y += e.vy * dt;
        if (e.y < WATER) {
          this.splash(e.x, WATER, 0.6, true);
          return false;
        }
      }
      return true;
    }
    if (e.type === 'ring') return age < 0.9;
    if (e.type === 'flash') return age < 0.45;
    if (e.type === 'text') return age < 1.4;
    return false;
  }

  // ----------------------------------------------------------------- draw

  pouchAt() {
    if (this.pull && this.state === 'aim') {
      const s = launch(this.pull.dx, this.pull.dy, Math.max(this.pull.p, 0.0001));
      if (s) return { x: s.x, y: s.y };
    }
    return POUCH;
  }

  draw() {
    const { g, v } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const t = this.time;
    D.sky(g, v, t);
    D.seaBack(g, v);
    D.seabed(g, v, t);
    D.scene(g, v, this.L, this.yard, t);
    for (const e of this.effects) {
      if (e.type === 'caught' && e.px != null) {
        g.strokeStyle = 'rgba(255,255,255,0.85)';
        g.lineWidth = 1;
        const tip = e.man.line?.tip;
        if (tip && this.time - e.t0 < 0.7) {
          g.beginPath();
          g.moveTo(v.sx(tip.x), v.sy(tip.y));
          g.lineTo(v.sx(e.px), v.sy(e.py + e.r));
          g.stroke();
        }
        D.fish(g, v, e.kind, e.px, e.py, e.r, -Math.PI / 2 + Math.sin(t * 20) * 0.4, t, { mood: 'worried' });
      } else if (e.type === 'netted') {
        D.fish(g, v, e.kind, e.x + Math.sin(t * 25) * 0.05, e.y, e.r, Math.sin(t * 18) * 0.5, t, { mood: 'worried' });
      }
    }
    // Swimming for it.
    for (const e of this.effects) {
      if (e.type !== 'swimmer') continue;
      const age = t - e.t0;
      D.swimmer(g, v, e.size, e.x, WATER + Math.sin(age * 6) * 0.08 + 0.15, t, age);
    }
    D.beach(g, v, t);
    // The fish waiting their turn on the sand, flapping.
    this.queue.forEach((q, k) => {
      // (Cheering: a bounce every BOUNCE s while its voice lasts, the last
      // one dying away. Waiting: a little flap.)
      const since = t - q.hop;
      const beats = q.hop ? Math.max(1, Math.round(q.hopFor / BOUNCE[q.kind])) * BOUNCE[q.kind] : 0;
      const hop = q.hop
        ? since < beats + 0.3 ? Math.abs(Math.sin((Math.PI * since) / BOUNCE[q.kind])) * (BOUNCE[q.kind] * 2.6) * Math.min(1, Math.max(0.15, (beats + 0.3 - since) / 0.6)) : 0
        : Math.max(0, Math.sin(t * 4 + k * 1.3)) * 0.15;
      const r = KINDS[q.kind].r;
      D.fish(g, v, q.kind, q.x, BEACH + r + hop, r, 0, t + k);
    });
    // The slingshot and its fish.
    D.slingBack(g, v);
    const at = this.pouchAt();
    D.band(g, v, D.FORK.right, at);
    if (this.loaded) {
      const k = this.loaded;
      const r = KINDS[k.kind].r;
      const s = Math.min(1, (t - k.t0) / 0.5);
      const x = k.from + (at.x - k.from) * s;
      const y = BEACH + r + (at.y - BEACH - r) * s + Math.sin(s * Math.PI) * 1.2;
      const dir = this.pull ? Math.atan2(-this.pull.dy, this.pull.dx) + Math.PI : 0;
      // (Poked: up, heels over head, and back down into the pouch.)
      const u = k.flip == null ? 1 : (t - k.flip) / FLIP;
      const up = u < 1 ? Math.sin(u * Math.PI) * 2.2 : 0;
      const turn = u < 1 ? (u - Math.sin(u * Math.PI * 2) / (Math.PI * 2)) * Math.PI * 2 : 0;
      D.fish(g, v, k.kind, x, y + up, r, this.pull ? dir : turn, t);
    }
    // The way the last one went, and the way this one will (the start of it).
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (const p of this.lastTrail) {
      g.beginPath();
      g.arc(v.sx(p.x), v.sy(p.y), Math.max(1.5, v.s * 0.07), 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (const p of this.trail) {
      g.beginPath();
      g.arc(v.sx(p.x), v.sy(p.y), Math.max(1.5, v.s * 0.09), 0, Math.PI * 2);
      g.fill();
    }
    if (this.pull && this.state === 'aim') {
      const s = launch(this.pull.dx, this.pull.dy, this.pull.p);
      if (s) {
        const pts = shown(arc(s));
        pts.forEach((p, i) => {
          if (i % 2) return;
          g.fillStyle = `rgba(255,255,255,${0.95 - (0.6 * i) / pts.length})`;
          g.beginPath();
          g.arc(v.sx(p.x), v.sy(p.y), Math.max(2, v.s * 0.11 * (1 - (0.5 * i) / pts.length)), 0, Math.PI * 2);
          g.fill();
        });
      }
    }
    // Fish in flight.
    for (const f of this.yard.fish) {
      if (!f.alive) continue;
      const p = f.body.getPosition();
      const vel = f.body.getLinearVelocity();
      const speed = Math.hypot(vel.x, vel.y);
      const dir = speed > 1 ? Math.atan2(vel.y, vel.x) : f.body.getAngle();
      D.fish(g, v, f.type, p.x, p.y, f.r, dir, t, { puffed: f.type === 'puff' && f.used, flip: Math.cos(dir) < 0 });
    }
    D.band(g, v, D.FORK.left, at);
    D.slingFront(g, v);
    D.seaFront(g, v, t);
    D.ground(g, v);
    // Splashes, splinters, points.
    for (const e of this.effects) {
      const age = t - e.t0;
      if (e.type === 'drop') {
        g.fillStyle = 'rgba(220,245,255,0.9)';
        g.beginPath();
        g.arc(v.sx(e.x), v.sy(e.y), Math.max(1.5, e.r * v.s), 0, Math.PI * 2);
        g.fill();
      } else if (e.type === 'ring') {
        g.strokeStyle = `rgba(255,255,255,${0.8 * (1 - age / 0.9)})`;
        g.lineWidth = 2;
        g.beginPath();
        g.ellipse(v.sx(e.x), v.sy(e.y), v.s * (0.3 + age * 2.2) * e.k, v.s * (0.08 + age * 0.4) * e.k, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (e.type === 'flash') {
        const k = age / 0.45;
        const r = v.s * (0.6 + 3.2 * k);
        const gr = g.createRadialGradient(v.sx(e.x), v.sy(e.y), 0, v.sx(e.x), v.sy(e.y), r);
        gr.addColorStop(0, `rgba(255,255,255,${1 - k})`);
        gr.addColorStop(0.4, `rgba(255,214,10,${0.8 * (1 - k)})`);
        gr.addColorStop(1, 'rgba(255,120,0,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(v.sx(e.x), v.sy(e.y), r, 0, Math.PI * 2);
        g.fill();
      } else if (e.type === 'bit') {
        g.save();
        g.translate(v.sx(e.x), v.sy(e.y));
        g.rotate(e.a);
        g.globalAlpha = Math.max(0, 1 - age / e.life);
        g.fillStyle = e.c;
        g.fillRect((-e.w * v.s) / 2, (-e.w * v.s) / 4, e.w * v.s, (e.w * v.s) / 2);
        g.restore();
      } else if (e.type === 'text') {
        const a = Math.max(0, 1 - Math.max(0, age - 0.8) / 0.6);
        const size = Math.round(Math.max(14, v.s * (e.big ? 0.75 : 0.5)));
        g.font = `900 ${size}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.lineWidth = Math.max(3, size * 0.18);
        g.strokeStyle = `rgba(13,59,102,${a})`;
        g.fillStyle = e.big ? `rgba(255,214,10,${a})` : `rgba(255,255,255,${a})`;
        const y = v.sy(e.y) - age * v.s * 0.8;
        g.strokeText(e.text, v.sx(e.x), y);
        g.fillText(e.text, v.sx(e.x), y);
      }
    }
  }

  // The pull (dx, dy, p) that would send the fish through (x, y) -- the
  // flattest way that gets there, ignoring what's in the way (the tests).
  aimAt(x, y) {
    let best = null;
    for (let deg = 2; deg <= 80; deg += 0.5) {
      const a = (deg * Math.PI) / 180;
      for (let p = 0.3; p <= 1.0001; p += 0.01) {
        const pts = arc(launch(-Math.cos(a), Math.sin(a), p), 1 / 120);
        const d = Math.min(...pts.map((q) => Math.hypot(q.x - x, q.y - y)));
        if (d < 0.15) return { dx: -Math.cos(a), dy: Math.sin(a), p };
        if (!best || d < best.d) best = { d, dx: -Math.cos(a), dy: Math.sin(a), p };
      }
    }
    return best;
  }

  // Where a point in the world is on the screen (CSS pixels), for the tests.
  screenOf(x, y) {
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + this.v.sx(x), y: r.top + this.v.sy(y) };
  }

  destroy() {
    this.dead = true;
    cancelAnimationFrame(this.raf);
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointermove', this.onMove);
    c.removeEventListener('pointerup', this.onUp);
    c.removeEventListener('pointercancel', this.onUp);
  }
}

export { BAND };
