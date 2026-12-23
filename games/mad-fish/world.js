// Mad Fish's physics: a level built in planck.js (a 2D physics engine) --
// the beach, the sea, the pilings in the seabed and the docks on them --
// settled, and then the fish flung at it. Every knock counts: each piece and
// fisherman takes the impulses it feels (beyond a gentle touch) off its
// strength, and breaks -- or, a fisherman, jumps in -- when that's used up.
// The sea holds things up by how much of them is under (wood floats, stone
// sinks) and slows them; a fisherman in it is dunked, and a fish that comes
// down in it swims home. Some fishermen fight back: a line cast out
// catches a fish it meets, and so do nets hung up to dry. No drawing here:
// it runs in node too (the tests, and tools/mad-fish-solve.mjs).
import * as PL from './lib/planck.js';
import { G, MATS, FISHERMEN, KINDS, DECK, SHORE, WATER, SEABED, BEACH, CAST, ROD, CLIMB, BOB, rockShape, turned } from './model.js';

export const STEP = 1 / 60;
const TOUCH = 0.8; // impulses this small don't hurt
const OUCH = 1.5; // past that, a fisherman cries out
const PUFF = 1.5; // (puffed up: half as big again)
const CRACK = 0.6; // the most of a stone piece one fish can knock off
const KNOCK = 0.5; // nor do things coming together slower than this, m/s (resting weight)
const LADDER = 0x0002; // (fishermen go up and down ladders, not into them)
const JIB = 0.3; // a crane's jib, thick
export const BOOM = { reach: 2.4, push: 20, hurt: 30 }; // fireworks going off: how far, how hard a shove (kg m/s at the middle), how much damage
const TEAR = { push: 46, speed: 24 }; // a fish hitting a net this hard (kg m/s) or fast (m/s) rips through it (a clownfish never does)

// A walker's route as points (his middle, a hair above each floor), and
// how far along it each one is.
function path(route, h) {
  const pts = route.map(([x, base]) => ({ x, y: base + h / 2 + 0.05 }));
  const at = [0];
  for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  return { pts, at, len: at.at(-1) };
}
// Where `d` along it is (and whether that's up or down a ladder).
function along(P, d) {
  d = Math.max(0, Math.min(P.len, d));
  let i = 1;
  while (i < P.pts.length - 1 && P.at[i] < d) i++;
  const a = P.pts[i - 1];
  const b = P.pts[i];
  const k = (d - P.at[i - 1]) / Math.max(1e-9, P.at[i] - P.at[i - 1]);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, up: Math.abs(b.y - a.y) > Math.abs(b.x - a.x) };
}
// The nearest point of segment a-b to p: how far.
function gap(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / Math.max(1e-9, dx * dx + dy * dy)));
  return Math.hypot(p.x - a.x - dx * k, p.y - a.y - dy * k);
}

export class Yard {
  constructor(L, hooks = {}) {
    this.L = L;
    this.hooks = hooks;
    this.world = new PL.World({ gravity: new PL.Vec2(0, -G) });
    this.armed = false; // (no damage while the docks settle)
    this.things = []; // pieces and fishermen
    this.fish = [];
    this.gone = [];
    this.acc = 0;
    this.time = 0;

    // The beach (sloping down into the sea at its end), and the seabed.
    const land = this.world.createBody();
    land.createFixture(new PL.Polygon([new PL.Vec2(-40, SEABED), new PL.Vec2(SHORE + 3, SEABED), new PL.Vec2(SHORE, BEACH), new PL.Vec2(-40, BEACH)]), { friction: 0.9 });
    land.createFixture(new PL.Edge(new PL.Vec2(-40, SEABED), new PL.Vec2(160, SEABED)), { friction: 0.9 });
    land.setUserData({ kind: 'land' });
    for (const p of L.pilings) {
      const b = this.world.createBody({ position: new PL.Vec2(p.x, p.y) });
      b.createFixture(new PL.Box(p.w / 2, p.h / 2), { friction: 0.8 });
      b.setUserData({ kind: 'land' });
    }
    // Rocks: the land, standing up out of the sea.
    for (const r of L.rocks || []) {
      const b = this.world.createBody();
      b.createFixture(new PL.Polygon(rockShape(r).map(([x, y]) => new PL.Vec2(x, y))), { friction: 0.8 });
      b.setUserData({ kind: 'land', rock: r });
    }
    // Cranes: a lattice tower on its own pier, and the jib.
    this.cranes = L.cranes.map((c) => {
      const b = this.world.createBody({ position: new PL.Vec2(c.x, c.base + c.h) });
      // (A lift's crane stands behind the docks: its basket goes by in
      // front of it, and so do the fish. Nothing hits it, nothing breaks it.)
      if (!c.both) b.createFixture(new PL.Box(0.25, (c.base + c.h - SEABED) / 2, new PL.Vec2(0, -(c.base + c.h - SEABED) / 2), 0), { friction: 0.8 });
      if (!c.both) b.createFixture(new PL.Box(c.arm / 2 + 0.25, JIB / 2, new PL.Vec2((c.dir * c.arm) / 2, JIB / 2), 0), { friction: 0.8 });
      b.setUserData({ kind: 'land', crane: c });
      return { c, body: b };
    });
    for (const p of L.pieces) {
      const m = MATS[p.mat];
      // (A boat's hull sails where it sails: nothing pushes it about.)
      // (What hangs off a crane swings on and on: hardly damped, and it
      // doesn't spin on its rope.)
      const hung = p.hang != null;
      const b = this.world.createBody({ type: p.hull ? 'kinematic' : 'dynamic', position: new PL.Vec2(p.x, p.y), angle: p.a || 0, linearDamping: hung ? 0.02 : 0, angularDamping: hung ? 0.5 : 0 });
      const density = p.density ?? m.density;
      let shape;
      if (p.shape === 'ball') shape = new PL.Circle(p.w / 2);
      else if (p.shape === 'roof') shape = new PL.Polygon([new PL.Vec2(-p.w / 2, -p.h / 2), new PL.Vec2(p.w / 2, -p.h / 2), new PL.Vec2(0, p.h / 2)]);
      else if (p.shape === 'hull') shape = new PL.Polygon([new PL.Vec2(-p.w / 2 + 0.55, -p.h / 2), new PL.Vec2(p.w / 2 - 0.35, -p.h / 2), new PL.Vec2(p.w / 2, p.h / 2), new PL.Vec2(-p.w / 2, p.h / 2)]);
      else if (p.shape === 'basket') {
        // (A basket: a floor and two sides, open at the top.)
        const fix = { density, friction: m.friction, restitution: m.restitution };
        b.createFixture(new PL.Box(p.w / 2, 0.05, new PL.Vec2(0, -p.h / 2 + 0.05), 0), fix);
        for (const e of [-1, 1]) b.createFixture(new PL.Box(0.05, p.h / 2, new PL.Vec2(e * (p.w / 2 - 0.05), 0), 0), fix);
      } else shape = new PL.Box(p.w / 2, p.h / 2);
      if (shape) b.createFixture(shape, { density, friction: m.friction, restitution: p.bounce ?? m.restitution, filterCategoryBits: p.ladder ? LADDER : 1 });
      // (A crate of fireworks: a good knock sets it off.)
      const tough = p.basket || p.gate ? Infinity : hung ? 8 : p.hull ? 3 : p.deck ? DECK : p.boom ? 0.45 : p.boulder ? 20 : p.tough || 1;
      const thing = { kind: 'piece', piece: p, mat: p.mat, body: b, density, hp: m.hp * Math.sqrt((p.w * p.h) / 0.5) * tough, alive: true, boat: p.boat };
      thing.max = thing.hp;
      b.setUserData(thing);
      this.things.push(thing);
      // (A crate hanging off a crane, on its rope.)
      if (p.hang != null) {
        const cr = this.cranes[p.hang];
        const { c } = cr;
        this.world.createJoint(new PL.RopeJoint({ maxLength: c.rope, localAnchorA: new PL.Vec2(c.dir * c.arm, 0), localAnchorB: new PL.Vec2(0, p.h / 2) }, cr.body, b));
        thing.rope = cr;
      }
    }
    this.boats = L.boats.map((d) => {
      const hull = this.things.find((t) => t.piece?.hull && t.piece.boat === d.id);
      return { d, hull, at: hull.body.getPosition().clone() };
    });
    this.nets = L.nets.map((n) => ({ n, a: this.things[n.a], b: this.things[n.b], up: true, torn: false, lift: this.lift({ n }, 0) }));
    for (const g of L.fishermen) {
      const k = FISHERMEN[g.size];
      // (A walker -- and anyone on a boat -- goes a hair above the floor,
      // touching nothing, so the docks can rest, until something hits him
      // or his floor goes.)
      const glide = !!g.route || g.boat != null;
      const b = this.world.createBody({
        type: 'dynamic', position: new PL.Vec2(g.x, g.y + (glide ? 0.1 : 0)), angle: g.a || 0, angularDamping: 2,
        fixedRotation: glide, gravityScale: glide ? 0 : 1,
      });
      // Upright: boots flat, shoulders and head rounded off.
      const hw = k.w / 2;
      const hh = k.h / 2;
      const c1 = 0.05;
      const c2 = k.w * 0.3;
      const outline = [[-hw + c1, -hh], [hw - c1, -hh], [hw, -hh + c1], [hw, hh - c2], [hw - c2, hh], [-hw + c2, hh], [-hw, hh - c2], [-hw, -hh + c1]];
      b.createFixture(new PL.Polygon(outline.map(([x, y]) => new PL.Vec2(x, y))), { density: 0.9, friction: 0.7, restitution: 0.1, filterMaskBits: 0xffff & ~LADDER });
      const thing = {
        kind: 'man', man: g, size: g.size, body: b, hp: k.hp, max: k.hp, alive: true, glide, boat: g.boat, cast: g.cast,
        act: g.act, face: g.face, dir: g.face, wait: 0, walk: 0, moving: false, climbing: false, panic: false, stunned: false,
      };
      if (g.route) {
        // (Where along his route he starts.)
        thing.path = path(g.route, k.h);
        let best = Infinity;
        for (let d = 0; d <= thing.path.len; d += 0.01) {
          const q = along(thing.path, d);
          const e = Math.hypot(q.x - g.x, q.y - g.y - 0.05);
          if (e < best) [best, thing.d] = [e, d];
        }
      }
      thing.home = { x: g.x, y: g.y + (glide ? 0.1 : 0) };
      thing.want = { ...thing.home };
      b.setUserData(thing);
      this.things.push(thing);
    }
    // Damage comes from knocks, not from weight: how fast the two were
    // coming together at the contact, before the step...
    this.world.on('pre-solve', (contact) => {
      const wm = contact.getWorldManifold(null);
      const a = contact.getFixtureA().getBody();
      const b = contact.getFixtureB().getBody();
      // (A fish on its way into the nets goes past their post, not into it.)
      const into = (u, o) => u?.kind === 'fish' && u.through && (o === u.through.a || o === u.through.b);
      if (into(a.getUserData(), b.getUserData()) || into(b.getUserData(), a.getUserData())) {
        contact.setEnabled(false);
        contact.knock = 0;
        return;
      }
      let k = 0;
      for (const p of wm?.points || []) {
        const va = a.getLinearVelocityFromWorldPoint(p);
        const vb = b.getLinearVelocityFromWorldPoint(p);
        k = Math.max(k, -((vb.x - va.x) * wm.normal.x + (vb.y - va.y) * wm.normal.y));
      }
      contact.knock = k;
    });
    // ...and, if that's a knock at all, how hard (the push it took).
    this.world.on('post-solve', (contact, impulse) => {
      if (!this.armed || !(contact.knock > KNOCK)) return;
      // (A fisherman walking about doesn't wear out the floor -- or himself.)
      const ua = contact.getFixtureA().getBody().getUserData();
      const ub = contact.getFixtureB().getBody().getUserData();
      const strolling = (u, o) => u?.kind === 'man' && u.glide && !u.stunned && o?.kind !== 'fish';
      if (strolling(ua, ub) || strolling(ub, ua)) return;
      const n = contact.getManifold().pointCount;
      let j = 0;
      for (let i = 0; i < n; i++) j += impulse.normalImpulses[i];
      if (j <= TOUCH) return;
      // (What knocked what, and how hard: for the sound of it.)
      this.hooks.onKnock?.(ua, ub, j, contact.knock);
      for (const f of [contact.getFixtureA(), contact.getFixtureB()]) {
        const t = f.getBody().getUserData();
        if (t && t.alive && (t.kind === 'piece' || t.kind === 'man')) {
          // (A block on a crane never breaks: it swings.)
          if ((t.rope && !t.piece.slung) || t.piece?.basket || t.piece?.gate) continue;
          // (A boulder rolls along the decking: it doesn't go through it.)
          if (t.piece?.deck && (f === contact.getFixtureA() ? ub : ua)?.piece?.boulder) continue;
          let d = j - TOUCH;
          // (A boulder bowls over whoever it rolls into.)
          if (t.kind === 'man' && (f === contact.getFixtureA() ? ub : ua)?.piece?.boulder) d *= 8;
          // A fish smashing into stone only cracks it, however hard: it
          // takes a second fish to break it through. (Not a diving
          // anglerfish, heavy as stone itself: that's what it's for.)
          const o = (f === contact.getFixtureA() ? contact.getFixtureB() : contact.getFixtureA()).getBody().getUserData();
          if (t.mat === 'stone' && o?.kind === 'fish' && !(o.type === 'dive' && o.used)) {
            const blow = t.blow?.fish === o ? t.blow : (t.blow = { fish: o, dmg: 0 });
            d = Math.max(0, Math.min(d, t.max * CRACK - blow.dmg));
            blow.dmg += d;
            if (!d) continue;
          }
          t.hp -= d;
          t.hit = this.time;
          if (t.hp <= 0) this.gone.push(t);
          // (A fisherman who takes a real knock and stays up says so.)
          else if (t.kind === 'man' && j - TOUCH > OUCH) this.hooks.onHurt?.(t);
        }
      }
    });
    // Let it all settle before anyone can knock it.
    this.settle();
  }

  settle(secs = 2) {
    const walkers = this.things.filter((t) => t.glide);
    for (let t = 0; t < secs; t += STEP) {
      this.tick();
      // (Walkers wait where they are, clear of the floor; boats wait too.)
      for (const w of walkers) {
        w.body.setTransform(new PL.Vec2(w.home.x, w.home.y), 0);
        w.body.setLinearVelocity(new PL.Vec2(0, 0));
      }
    }
    // (Floors settle a hair higher than they're built -- each stacked piece
    // a sliver: walkers go just above where they are now.)
    for (const w of walkers) {
      const h = FISHERMEN[w.size].h;
      const lift = (q) => ({ x: q.x, y: this.floorAt(q.x, q.y - h / 2 - 0.05) + h / 2 + 0.07 });
      if (w.path) {
        // (The top of a ladder, with no floor under it: as high as the floor
        // it steps off onto.)
        const old = w.path.pts;
        const up = old.map((q) => (this.floorAt(q.x, q.y - h / 2 - 0.05, null) === null ? null : lift(q)));
        w.path.pts = old.map((q, i) => up[i] || [up[i - 1], up[i + 1]].find((n, j) => n && Math.abs(old[i + (j ? 1 : -1)].y - q.y) < 0.01) && { x: q.x, y: [up[i - 1], up[i + 1]].find((n, j) => n && Math.abs(old[i + (j ? 1 : -1)].y - q.y) < 0.01).y } || lift(q));
        for (let i = 1; i < w.path.pts.length; i++) {
          const [a, b] = [w.path.pts[i - 1], w.path.pts[i]];
          w.path.at[i] = w.path.at[i - 1] + Math.hypot(b.x - a.x, b.y - a.y);
        }
        w.path.len = w.path.at.at(-1);
        const q = along(w.path, w.d);
        w.home = { x: q.x, y: q.y };
      } else w.home = lift({ x: w.home.x, y: w.home.y - 0.05 });
      w.want = { ...w.home };
      w.body.setTransform(new PL.Vec2(w.home.x, w.home.y), 0);
    }
    for (const t of this.things) if (t.boat == null) t.body.setAwake(false);
    this.armed = true;
  }

  // The top of the floor at x, about y (or y, if there's none there).
  floorAt(x, y, or = y) {
    let top = -Infinity;
    this.world.queryAABB(new PL.AABB(new PL.Vec2(x - 0.05, y - 0.3), new PL.Vec2(x + 0.05, y + 0.25)), (f) => {
      const u = f.getBody().getUserData();
      if ((u?.kind === 'piece' && !u.piece.ladder) || (u?.kind === 'land' && !u.crane)) {
        const hi = f.getAABB(0).upperBound.y;
        if (hi > y - 0.3 && hi < y + 0.25) top = Math.max(top, hi);
      }
      return true;
    });
    return Number.isFinite(top) ? top : or;
  }

  // Where a boat is at `time` (as it sails to and fro, bobbing), and how
  // far that is from where it started.
  boatAt(B, time = this.time) {
    const { d } = B;
    if (d.path) return this.pathAt(B, time);
    // (A basket on the big wheel: round and round.)
    if (d.wheel) {
      const a = d.wheel.at + turned(time, d.wheel.period);
      return { x: d.wheel.x + d.wheel.r * Math.sin(a), y: d.wheel.y + d.wheel.r * Math.cos(a) };
    }
    // (Getting under way gently, over the first two seconds: no jolt.)
    const tau = time < 2 ? (time * time) / 4 : time - 1;
    return {
      x: d.x + d.sway * Math.sin((2 * Math.PI * tau) / d.period + d.phase) - d.sway * Math.sin(d.phase),
      y: B.at.y + 0.05 * (Math.sin((2 * Math.PI * time) / BOB + d.id * 1.7) - Math.sin(d.id * 1.7)),
    };
  }
  // A lift's basket: along its stops and back, smoothly from each to the
  // next, waiting at each as long as it says (its floor at the stop).
  pathAt(B, time) {
    const { d } = B;
    if (!B.legs) {
      const there = d.path.map(([x, y, wait = 0]) => ({ x, y, wait }));
      const round = [...there, ...there.slice(1, -1).reverse()];
      B.legs = round.map((q, k) => {
        const n = round[(k + 1) % round.length];
        return { q, n, move: Math.max(0.3, Math.hypot(n.x - q.x, n.y - q.y) / d.speed) };
      });
      B.cycle = B.legs.reduce((a, l) => a + l.q.wait + l.move, 0);
      B.lift0 = B.at.y - there[0].y;
    }
    let t = ((time % B.cycle) + B.cycle) % B.cycle;
    for (const l of B.legs) {
      if (t < l.q.wait) return { x: l.q.x, y: l.q.y + B.lift0 };
      t -= l.q.wait;
      if (t < l.move) {
        const k = t / l.move;
        const e = k * k * (3 - 2 * k);
        return { x: l.q.x + (l.n.x - l.q.x) * e, y: l.q.y + (l.n.y - l.q.y) * e + B.lift0 };
      }
      t -= l.move;
    }
    return { x: d.path[0][0], y: d.path[0][1] + B.lift0 };
  }
  boatOff(id, time = this.time) {
    const B = this.boats[id];
    if (!B?.hull.alive) return { x: 0, y: 0 };
    const q = this.boatAt(B, time);
    return { x: q.x - B.at.x, y: q.y - B.at.y };
  }

  // The boats, sailing: each hull moved to where it should be by the end
  // of this step.
  sail() {
    for (const B of this.boats) {
      if (!B.hull.alive) continue;
      const b = B.hull.body;
      const p = b.getPosition();
      const q = this.boatAt(B);
      b.setLinearVelocity(new PL.Vec2((q.x - p.x) / STEP, (q.y - p.y) / STEP));
      b.setAngularVelocity(-b.getAngle() / STEP);
    }
  }

  // A fish, flung from (x, y) at (vx, vy).
  fling(kind, s, r = KINDS[kind].r) {
    const b = this.world.createBody({ type: 'dynamic', position: new PL.Vec2(s.x, s.y), bullet: true, angularDamping: 0.6 });
    b.createFixture(new PL.Circle(r), { density: KINDS[kind].density, friction: 0.5, restitution: 0.35 });
    b.setLinearVelocity(new PL.Vec2(s.vx, s.vy));
    b.setAngularVelocity(-s.vx * 0.3);
    const fish = { kind: 'fish', type: kind, body: b, r, t0: this.time, used: false, alive: true };
    b.setUserData(fish);
    this.fish.push(fish);
    return fish;
  }

  // The fish's trick (once): what it does depends on its kind. Returns any
  // new fish it made.
  power(fish) {
    if (!fish || fish.used || !fish.alive) return [];
    fish.used = true;
    const b = fish.body;
    const v = b.getLinearVelocity();
    const p = b.getPosition();
    if (fish.type === 'school') {
      // A whole school: five little ones, fanned out round the way it's going.
      const sp = Math.hypot(v.x, v.y);
      const a = Math.atan2(v.y, v.x);
      const r = fish.r * 0.7;
      const out = [-0.3, -0.15, 0.15, 0.3].map((d) => this.fling('school', { x: p.x + Math.cos(a + d) * 0.1, y: p.y + Math.sin(a + d) * r * 2.2, vx: Math.cos(a + d) * sp, vy: Math.sin(a + d) * sp }, r));
      out.forEach((o) => (o.used = true));
      this.resize(fish, r);
      return out;
    }
    if (fish.type === 'zip') {
      b.setLinearVelocity(new PL.Vec2(v.x * 2.2, v.y * 2.2 + 1));
    } else if (fish.type === 'dive') {
      // Heavy as stone, straight down.
      this.resize(fish, fish.r, 10);
      b.setLinearVelocity(new PL.Vec2(v.x * 0.15, -22));
    } else if (fish.type === 'puff') {
      this.resize(fish, fish.r * PUFF, 1.2);
    }
    return [];
  }

  // A fish's size (and weight) changed.
  resize(fish, r, density = KINDS[fish.type].density) {
    const b = fish.body;
    b.destroyFixture(b.getFixtureList());
    b.createFixture(new PL.Circle(r), { density, friction: 0.5, restitution: density > 5 ? 0.05 : 0.35 });
    fish.r = r;
  }

  // One step of the world, and the sea: what's in it is held up by how much
  // of it is under (and slowed down).
  tick() {
    for (let b = this.world.getBodyList(); b; b = b.getNext()) {
      if (!b.isDynamic() || !b.isAwake()) continue;
      const t = b.getUserData();
      if (!t || t.kind !== 'piece') continue;
      const f = b.getFixtureList();
      const box = f.getAABB(0);
      const lo = box.lowerBound.y;
      const hi = box.upperBound.y;
      if (lo >= WATER) continue;
      // (Going in: a splash, the first time -- if it's falling, not just
      // afloat there from the start.)
      if (!t.wet) {
        t.wet = true;
        const vy = b.getLinearVelocity().y;
        if (this.armed && vy < -1.2 && b.getPosition().x > SHORE) this.hooks.onPlop?.(t, -vy);
      }
      const under = Math.min(1, (WATER - lo) / Math.max(0.01, hi - lo));
      const area = b.getMass() / t.density;
      b.applyForceToCenter(new PL.Vec2(0, area * under * G * 1.0), true);
      const v = b.getLinearVelocity();
      const k = Math.min(1, 2.5 * under * STEP);
      b.setLinearVelocity(new PL.Vec2(v.x * (1 - k), v.y * (1 - k)));
      b.setAngularVelocity(b.getAngularVelocity() * (1 - k));
    }
    this.world.step(STEP, 8, 3);
  }

  step(dt) {
    this.acc += dt;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.time += STEP;
      if (this.armed) {
        this.sail();
        this.behave();
      }
      this.tick();
      for (const N of this.nets) N.lift = this.lift(N);
      if (this.armed) this.catches();
      for (const t of this.things) {
        if (!t.alive) continue;
        const p = t.body.getPosition();
        // A fisherman in the sea: dunked. (A piece too far gone: gone.)
        if (t.kind === 'man' ? p.y < WATER + 0.1 && p.x > SHORE : p.y < SEABED - 2 || Math.abs(p.x) > 200) this.gone.push(t);
      }
      for (const t of this.gone) {
        if (!t.alive) continue;
        t.alive = false;
        const p = t.body.getPosition();
        t.at = { x: p.x, y: p.y, a: t.body.getAngle() };
        this.world.destroyBody(t.body);
        if (t.kind === 'man') this.hooks.onDunk?.(t);
        else this.hooks.onBreak?.(t);
      }
      const booms = [...new Set(this.gone)].filter((t) => t.piece?.boom && t.at);
      this.gone = [];
      for (const t of booms) this.blast(t);
      // A fish down in the sea swims home (or one way off).
      for (const f of this.fish) {
        if (!f.alive) continue;
        const p = f.body.getPosition();
        if ((p.y < WATER - f.r * 0.3 && p.x > SHORE) || p.x > 200 || p.y < SEABED) {
          f.at = { x: p.x, y: p.y };
          this.drop(f);
          this.hooks.onSplash?.(f);
        }
      }
    }
  }

  // The fishermen, going about their business: a walker walks his route
  // (stopping a moment at each end to turn round), up and down ladders too;
  // on a boat, they all go where it goes. When a fish comes flying their
  // way they panic, and a walker runs for it (or climbs). A caster goes on
  // casting. Once knocked (hurt, tipped over, pushed, or his floor gone)
  // they stop and stay put -- and fall like anything else.
  behave() {
    const flying = this.fish.filter((f) => f.alive);
    for (const t of this.things) {
      if (t.kind !== 'man' || !t.alive || t.stunned) continue;
      const b = t.body;
      const p = b.getPosition();
      const knocked = t.hp < t.max || Math.abs(b.getAngle()) > 0.3
        || (t.glide && (Math.hypot(p.x - t.want.x, p.y - t.want.y) > 0.06 || !this.footing(t)));
      if (knocked) {
        t.stunned = true;
        b.setFixedRotation(false);
        b.setGravityScale(1);
        t.panic = false;
        t.moving = false;
        t.climbing = false;
        t.line = null;
        continue;
      }
      const near = flying.find((f) => {
        const q = f.body.getPosition();
        const vx = f.body.getLinearVelocity().x;
        return Math.abs(q.x - p.x) < 6 && Math.abs(q.y - p.y) < 6 && (q.x - p.x) * vx < 0;
      });
      if (t.cast) {
        // (Casters keep their eyes on the water -- and keep casting.)
        t.line = this.line(t);
      } else {
        t.panic = !!near;
        if (near) t.face = Math.sign(near.body.getPosition().x - p.x) || -1;
      }
      if (!t.glide) continue;
      let v = 0;
      if (t.path) {
        const P = t.path;
        const here = along(P, t.d);
        const speed = here.up ? CLIMB : FISHERMEN[t.size].speed;
        if (near && !t.cast) {
          // Run for it: to whichever end of his route is further from the
          // fish (up the ladder, maybe), as fast as he can.
          const q = near.body.getPosition();
          const ends = [along(P, 0), along(P, P.len)];
          const to = Math.hypot(ends[1].x - q.x, ends[1].y - q.y) > Math.hypot(ends[0].x - q.x, ends[0].y - q.y) ? 1 : -1;
          if ((to > 0 && t.d < P.len) || (to < 0 && t.d > 0)) v = to * speed * 2.4;
          t.dir = to;
          t.wait = 0.6;
        } else if (t.wait > 0) {
          t.wait -= STEP;
        } else if (t.d >= P.len && t.dir > 0) {
          t.dir = -1;
          t.wait = 1.2;
        } else if (t.d <= 0 && t.dir < 0) {
          t.dir = 1;
          t.wait = 1.2;
        } else v = t.dir * speed;
        const before = here;
        t.d = Math.max(0, Math.min(P.len, t.d + v * STEP));
        const next = along(P, t.d);
        t.climbing = !!v && before.up;
        if (Math.abs(next.x - before.x) > 1e-6) t.face = Math.sign(next.x - before.x);
        t.want = { x: next.x, y: next.y };
      } else t.want = { ...t.home };
      // (On a boat: as well, where the boat's gone.)
      if (t.boat != null) {
        const o = this.boatOff(t.boat);
        t.want = { x: t.want.x + o.x, y: t.want.y + o.y };
      }
      b.setLinearVelocity(new PL.Vec2((t.want.x - p.x) / STEP, (t.want.y - p.y) / STEP));
      t.moving = v !== 0;
      t.walk += Math.abs(v) * STEP;
    }
  }

  // A caster's line, now: where it is in his cast (`stage`, and how far
  // through, `k`), his rod's tip and the hook.
  line(t) {
    const { period, phase, reach } = t.cast;
    const u = (((this.time + phase) % period) + period) % period;
    const p = t.body.getPosition();
    const tip = { x: p.x + t.face * (FISHERMEN[t.size].w / 2 + ROD.x), y: p.y + ROD.y };
    const float = { x: p.x + t.face * reach, y: WATER + 0.05 };
    if (u < CAST.wind) return { stage: 'wind', k: u / CAST.wind, tip, hook: tip };
    if (u < CAST.wind + CAST.fly) {
      const k = (u - CAST.wind) / CAST.fly;
      return { stage: 'fly', k, tip, hook: { x: tip.x + (float.x - tip.x) * k, y: tip.y + (float.y - tip.y) * k + CAST.high * 4 * k * (1 - k) } };
    }
    if (u < period - CAST.reel) return { stage: 'out', k: 0, tip, hook: float };
    const k = (u - (period - CAST.reel)) / CAST.reel;
    return { stage: 'reel', k, tip, hook: { x: float.x + (tip.x - float.x) * k, y: float.y + (tip.y - float.y) * k * k } };
  }

  // A line flying out catches the fish it meets; so do nets (while both
  // their posts stand, they're hauled up, and nothing's torn through them).
  catches() {
    for (const N of this.nets) {
      const ok = (q) => q.alive && Math.abs(q.body.getAngle()) < 0.35;
      N.stands = ok(N.a) && ok(N.b);
      N.up = N.stands && !N.torn;
    }
    for (const f of this.fish) {
      if (!f.alive) continue;
      f.through = null;
      const q = f.body.getPosition();
      for (const t of this.things) {
        if (t.kind !== 'man' || !t.alive || t.stunned || t.line?.stage !== 'fly') continue;
        if (gap(q, t.line.tip, t.line.hook) < f.r + 0.08) {
          f.at = { x: q.x, y: q.y };
          f.caught = t;
          this.drop(f);
          this.hooks.onCatch?.(f, t);
          break;
        }
      }
      if (!f.alive) continue;
      for (const N of this.nets) {
        if (!N.up || N.lift < 0.35) continue;
        const box = this.netBox(N);
        const v = f.body.getLinearVelocity();
        // Between the posts -- or coming at them from either side, about
        // to meet a post: the nets go right round their posts, so it goes
        // on past the post (see `through`), into them.
        const side = 0.3 + f.r + Math.abs(v.x) * STEP + 0.05;
        const within = q.y > box.y0 - f.r * 0.5;
        const between = within && q.x > box.x0 - f.r * 0.5 && q.x < box.x1 + f.r * 0.5 && q.y < box.y1;
        const round = within && q.x > box.x0 - side && q.x < box.x1 + side && q.y < box.y1 + f.r * 0.8;
        if (between || round) {
          f.at = { x: q.x, y: q.y };
          // Hit hard enough -- a heavy fish, or a fast one -- it rips
          // through, and slows down doing it.
          if (f.body.getMass() * v.length() > TEAR.push || v.length() > TEAR.speed) {
            N.torn = true;
            N.up = false;
            f.body.setLinearVelocity(v.mul(0.6));
            this.hooks.onTear?.(f, N);
            continue;
          }
          // Caught once it's well in between the posts (or dropping in, or
          // out of puff); till then it's on its way in.
          const m = Math.min(f.r * 0.6, (box.x1 - box.x0) / 2 - 0.05);
          const inside = q.x > box.x0 + m && q.x < box.x1 - m && q.y < box.y1 + f.r * 0.8;
          if (!inside && !(between && Math.abs(v.x) < Math.abs(v.y)) && v.length() > 2) {
            f.through = N;
            continue;
          }
          f.netted = N;
          this.drop(f);
          this.hooks.onNet?.(f, N);
          break;
        }
      }
    }
  }

  // How far a hoisted net's hauled up, 0 (down on the deck) to 1: up for
  // 40% of the time, down 40%, and a tenth each going up and down.
  lift(N, time = this.time) {
    const H = N.n.hoist;
    if (!H) return 1;
    const u = ((((time + (H.phase || 0)) % H.period) + H.period) % H.period) / H.period;
    const ease = (k) => k * k * (3 - 2 * k);
    if (u < 0.4) return 1;
    if (u < 0.5) return 1 - ease((u - 0.4) / 0.1);
    if (u < 0.9) return 0;
    return ease((u - 0.9) / 0.1);
  }

  // Where a net hangs: between its posts (inside them), from just under
  // their tops down -- or lower, a hoisted net part way up.
  netBox(N) {
    const a = N.a.body.getPosition();
    const b = N.b.body.getPosition();
    const ha = N.a.piece.h / 2;
    const hb = N.b.piece.h / 2;
    const top = Math.min(a.y + ha, b.y + hb) - 0.15;
    const foot = Math.max(a.y - ha, b.y - hb);
    const y1 = foot + 0.3 + (top - foot - 0.3) * N.lift;
    return { x0: Math.min(a.x, b.x) + 0.15, x1: Math.max(a.x, b.x) - 0.15, y0: Math.max(y1 - N.n.drop, foot + 0.05), y1, top };
  }

  // Something to stand on still: a floor under his feet, or the ladder
  // he's on?
  footing(t) {
    if (this.floorUnder(t)) return true;
    const p = t.body.getPosition();
    const k = FISHERMEN[t.size];
    let found = false;
    this.world.queryAABB(new PL.AABB(new PL.Vec2(p.x - 0.1, p.y - k.h / 2 - 0.25), new PL.Vec2(p.x + 0.1, p.y + k.h / 2)), (f) => {
      const u = f.getBody().getUserData();
      if (u?.piece?.ladder && u.alive && Math.abs(u.body.getAngle()) < 0.3) found = true;
      return !found;
    });
    return found;
  }

  // Something under a walker's feet still (the floor he walks on)?
  floorUnder(t) {
    const p = t.body.getPosition();
    const k = FISHERMEN[t.size];
    const y = p.y - k.h / 2;
    let found = false;
    this.world.queryAABB(new PL.AABB(new PL.Vec2(p.x - k.w * 0.3, y - 0.15), new PL.Vec2(p.x + k.w * 0.3, y - 0.01)), (f) => {
      const u = f.getBody().getUserData();
      if ((u?.kind === 'piece' && !u.piece.ladder) || (u?.kind === 'land' && !u.crane)) found = true;
      return !found;
    });
    return found;
  }

  // A crate of fireworks going off: everything within `BOOM.reach` of it is
  // flung away from it -- the nearer, the harder -- and knocked about as if
  // hit that hard (stone and iron too: this is what gets through them);
  // another crate of fireworks in reach goes off in its turn.
  blast(t) {
    const at = t.at;
    this.hooks.onBoom?.(t);
    const fling = (body, mass, cap) => {
      const p = body.getPosition();
      const d = Math.hypot(p.x - at.x, p.y - at.y);
      if (d > BOOM.reach) return 0;
      const k = 1 - d / BOOM.reach;
      const n = d > 0.05 ? { x: (p.x - at.x) / d, y: (p.y - at.y) / d } : { x: 0, y: 1 };
      // (Up a bit as well as out: things fly.)
      const dv = Math.min(cap, (BOOM.push * k) / Math.max(0.6, mass));
      const v = body.getLinearVelocity();
      body.setAwake(true);
      body.setLinearVelocity(new PL.Vec2(v.x + n.x * dv, v.y + (n.y + 0.35) * dv));
      body.setAngularVelocity(body.getAngularVelocity() + (n.x > 0 ? -1 : 1) * dv * 0.4);
      return k;
    };
    for (const o of this.things) {
      if (!o.alive || o === t) continue;
      if (o.piece?.hull || o.piece?.basket) continue; // (boats sail on)
      const k = fling(o.body, o.body.getMass(), o.kind === 'man' ? 7 : 12);
      if (!k) continue;
      if (o.kind === 'man') {
        o.stunned = true;
        if (o.glide) {
          o.glide = false;
          o.body.setGravityScale(1);
          o.body.setFixedRotation(false);
        }
      }
      // (Not the decking -- the dock is the floor -- nor what hangs off a crane.)
      if ((o.rope && !o.piece.slung) || o.piece?.deck) continue;
      o.hp -= BOOM.hurt * k * (o.kind === 'man' ? 0.12 : 1);
      o.hit = this.time;
      if (o.hp <= 0) this.gone.push(o);
    }
    for (const f of this.fish) if (f.alive) fling(f.body, f.body.getMass(), 10);
  }

  // A fish done with (it's come to rest, or home): off the field.
  drop(f) {
    if (!f.alive) return;
    f.alive = false;
    this.world.destroyBody(f.body);
  }

  menLeft() {
    return this.things.filter((t) => t.kind === 'man' && t.alive).length;
  }

  // Everything come to rest (or near enough; floating things bob).
  still() {
    for (let b = this.world.getBodyList(); b; b = b.getNext()) {
      if (!b.isDynamic() || !b.isAwake()) continue;
      // (A fisherman walking up and down is as still as he gets.)
      const t = b.getUserData();
      if (t?.kind === 'man' && t.glide && !t.stunned) continue;
      // (So is a crane's load, swinging on its rope: it may go on all day.)
      if (t?.rope) continue;
      let v = b.getLinearVelocity();
      const y = b.getPosition().y;
      // (On a boat: still as the boat, sailing along.)
      const x = b.getPosition().x;
      for (const B of this.boats) {
        if (!B.hull.alive) continue;
        const h = B.hull.body.getPosition();
        if (Math.abs(x - h.x) < B.d.w / 2 + 0.3 && y > h.y && y < h.y + 6) {
          const hv = B.hull.body.getLinearVelocity();
          v = { x: v.x - hv.x, y: v.y - hv.y };
          break;
        }
      }
      const lim = y < WATER + 0.5 ? 0.8 : 0.2;
      if (Math.hypot(v.x, v.y) > lim || Math.abs(b.getAngularVelocity()) > (y < WATER + 0.5 ? 1 : 0.4)) return false;
    }
    return true;
  }
}
