// Huff & Puff's physics (no drawing: it runs in Node too, for the tests).
// Every piece is a very stiff spring between two joints, and the joints are
// pins: they turn freely, as in a real truss, which is why a square folds
// and a triangle doesn't. Pulled or squeezed past what its material (and,
// squeezed, its length) can take, a piece breaks, and the rest have to carry
// what it was carrying. Fixed steps and no chance in it: the same building
// always does the same.
import { G, MATS, dist, key, squeezeLimit } from './model.js';

export const STEP = 1 / 960;
const SETTLE = 1; // seconds for the weight to come on, gently
const LOST = 1; // a pig (or a roof) this far from where it was has come down
const AFTER = 2.6; // how long to watch it fall
const REST = 1; // between one test and the next
export const BOAST = 0.5; // before he breathes in: time for "I'll... huff!"
export const WHEELS = 0.9; // between a cart's wheels
const SPEED = { pigs: 1.5, pumpkins: 1.3, wolf: 1.1 };

export class Sim {
  constructor(L, pieces, hooks = {}) {
    this.L = L;
    this.hooks = hooks;
    this.time = 0;
    this.nodes = [];
    this.members = [];
    this.at = new Map();
    this.anchors = new Set(L.anchors.map(key));
    for (const p of [...L.stands, ...pieces]) {
      const len = dist(p.a, p.b);
      const m = MATS[p.mat];
      this.members.push({
        piece: p, mat: p.mat, a: this.node(p.a), b: this.node(p.b), len, k: m.stiff / len,
        pull: m.pull, squeeze: squeezeLimit(p.mat, len), force: 0, feel: 0, load: 0, peak: 0, peakPull: false, broken: false,
      });
    }
    for (const p of L.pigs) this.nodes[this.node(p)].load += 8;
    for (const p of L.tank) this.nodes[this.node(p)].load += L.tankWeight / L.tank.length;
    for (const m of this.members) {
      const w = (MATS[m.mat].weight * m.len) / 2;
      this.nodes[m.a].load += w;
      this.nodes[m.b].load += w;
    }
    for (const n of this.nodes) n.mass = Math.max(0.4, n.load / G);
    for (const m of this.members) {
      const mass = Math.min(this.nodes[m.a].fixed ? 1e9 : this.nodes[m.a].mass, this.nodes[m.b].fixed ? 1e9 : this.nodes[m.b].mass);
      m.damp = mass > 1e8 ? 0 : 0.16 * 2 * Math.sqrt(m.k * mass) * 0.5;
    }
    this.watch = [...L.pigs, ...L.keep, ...L.tank].filter((p) => this.at.has(key(p))).map((p) => this.at.get(key(p)));
    // (Free play: every joint, but for the loose ends of ropes.)
    if (L.free) this.watch = [...new Set(this.members.filter((m) => m.mat !== 'rope').flatMap((m) => [m.a, m.b]))].filter((i) => !this.nodes[i].fixed);
    this.fell = 0; // (how many of those have come down)
    // The road, in order, for the cart.
    this.road = this.members.filter((m) => m.mat === 'road').sort((p, q) => p.piece.a[0] - q.piece.a[0]);
    this.wind = 0; // (now: signed)
    this.breath = 0; // 0..1: the wolf breathing in
    this.shake = 0;
    this.cart = null;
    this.snow = 0;
    this.stage = -1; // -1: settling; then the tests
    this.t = 0;
    this.state = 'on'; // 'won', 'lost'
    this.first = null; // the first piece to break
    this.why = '';
    this.lostAt = 0;
  }

  node(p) {
    const k = key(p);
    if (!this.at.has(k)) {
      this.at.set(k, this.nodes.length);
      this.nodes.push({ x: p[0], y: p[1], x0: p[0], y0: p[1], vx: 0, vy: 0, fx: 0, fy: 0, load: 0, mass: 1, fixed: this.anchors.has(k) });
    }
    return this.at.get(k);
  }

  // Where the ground is, under x.
  floor(x) {
    const { gap } = this.L;
    if (!gap || x <= gap[0] || x >= gap[1]) return 0;
    return -gap[2] - 0.3;
  }

  // One frame's worth: dt seconds, in fixed steps.
  advance(dt) {
    this.acc = (this.acc || 0) + dt;
    while (this.acc >= STEP - 1e-12) {
      this.acc -= STEP;
      this.step(STEP);
    }
  }

  // Run the whole thing (for the tests). Returns the result.
  run(max = 90) {
    while (this.state === 'on' && this.time < max) this.step(STEP);
    return this.result();
  }

  result() {
    return {
      won: this.state === 'won',
      why: this.why,
      first: this.first,
      peak: Math.max(0, ...this.members.filter((m) => !m.stub).map((m) => m.peak)),
      time: this.time,
      stage: this.stage,
      fell: this.fell,
    };
  }

  // ------------------------------------------------------------- the tests

  // (Not on to the next while something's still on its way down.)
  steady() {
    return this.watch.every((i) => Math.hypot(this.nodes[i].vx, this.nodes[i].vy) < 0.4) || this.t > 12;
  }

  next() {
    if (this.lostAt || (this.stage >= 0 && !this.steady())) return;
    this.stage += 1;
    this.t = 0;
    this.wind = 0;
    this.breath = 0;
    this.shake = 0;
    const test = this.L.tests[this.stage];
    if (!test) {
      this.state = 'won';
      this.hooks.onEnd?.(true);
      return;
    }
    // (Blowing from the other side: he has to walk round there first.)
    const was = this.L.tests[this.stage - 1];
    if (test.t === 'puff') this.t = was?.t === 'puff' && was.dir !== test.dir ? -1.7 - BOAST : -0.1 - BOAST;
    if (test.t === 'cart') this.cart = { x: this.roadStart() - 2.2, who: test.who, weight: test.weight, fell: false, y: 0, tilt: 0, v: SPEED[test.who], wheels: [] };
    this.hooks.onTest?.(test, this.stage);
  }

  roadStart() { return this.L.gap ? this.L.gap[0] : 0; }

  roadEnd() { return this.L.gap ? this.L.gap[1] : 0; }

  test(dt) {
    const test = this.L.tests[this.stage];
    if (!test) return;
    this.t += dt;
    const t = this.t;
    if (test.t === 'puff') {
      if (t < 0) return;
      // In (0.9 s), then out (1.7 s): each blow harder, the last the full one.
      const IN = 0.9;
      const OUT = 1.7;
      const k = Math.floor(t / (IN + OUT));
      if (k >= test.blows) {
        this.wind = 0;
        this.breath = 0;
        if (t > test.blows * (IN + OUT) + REST) this.next();
        return;
      }
      const u = t - k * (IN + OUT);
      if (u < IN) {
        this.breath = u / IN;
        this.wind = 0;
        this.blowing = false;
      } else {
        if (!this.blowing) this.hooks.onBlow?.(test, k);
        this.blowing = true;
        const v = (u - IN) / OUT;
        this.breath = 1 - v;
        const swell = Math.min(1, v / 0.35) * Math.min(1, (1 - v) / 0.15);
        const strong = 1 - 0.3 * (test.blows - 1 - k);
        // (A little unsteady, as wind is.)
        this.wind = test.dir * test.force * strong * swell * (1 + 0.05 * Math.sin(t * 5));
      }
    } else if (test.t === 'snow') {
      this.snow = test.weight * Math.min(1, t / 2.5);
      if (t > 3.6) this.next();
    } else if (test.t === 'stomp') {
      const STOMPS = 3;
      const EACH = 1.3;
      const k = Math.floor(t / EACH);
      if (k >= STOMPS) {
        this.shake = 0;
        this.setShake(0);
        if (t > STOMPS * EACH + REST) this.next();
        return;
      }
      const u = t - k * EACH;
      if (this.stomped !== `${this.stage}:${k}`) {
        this.stomped = `${this.stage}:${k}`;
        this.hooks.onStomp?.(test, k);
      }
      const fade = Math.max(0, 1 - u / (EACH * 0.92));
      this.setShake(test.size * fade * Math.sin(u * 2 * Math.PI * 0.95) * (k % 2 ? -1 : 1));
    } else if (test.t === 'cart') this.roll(dt, test);
  }

  setShake(x) {
    this.shake = x;
    for (const n of this.nodes) if (n.fixed) n.x = n.x0 + x;
  }

  // The cart: two wheels, each pressing on the two ends of the piece of road
  // it's on, by how near it is to each.
  roll(dt, test) {
    const c = this.cart;
    if (!c) return this.next();
    if (c.fell) {
      c.vy -= G * dt;
      c.x += c.vx * dt;
      c.y = Math.max(c.y + c.vy * dt, this.floor(c.x));
      c.tilt += c.spin * dt * (c.y > this.floor(c.x) ? 1 : 0);
      return;
    }
    c.x += c.v * dt;
    c.wheels = [];
    const at = [c.x - WHEELS / 2, c.x + WHEELS / 2];
    const ys = [];
    for (const x of at) {
      const g = this.ground(x);
      if (g == null) return this.tumble(c);
      ys.push(g.y);
      if (g.m) c.wheels.push({ m: g.m, k: g.k, w: test.weight / 2 });
    }
    c.y = (ys[0] + ys[1]) / 2;
    c.tilt = Math.atan2(ys[1] - ys[0], WHEELS);
    if (Math.min(...ys) < -0.75) return this.tumble(c);
    if (c.x > this.roadEnd() + 2) {
      this.cart = null;
      (this.across ||= []).push(test.who);
      this.hooks.onAcross?.(test);
      this.next();
    }
  }

  // The road under a wheel at x: { y, m (the piece), k (how far along) }, or
  // null for nothing there.
  ground(x) {
    const [x0, x1] = [this.roadStart(), this.roadEnd()];
    if (x <= x0 || x >= x1) return { y: 0 };
    for (const m of this.road) {
      if (m.broken) continue;
      const a = this.nodes[m.a];
      const b = this.nodes[m.b];
      if (x >= Math.min(a.x, b.x) - 1e-3 && x <= Math.max(a.x, b.x) + 1e-3 && Math.abs(b.x - a.x) > 0.3) {
        const k = Math.max(0, Math.min(1, (x - a.x) / (b.x - a.x)));
        return { y: a.y + (b.y - a.y) * k, m, k };
      }
    }
    return null;
  }

  tumble(c) {
    c.fell = true;
    c.wheels = [];
    c.vy = 0;
    c.vx = c.v * 0.5;
    c.spin = -1.6;
    this.lose('cart');
  }

  lose(why) {
    if (this.state !== 'on' || this.lostAt) return;
    this.lostAt = this.time;
    this.why = why;
    this.hooks.onLost?.(why);
  }

  // ------------------------------------------------------------- one step

  step(dt) {
    this.time += dt;
    const settling = this.time < SETTLE;
    this.falling = Boolean(this.first);
    const heavy = Math.min(1, this.time / (SETTLE * 0.7));
    if (!settling && this.stage < 0) this.next();
    if (this.state === 'on' && this.stage >= 0) this.test(dt);
    const { nodes } = this;
    for (const n of nodes) {
      n.fx = 0;
      n.fy = -n.load * heavy;
    }
    // Snow on the roof: down, by how wide each piece of it is.
    if (this.snow) {
      let wide = 0;
      for (const m of this.members) if (m.mat === 'roof' && !m.broken) wide += Math.abs(m.piece.b[0] - m.piece.a[0]);
      for (const m of this.members) {
        if (m.mat !== 'roof' || m.broken) continue;
        const f = (this.snow * Math.abs(m.piece.b[0] - m.piece.a[0])) / wide / 2;
        nodes[m.a].fy -= f;
        nodes[m.b].fy -= f;
      }
    }
    if (this.wind) {
      const gust = (y) => 0.75 + 0.07 * Math.max(0, y); // (stronger, higher up)
      for (const m of this.members) {
        const a = nodes[m.a];
        const b = nodes[m.b];
        const f = (this.wind * MATS[m.mat].wind * (Math.abs(b.y - a.y) + 0.08) * gust((a.y + b.y) / 2)) / 2;
        a.fx += f;
        b.fx += f;
      }
      for (const p of this.L.pigs) {
        const n = nodes[this.at.get(key(p))];
        if (n) n.fx += this.wind * 0.35 * gust(n.y);
      }
      for (const p of this.L.tank) {
        const n = nodes[this.at.get(key(p))];
        n.fx += this.wind * 0.8 * gust(n.y);
      }
    }
    if (this.cart) {
      for (const w of this.cart.wheels) {
        nodes[w.m.a].fy -= w.w * (1 - w.k);
        nodes[w.m.b].fy -= w.w * w.k;
      }
    }
    for (const m of this.members) {
      if (m.gone) continue;
      const a = nodes[m.a];
      const b = nodes[m.b];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const ux = dx / d;
      const uy = dy / d;
      let f = m.k * (d - m.len);
      m.slack = false;
      if (m.mat === 'rope' && f <= 0) {
        f = 0;
        m.slack = true;
      } else {
        f += m.damp * ((b.vx - a.vx) * ux + (b.vy - a.vy) * uy);
        if (m.mat === 'rope' && f < 0) f = 0;
      }
      m.force = f;
      a.fx += f * ux;
      a.fy += f * uy;
      b.fx -= f * ux;
      b.fy -= f * uy;
      // What it feels, smoothed a little (a knock of a thousandth of a second
      // breaks nothing).
      m.feel += (f - m.feel) * Math.min(1, dt / 0.03);
      if (m.stub) continue;
      m.load = m.feel >= 0 ? m.feel / m.pull : m.squeeze ? -m.feel / m.squeeze : 0;
      if (!this.lostAt && m.load > m.peak) {
        m.peak = m.load;
        m.peakPull = m.feel >= 0;
      }
      if (m.load > 1) this.snap(m);
    }
    const drag = settling ? 5 : this.lostAt || this.falling ? 0.35 : 1.6;
    for (const n of nodes) {
      if (n.fixed) continue;
      // (The least push, one way and the other, up and down the building:
      // nothing balances on a point for ever.)
      n.fx += 0.02 * n.mass * Math.sin(this.time * 2 + n.x0 + n.y0 * 0.7) + 0.012;
      n.vx += (n.fx / n.mass) * dt - n.vx * drag * dt;
      n.vy += (n.fy / n.mass) * dt - n.vy * drag * dt;
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      const g = this.floor(n.x);
      if (n.y < g && n.y0 >= 0) {
        n.y = g;
        if (n.vy < -1.5) this.hooks.onThud?.(n, -n.vy);
        n.vy = Math.abs(n.vy) * 0.2;
        n.vx *= Math.max(0, 1 - 14 * dt);
      }
    }
    if (!this.lostAt && this.L.free) {
      // It's lost when half of it is down, once he's blown.
      this.fell = this.watch.filter((i) => Math.hypot(nodes[i].x - nodes[i].x0, nodes[i].y - nodes[i].y0) > LOST).length;
      if ((this.stage > 0 || (!this.stage && this.t > 0.9)) && this.fell * 2 >= this.watch.length && this.fell) this.lose('fell');
    } else if (!this.lostAt) {
      for (const i of this.watch) {
        const n = nodes[i];
        if (Math.hypot(n.x - n.x0, n.y - n.y0) > LOST) {
          this.lose('fell');
          break;
        }
      }
    } else if (this.state === 'on' && this.time > this.lostAt + AFTER) {
      this.state = 'lost';
      this.hooks.onEnd?.(false);
    }
  }

  // Too much: it breaks in the middle, and each half hangs from its joint.
  snap(m) {
    m.broken = true;
    m.gone = true;
    m.how = m.feel >= 0 ? 'pulled' : m.len > MATS[m.mat].buckle + 0.01 ? 'bent' : 'squashed';
    if (!this.first && !this.lostAt) this.first = m;
    const a = this.nodes[m.a];
    const b = this.nodes[m.b];
    const len = m.len / 2 - 0.04;
    const w = (MATS[m.mat].weight * m.len) / 4;
    for (const [n, i, s] of [[a, m.a, 1], [b, m.b, -1]]) {
      const ux = ((b.x - a.x) / m.len) * s;
      const uy = ((b.y - a.y) / m.len) * s;
      const j = this.nodes.length;
      this.nodes.push({ x: n.x + ux * len, y: n.y + uy * len, x0: n.x, y0: n.y, vx: n.vx + uy * 2 * s, vy: n.vy, fx: 0, fy: 0, load: w, mass: 0.4, fixed: false });
      this.members.push({ piece: m.piece, mat: m.mat, a: i, b: j, len, k: Math.min(m.k, 1500), damp: 4, pull: 1e9, squeeze: 1e9, force: 0, feel: 0, load: 0, peak: 0, broken: true, stub: true });
    }
    this.hooks.onSnap?.(m, (a.x + b.x) / 2, (a.y + b.y) / 2);
  }
}

// Build it and test it: { won, spent, peak, why, first ... }.
export function trial(L, pieces) {
  return new Sim(L, pieces).run();
}
