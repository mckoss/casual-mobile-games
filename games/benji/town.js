// Benji's Town: the town and its jobs. (No DOM: tested in Node.)
//
// The town is a 17 x 17 grid of tiles: four streets each way, three tiles
// apart (room to queue between the corners), each running on two tiles past
// its last corner to a turning circle at the edge of town; and between them
// blocks of places -- houses, the post office, the dump, the builders'
// yard, the firehouse, the police station (with its jail), the school, the
// bank, the shop, the café, the park and lots to build on. Every place has
// a door on a street. Helpers (the garbage truck, the postal worker's van, a
// dog walker, the cement mixer, the school bus, the money truck, the fire
// engine, the police car) drive or walk along the streets to do the day's
// jobs.

export const SIZE = 17;
export const ROADS = [2, 6, 10, 14]; // the rows and columns that are streets

export const isRoad = (x, y) => x >= 0 && y >= 0 && x < SIZE && y < SIZE && (ROADS.includes(x) || ROADS.includes(y));

// The end of a street past its last corner, out to the turning circle at
// the edge of town (only for going to a door there): which one ('n2' -- the
// north end of the street at x = 2 -- and so on), or null.
export function stubOf(x, y) {
  const [lo, hi] = [ROADS[0], ROADS[ROADS.length - 1]];
  if (ROADS.includes(x) && (y < lo || y > hi)) return `${y < lo ? 'n' : 's'}${x}`;
  if (ROADS.includes(y) && (x < lo || x > hi)) return `${x < lo ? 'w' : 'e'}${y}`;
  return null;
}

// The places, by tile, each with its door: the street tile next to it --
// or, for a place whose truck parks there (stub), the one at the end of a
// street past its last corner, out of the traffic.
const PLACES = [
  { id: 'post', kind: 'post', x: 3, y: 1 },
  { id: 'dump', kind: 'dump', x: 15, y: 11, stub: true },
  { id: 'yard', kind: 'yard', x: 1, y: 11 },
  { id: 'park', kind: 'park', x: 7, y: 7, w: 2, h: 2 },
  { id: 'fire', kind: 'firehouse', x: 5, y: 1 },
  { id: 'police', kind: 'police', x: 15, y: 7, stub: true },
  { id: 'school', kind: 'school', x: 12, y: 15, w: 2, h: 2, stub: true },
  { id: 'bank', kind: 'bank', x: 15, y: 3, stub: true },
  { id: 'grocery', kind: 'grocery', x: 7, y: 12, w: 2, h: 2 },
  { id: 'farm', kind: 'farm', x: 15, y: 1, stub: true },
  { id: 'taxi', kind: 'taxi', x: 3, y: 15, stub: true },
  { id: 'hospital', kind: 'hospital', x: 8, y: 15, w: 2, h: 2, stub: true },
  { id: 'tower', kind: 'tower', x: 11, y: 11, w: 2, h: 2 },
  { id: 'airport', kind: 'airport', x: 16, y: 5 },
  // (The ferry terminal: at the west end of a street, on the shore -- the
  // car ferry to Island City comes in to the end of the street.)
  { id: 'ferry', kind: 'ferry', x: 0, y: 7, stub: true },
  { id: 'h1', kind: 'home', x: 1, y: 1, color: '#ff6b6b' },
  { id: 'h2', kind: 'home', x: 7, y: 1, color: '#ffd166' },
  { id: 'h3', kind: 'home', x: 11, y: 3, color: '#4cc9f0' },
  { id: 'h4', kind: 'home', x: 3, y: 5, color: '#b388ff' },
  { id: 'h5', kind: 'home', x: 5, y: 3, color: '#06d6a0' },
  { id: 'h6', kind: 'home', x: 1, y: 7, color: '#f78c6b' },
  { id: 'h7', kind: 'home', x: 5, y: 11, color: '#ff8fab' },
  { id: 'h8', kind: 'home', x: 11, y: 7, color: '#ffd166' },
  { id: 'h9', kind: 'home', x: 9, y: 9, color: '#a0c4ff' },
  { id: 'h10', kind: 'home', x: 3, y: 3, color: '#ffadad' },
  { id: 'h11', kind: 'home', x: 11, y: 9, color: '#caffbf' },
  { id: 'h12', kind: 'home', x: 11, y: 13, color: '#ffc6ff' },
  { id: 'h13', kind: 'home', x: 13, y: 7, color: '#9bf6ff' },
  { id: 'h14', kind: 'home', x: 3, y: 13, color: '#fdffb6' },
  { id: 'h15', kind: 'home', x: 7, y: 15, color: '#ff9b85' },
  { id: 'h16', kind: 'home', x: 9, y: 11, color: '#bdb2ff' },
  { id: 'h17', kind: 'home', x: 15, y: 13, color: '#ffd6a5' },
  { id: 'h18', kind: 'home', x: 1, y: 15, color: '#a8dadc' },
  { id: 'shop', kind: 'shop', x: 9, y: 3 },
  { id: 'cafe', kind: 'cafe', x: 3, y: 9 },
  // Lots to build on: each becomes a house, in turn, as the town grows.
  { id: 'lot1', kind: 'lot', x: 5, y: 7, color: '#90be6d' },
  { id: 'lot2', kind: 'lot', x: 7, y: 11, color: '#f9c74f' },
  { id: 'lot3', kind: 'lot', x: 11, y: 1, color: '#577590' },
  { id: 'lot4', kind: 'lot', x: 9, y: 5, color: '#f3722c' },
  { id: 'lot5', kind: 'lot', x: 13, y: 11, color: '#43aa8b' },
  { id: 'lot6', kind: 'lot', x: 5, y: 15, color: '#f94144' },
];
export const LOTS = PLACES.filter((p) => p.kind === 'lot').map((p) => p.id);
// The places out on Island City, across the sea (play.js lays them out,
// along the island's road): the restaurant, and the ferry's landing.
// No street of the town's beside them -- the ferry takes you there.
export const ISLE = ['restaurant', 'isleFerry'];

// The street tiles beside a place (along any side of it): pull up at any
// of them and you're there. The first is its door (where its path and the
// bin are, and where helpers head for).
function doorsOf(p) {
  const w = p.w || 1;
  const h = p.h || 1;
  const out = [];
  for (let x = p.x - 1; x <= p.x + w; x++) {
    for (let y = p.y - 1; y <= p.y + h; y++) {
      const side = (x === p.x - 1 || x === p.x + w) !== (y === p.y - 1 || y === p.y + h);
      if (side && isRoad(x, y)) out.push({ x, y });
    }
  }
  if (!out.length) throw new Error(`no street beside ${p.id}`);
  return out;
}

// The shortest way along the streets from one street tile to another: the
// tiles in order (both ends included) -- not through any tile in avoid (keys
// "x,y"). No way there: just [to].
export function route(from, to, avoid = null) {
  const key = (t) => t.y * SIZE + t.x;
  const prev = new Map([[key(from), null]]);
  const queue = [from];
  while (queue.length) {
    const t = queue.shift();
    if (t.x === to.x && t.y === to.y) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { x: t.x + dx, y: t.y + dy };
      if (!isRoad(n.x, n.y) || prev.has(key(n)) || avoid?.has(`${n.x},${n.y}`)) continue;
      prev.set(key(n), t);
      queue.push(n);
    }
  }
  const path = [];
  for (let t = to; t; t = prev.get(key(t))) path.unshift(t);
  return path;
}

// The shortest way for a car in street tile from, facing dir, to drive to
// another: on along the street, turning only at intersections (and round
// at a dead end) -- no turning round in the middle of the street. The
// tiles in order (both ends included). (Round the turning circle at the end
// of a street; but not down the end of a street unless it's going there.)
export function drivePath(from, dir, to) {
  const junction = (x, y) => isRoad(x + 1, y) && isRoad(x - 1, y) && isRoad(x, y + 1) && isRoad(x, y - 1);
  const key = (t, d) => `${t.x},${t.y},${d.x},${d.y}`;
  const start = { t: from, d: dir, prev: null };
  const seen = new Set([key(from, dir)]);
  const queue = [start];
  while (queue.length) {
    const s = queue.shift();
    if (s.t.x === to.x && s.t.y === to.y) {
      const path = [];
      for (let q = s; q; q = q.prev) path.unshift(q.t);
      return path;
    }
    const ways = [];
    const { x, y } = s.d;
    if (junction(s.t.x, s.t.y)) ways.push(s.d, { x: y, y: -x }, { x: -y, y: x });
    else ways.push(isRoad(s.t.x + x, s.t.y + y) ? s.d : { x: -x, y: -y });
    for (const d of ways) {
      const t = { x: s.t.x + d.x, y: s.t.y + d.y };
      if (!isRoad(t.x, t.y) || seen.has(key(t, d))) continue;
      const stub = stubOf(t.x, t.y);
      if (stub && stub !== stubOf(s.t.x, s.t.y) && stub !== stubOf(to.x, to.y)) continue;
      seen.add(key(t, d));
      queue.push({ t, d, prev: s });
    }
  }
  return route(from, to);
}

// The street tile nearest a point (in tiles).
export function nearestRoad(px, py) {
  let best = null;
  let bd = Infinity;
  for (let x = 0; x < SIZE; x++) {
    for (let y = 0; y < SIZE; y++) {
      if (!isRoad(x, y)) continue;
      const d = (x + 0.5 - px) ** 2 + (y + 0.5 - py) ** 2;
      if (d < bd) [bd, best] = [d, { x, y }];
    }
  }
  return best;
}

// -------------------------------------------------------------------- days

// The town goes on from day to day -- no levels: each day has jobs in the
// morning, at midday and in the evening (then night falls, and it's the
// next morning), a few more as the days go by, and houses built stay
// built. Each part of the day: some jobs, by helper --
//   garbage: bins out at that many houses -- every other one recycling --
//            to pick up, in any order, and take to the dump
//   mail:    that many letters and packages to deliver (every other one a
//            package)
//   dog:     a walk to the park and home
//   build:   a house to build on the next lot (three trips)
//   bus:     that many children to pick up from their houses, in any
//            order, and take to school
//   money:   that many shops (the shop, the café, the post office) with
//            money to collect, in any order, and take to the bank
//   food:    the food truck: food from the farm, to the grocery store
//   taxi:    someone at a house to take to the grocery store, and home
//            again with their shopping
//   ambulance: someone sick at a house, to take to the hospital (siren on)
//   heli:    someone hurt out at the park or the farm: the helicopter
//            flies there, over the town, and flies them to the hospital
//   tower:   the big building site, a step a day: the excavator digs the
//            hole (twice, deeper); then each day a storey -- the steel
//            truck loads girders at the builders' yard and brings them to
//            the site -- six of them; then the roof
//   plane:   a trip to Island City: the airplane takes off from the airport
//            (its runway out past the east edge of town), flies over the
//            town and the sea to the island, lands, and flies home again
//   dinner:  a family to take out to dinner on Island City, in their car:
//            down to the ferry terminal at the west end of a street, onto
//            the car ferry, across the sea, off along the island's road to
//            the restaurant, and back the same way home
// The night has jobs too (the food truck, with its headlights on).
// And once a day, a little while into one part of it, a fire breaks out at
// a house: the fire engine to the rescue (play.js lights it, and adds the
// job). In another part of the day, a robber turns up at the shop, the
// café or the bank: the police car to catch them and take them to jail. (Whether you
// drive them yourself or watch them go is yours to choose.)
export const PARTS = ['morning', 'midday', 'evening', 'night'];
const DAYS = [
  { morning: { garbage: 2 }, evening: { dog: 1 } },
  { morning: { mail: 3 }, midday: { build: 1 } },
  { morning: { garbage: 2, bus: 2 }, midday: { mail: 2 }, evening: { dog: 1 }, night: { food: 1 } },
  { morning: { garbage: 2 }, midday: { build: 1, money: 2 }, evening: { dog: 1, taxi: 1 } },
  { morning: { garbage: 3, mail: 2 }, midday: { mail: 2, ambulance: 1 }, evening: { dog: 1, tower: 1 }, night: { food: 1 } },
  { morning: { mail: 3, heli: 1 }, midday: { build: 1, plane: 1 }, evening: { dog: 1, taxi: 1, tower: 1 }, night: { food: 1 } },
];
export function dayPlan(day) {
  if (day <= DAYS.length) return DAYS[day - 1];
  // After those, a bit of everything.
  const k = day - DAYS.length;
  return {
    morning: { garbage: 2 + (k % 2), bus: 2 + ((k >> 1) % 2), ...(k % 3 === 2 ? { heli: 1 } : {}) },
    midday: { ...(k % 3 === 0 ? { build: 1, money: 2 } : { mail: 2 + ((k >> 1) % 2), money: 2 + (k % 2) }), ...(k % 2 ? { plane: 1 } : { ambulance: 1 }) },
    evening: { ...(k % 2 ? { dog: 1, taxi: 1 } : { dog: 1, ...(k % 3 === 1 ? { heli: 1 } : {}) }), dinner: 1, tower: 1 },
    night: { food: 1 },
  };
}

// Houses built before day n (the town grows as you build).
export function builtBefore(n) {
  let b = 0;
  for (let k = 1; k < n; k++) for (const part of PARTS) b += dayPlan(k)[part]?.build || 0;
  return Math.min(LOTS.length, b);
}

// The big building site: how far along before day n -- 0 nothing yet, 1
// the hole dug, 2 to 7 that many storeys less one, TOWER (8) the roof on:
// done. (A step each day it's in the plan.)
export const TOWER = 8;
export function towerBefore(n) {
  let b = 0;
  for (let k = 1; k < n; k++) for (const part of PARTS) b += dayPlan(k)[part]?.tower || 0;
  return Math.min(TOWER, b);
}

// A little pseudo-random sequence, the same every time for a day.
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}

// The things to do, any time, as often as you like -- free play: each
// with the helper who does it and its picture (in the bar along the
// bottom). The building site's helper depends on how far along it is (the
// excavator digs the hole; then the steel truck, a storey at a time). Fire
// and robbers happen by themselves now and then too.
export const ACTIVITIES = [
  { id: 'garbage', helper: 'garbage', icon: '🗑️' },
  { id: 'mail', helper: 'mail', icon: '✉️' },
  { id: 'bus', helper: 'bus', icon: '🚌' },
  { id: 'money', helper: 'money', icon: '💰' },
  { id: 'food', helper: 'food', icon: '🥕' },
  { id: 'taxi', helper: 'taxi', icon: '🚕' },
  { id: 'dog', helper: 'dog0', icon: '🐕' },
  { id: 'build', helper: 'mixer', icon: '🧱' },
  { id: 'tower', helper: null, icon: '🏗️' },
  { id: 'ambulance', helper: 'ambulance', icon: '🚑' },
  { id: 'heli', helper: 'heli', icon: '🚁' },
  { id: 'plane', helper: 'plane', icon: '✈️' },
  { id: 'dinner', helper: 'family', icon: '⛴️' },
  { id: 'fire', helper: 'fire', icon: '🔥' },
  { id: 'robber', helper: 'police', icon: '🦹' },
];

// Which helper does an activity, the town as it is (the building site:
// the excavator till the hole's dug, then the steel truck).
export const helperFor = (id, tower) => (id === 'tower' ? (tower < 1 ? 'digger' : 'steel') : ACTIVITIES.find((a) => a.id === id)?.helper ?? null);

// The activity a helper does.
export const activityOf = (helperId) => (helperId === 'digger' || helperId === 'steel' ? 'tower' : ACTIVITIES.find((a) => a.helper === helperId)?.id ?? null);

// The town: its places (the lots built on so far are homes) and all its
// helpers, each parked where it waits; no jobs till you choose something to
// do. state: { built (lots built on), tower (how far along the big
// building site is, 0 to TOWER) } -- kept from one visit to the next.
export function makeTown(state = {}, seed = 1) {
  const built = Math.min(LOTS.length, state.built || 0);
  const tower = Math.min(TOWER, state.tower || 0);
  const r = rng(seed * 7919 + 17);
  const places = PLACES.map((p) => {
    let doors = doorsOf(p);
    // (Its truck parks down the end of the street, out of the traffic: that
    // door first.)
    if (p.stub) doors = [...doors.filter((d) => stubOf(d.x, d.y)), ...doors.filter((d) => !stubOf(d.x, d.y))];
    const q = { ...p, door: doors[0], doors };
    if (p.kind === 'lot' && LOTS.indexOf(p.id) < built) q.kind = 'home';
    return q;
  });
  const by = (id) => places.find((p) => p.id === id);
  // (The houses that were always there: where the dog walker and the
  // family live.)
  const houses = places.filter((p) => p.kind === 'home' && !LOTS.includes(p.id));
  const pick = (list, k) => shuffle(list, r).slice(0, k);
  const helpers = [];
  const helper = (h) => helpers.push(h);
  helper({ id: 'garbage', kind: 'garbage', at: by('dump').door, home: 'dump' });
  helper({ id: 'mail', kind: 'mail', at: by('post').door, home: 'post' });
  helper({ id: 'bus', kind: 'bus', at: by('school').door, home: 'school' });
  helper({ id: 'money', kind: 'money', at: by('bank').door, home: 'bank' });
  helper({ id: 'food', kind: 'food', at: by('farm').door, home: 'farm' });
  helper({ id: 'taxi', kind: 'taxi', at: by('taxi').door, home: 'taxi' });
  helper({ id: 'ambulance', kind: 'ambulance', at: by('hospital').door, home: 'hospital' });
  // (It waits on the hospital roof.)
  helper({ id: 'heli', kind: 'heli', at: by('hospital').door, home: 'hospital' });
  helper({ id: 'plane', kind: 'plane', at: by('airport').door, home: 'airport' });
  helper({ id: 'mixer', kind: 'mixer', at: by('yard').door, home: 'yard' });
  // (The building site's two: one each side of it.)
  const site = by('tower');
  helper({ id: 'digger', kind: 'digger', at: site.doors[0], home: 'tower' });
  helper({ id: 'steel', kind: 'steel', at: site.doors[site.doors.length - 1], home: 'tower' });
  // (The fire engine and the police car wait down the end of the street
  // beside their stations, out of the way.)
  const station = by('fire');
  helper({ id: 'fire', kind: 'fire', at: station.doors.find((d) => stubOf(d.x, d.y)) || station.door, home: 'fire' });
  const police = by('police');
  helper({ id: 'police', kind: 'police', at: police.doors.find((d) => stubOf(d.x, d.y)) || police.door, home: 'police' });
  const walker = pick(houses, 1)[0];
  helper({ id: 'dog0', kind: 'walker', at: walker.door, home: walker.id, color: walker.color });
  // (The family's car: at a house where no one else parks.)
  const free = houses.filter((q) => q !== walker && !helpers.some((o) => o.at.x === q.door.x && o.at.y === q.door.y));
  const home = pick(free.length ? free : houses, 1)[0];
  helper({ id: 'family', kind: 'family', at: home.door, home: home.id, color: home.color });
  return { places, helpers, jobs: [], built, tower };
}

// A shuffled copy of a list (r: a random number 0 to 1, each call).
export function shuffle(list, r = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// The jobs for an activity, starting now: [{ helper, kind, place, ... }]
// (no i yet), or null if there's nothing to do for it (every lot built on,
// the tower finished -- play.js starts those again first). tower: how far
// along the building site is. (Fire and robbers: play.js.)
export function newJobs(town, id, tower = 0, r = Math.random) {
  const homes = town.places.filter((p) => p.kind === 'home');
  const pick = (list, k) => shuffle(list, r).slice(0, k);
  const family = town.helpers.find((h) => h.id === 'family');
  const walker = town.helpers.find((h) => h.id === 'dog0');
  switch (id) {
    case 'garbage':
      return [...pick(homes, 2).map((h, k) => ({ helper: 'garbage', kind: k % 2 ? 'recycle' : 'bin', place: h.id })), { helper: 'garbage', kind: 'dump', place: 'dump' }];
    case 'mail':
      return pick(homes, 3).map((h, k) => ({ helper: 'mail', kind: k % 2 ? 'parcel' : 'letter', place: h.id }));
    case 'bus':
      return [...pick(homes, 2).map((h) => ({ helper: 'bus', kind: 'kid', place: h.id })), { helper: 'bus', kind: 'school', place: 'school' }];
    case 'money':
      return [...pick(['shop', 'cafe', 'post'], 2).map((p) => ({ helper: 'money', kind: 'cash', place: p })), { helper: 'money', kind: 'bank', place: 'bank' }];
    case 'food':
      return [{ helper: 'food', kind: 'crate', place: 'farm' }, { helper: 'food', kind: 'store', place: 'grocery' }];
    case 'taxi': {
      // (A ride to the store, the shopping, and home: in that order.)
      const fare = pick(homes, 1)[0];
      return [{ helper: 'taxi', kind: 'fare', place: fare.id, seq: 1 }, { helper: 'taxi', kind: 'shop', place: 'grocery', seq: 2 }, { helper: 'taxi', kind: 'back', place: fare.id, seq: 3 }];
    }
    case 'ambulance':
      return [{ helper: 'ambulance', kind: 'patient', place: pick(homes, 1)[0].id, seq: 1 }, { helper: 'ambulance', kind: 'ward', place: 'hospital', seq: 2 }];
    case 'heli':
      return [{ helper: 'heli', kind: 'lift', place: r() < 0.5 ? 'park' : 'farm', seq: 1 }, { helper: 'heli', kind: 'ward', place: 'hospital', seq: 2 }];
    case 'plane':
      return [{ helper: 'plane', kind: 'trip', place: 'airport' }];
    case 'dinner':
      return [
        { helper: 'family', kind: 'ferry', place: 'ferry', seq: 1 },
        { helper: 'family', kind: 'eat', place: 'restaurant', seq: 2 },
        { helper: 'family', kind: 'ferry', place: 'isleFerry', seq: 3 },
        { helper: 'family', kind: 'home', place: family.home, seq: 4 },
      ];
    case 'dog':
      return [{ helper: 'dog0', kind: 'walk', place: 'park' }, { helper: 'dog0', kind: 'home', place: walker.home, last: true }];
    case 'build': {
      // (The next lot not built on yet: a house, from the ground up.)
      const lot = LOTS.find((l) => town.places.find((p) => p.id === l).kind === 'lot');
      if (!lot) return null;
      return [1, 2, 3].map((stage) => ({ helper: 'mixer', kind: 'build', place: lot, stage }));
    }
    case 'tower':
      if (tower >= TOWER) return null;
      // The excavator digs the hole: once, and again deeper. Then a storey
      // (or the roof): steel from the yard, up on the tower.
      if (tower < 1) return [{ helper: 'digger', kind: 'dig', place: 'tower', seq: 1, stage: 1 }, { helper: 'digger', kind: 'dig', place: 'tower', seq: 2, stage: 2 }];
      return [{ helper: 'steel', kind: 'girders', place: 'yard', seq: 1 }, { helper: 'steel', kind: Math.floor(tower) === TOWER - 1 ? 'topping' : 'storey', place: 'tower', seq: 2 }];
    default:
      return null;
  }
}

// From the days the town used to have (before free play): how far along
// it would have been by day n -- to keep what was built.
export function fromDay(n) {
  return { built: builtBefore(n), tower: towerBefore(n) };
}

// Picked up along the way, in any order (a bin, a child, money), and then
// dropped off all together: kind -> where it goes.
export const COLLECT = { bin: 'dump', recycle: 'dump', kid: 'school', cash: 'bank', crate: 'store' };
export const DROP = new Set(Object.values(COLLECT));

// Can a helper do this job now (wherever it is)? Its own, not done: any
// bin, child, money, letter or parcel in any order (and the dump, the
// school, the bank whenever there's something on board -- see play.js); but home from the park only after the
// walk, and a house's stages in order.
export function canDo(town, helper, job, done) {
  if (job.helper !== helper.id || done.has(job.i)) return false;
  const mine = town.jobs.filter((j) => j.helper === helper.id && !done.has(j.i));
  if (job.last && mine.some((o) => !o.last)) return false;
  if (job.kind === 'build' && mine.some((o) => o.kind === 'build' && o.place === job.place && o.stage < job.stage)) return false;
  if (job.kind === 'home' && mine.some((o) => o.kind === 'walk')) return false;
  // (One step after another: the taxi's fare, the shop, home.)
  if (job.seq && mine.some((o) => o.seq && o.seq < job.seq)) return false;
  return true;
}

// A helper's next job, unless you choose another: the first it can do (bins
// before the dump, the walk before home, a house from the ground up).
export const nextJob = (town, helper, done) => town.jobs.find((j) => canDo(town, helper, j, done)) || null;

// The job a helper can do at a street tile, if any: one it can do now,
// whose place is beside that tile.
export function jobAt(town, helper, tile, done) {
  for (const j of town.jobs) {
    if (!canDo(town, helper, j, done)) continue;
    // (Not one out on Island City: no street of the town's beside it.)
    const p = town.places.find((q) => q.id === j.place);
    if (!p) continue;
    const { doors } = p;
    if (doors.some((d) => d.x === tile.x && d.y === tile.y)) return j;
  }
  return null;
}
