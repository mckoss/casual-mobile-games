// Mad Fish's physics: a level built in planck.js (a 2D physics engine) --
// the beach, the sea, the pilings in the seabed and the docks on them --
// settled, and then the fish flung at it. Every knock counts: each piece and
// fisherman takes the impulses it feels (beyond a gentle touch) off its
// strength, and breaks -- or, a fisherman, jumps in -- when that's used up.
// The sea holds things up by how much of them is under (wood floats, stone
// sinks) and slows them; a fisherman in it is dunked, and a fish that comes
// down in it swims home. No drawing here: it runs in node too (the tests,
// and tools/mad-fish-solve.mjs).
import * as PL from './lib/planck.js';
import { G, MATS, FISHERMEN, KINDS, DECK, SHORE, WATER, SEABED, BEACH } from './model.js';

export const STEP = 1 / 60;
const TOUCH = 0.8; // impulses this small don't hurt
const KNOCK = 0.5; // nor do things coming together slower than this, m/s (resting weight)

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
    for (const p of L.pieces) {
      const m = MATS[p.mat];
      const b = this.world.createBody({ type: 'dynamic', position: new PL.Vec2(p.x, p.y) });
      let shape;
      if (p.shape === 'ball') shape = new PL.Circle(p.w / 2);
      else if (p.shape === 'roof') shape = new PL.Polygon([new PL.Vec2(-p.w / 2, -p.h / 2), new PL.Vec2(p.w / 2, -p.h / 2), new PL.Vec2(0, p.h / 2)]);
      else shape = new PL.Box(p.w / 2, p.h / 2);
      b.createFixture(shape, { density: m.density, friction: m.friction, restitution: m.restitution });
      const thing = { kind: 'piece', piece: p, mat: p.mat, body: b, density: m.density, hp: m.hp * Math.sqrt((p.w * p.h) / 0.5) * (p.deck ? DECK : 1), alive: true };
      thing.max = thing.hp;
      b.setUserData(thing);
      this.things.push(thing);
    }
    for (const g of L.fishermen) {
      const k = FISHERMEN[g.size];
      // (A walker walks a hair above the floor, touching nothing -- so the
      // docks can rest -- until something hits him or his floor goes.)
      const b = this.world.createBody({
        type: 'dynamic', position: new PL.Vec2(g.x, g.y + (g.range ? 0.05 : 0)), angularDamping: 2,
        fixedRotation: !!g.range, gravityScale: g.range ? 0 : 1,
      });
      // Upright: boots flat, shoulders and head rounded off.
      const hw = k.w / 2;
      const hh = k.h / 2;
      const c1 = 0.05;
      const c2 = k.w * 0.3;
      const outline = [[-hw + c1, -hh], [hw - c1, -hh], [hw, -hh + c1], [hw, hh - c2], [hw - c2, hh], [-hw + c2, hh], [-hw, hh - c2], [-hw, -hh + c1]];
      b.createFixture(new PL.Polygon(outline.map(([x, y]) => new PL.Vec2(x, y))), { density: 0.9, friction: 0.7, restitution: 0.1 });
      const thing = {
        kind: 'man', man: g, size: g.size, body: b, hp: k.hp, max: k.hp, alive: true,
        act: g.act, face: g.face, range: g.range, dir: g.face, wait: 0, walk: 0, moving: false, panic: false, stunned: false,
      };
      b.setUserData(thing);
      this.things.push(thing);
    }
    // Damage comes from knocks, not from weight: how fast the two were
    // coming together at the contact, before the step...
    this.world.on('pre-solve', (contact) => {
      const wm = contact.getWorldManifold(null);
      const a = contact.getFixtureA().getBody();
      const b = contact.getFixtureB().getBody();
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
      const strolling = (u, o) => u?.kind === 'man' && u.range && !u.stunned && o?.kind !== 'fish';
      if (strolling(ua, ub) || strolling(ub, ua)) return;
      const n = contact.getManifold().pointCount;
      let j = 0;
      for (let i = 0; i < n; i++) j += impulse.normalImpulses[i];
      if (j <= TOUCH) return;
      for (const f of [contact.getFixtureA(), contact.getFixtureB()]) {
        const t = f.getBody().getUserData();
        if (t && t.alive && (t.kind === 'piece' || t.kind === 'man')) {
          t.hp -= j - TOUCH;
          t.hit = this.time;
          if (t.hp <= 0) this.gone.push(t);
        }
      }
    });
    // Let it all settle before anyone can knock it.
    this.settle();
  }

  settle(secs = 2) {
    const walkers = this.things.filter((t) => t.range).map((t) => [t, t.body.getPosition().clone()]);
    for (let t = 0; t < secs; t += STEP) {
      this.tick();
      // (Walkers wait where they are, clear of the floor.)
      for (const [w, at] of walkers) {
        w.body.setTransform(at, 0);
        w.body.setLinearVelocity(new PL.Vec2(0, 0));
      }
    }
    for (const [w, at] of walkers) w.y0 = at.y;
    for (const t of this.things) t.body.setAwake(false);
    this.armed = true;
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
      this.resize(fish, fish.r * 2, 1.2);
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
      if (this.armed) this.behave();
      this.tick();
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
      this.gone = [];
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

  // The fishermen, going about their business: a walker walks up and down
  // (stopping a moment at each end to turn round); when a fish comes flying
  // their way they all panic, and a walker runs for it. Once knocked (hurt,
  // or tipped over) they stop and stay put.
  behave() {
    const flying = this.fish.filter((f) => f.alive);
    for (const t of this.things) {
      if (t.kind !== 'man' || !t.alive || t.stunned) continue;
      const b = t.body;
      const p = b.getPosition();
      const knocked = t.hp < t.max || Math.abs(b.getAngle()) > 0.3
        || (t.range && (Math.abs(p.y - t.y0) > 0.05 || !this.floorUnder(t)));
      if (knocked) {
        t.stunned = true;
        b.setFixedRotation(false);
        b.setGravityScale(1);
        t.panic = false;
        t.moving = false;
        continue;
      }
      const near = flying.find((f) => {
        const q = f.body.getPosition();
        const vx = f.body.getLinearVelocity().x;
        return Math.abs(q.x - p.x) < 6 && Math.abs(q.y - p.y) < 6 && (q.x - p.x) * vx < 0;
      });
      t.panic = !!near;
      if (near) t.face = Math.sign(near.body.getPosition().x - p.x) || -1;
      if (!t.range) continue;
      const [lo, hi] = t.range;
      let vx = 0;
      if (near) {
        // Run for it (away from the fish), as far as there's room.
        const away = Math.sign(p.x - near.body.getPosition().x) || 1;
        if ((away > 0 && p.x < hi) || (away < 0 && p.x > lo)) vx = away * FISHERMEN[t.size].speed * 2.4;
        t.face = vx ? away : t.face;
        t.wait = 0.6;
      } else if (t.wait > 0) {
        t.wait -= STEP;
      } else {
        if (p.x >= hi && t.dir > 0) {
          t.dir = -1;
          t.wait = 1.2;
        } else if (p.x <= lo && t.dir < 0) {
          t.dir = 1;
          t.wait = 1.2;
        } else vx = t.dir * FISHERMEN[t.size].speed;
        t.face = t.dir;
      }
      b.setLinearVelocity(new PL.Vec2(vx, 0));
      t.moving = vx !== 0;
      t.walk += Math.abs(vx) * STEP;
    }
  }

  // Something under a walker's feet still (the floor he walks on)?
  floorUnder(t) {
    const p = t.body.getPosition();
    const k = FISHERMEN[t.size];
    const y = p.y - k.h / 2;
    let found = false;
    this.world.queryAABB(new PL.AABB(new PL.Vec2(p.x - k.w * 0.3, y - 0.15), new PL.Vec2(p.x + k.w * 0.3, y - 0.01)), (f) => {
      const u = f.getBody().getUserData();
      if (u?.kind === 'piece' || u?.kind === 'land') found = true;
      return !found;
    });
    return found;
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
      if (t?.kind === 'man' && t.range && !t.stunned) continue;
      const v = b.getLinearVelocity();
      const y = b.getPosition().y;
      const lim = y < WATER + 0.5 ? 0.8 : 0.2;
      if (Math.hypot(v.x, v.y) > lim || Math.abs(b.getAngularVelocity()) > (y < WATER + 0.5 ? 1 : 0.4)) return false;
    }
    return true;
  }
}
