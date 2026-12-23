// Carnival Shoot-Out: the rules, with no drawing and no physics engine in
// them (so the tests can run them in node): the rounds and their rows of
// figures, where each figure is on its conveyor at any moment, the pull on
// the slingshot as a launch, the arc a buddy flies, and the stars a score
// earns.
//
// Metres, seconds. x to the right, y up, z toward you: you stand at the
// counter near z = 0 looking down the gallery, toward -z.

export const G = 9.8;
export const BUDDIES = 10; // ball buddies to a round
export const BALL_R = 0.16;
// Where a loaded buddy sits, in the slingshot's pouch.
export const POUCH = { x: 0, y: 1.15, z: -0.85 };
// The conveyors run from -SPAN to SPAN; past CURTAIN, a figure is behind the
// booth's side curtains (out of sight, and out of reach).
export const SPAN = 3.6;
export const CURTAIN = 3.05;

// The rows, near to far: each a shelf higher and further back, worth more.
export const ROWS = [
  { z: -4.4, y: 0.95, value: 10, scale: 1 },
  { z: -6.0, y: 1.8, value: 20, scale: 1.2 },
  { z: -7.6, y: 2.65, value: 30, scale: 1.45 },
  { z: -9.2, y: 3.5, value: 50, scale: 1.7 },
];
// (Further back, bigger: so the far rows aren't too small to see.)
export const BACK = -10.6; // the back wall
export const GOLD = 100; // the golden star, now and then

export const KINDS = ['duck', 'star', 'ghost', 'rocket', 'frog', 'owl', 'fish', 'bunny'];

// A small, seeded random source (so a round is the same each time).
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Round n: its rows. Alternate rows run left-to-right and right-to-left;
// some, from round 2, rock back and forth instead. Every round a little
// quicker, and from round 4 a fourth row, at the back. Then something new
// to get past, and more of it each round after:
//   round 5: boards that pop up in front of a row and drop again (`boards`);
//   round 6: belts that lurch -- speeding up, stalling, jerking back (`jerk`);
//   round 7: a screen across the back rows, a window in it sliding to and
//            fro: shoot through the window (`screen`).
//   { row, z, y, value, mode: 'loop' | 'rock', dir, speed, figures: [{ kind, value, at }] }
// A looping row's figures are spread round the loop (at: where along it);
// a rocking row's sit side by side (at: offset from the middle), the whole
// row swinging `reach` either way, once every `period` seconds.
export function round(n) {
  const r = seeded(n * 7919 + 17);
  const count = n === 1 ? 2 : n < 4 ? 3 : 4;
  const quick = Math.min(1.9, 1 + (n - 1) * 0.07);
  // Which rows rock, round by round (row 0 is the nearest).
  const rocking = n === 1 ? [] : n === 2 ? [1] : n === 3 ? [2] : n % 2 ? [1, 3] : [2];
  const rows = [];
  for (let i = 0; i < count; i++) {
    const R = ROWS[i];
    const dir = i % 2 ? -1 : 1; // (the nearest, left to right)
    const kinds = [];
    const row = { row: i, z: R.z, y: R.y, value: R.value, scale: R.scale, dir, figures: [] };
    if (rocking.includes(i)) {
      row.mode = 'rock';
      row.reach = 1.3 + 0.1 * i;
      row.period = Math.max(2.6, 5.2 / quick);
      const k = 3;
      for (let j = 0; j < k; j++) row.figures.push({ at: (j - (k - 1) / 2) * 1.35 });
    } else {
      row.mode = 'loop';
      row.speed = (0.7 + 0.15 * i) * quick;
      // (Lurching: how far its speed swings either side of steady -- past
      // 1, it stops and jerks back a little each time round.)
      if (n >= 6 && i % 2 === 0) row.jerk = { a: Math.min(1.7, 1.1 + 0.1 * (n - 6)), w: 2 * Math.PI / (2.2 + r() * 1.2), ph: r() * 6.3 };
      const k = i === 0 ? 5 : 6;
      for (let j = 0; j < k; j++) row.figures.push({ at: (j / k) * 2 * SPAN });
    }
    for (const f of row.figures) {
      let kind;
      do kind = KINDS[Math.floor(r() * KINDS.length)];
      while (kinds.length && kind === kinds.at(-1));
      kinds.push(kind);
      f.kind = kind;
      f.value = R.value;
    }
    rows.push(row);
  }
  // From round 3: one golden star, on a looping row, worth the most.
  if (n >= 3) {
    const loops = rows.filter((w) => w.mode === 'loop');
    const w = loops[Math.floor(r() * loops.length)];
    const f = w.figures[Math.floor(r() * w.figures.length)];
    f.kind = 'gold';
    f.value = GOLD;
  }
  // Pop-up boards, in front of the nearer rows.
  const boards = [];
  if (n >= 5) {
    const k = Math.min(5, 2 + Math.floor((n - 5) / 2));
    for (let j = 0; j < k; j++) {
      const row = rows[j % 2 ? 1 : 0];
      const slot = Math.floor(j / 2);
      const x = (slot - (Math.ceil(k / 2) - 1) / 2) * 2.2 * (j % 2 ? -1 : 1) + (r() - 0.5) * 0.6;
      const lim = CURTAIN - 1.15 / 2 - 0.15;
      boards.push({
        row: row.row, x: Math.max(-lim, Math.min(lim, x)), z: row.z + 0.2, y: row.y - 0.12, w: 1.15, h: 0.95 * row.scale,
        period: Math.max(2.6, 4.4 - 0.12 * (n - 5)) + r() * 0.8, ph: r(),
      });
    }
  }
  // The screen with its sliding window, between the middle rows and the
  // back ones.
  const screen = n >= 7 && rows.length > 2
    ? { z: (ROWS[1].z + ROWS[2].z) / 2, y0: ROWS[1].y + 0.1, y1: 4.7, gap: Math.max(1.25, 2.1 - 0.07 * (n - 7)), reach: 2.2, period: Math.max(3.6, 6.5 - 0.25 * (n - 7)) }
    : null;
  return { n, rows, boards, screen };
}

// How far up a pop-up board is at time t, 0 (down, out of sight in the
// shelf) to 1 (all the way up): up for a while, down for a while, quick
// between.
export function boardUp(b, t) {
  const c = (((t / b.period + b.ph) % 1) + 1) % 1;
  const ramp = 0.07;
  if (c < 0.45) return 0;
  if (c < 0.45 + ramp) return (c - 0.45) / ramp;
  if (c < 1 - ramp) return 1;
  return (1 - c) / ramp;
}

// Where the middle of the screen's window is at time t.
export function windowX(s, t) {
  return s.reach * Math.sin((2 * Math.PI * t) / s.period);
}

// How far along its loop a looping row has carried things by time t
// (steady -- or lurching).
export function travelled(row, t) {
  const j = row.jerk;
  return row.dir * row.speed * (j ? t + (j.a * Math.sin(j.w * t + j.ph) - j.a * Math.sin(j.ph)) / j.w : t);
}

// Where a figure on its row is at time t: its x, and whether it's out in
// the open (not round the back behind a curtain).
export function figureX(row, f, t) {
  if (row.mode === 'rock') {
    return f.at + row.reach * Math.sin((2 * Math.PI * t) / row.period);
  }
  const L = 2 * SPAN;
  const p = (((f.at + travelled(row, t)) % L) + L) % L; // 0..L
  return p - SPAN;
}
export const inView = (x) => Math.abs(x) < CURTAIN;

// The velocity of a figure along its row at time t (for the physics: a
// moving figure hit carries on with it).
export function figureVX(row, f, t) {
  if (row.mode === 'rock') {
    const w = (2 * Math.PI) / row.period;
    return row.reach * w * Math.cos(w * t);
  }
  const j = row.jerk;
  return row.dir * row.speed * (j ? 1 + j.a * Math.cos(j.w * t + j.ph) : 1);
}

// The pull on the slingshot -- (dx, dy) as fractions of the screen's
// height, dy down -- as a launch velocity. Pull further for more power;
// pull to one side to send it off to the other. Too small a pull isn't a
// shot (null).
export const MIN_PULL = 0.04;
export const MAX_PULL = 0.32;
export function launch(dx, dy) {
  const len = Math.hypot(dx, dy);
  if (len < MIN_PULL || dy <= 0) return null;
  const p = Math.min(1, len / MAX_PULL); // 0..1
  const speed = 4.5 + 11.5 * p;
  const pitch = (28 + 6 * p) * (Math.PI / 180);
  // Sideways: aim the opposite way to the pull, up to about 24 degrees.
  const yaw = Math.max(-0.42, Math.min(0.42, Math.atan2(-dx, dy) * 0.9));
  const h = speed * Math.cos(pitch);
  return { x: h * Math.sin(yaw), y: speed * Math.sin(pitch), z: -h * Math.cos(yaw), power: p };
}

// The arc from the pouch at velocity v: points every dt seconds until it
// comes down to the floor or reaches the back wall.
export function arc(v, from = POUCH, dt = 1 / 40) {
  const pts = [];
  for (let t = 0; t < 4; t += dt) {
    const p = { x: from.x + v.x * t, y: from.y + v.y * t - (G * t * t) / 2, z: from.z + v.z * t };
    pts.push(p);
    if (p.y < 0 || p.z < BACK) break;
  }
  return pts;
}

// How much of the arc to draw: not its end -- the last stretch, the last
// couple of metres before it comes down or reaches the back, is left for
// you to judge -- but always the first part.
export const HIDE = 2.2;
export function shown(pts) {
  if (pts.length < 2) return pts;
  let total = 0;
  const along = [0];
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y, pts[i].z - pts[i - 1].z);
    along.push(total);
  }
  const upTo = Math.max(total * 0.35, Math.min(total * 0.72, total - HIDE));
  return pts.filter((_, i) => along[i] <= upTo);
}

// Stars for a round's score: one for playing it through; two and three for
// about four and seven hits' worth (at what its rows are worth on average).
export function par(rd) {
  const mean = rd.rows.reduce((s, w) => s + w.value, 0) / rd.rows.length;
  return { two: Math.round(mean * 4), three: Math.round(mean * 7) };
}
export function stars(rd, score) {
  const p = par(rd);
  return score >= p.three ? 3 : score >= p.two ? 2 : 1;
}

// Knocking more than one figure down with the same buddy: a bonus for each
// after the first.
export const COMBO = 25;

// Each round's scoreboard -- you against yourself: your best few rounds
// (points, then figures down) and the most figures you've ever knocked
// down in it. `record` adds a round just played: where it came (0 for the
// top, -1 for off the board), and whether it's a new best score or a new
// most-knocked-down.
export const TOP = 5;
export function record(board, run) {
  const was = board || { runs: [], hits: 0 };
  const runs = [...was.runs, run]
    .sort((a, b) => b.score - a.score || b.hits - a.hits || a.at - b.at)
    .slice(0, TOP);
  return {
    board: { runs, hits: Math.max(was.hits, run.hits) },
    rank: runs.indexOf(run),
    best: run.score > 0 && run.score > (was.runs[0]?.score ?? 0),
    most: run.hits > was.hits,
  };
}
