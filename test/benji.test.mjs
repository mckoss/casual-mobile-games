import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, isRoad, route, drivePath, nearestRoad, makeTown, newJobs, ACTIVITIES, helperFor, activityOf, fromDay, jobAt, nextJob, canDo, LOTS, TOWER, ISLE } from '../games/benji/town.js';
import { tick, partAt, light, sky, WINDOW, NIGHT, DAY } from '../games/benji/clock.js';
import { walkways, walkDoor, junctions, crossings, isJunction, isLit, lights, mayWalk, walkSignal, zebra, WALK_TIME } from '../games/benji/streets.js';
import { Traffic, lanePoint, startDir, streetTiles, footprint, body, bump, alongStreet, HONK } from '../games/benji/traffic.js';

// Two cars touching: never -- but for a moment while one of them has right
// of way (a fire engine, or a car honking its way out of a jam), driving
// through.
const touching = (a, b, t) => bump(body(a), body(b)) && !(a.rightOfWay > t - 1 || b.rightOfWay > t - 1);

test('the town: every place off the streets, on its own tile, with a door on a street, all joined up', () => {
  const town = makeTown(1);
  const seen = new Set();
  for (const p of town.places) {
    for (let x = p.x; x < p.x + (p.w || 1); x++) {
      for (let y = p.y; y < p.y + (p.h || 1); y++) {
        assert.ok(!isRoad(x, y), `${p.id} not on a street`);
        assert.ok(!seen.has(y * SIZE + x), `${p.id} has its own tile`);
        seen.add(y * SIZE + x);
      }
    }
    assert.ok(isRoad(p.door.x, p.door.y), `${p.id}'s door is on a street`);
    const touching = Math.abs(p.door.x - Math.max(p.x, Math.min(p.x + (p.w || 1) - 1, p.door.x))) + Math.abs(p.door.y - Math.max(p.y, Math.min(p.y + (p.h || 1) - 1, p.door.y)));
    assert.equal(touching, 1, `${p.id}'s door is beside it`);
  }
  const a = town.places[0].door;
  for (const p of town.places) {
    const r = route(a, p.door);
    assert.deepEqual(r[r.length - 1], p.door);
    for (let k = 1; k < r.length; k++) assert.equal(Math.abs(r[k].x - r[k - 1].x) + Math.abs(r[k].y - r[k - 1].y), 1, 'a step at a time');
  }
  assert.deepEqual(nearestRoad(0.4, 2.6), { x: 0, y: 2 });
});

// Plays a part of the day the way tapping does: each helper in turn to its
// next job (the mixer back to the yard to load up between stages).
function playThrough(town) {
  const done = new Set();
  const at = Object.fromEntries(town.helpers.map((h) => [h.id, h.at]));
  const loaded = { mixer: false }; // (the mixer starts empty)
  for (let guard = 0; guard < 200 && done.size < town.jobs.length; guard++) {
    for (const h of town.helpers) {
      if (h.kind === 'mixer' && loaded[h.id] === false) {
        at[h.id] = town.places.find((p) => p.id === 'yard').door;
        loaded[h.id] = true;
        continue;
      }
      const j = nextJob(town, h, done);
      if (!j) continue;
      // (Out on Island City: done there -- and back by the ferry, at the
      // terminal.)
      if (ISLE.includes(j.place)) {
        done.add(j.i);
        at[h.id] = town.places.find((p) => p.id === 'ferry').door;
        continue;
      }
      const door = town.places.find((p) => p.id === j.place).door;
      assert.ok(route(at[h.id], door).length > 0);
      at[h.id] = door;
      const found = jobAt(town, h, door, done);
      assert.ok(found, `level ${town.n}: ${h.id} can do its job at ${j.place}`);
      done.add(found.i);
      if (found.kind === 'build') loaded[h.id] = false;
    }
  }
  return done.size === town.jobs.length;
}

// The same random numbers every time (for the tests).
const seeded = (seed) => () => {
  let t = (seed = (seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// A town with the jobs of these activities under way, numbered as play.js
// numbers them.
function withJobs(town, ids, r = seeded(1), tower = town.tower) {
  const jobs = ids.flatMap((id) => (newJobs(town, id, tower, r) || []).map((j) => ({ ...j, act: id })));
  return { ...town, jobs: jobs.map((j, i) => ({ ...j, i })) };
}

// Everything there is to do (fire and robbers aside: those just happen).
const CHOSEN = ACTIVITIES.map((a) => a.id).filter((id) => id !== 'fire' && id !== 'robber');

test('every activity can be finished, just by tapping its helper -- on its own, or all of them at once, however much is built', () => {
  for (let built = 0; built <= LOTS.length; built += 2) {
    for (const tower of [0, 0.5, 1, 4, TOWER - 1, TOWER]) {
      const town = makeTown({ built, tower });
      for (const id of CHOSEN) {
        const jobs = newJobs(town, id, tower, seeded(built * 10 + tower + 1));
        if (!jobs) {
          // (Nothing left to build: every house up, the tower finished.)
          assert.ok((id === 'build' && built === LOTS.length) || (id === 'tower' && tower >= TOWER), `${id}: something to do`);
          continue;
        }
        assert.ok(jobs.length > 0 && jobs.every((j) => j.helper === helperFor(id, tower)), `${id}: its helper's jobs`);
        assert.ok(playThrough(withJobs(town, [id], seeded(built + 7))), `${id} (built ${built}, tower ${tower}) finished`);
      }
      assert.ok(playThrough(withJobs(town, CHOSEN, seeded(tower * 3 + 1))), `everything at once (built ${built}, tower ${tower})`);
    }
  }
});

test('deliveries in any order, pulling up on any side of the house', () => {
  const town = withJobs(makeTown(), ['mail']);
  const mail = { id: 'mail' };
  const letters = town.jobs.filter((j) => j.helper === 'mail');
  assert.ok(letters.length >= 2);
  for (const j of [...letters].reverse()) {
    const p = town.places.find((q) => q.id === j.place);
    for (const d of p.doors) {
      assert.ok(Math.abs(d.x - p.x) + Math.abs(d.y - p.y) >= 1 && isRoad(d.x, d.y), 'a street beside it');
      assert.equal(jobAt(town, mail, d, new Set())?.i, j.i, `${j.place} from ${d.x},${d.y}`);
    }
  }
  // (A corner house: two streets beside it, either will do.)
  assert.ok(town.places.find((p) => p.id === 'h6').doors.length >= 2);
});

test('free play: everything to do, any time, each with its helper; the houses built and the tower kept', () => {
  const ids = ACTIVITIES.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  const town = makeTown();
  for (const a of ACTIVITIES) {
    assert.ok(a.icon, `${a.id}: a picture`);
    const h = helperFor(a.id, 0);
    assert.ok(town.helpers.some((m) => m.id === h), `${a.id}: its helper (${h}) is in town`);
    assert.equal(activityOf(h), a.id);
  }
  assert.equal(helperFor('tower', 0), 'digger');
  assert.equal(helperFor('tower', 0.5), 'digger');
  assert.equal(helperFor('tower', 1), 'steel');
  assert.equal(activityOf('steel'), 'tower');
  assert.equal(activityOf('nobody'), null);
  // What's been built: the lots built on, a house each (with bins out,
  // letters...), from the first.
  assert.equal(makeTown().places.find((p) => p.id === LOTS[0]).kind, 'lot');
  const two = makeTown({ built: 2, tower: 3 });
  assert.deepEqual(LOTS.map((l) => two.places.find((p) => p.id === l).kind), LOTS.map((_, k) => (k < 2 ? 'home' : 'lot')));
  assert.equal(two.tower, 3);
  assert.equal(makeTown({ built: 99, tower: 99 }).tower, TOWER);
  assert.equal(makeTown({ built: 99 }).built, LOTS.length);
  // The next house: on the next lot; none left, nothing to build.
  assert.deepEqual(newJobs(two, 'build', 3, seeded(1)).map((j) => `${j.place}:${j.stage}`), [1, 2, 3].map((k) => `${LOTS[2]}:${k}`));
  assert.equal(newJobs(makeTown({ built: LOTS.length }), 'build', 0, seeded(1)), null);
  // The jobs of each: bins, then the dump; letters, and every other one a
  // package; to the park and home.
  assert.deepEqual(newJobs(town, 'garbage', 0, seeded(1)).map((j) => j.kind), ['bin', 'recycle', 'dump']);
  assert.deepEqual(newJobs(town, 'mail', 0, seeded(1)).map((j) => j.kind), ['letter', 'parcel', 'letter']);
  assert.deepEqual(newJobs(town, 'dog', 0, seeded(1)).map((j) => j.kind), ['walk', 'home']);
  assert.equal(newJobs(town, 'nothing', 0), null);
  // A town is the same every time.
  assert.deepEqual(makeTown({ built: 3 }), makeTown({ built: 3 }));
  // (Every helper parked on a tile of its own: none in another's way -- the
  // helicopter up on the hospital roof, the dog walker on the sidewalk.)
  for (let built = 0; built <= LOTS.length; built++) {
    for (let seed = 1; seed <= 6; seed++) {
      const spots = makeTown({ built }, seed).helpers.filter((h) => h.kind !== 'walker' && h.kind !== 'heli').map((h) => `${h.at.x},${h.at.y}`);
      assert.equal(new Set(spots).size, spots.length, `two helpers parked on one tile (${spots})`);
    }
  }
  // From the days it used to have: as far along as you'd got.
  assert.deepEqual(fromDay(1), { built: 0, tower: 0 });
  assert.equal(fromDay(3).built, 1);
  assert.equal(fromDay(60).tower, TOWER);
  // Any order: the recycling before the trash, the dump whenever (the truck
  // tips out what it has); but the park before home, and a house from the
  // ground up.
  const one = withJobs(town, ['garbage', 'dog', 'build']);
  const truck = one.helpers.find((h) => h.kind === 'garbage');
  const [trash, recycling, dump] = one.jobs;
  assert.ok(canDo(one, truck, recycling, new Set()) && canDo(one, truck, trash, new Set([recycling.i])));
  assert.ok(canDo(one, truck, dump, new Set()));
  assert.equal(jobAt(one, truck, one.places.find((p) => p.id === 'dump').door, new Set())?.kind, 'dump');
  assert.equal(nextJob(one, truck, new Set()).kind, 'bin', 'bins first, unless you choose');
  const [walk, home] = one.jobs.filter((j) => j.helper === 'dog0');
  assert.ok(!canDo(one, { id: 'dog0' }, home, new Set()), 'not home before the park');
  assert.ok(canDo(one, { id: 'dog0' }, home, new Set([walk.i])));
  const [found, walls, roof] = one.jobs.filter((j) => j.helper === 'mixer');
  assert.ok(!canDo(one, { id: 'mixer' }, roof, new Set([found.i])), 'not the roof before the walls');
  assert.ok(canDo(one, { id: 'mixer' }, roof, new Set([found.i, walls.i])));
});

test('the clock: an easy pace while there are jobs, waiting at the end of their time till they are done; quickly on with nothing to do', () => {
  assert.equal(partAt(0), 'dawn');
  assert.equal(partAt(0.1), 'morning');
  assert.equal(partAt(0.4), 'midday');
  assert.equal(partAt(0.6), 'evening');
  assert.equal(partAt(0.9), 'night');
  // Busy: a quarter of a day in about a minute, then it waits.
  let t = WINDOW.morning[0];
  for (let s = 0; s < 600; s++) t = tick(t, 1, 'morning', false);
  assert.equal(t, WINDOW.morning[1], 'waits at the end of the morning');
  assert.ok(Math.abs(tick(0.1, 1, 'morning', false) - 0.1 - 1 / DAY) < 1e-12);
  // Nothing to do: on quickly -- the whole night in a few seconds.
  let n = 0;
  for (t = NIGHT; t < 1; n++) t = tick(t, 1 / 30);
  assert.ok(n / 30 < 12, `night in ${n / 30}s`);
  // Light by day, dark at night, gold at sunset.
  assert.equal(light(0.4).bright, 1);
  assert.ok(light(0.9).bright < 0.15);
  assert.ok(light(0.7).warm > 0.9);
  assert.match(sky(0.4)[0], /^rgb\(169,220,255\)$/);
});

// ------------------------------------------------- sidewalks and traffic

test('the sidewalks: off the streets except at the crosswalks, all joined up, one outside every door', () => {
  const w = walkways();
  const inStreet = (x, y) => isRoad(Math.floor(x), Math.floor(y)) && x % 1 > 0.001 && x % 1 < 0.999 && y % 1 > 0.001 && y % 1 < 0.999;
  let count = 0;
  w.adj.forEach((edges, a) => {
    for (const e of edges) {
      const p = w.nodes[a];
      const q = w.nodes[e.to];
      const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
      if (e.cross) {
        count++;
        assert.ok(isJunction(...[e.cross.ix, e.cross.iy]), 'a crosswalk is by an intersection');
        assert.ok(isRoad(Math.floor(mid.x), Math.floor(mid.y)), 'a crosswalk crosses a street');
        assert.ok(!inStreet(p.x, p.y) && !inStreet(q.x, q.y), 'and starts and ends on the sidewalk');
        assert.ok(Math.hypot(q.x - p.x, q.y - p.y) < 1.2, 'straight across');
      } else {
        for (const pt of [p, q, mid]) assert.ok(!inStreet(pt.x, pt.y), `sidewalk at ${pt.x},${pt.y} is off the street`);
      }
    }
  });
  assert.equal(count / 2, crossings().length);
  assert.equal(crossings().length, junctions().length * 4, 'a crosswalk on every arm of every intersection');
  const town = makeTown(10);
  const spots = town.places.map((p) => walkDoor(w, p));
  for (const p of town.places) {
    const n = w.nodes[walkDoor(w, p)];
    assert.ok(Math.hypot(n.x - (p.door.x + 0.5), n.y - (p.door.y + 0.5)) < 0.75, `${p.id}'s spot is by its door`);
    assert.ok(!isJunction(p.door.x, p.door.y), `${p.id}'s door isn't in an intersection`);
  }
  for (const b of spots) {
    const r = w.route(spots[0], b);
    assert.equal(r[r.length - 1], b, 'every spot can be walked to');
  }
});

test('the lights: the two ways take turns, with all red between; walk with the traffic going your way', () => {
  for (const { x, y } of junctions()) {
    let greens = { ew: 0, ns: 0 };
    for (let t = 0; t < 30; t += 0.05) {
      const l = lights(x, y, t);
      assert.ok(l.ew === 'red' || l.ns === 'red', 'never both going');
      for (const axis of ['ew', 'ns']) if (l[axis] === 'green') greens[axis]++;
      const cross = { ix: x, iy: y, arm: 'n', walk: 'ew' };
      if (mayWalk(cross, t)) {
        assert.equal(l.ns, 'red', 'walk across the north-south street while its traffic has a red');
        assert.ok(l.left > WALK_TIME, 'and time to get over');
      }
      // A walk signal turns to the red hand before the green ends.
      assert.ok(!(walkSignal(cross, t) === 'walk' && l.ew !== 'green'));
    }
    assert.ok(greens.ew > 100 && greens.ns > 100, 'each way gets its turn');
  }
});

// Runs the town's traffic for a while -- cars and people going all over,
// and some (like the helpers) parking for a long while now and then --
// checking the rules every step.
function traffic(seconds, cars = 6, people = 8, seed = 1, parkers = 0) {
  let s = seed;
  const rand = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
  const w = walkways();
  const streets = streetTiles(SIZE);
  const anyStreet = () => streets[Math.floor(rand() * streets.length)];
  const tr = new Traffic(w);
  const taken = new Set();
  for (let k = 0; k < cars + parkers; k++) {
    let tile = anyStreet();
    while (taken.has(`${tile.x},${tile.y}`)) tile = anyStreet();
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) taken.add(`${tile.x + dx},${tile.y + dy}`);
    const dir = startDir(tile);
    tr.cars.push({ tile, dir, ...lanePoint(tile, dir), path: [], trips: 0, patience: 2, len: k % 2 ? 0.29 : 0.38, parker: k >= cars, rest: 0 });
  }
  for (let k = 0; k < people; k++) {
    const node = Math.floor(rand() * w.nodes.length);
    tr.people.push({ node, ...w.nodes[node], path: [], trips: 0 });
  }
  const dt = 1 / 30;
  const seen = { entries: 0, crossings: 0, waits: 0, zebra: 0 };
  for (let t = 0; t < seconds; t += dt) {
    tr.t = t;
    for (const c of tr.cars) {
      if (c.rest > 0) {
        c.rest -= dt;
        continue;
      }
      if (!c.path.length) {
        if (c.parker && c.trips % 2) c.rest = 8 + rand() * 12;
        c.path = drivePath(c.tile, c.dir, anyStreet()).slice(1);
        c.trips++;
      }
      const before = c.pass;
      tr.drive(c, 1.8, dt);
      if (c.pass && c.pass !== before) {
        seen.entries++;
        const [ix, iy] = c.pass.split(',').map(Number);
        if (isLit(ix, iy)) {
          const axis = c.dir.x || (c.tile.x !== ix) ? 'ew' : 'ns';
          assert.equal(lights(ix, iy, t)[axis], 'green', 'cars go on green');
        } else {
          // (Bar a car with right of way, out of a jam.)
          const others = tr.cars.filter((o) => o !== c && tr.through(o, c.pass) && !(o.rightOfWay > t - 1) && !(c.rightOfWay > t - 1));
          assert.equal(others.length, 0, 'no lights: one car through at a time');
        }
      }
      if (c.wait === 'light') seen.waits++;
      // Off the sidewalks: in the street, always.
      assert.ok(isRoad(Math.floor(c.x), Math.floor(c.y)), `car on the street at ${c.x},${c.y}`);
    }
    for (const p of tr.people) {
      if (!p.path.length) {
        p.path = w.route(p.node, Math.floor(rand() * w.nodes.length)).slice(1);
        p.trips++;
      }
      const was = p.crossing;
      tr.walk(p, 0.9, dt);
      if (p.crossing && p.crossing !== was) {
        seen.crossings++;
        if (isLit(p.crossing.ix, p.crossing.iy)) assert.equal(walkSignal(p.crossing, t), 'walk', 'people start across on the walk signal');
        else seen.zebra++;
      }
      if (p.crossing) assert.ok(!tr.carsOn(p.crossing) || was, 'no car on the crosswalk as they start');
    }
    // No car ever in another (but to get out of a jam, a moment).
    for (let i = 0; i < tr.cars.length; i++) {
      for (let j = i + 1; j < tr.cars.length; j++) {
        const [a, b] = [tr.cars[i], tr.cars[j]];
        assert.ok(!touching(a, b, t), `cars at ${a.x.toFixed(2)},${a.y.toFixed(2)} and ${b.x.toFixed(2)},${b.y.toFixed(2)} overlap at ${t.toFixed(2)}`);
      }
    }
    // Nobody on a crosswalk while a car is going over it.
    for (const p of tr.people) {
      if (!p.crossing) continue;
      const [x0, y0, x1, y1] = zebra(p.crossing.ix, p.crossing.iy, p.crossing.arm);
      for (const c of tr.cars) {
        const [a0, b0, a1, b1] = footprint(c);
        const near = a1 > x0 && a0 < x1 && b1 > y0 && b0 < y1;
        assert.ok(!near, `a car at ${c.x.toFixed(2)},${c.y.toFixed(2)} on the crosswalk with someone on it (${p.crossing.arm} of ${p.crossing.ix},${p.crossing.iy}) at ${t.toFixed(2)}`);
      }
    }
  }
  return { tr, seen };
}

test('the traffic: cars stop at red and go on green (or take turns), people cross on the walk signal, never both on a crosswalk -- and everyone gets where they are going', () => {
  for (const seed of [1, 2, 3]) {
    const { tr, seen } = traffic(240, 6, 10, seed, 2);
    assert.ok(seen.entries > 50 && seen.crossings > 30 && seen.zebra > 10 && seen.waits > 0, JSON.stringify(seen));
    for (const c of tr.cars) assert.ok(c.trips >= (c.parker ? 3 : 5), `every car keeps going (${c.trips} trips)`);
    for (const p of tr.people) assert.ok(p.trips >= 3, `everyone keeps walking (${p.trips} trips)`);
  }
});

test('the fire engine on its way: through the red light, down the middle -- the car in front pulls over for it, and waits for the green after', () => {
  const tr = new Traffic(walkways());
  // A time with a red light north-south at (6, 6) for a good while.
  const red = (t) => lights(6, 6, t).ns === 'red';
  let t0 = 0.05;
  while (red(t0) || !red(t0 + 0.1)) t0 += 0.1; // (just turned red)
  const down = { x: 0, y: 1 };
  const car = { tile: { x: 6, y: 5 }, dir: down, ...lanePoint({ x: 6, y: 5 }, down), path: drivePath({ x: 6, y: 5 }, down, { x: 6, y: 9 }).slice(1), len: 0.29 };
  const engine = { tile: { x: 6, y: 3 }, dir: down, ...lanePoint({ x: 6, y: 3 }, down), path: drivePath({ x: 6, y: 3 }, down, { x: 6, y: 9 }).slice(1), len: 0.38, urgent: true };
  tr.cars = [car, engine];
  const dt = 1 / 30;
  let passed = null;
  let yielded = false;
  for (let t = t0 + 0.1; red(t); t += dt) {
    tr.t = t;
    tr.drive(car, 1.6, dt);
    tr.drive(engine, 2.8, dt);
    assert.notEqual(engine.wait, 'light', 'never stops for a red light');
    if (car.wait === 'yield') yielded = true;
    if (passed === null && engine.y > 7) passed = t;
    assert.ok(!bump(body(car), body(engine)), `no bump at ${t.toFixed(2)}`);
  }
  assert.ok(yielded, 'the car pulled over');
  assert.ok(passed !== null, 'through the intersection on red');
  // Gone by: the car's back in its lane, still waiting for the green.
  assert.equal(car.wait, 'light');
  assert.ok(car.y < 6, 'short of the intersection');
  assert.ok(Math.abs(car.x - lanePoint({ x: 6, y: 5 }, down).x) < 0.02, `back in its lane (${car.x})`);
});

test('the fire engine across town in traffic: never held up by a light, nobody runs into it, and everyone carries on after', () => {
  let s = 7;
  const rand = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
  const streets = streetTiles(SIZE);
  const anyStreet = () => streets[Math.floor(rand() * streets.length)];
  const tr = new Traffic(walkways());
  const taken = new Set(['2,1', '2,2', '2,3']);
  for (let k = 0; k < 8; k++) {
    let tile = anyStreet();
    while (taken.has(`${tile.x},${tile.y}`)) tile = anyStreet();
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) taken.add(`${tile.x + dx},${tile.y + dy}`);
    const dir = startDir(tile);
    tr.cars.push({ tile, dir, ...lanePoint(tile, dir), path: [], trips: 0, len: k % 2 ? 0.29 : 0.38 });
  }
  const from = { x: 2, y: 2 };
  const right = { x: 1, y: 0 };
  const engine = { tile: from, dir: right, ...lanePoint(from, right), path: drivePath(from, right, { x: 10, y: 9 }).slice(1), len: 0.38, urgent: true };
  tr.cars.push(engine);
  const dt = 1 / 30;
  let yields = 0;
  let t = 0;
  for (; t < 60 && engine.path.length; t += dt) {
    tr.t = t;
    for (const c of tr.cars) {
      if (c !== engine && !c.path.length) {
        c.path = drivePath(c.tile, c.dir, anyStreet()).slice(1);
        c.trips++;
      }
      tr.drive(c, c === engine ? 2.8 : 1.6, dt);
      if (c.wait === 'yield') yields++;
      assert.ok(isRoad(Math.floor(c.x), Math.floor(c.y)), 'on the street');
    }
    assert.notEqual(engine.wait, 'light');
    for (const c of tr.cars) if (c !== engine) assert.ok(!touching(c, engine, t), `a car into the fire engine at ${t.toFixed(2)}`);
  }
  assert.equal(engine.path.length, 0, 'the fire engine got there');
  assert.ok(yields > 0, 'cars pulled over');
  // There, and the fire out: the others go on their way again.
  engine.urgent = false;
  const trips = tr.cars.map((c) => c.trips);
  for (let u = 0; u < 60; u += dt) {
    tr.t = t + u;
    for (const c of tr.cars) {
      if (c !== engine && !c.path.length) {
        c.path = drivePath(c.tile, c.dir, anyStreet()).slice(1);
        c.trips++;
      }
      tr.drive(c, c === engine ? 2.8 : 1.6, dt);
      assert.notEqual(c.wait, 'yield');
    }
  }
  tr.cars.forEach((c, i) => assert.ok(c === engine || c.trips > trips[i], 'every car carries on'));
});

test('honk: a car stopped in the way pulls over, and the one honking goes by it (still stopping at the lights)', () => {
  const tr = new Traffic(walkways());
  const east = { x: 1, y: 0 };
  // A car stopped in the lane, going nowhere (as if broken down) -- and one
  // behind it.
  const stuck = { tile: { x: 7, y: 2 }, dir: east, ...lanePoint({ x: 7, y: 2 }, east), path: drivePath({ x: 7, y: 2 }, east, { x: 9, y: 2 }).slice(1), len: 0.29, kind: 'car' };
  const me = { tile: { x: 3, y: 2 }, dir: east, ...lanePoint({ x: 3, y: 2 }, east), path: drivePath({ x: 3, y: 2 }, east, { x: 9, y: 2 }).slice(1), len: 0.38, kind: 'mail', driven: true };
  tr.cars = [stuck, me];
  const dt = 1 / 30;
  let t = 0;
  const run = (secs, until = () => false) => {
    for (const end = t + secs; t < end && !until(); t += dt) {
      tr.t = t;
      tr.drive(stuck, 0, dt);
      tr.drive(me, 1.8, dt);
      assert.ok(!bump(body(stuck), body(me)) || me.rightOfWay > t - 1, `into it at ${t.toFixed(2)}`);
    }
  };
  run(4, () => me.wait === 'car');
  assert.equal(me.wait, 'car', 'held up behind it');
  assert.ok(me.x < stuck.x);
  me.honk = t + HONK;
  run(HONK, () => me.x > stuck.x + 0.8);
  assert.ok(me.x > stuck.x + 0.8, `past it (${me.x.toFixed(2)} against ${stuck.x.toFixed(2)})`);
  assert.ok(Math.abs(stuck.y - (2.5 + 0.34)) < 0.02, 'it pulled over to the curb');
});

test('the school bus and the money truck: children to pick up from their houses and take to school, money from the shops to take to the bank', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const town = withJobs(makeTown({ built: seed % (LOTS.length + 1) }), ['bus', 'money'], seeded(seed));
    const kids = town.jobs.filter((j) => j.kind === 'kid');
    const cash = town.jobs.filter((j) => j.kind === 'cash');
    assert.equal(kids.length, 2);
    assert.ok(kids.every((j) => j.helper === 'bus' && town.places.find((p) => p.id === j.place).kind === 'home'), 'children at houses');
    assert.equal(new Set(kids.map((j) => j.place)).size, kids.length, 'one stop a house');
    assert.equal(town.jobs.filter((j) => j.kind === 'school').length, 1);
    assert.ok(town.helpers.some((h) => h.kind === 'bus' && h.home === 'school'));
    assert.equal(cash.length, 2);
    assert.ok(cash.every((j) => j.helper === 'money' && ['shop', 'cafe', 'post'].includes(j.place)));
    assert.equal(new Set(cash.map((j) => j.place)).size, cash.length);
    assert.equal(town.jobs.filter((j) => j.kind === 'bank').length, 1);
    assert.ok(town.helpers.some((h) => h.kind === 'money' && h.home === 'bank'));
  }
  // (The school and the bank park their trucks down the end of a street,
  // out of the traffic.)
  const town = makeTown();
  for (const id of ['school', 'bank', 'dump', 'police']) {
    const { door } = town.places.find((p) => p.id === id);
    assert.ok(door.x < 2 || door.y < 2 || door.x > SIZE - 3 || door.y > SIZE - 3, `${id} parks at the end of a street`);
  }
});

test('the grocery store: the food truck brings food from the farm; the taxi takes someone shopping and home, in that order', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const town = withJobs(makeTown({ built: 3 }), ['food', 'taxi'], seeded(seed));
    assert.deepEqual(town.jobs.filter((j) => j.helper === 'food').map((j) => `${j.kind}@${j.place}`), ['crate@farm', 'store@grocery']);
    const taxi = town.jobs.filter((j) => j.helper === 'taxi');
    assert.deepEqual(taxi.map((j) => j.kind), ['fare', 'shop', 'back']);
    assert.equal(taxi[0].place, taxi[2].place, 'home to where they were picked up');
    assert.equal(town.places.find((p) => p.id === taxi[0].place).kind, 'home');
    assert.equal(taxi[1].place, 'grocery');
    const cab = town.helpers.find((h) => h.kind === 'taxi');
    assert.ok(canDo(town, cab, taxi[0], new Set()));
    assert.ok(!canDo(town, cab, taxi[1], new Set()) && !canDo(town, cab, taxi[2], new Set([taxi[0].i])), 'one step after another');
    assert.ok(canDo(town, cab, taxi[2], new Set([taxi[0].i, taxi[1].i])));
  }
});

test('the hospital: the ambulance takes someone sick from their house, the helicopter someone hurt at the park or the farm -- each then to the hospital', () => {
  const where = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const town = withJobs(makeTown(), ['ambulance', 'heli'], seeded(seed));
    const a = town.jobs.filter((j) => j.helper === 'ambulance');
    const h = town.jobs.filter((j) => j.helper === 'heli');
    assert.deepEqual(a.map((j) => j.kind), ['patient', 'ward']);
    assert.equal(a[1].place, 'hospital');
    assert.equal(town.places.find((p) => p.id === a[0].place).kind, 'home');
    assert.deepEqual(h.map((j) => j.kind), ['lift', 'ward']);
    assert.ok(['park', 'farm'].includes(h[0].place));
    where.add(h[0].place);
  }
  assert.equal(where.size, 2, 'the park some times, the farm others');
});

test('the big building site: the excavator digs the hole, then a storey at a time with steel from the yard, then the roof -- and again from the start', () => {
  const town = makeTown();
  const steps = [];
  for (let t = 0; t <= TOWER; t++) steps.push((newJobs(town, 'tower', t) || []).map((j) => `${j.helper}:${j.kind}`).join('/'));
  assert.equal(steps[0], 'digger:dig/digger:dig');
  for (let t = 1; t < TOWER - 1; t++) assert.equal(steps[t], 'steel:girders/steel:storey');
  assert.equal(steps[TOWER - 1], 'steel:girders/steel:topping');
  assert.equal(steps[TOWER], '', 'finished');
  assert.equal(newJobs(town, 'tower', 0.5).map((j) => j.kind).join('/'), 'dig/dig', 'half dug: dig again');
  // (One step after another: the girders before the storey.)
  const t = withJobs(makeTown({ tower: 3 }), ['tower']);
  const truck = t.helpers.find((h) => h.kind === 'steel');
  const [girders, storey] = t.jobs;
  assert.ok(canDo(t, truck, girders, new Set()) && !canDo(t, truck, storey, new Set()));
  assert.equal(girders.place, 'yard');
});

test('the airport: a trip to Island City, the airplane waiting at the airport', () => {
  const town = withJobs(makeTown(), ['plane']);
  assert.deepEqual(town.jobs.map((j) => `${j.kind}@${j.place}`), ['trip@airport']);
  assert.ok(town.helpers.some((h) => h.kind === 'plane' && h.home === 'airport'));
});

test('the ferry: a terminal at the west end of a street; a family to take to dinner on Island City, in their car -- the ferry over, the restaurant, the ferry back, home', () => {
  for (let seed = 1; seed <= 10; seed++) {
    const town = withJobs(makeTown({ built: seed % 4 }, seed), ['dinner']);
    const terminal = town.places.find((p) => p.id === 'ferry');
    assert.ok(terminal && terminal.x === 0 && terminal.doors.length && terminal.doors.every((d) => isRoad(d.x, d.y)), 'the terminal, at the end of a street');
    const car = town.helpers.find((h) => h.kind === 'family');
    assert.deepEqual(town.jobs.map((j) => `${j.kind}@${j.place}`), ['ferry@ferry', 'eat@restaurant', 'ferry@isleFerry', `home@${car.home}`]);
    assert.ok(ISLE.includes('restaurant') && ISLE.includes('isleFerry'));
    assert.ok(town.places.find((p) => p.id === car.home)?.kind === 'home', 'the car at a house');
    const walker = town.helpers.find((h) => h.kind === 'walker');
    assert.notEqual(car.home, walker.home, 'not where the dog walker lives');
  }
});

test('stuck behind a helper with nowhere to go (pulled over for the horn, or not): it counts as parked, so it is asked to move', () => {
  const tr = new Traffic(walkways());
  const me = { wait: 'car' };
  const truck = { wait: 'yield', path: [] };
  me.blocker = truck;
  assert.equal(tr.parked(me), true, 'pulled over, going nowhere: parked');
  truck.path = [{ x: 3, y: 2 }];
  assert.equal(tr.parked(me), false, 'pulled over on its way somewhere: it will go on');
  truck.wait = null;
  truck.path = [];
  assert.equal(tr.parked(me), true);
});

test('a car on a street the other way from its dir (put there part way round a corner) is set going along it, the way it faces', () => {
  // (1, 6): a dead-end street running east-west, off the intersection at (2, 6).
  assert.ok(isRoad(1, 6) && isRoad(0, 6) && !isRoad(1, 5) && !isRoad(1, 7));
  const m = { tile: { x: 1, y: 6 }, dir: { x: 0, y: 1 }, head: Math.PI - 0.25 };
  alongStreet(m);
  assert.deepEqual(m.dir, { x: -1, y: 0 });
  m.head = 0.1;
  m.dir = { x: 0, y: -1 };
  alongStreet(m);
  assert.deepEqual(m.dir, { x: 1, y: 0 });
  // (Along it already: left alone.)
  m.dir = { x: -1, y: 0 };
  alongStreet(m);
  assert.deepEqual(m.dir, { x: -1, y: 0 });
});

test('the fire engine always gets there: in sixty towns busy with traffic, nobody ever stuck, no two cars ever touching -- the fire engine only, for a moment, with right of way', () => {
  const streets = streetTiles(SIZE);
  const dt = 1 / 30;
  let used = 0;
  for (let seed = 1; seed <= 60; seed++) {
    let s = seed;
    const rand = () => ((s = (s * 1103515245 + 12345) >>> 0) / 2 ** 32);
    const anyStreet = () => streets[Math.floor(rand() * streets.length)];
    const tr = new Traffic(walkways());
    const taken = new Set();
    const pick = () => {
      let t = anyStreet();
      while (taken.has(`${t.x},${t.y}`)) t = anyStreet();
      for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) taken.add(`${t.x + dx},${t.y + dy}`);
      return t;
    };
    const from = pick();
    const dir = startDir(from);
    const engine = { tile: from, dir, ...lanePoint(from, dir), path: drivePath(from, dir, anyStreet()).slice(1), len: 0.38 };
    for (let k = 0; k < 10; k++) {
      const tile = pick();
      const d = startDir(tile);
      tr.cars.push({ tile, dir: d, ...lanePoint(tile, d), path: [], len: k % 2 ? 0.29 : 0.38 });
    }
    tr.cars.push(engine);
    const others = tr.cars.filter((c) => c !== engine);
    const drive = (c) => {
      if (!c.path.length && c !== engine) c.path = drivePath(c.tile, c.dir, anyStreet()).slice(1);
      tr.drive(c, c === engine ? 2.8 : 1.6, dt);
    };
    // The town busy for a while; then the fire.
    let t = 0;
    for (; t < 20 + (seed % 20); t += dt) {
      tr.t = t;
      others.forEach(drive);
    }
    engine.urgent = true;
    const t0 = t;
    let right = false;
    for (; engine.path.length; t += dt) {
      assert.ok(t - t0 < 30, `seed ${seed}: the fire engine stuck at ${engine.x.toFixed(2)},${engine.y.toFixed(2)} (${engine.wait})`);
      tr.t = t;
      tr.cars.forEach(drive);
      const way = engine.rightOfWay > t;
      right ||= way;
      for (const [i, a] of others.entries()) {
        for (const b of others.slice(i + 1)) assert.ok(!touching(a, b, t), `seed ${seed}: cars touching at ${t.toFixed(2)}`);
        assert.ok(!touching(a, engine, t), `seed ${seed}: a car into the fire engine at ${t.toFixed(2)}`);
      }
    }
    if (right) used++;
  }
  // (Right of way is the last resort, not the rule.)
  assert.ok(used < 30, `right of way in ${used} of 60`);
});

test('the end of a street: round the turning circle (the island on the left), and back the other way; no car goes down one unless it is going there', async () => {
  const { circleAt, CIRCLE, atEdge } = await import('../games/benji/streets.js');
  const tr = new Traffic(walkways());
  for (const [from, out] of [[{ x: 2, y: 3 }, { x: 0, y: -1 }], [{ x: SIZE - 4, y: 10 }, { x: 1, y: 0 }]]) {
    const dir = out;
    const car = { tile: from, dir, ...lanePoint(from, dir), path: [], len: 0.38 };
    tr.cars = [car];
    const edge = { x: out.x ? SIZE - 1 : from.x, y: out.y ? 0 : from.y };
    assert.ok(atEdge(edge.x, edge.y));
    car.path = drivePath(from, dir, edge).slice(1);
    let left = 0;
    for (let k = 0; k < 600 && car.path.length; k++) {
      const was = car.head;
      tr.drive(car, 1.8, 1 / 30);
      if (car.round) left += Math.atan2(Math.sin(car.head - was), Math.cos(car.head - was));
      // (Always on the street, or on the circle.)
      const o = circleAt(edge, out);
      assert.ok(isRoad(Math.floor(car.x), Math.floor(car.y)) || Math.hypot(car.x - o.x, car.y - o.y) < CIRCLE.paved, `${car.x},${car.y}`);
      assert.ok(Math.hypot(car.x - o.x, car.y - o.y) > CIRCLE.island + 0.14, `clear of the island ${car.x.toFixed(2)},${car.y.toFixed(2)} ${k}`);
    }
    assert.equal(car.path.length, 0);
    assert.deepEqual(car.tile, edge);
    assert.deepEqual(car.dir, { x: -out.x, y: -out.y }, 'facing back into town');
    assert.ok(Math.abs(Math.cos(car.head) + out.x) < 0.2 && Math.abs(Math.sin(car.head) + out.y) < 0.2, 'and lined up');
    assert.ok(left < -2.5, `round to the left (${left})`);
  }
  // (Cars out for a drive never go down the end of a street; nor through one.)
  for (const t of streetTiles(SIZE)) assert.ok(!atEdge(t.x, t.y) && t.x > 1 && t.y > 1 && t.x < SIZE - 2 && t.y < SIZE - 2);
  const way = drivePath({ x: 3, y: 2 }, { x: 1, y: 0 }, { x: 3, y: 6 });
  assert.ok(way.every((t) => t.y >= 2 && t.x >= 2), 'round the block, not round the circle');
});

test('the voice: every line it says is listed (to be recorded), and every recording it claims is there', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const { LINES, RECORDED, slug } = await import('../games/benji/voice.js');
  const said = new Set();
  for (const file of ['index.js', 'play.js']) {
    const src = readFileSync(new URL(`../games/benji/${file}`, import.meta.url), 'utf8');
    for (const call of src.matchAll(/\bsay\??\.?\((.*)\);/g)) {
      for (const [, text] of call[1].matchAll(/'([A-Z][^']*[!.])'/g)) said.add(text);
    }
  }
  assert.ok(said.size >= 9, [...said].join(' | '));
  for (const text of said) assert.ok(LINES.includes(text), `"${text}" is in LINES`);
  assert.equal(new Set(LINES.map(slug)).size, LINES.length, 'each its own file');
  assert.equal(slug('Here’s your letter!'), 'heres-your-letter');
  for (const text of RECORDED) {
    assert.ok(LINES.includes(text));
    assert.ok(existsSync(new URL(`../games/benji/voice/${slug(text)}.mp3`, import.meta.url)), `${slug(text)}.mp3 is there`);
  }
});

// ---------------------------------------------------- being the driver

test('driving yourself: following the turn shown, from where each helper starts, gets you to every door', async () => {
  const { ahead, driveTurn } = await import('../games/benji/steer.js');
  const town = makeTown(10);
  for (const h of town.helpers.filter((x) => x.kind !== 'walker')) {
    for (const p of town.places) {
      let t = h.at;
      let d = startDir(t);
      let steps = 0;
      for (; steps < 80 && !(t.x === p.door.x && t.y === p.door.y); steps++) {
        const path = ahead(t, d, driveTurn(t, d, p.door));
        assert.ok(path.length, `somewhere to go from ${t.x},${t.y}`);
        const n = path[0];
        assert.equal(Math.abs(n.x - t.x) + Math.abs(n.y - t.y), 1, 'a tile at a time, along the streets');
        assert.ok(isRoad(n.x, n.y));
        d = { x: n.x - t.x, y: n.y - t.y };
        t = n;
      }
      assert.ok(steps < 80, `${h.kind} from ${h.at.x},${h.at.y} to ${p.id}`);
    }
  }
  // Nothing ahead but the end of the street: round the circle, and back.
  const on = ahead;
  assert.deepEqual(on({ x: 0, y: 2 }, { x: -1, y: 0 }), [{ x: 1, y: 2 }, { x: 2, y: 2 }, { x: 3, y: 2 }]);
  // At an intersection, out the way you're turning.
  assert.deepEqual(on({ x: 3, y: 2 }, { x: -1, y: 0 }, 'left'), [{ x: 2, y: 2 }, { x: 2, y: 3 }]);
  assert.deepEqual(on({ x: 3, y: 2 }, { x: -1, y: 0 }, 'right'), [{ x: 2, y: 2 }, { x: 2, y: 1 }]);
});

test('walking the dog yourself: following the turn shown gets you to the park and home, and only crosses at crosswalks', async () => {
  const { onFrom, walkAhead, walkTurn } = await import('../games/benji/steer.js');
  const w = walkways();
  const town = makeTown(10);
  const spots = town.places.map((p) => walkDoor(w, p));
  for (const from of spots.slice(0, 8)) {
    for (const to of spots) {
      if (from === to) continue;
      let a = from;
      let b = w.adj[from][0].to;
      let n = 0;
      for (; n < 400 && a !== to && b !== to; n++) {
        const turn = walkTurn(w, a, b, to);
        if (turn === 'back') {
          [a, b] = [b, a];
          continue;
        }
        const path = walkAhead(w, a, b, turn);
        assert.ok(path.length);
        // (Each step along a sidewalk or a crosswalk: a link in the network.)
        assert.ok(w.adj[b].some((e) => e.to === path[0]));
        [a, b] = [b, path[0]];
      }
      assert.ok(n < 400, `from ${from} to ${to}`);
    }
  }
  // Round a bend there's only one way on.
  const bendAt = w.nodes.findIndex((_, i) => w.adj[i].length === 2);
  const [x, y] = w.adj[bendAt].map((e) => e.to);
  assert.equal(onFrom(w, x, bendAt), y);
});

test('the pictures: every emoji the town draws has its picture with the game (some browsers have no emoji font)', async () => {
  const { readFileSync, existsSync, readdirSync } = await import('node:fs');
  const { emojiURL } = await import('../games/benji/emoji.js');
  const EMOJI = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B55}][\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]*/gu;
  const plain = new Set(['✓', '✕', '↻']);
  const dir = new URL('../games/benji/', import.meta.url);
  const used = new Set();
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.js'))) {
    for (const m of readFileSync(new URL(f, dir), 'utf8').match(EMOJI) || []) if (!plain.has(m)) used.add(m);
  }
  assert.ok(used.size >= 20, `${used.size} emoji`);
  for (const ch of used) assert.ok(existsSync(new URL(emojiURL(ch))), `${ch}: run tools/benji-emoji.py`);
});

test('robbers! a police station with its jail and police car; a robber at the shop, the cafe or the bank -- caught, then taken to jail', () => {
  const town = makeTown();
  const station = town.places.find((p) => p.kind === 'police');
  assert.ok(station && station.doors.every((d) => isRoad(d.x, d.y)), 'a police station by the street');
  const car = town.helpers.find((h) => h.kind === 'police');
  assert.ok(car && car.home === station.id && station.doors.includes(car.at), 'its police car, parked outside');
  for (const place of ['shop', 'cafe', 'bank']) {
    // (The jobs, as play.js adds them: catch the robber, then -- and only
    // then -- to jail.)
    const jobs = [{ helper: 'police', kind: 'catch', place, i: 0 }, { helper: 'police', kind: 'jail', place: 'police', last: true, i: 1 }];
    const t2 = { ...town, jobs };
    const done = new Set();
    assert.equal(nextJob(t2, car, done).kind, 'catch');
    assert.notEqual(jobAt(t2, car, station.door, done)?.kind, 'jail', 'not to jail before the robber is caught');
    assert.equal(jobAt(t2, car, town.places.find((p) => p.id === place).door, done).kind, 'catch');
    done.add(0);
    assert.equal(nextJob(t2, car, done).kind, 'jail');
    assert.equal(jobAt(t2, car, station.door, done).kind, 'jail');
  }
});

test('fire! a firehouse with its fire engine; a fire at a house, the engine to put it out', () => {
  const town = makeTown({ built: 2 });
  const station = town.places.find((p) => p.kind === 'firehouse');
  assert.ok(station && station.doors.every((d) => isRoad(d.x, d.y)), 'a firehouse by the street');
  const engine = town.helpers.find((h) => h.kind === 'fire');
  assert.ok(engine && engine.home === station.id && station.doors.includes(engine.at), 'its fire engine, parked outside');
  for (const house of town.places.filter((p) => p.kind === 'home')) {
    // (A fire job, as play.js adds it: the engine can do it, at the house.)
    const job = { helper: 'fire', kind: 'fire', place: house.id, i: 0 };
    assert.equal(jobAt({ ...town, jobs: [job] }, engine, house.door, new Set()), job);
  }
});
