// Benji's Town in 3D: the isometric view. The town is built from simple
// solids -- boxes, roofs, drums, balls -- seen from above at an angle, turned
// in quarter turns, flat-shaded and drawn back to front.
//
// World coordinates are the town's tiles: x east, y south, z up (a tile is
// 1 x 1). Two cameras: View, the town from above at an angle, and Eye, from
// the driver's seat (in perspective).

const COS30 = Math.cos(Math.PI / 6);
const NEAR = 0.03; // the Eye sees nothing nearer than this

// The camera: looking at (x, y) on the ground, k pixels to a tile, turned
// yaw quarter turns (fractional while it's turning), the point looked at at
// (ox, oy) on screen.
export class View {
  constructor() {
    Object.assign(this, { x: 4.5, y: 4.5, k: 40, ox: 0, oy: 0 });
    this.turn(0);
  }

  turn(yaw) {
    this.yaw = yaw;
    const a = Math.PI / 4 + (yaw * Math.PI) / 2;
    this.c = Math.cos(a);
    this.s = Math.sin(a);
    // Toward the eye; and the light, from over the viewer's left shoulder.
    this.eye = [this.s * COS30, this.c * COS30, 0.5];
    const lx = 0.5 * this.s - 0.8 * this.c;
    const ly = 0.5 * this.c + 0.8 * this.s;
    const n = Math.hypot(lx, ly, 0.9);
    this.light = [lx / n, ly / n, 0.9 / n];
  }

  // Where a point in the town is on screen.
  at(x, y, z = 0) {
    const dx = x - this.x;
    const dy = y - this.y;
    return [this.ox + (dx * this.c - dy * this.s) * this.k, this.oy + ((dx * this.s + dy * this.c) * 0.5 - z * COS30) * this.k];
  }

  // How near the viewer a point is (more: nearer, drawn later).
  depth(x, y, z = 0) {
    return x * this.eye[0] + y * this.eye[1] + z * this.eye[2];
  }

  // The point on the ground under a point on screen.
  ground(sx, sy) {
    const u = (sx - this.ox) / this.k;
    const v = (sy - this.oy) / (0.5 * this.k);
    return { x: this.x + u * this.c + v * this.s, y: this.y - u * this.s + v * this.c };
  }

  // A move on screen as a move over the ground.
  shift(dsx, dsy) {
    const u = dsx / this.k;
    const v = dsy / (0.5 * this.k);
    return { x: u * this.c + v * this.s, y: -u * this.s + v * this.c };
  }

  // A shape's corners on screen.
  poly(pts) {
    return pts.map((q) => this.at(q[0], q[1], q[2]));
  }

  // Does a face (outward normal n) face the camera?
  facing(n) {
    return n[0] * this.eye[0] + n[1] * this.eye[1] + n[2] * this.eye[2] > 1e-6;
  }

  // Pixels to a tile (the same everywhere, from up here).
  scale() {
    return this.k;
  }
}

// The camera in the driver's seat: at (x, y, z) looking along heading h,
// tipped down a little (pitch); F the focal length in pixels, the horizon
// straight ahead at (ox, oy) on screen.
export class Eye {
  constructor() {
    Object.assign(this, { F: 300, ox: 0, oy: 0 });
    this.set(0, 0, 0.37, 0, -0.15);
    const n = Math.hypot(-0.35, 0.55, 0.8);
    this.light = [-0.35 / n, 0.55 / n, 0.8 / n];
  }

  set(x, y, z, h, pitch = this.pitch) {
    Object.assign(this, { x, y, z, h, pitch });
    this.fx = Math.cos(h);
    this.fy = Math.sin(h);
    this.cp = Math.cos(pitch);
    this.sp = Math.sin(pitch);
  }

  // A point relative to the eye: [right, up, ahead].
  cam(x, y, z) {
    const dx = x - this.x;
    const dy = y - this.y;
    const dz = z - this.z;
    const fwd = dx * this.fx + dy * this.fy;
    return [-dx * this.fy + dy * this.fx, -fwd * this.sp + dz * this.cp, fwd * this.cp + dz * this.sp];
  }

  proj([xc, yc, zc]) {
    return [this.ox + (xc / zc) * this.F, this.oy - (yc / zc) * this.F];
  }

  at(x, y, z = 0) {
    const c = this.cam(x, y, z);
    return c[2] < NEAR ? null : this.proj(c);
  }

  // A shape's corners on screen, cut off where it passes behind the eye
  // (null if it's all behind).
  poly(pts) {
    const cs = pts.map((q) => this.cam(q[0], q[1], q[2]));
    const out = [];
    for (let i = 0; i < cs.length; i++) {
      const a = cs[i];
      const b = cs[(i + 1) % cs.length];
      if (a[2] >= NEAR) out.push(a);
      if ((a[2] >= NEAR) !== (b[2] >= NEAR)) {
        const t = (NEAR - a[2]) / (b[2] - a[2]);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
      }
    }
    return out.length >= 3 ? out.map((c) => this.proj(c)) : null;
  }

  // Nearer: more (drawn later).
  depth(x, y, z = 0) {
    return -Math.hypot(x - this.x, y - this.y, z - this.z);
  }

  facing(n, p) {
    return n[0] * (this.x - p[0]) + n[1] * (this.y - p[1]) + n[2] * (this.z - p[2]) > 1e-6;
  }

  // Pixels to a tile, at a point (0 behind the eye).
  scale(x, y, z = 0) {
    const c = this.cam(x, y, z);
    return c[2] < NEAR ? 0 : this.F / c[2];
  }

  // Could anything standing at (x, y) be in sight?
  sees(x, y) {
    const c = this.cam(x, y, 0);
    return c[2] > -1.2 && Math.hypot(x - this.x, y - this.y) < 16;
  }
}

// A colour (#rrggbb) in light or shade (f: 1 as it is).
const shades = new Map();
export function shade(hex, f) {
  const q = Math.round(f * 40) / 40;
  const key = hex + q;
  let c = shades.get(key);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    const ch = (v) => Math.min(255, Math.round(v * q));
    c = `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`;
    shades.set(key, c);
  }
  return c;
}

// A shape on the ground (or at height z): points [x, y].
export function flat(g, view, pts, fill, z = 0) {
  const s = view.poly(pts.map(([x, y]) => [x, y, z]));
  if (!s) return;
  g.beginPath();
  s.forEach(([sx, sy], i) => {
    if (i) g.lineTo(sx, sy);
    else g.moveTo(sx, sy);
  });
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}
export const rect = (g, view, x0, y0, x1, y1, fill, z = 0) => flat(g, view, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fill, z);
// A circle on the ground (an ellipse on screen).
export function disc(g, view, x, y, rx, ry, fill, z = 0) {
  if (view instanceof View && Math.abs(rx - ry) < 1e-6) {
    const [sx, sy] = view.at(x, y, z);
    g.beginPath();
    g.ellipse(sx, sy, rx * view.k, rx * view.k * 0.5, 0, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    return;
  }
  flat(g, view, Array.from({ length: 20 }, (_, i) => [x + rx * Math.cos((i / 20) * Math.PI * 2), y + ry * Math.sin((i / 20) * Math.PI * 2)]), fill, z);
}

// A solid thing: faces (and balls) in its own frame -- x forward, y to the
// right, z up -- placed at (x, y, z) in the town, turned to heading h.
export class Model {
  constructor(x, y, h = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.ch = Math.cos(h);
    this.sh = Math.sin(h);
    this.parts = [];
  }

  w([lx, ly, lz]) {
    return [this.x + lx * this.ch - ly * this.sh, this.y + lx * this.sh + ly * this.ch, this.z + lz];
  }

  dir([nx, ny, nz]) {
    return [nx * this.ch - ny * this.sh, nx * this.sh + ny * this.ch, nz];
  }

  face(pts, n, c) {
    const f = { pts: pts.map((p) => this.w(p)), n: this.dir(n), c, decals: [] };
    this.parts.push(f);
    return f;
  }

  // Something painted on a face (a door, a window, a stripe), drawn with it.
  decal(f, pts, c) {
    f.decals.push({ pts: pts.map((p) => this.w(p)), c });
    return this;
  }

  // A box (its top can be another colour); its faces by side: top, e (+x),
  // w, s (+y), n.
  box(x0, y0, z0, x1, y1, z1, c, top = c) {
    return {
      top: this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], top),
      e: this.face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], c),
      w: this.face([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], [-1, 0, 0], c),
      s: this.face([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], [0, 1, 0], c),
      n: this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], c),
    };
  }

  // A pitched roof, its ridge along y, sloping down to x0 and x1; the gable
  // ends in the colour of the walls.
  roof(x0, y0, x1, y1, z0, z1, c, gable) {
    const xm = (x0 + x1) / 2;
    const h = z1 - z0;
    const w = (x1 - x0) / 2;
    const n = Math.hypot(h, w);
    this.face([[x1, y0, z0], [x1, y1, z0], [xm, y1, z1], [xm, y0, z1]], [h / n, 0, w / n], c);
    this.face([[x0, y1, z0], [x0, y0, z0], [xm, y0, z1], [xm, y1, z1]], [-h / n, 0, w / n], c);
    this.face([[x0, y0, z0], [x1, y0, z0], [xm, y0, z1]], [0, -1, 0], gable);
    this.face([[x1, y1, z0], [x0, y1, z0], [xm, y1, z1]], [0, 1, 0], gable);
  }

  // A heap: a four-sided pyramid.
  pyramid(x0, y0, x1, y1, z0, z1, c) {
    const a = [(x0 + x1) / 2, (y0 + y1) / 2, z1];
    const h = z1 - z0;
    const nx = Math.hypot(h, (x1 - x0) / 2);
    const ny = Math.hypot(h, (y1 - y0) / 2);
    this.face([[x1, y0, z0], [x1, y1, z0], a], [h / nx, 0, (x1 - x0) / 2 / nx], c);
    this.face([[x0, y1, z0], [x0, y0, z0], a], [-h / nx, 0, (x1 - x0) / 2 / nx], c);
    this.face([[x1, y1, z0], [x0, y1, z0], a], [0, h / ny, (y1 - y0) / 2 / ny], c);
    this.face([[x0, y0, z0], [x1, y0, z0], a], [0, -h / ny, (y1 - y0) / 2 / ny], c);
  }

  // A drum lying along x (the cement mixer's), striped, turned by spin.
  drum(x0, x1, cz, r, colours, spin = 0, n = 12) {
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * Math.PI * 2;
      const a1 = ((k + 1) / n) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      const p = (x, a) => [x, r * Math.cos(a), cz + r * Math.sin(a)];
      this.face([p(x0, a0), p(x1, a0), p(x1, a1), p(x0, a1)], [0, Math.cos(am), Math.sin(am)], colours[(k + spin) % colours.length]);
    }
    const cap = (x) => Array.from({ length: n }, (_, k) => [x, r * Math.cos((k / n) * Math.PI * 2), cz + r * Math.sin((k / n) * Math.PI * 2)]);
    this.face(cap(x1), [1, 0, 0], colours[0]);
    this.face(cap(x0).reverse(), [-1, 0, 0], colours[0]);
  }

  ball(lx, ly, lz, r, c) {
    this.parts.push({ ball: this.w([lx, ly, lz]), r, c });
  }
}

// Draws things' faces, nearest last: those facing away left out, each
// shaded by how it faces the light.
export function paint(g, view, parts, alpha = 1) {
  const [lx, ly, lz] = view.light;
  const list = [];
  for (const p of parts) {
    if (p.ball) {
      list.push({ p, d: view.depth(...p.ball) });
      continue;
    }
    if (!view.facing(p.n, p.pts[0])) continue;
    let d = 0;
    for (const q of p.pts) d += view.depth(q[0], q[1], q[2]);
    list.push({ p, d: d / p.pts.length });
  }
  list.sort((a, b) => a.d - b.d);
  g.globalAlpha = alpha;
  g.lineJoin = 'round';
  for (const { p } of list) {
    if (p.ball) {
      const at = view.at(...p.ball);
      if (!at) continue;
      const [sx, sy] = at;
      const r = p.r * view.scale(...p.ball);
      g.fillStyle = shade(p.c, 0.92);
      g.beginPath();
      g.arc(sx, sy, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = shade(p.c, 1.12);
      g.beginPath();
      g.arc(sx - r * 0.3, sy - r * 0.35, r * 0.5, 0, Math.PI * 2);
      g.fill();
      continue;
    }
    const f = 0.6 + 0.48 * Math.max(0, p.n[0] * lx + p.n[1] * ly + p.n[2] * lz);
    poly(g, view, p.pts, shade(p.c, f), true);
    for (const d of p.decals) poly(g, view, d.pts, shade(d.c, f), false);
  }
  g.globalAlpha = 1;
}

function poly(g, view, pts, fill, edge) {
  const s = view.poly(pts);
  if (!s) return;
  g.beginPath();
  s.forEach(([x, y], i) => {
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  });
  g.closePath();
  g.fillStyle = fill;
  g.fill();
  if (edge) {
    // (A hairline of the same colour, so the seams between faces don't show.)
    g.strokeStyle = fill;
    g.lineWidth = 0.7;
    g.stroke();
  }
}

// ----------------------------------------------------------------- things

// Points on a face, for decals: on the plane x = at (y0..y1 by z0..z1), or
// y = at (x0..x1 by z0..z1).
const onX = (at, y0, y1, z0, z1) => [[at, y0, z0], [at, y1, z0], [at, y1, z1], [at, y0, z1]];
const onY = (at, x0, x1, z0, z1) => [[x0, at, z0], [x1, at, z0], [x1, at, z1], [x0, at, z1]];
const GLASS = '#cdeffd';

// A house at (x, y), its front (with the door) toward heading h. stage, while
// it's being built: 1 the slab and the first bricks, 2 the walls, 3 done.
export function house(x, y, h, color, stage = 3) {
  const m = new Model(x, y, h);
  m.box(-0.37, -0.39, 0, 0.37, 0.39, 0.03, '#a9a9a9');
  if (stage < 3) {
    // The walls going up, brick by brick (no roof yet).
    const top = stage === 1 ? 0.12 : 0.42;
    m.box(-0.3, -0.33, 0.03, 0.3, -0.29, top, color);
    m.box(-0.3, 0.29, 0.03, 0.3, 0.33, top, color);
    m.box(-0.3, -0.29, 0.03, -0.26, 0.29, top, color);
    const front = m.box(0.26, -0.29, 0.03, 0.3, 0.29, top, color);
    if (stage === 2) m.decal(front.e, onX(0.302, -0.08, 0.08, 0.03, 0.27), '#3d2b1f');
    return m;
  }
  const b = m.box(-0.3, -0.33, 0.03, 0.3, 0.33, 0.42, color);
  m.decal(b.e, onX(0.302, -0.08, 0.08, 0.03, 0.27), '#6b4226');
  for (const y0 of [-0.27, 0.15]) {
    m.decal(b.e, onX(0.302, y0, y0 + 0.12, 0.22, 0.34), GLASS);
    m.decal(b.w, onX(-0.302, y0, y0 + 0.12, 0.22, 0.34), GLASS);
  }
  m.decal(b.s, onY(0.332, -0.07, 0.07, 0.22, 0.34), GLASS);
  m.decal(b.n, onY(-0.332, -0.07, 0.07, 0.22, 0.34), GLASS);
  m.roof(-0.38, -0.39, 0.38, 0.39, 0.42, 0.68, '#c0392b', color);
  return m;
}

// A shop-front building (the post office, the shop, the café): flat roof,
// big windows, the door in front.
export function building(x, y, h, wall, roof) {
  const m = new Model(x, y, h);
  const b = m.box(-0.38, -0.4, 0, 0.38, 0.4, 0.54, wall);
  m.box(-0.42, -0.44, 0.54, 0.42, 0.44, 0.6, roof);
  m.decal(b.e, onX(0.382, -0.09, 0.09, 0, 0.28), '#6b4226');
  m.decal(b.e, onX(0.382, -0.33, -0.14, 0.1, 0.3), GLASS);
  m.decal(b.e, onX(0.382, 0.14, 0.33, 0.1, 0.3), GLASS);
  // An awning stripe over the door and windows.
  m.decal(b.e, onX(0.382, -0.38, 0.38, 0.36, 0.42), roof);
  for (const y0 of [-0.3, 0.06]) m.decal(b.w, onX(-0.382, y0, y0 + 0.24, 0.24, 0.4), GLASS);
  m.decal(b.s, onY(0.402, -0.12, 0.12, 0.24, 0.4), GLASS);
  m.decal(b.n, onY(-0.402, -0.12, 0.12, 0.24, 0.4), GLASS);
  return m;
}

// The ferry terminal: blue boards, a white roof, a wide door onto the
// quay -- and life rings on the walls.
export function ferryTerminal(x, y, h) {
  const m = new Model(x, y, h);
  const b = m.box(-0.32, -0.34, 0, 0.32, 0.34, 0.4, '#48cae4');
  m.decal(b.e, onX(0.322, -0.09, 0.09, 0, 0.26), '#6b4226');
  m.decal(b.w, onX(-0.322, -0.22, 0.22, 0, 0.3), '#264653');
  m.decal(b.s, onY(0.342, -0.08, 0.08, 0.18, 0.3), '#e63946');
  m.decal(b.n, onY(-0.342, -0.08, 0.08, 0.18, 0.3), '#e63946');
  m.roof(-0.38, -0.4, 0.38, 0.4, 0.4, 0.62, '#f8f9fa', '#48cae4');
  return m;
}

// A pier: wooden boards on posts, from (x0, y) to (x1, y), out over the
// water.
export function pier(x0, x1, y) {
  const m = new Model((x0 + x1) / 2, y);
  const half = Math.abs(x1 - x0) / 2;
  for (let px = -half + 0.08; px <= half; px += 0.45) for (const py of [-0.13, 0.13]) m.box(px - 0.025, py - 0.025, -0.15, px + 0.025, py + 0.025, 0.1, '#6f4e37');
  m.box(-half, -0.15, 0.06, half, 0.15, 0.1, '#b08968');
  return m;
}

// A ramp out over the water, from (x0, y0) to (x1, y1): boards on posts.
export function quay(x0, y0, x1, y1) {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const m = new Model((x0 + x1) / 2, (y0 + y1) / 2, Math.atan2(y1 - y0, x1 - x0));
  for (let px = -len / 2 + 0.06; px <= len / 2; px += 0.4) for (const py of [-0.15, 0.15]) m.box(px - 0.025, py - 0.025, -0.15, px + 0.025, py + 0.025, 0.08, '#6f4e37');
  m.box(-len / 2, -0.17, 0.06, len / 2, 0.17, 0.09, '#b08968');
  return m;
}

// The car ferry: a white double-ended hull with a blue band, a flat grey
// car deck with low rails down its sides (open at both ends, to drive on
// and off), and the little wheelhouse up on one side, its funnel red.
export function ferry(x, y, h) {
  const m = new Model(x, y, h);
  const hull = m.box(-0.66, -0.27, -0.06, 0.66, 0.27, 0.1, '#f8f9fa');
  for (const [f, at] of [[hull.s, 0.272], [hull.n, -0.272]]) m.decal(f, onY(at, -0.64, 0.64, 0.0, 0.05), '#0077b6');
  m.box(-0.64, -0.25, 0.1, 0.64, 0.25, 0.115, '#868e96');
  for (const ry of [-0.25, 0.22]) m.box(-0.5, ry, 0.115, 0.5, ry + 0.03, 0.19, '#f8f9fa');
  const cab = m.box(-0.16, 0.255, 0.1, 0.16, 0.36, 0.42, '#f8f9fa');
  m.decal(cab.e, onX(0.162, 0.27, 0.35, 0.3, 0.38), GLASS);
  m.decal(cab.w, onX(-0.162, 0.27, 0.35, 0.3, 0.38), GLASS);
  m.box(-0.04, 0.29, 0.42, 0.04, 0.33, 0.52, '#e63946');
  return m;
}

export function tree(x, y, size = 1) {
  const m = new Model(x, y);
  m.box(-0.035 * size, -0.035 * size, 0, 0.035 * size, 0.035 * size, 0.24 * size, '#8d5524');
  m.ball(0, 0, 0.4 * size, 0.2 * size, '#3aa457');
  return m;
}

// A wheelie bin, out for collection.
export function bin(x, y, recycling = false) {
  const m = new Model(x, y);
  m.box(-0.06, -0.06, 0, 0.06, 0.06, 0.17, recycling ? '#3a86ff' : '#2a9d8f');
  m.box(-0.07, -0.07, 0.17, 0.07, 0.07, 0.2, recycling ? '#2667cc' : '#21867a');
  return m;
}

// A post with a traffic light (or walk signal) on top: the light is drawn
// flat, facing you, at top.
export function pole(x, y, height) {
  const m = new Model(x, y);
  m.box(-0.02, -0.02, 0, 0.02, 0.02, height, '#555555');
  return m;
}

const CABS = { garbage: '#e9c46a', mail: '#e63946', mixer: '#ffd166', fire: '#d62828' };

// The firehouse at (x, y), its front toward h: red brick, a flat roof, and
// a big white garage door for the fire engine.
export function firehouse(x, y, h) {
  const m = new Model(x, y, h);
  const b = m.box(-0.4, -0.42, 0, 0.4, 0.42, 0.62, '#b5261e');
  m.box(-0.43, -0.45, 0.62, 0.43, 0.45, 0.68, '#5c0a0a');
  m.decal(b.e, onX(0.402, -0.3, 0.3, 0, 0.44), '#f1f3f5');
  for (const z0 of [0.11, 0.22, 0.33]) m.decal(b.e, onX(0.404, -0.3, 0.3, z0, z0 + 0.012), '#ced4da');
  m.decal(b.e, onX(0.402, -0.12, 0.12, 0.49, 0.58), GLASS);
  for (const y0 of [-0.3, 0.06]) m.decal(b.w, onX(-0.402, y0, y0 + 0.24, 0.3, 0.48), GLASS);
  m.decal(b.s, onY(0.422, -0.12, 0.12, 0.3, 0.48), GLASS);
  m.decal(b.n, onY(-0.422, -0.12, 0.12, 0.3, 0.48), GLASS);
  return m;
}

// The police station at (x, y), its front toward h: grey stone, a blue
// band and a blue door -- and bars on the windows, for the jail.
export function policeStation(x, y, h) {
  const m = new Model(x, y, h);
  const b = m.box(-0.4, -0.42, 0, 0.4, 0.42, 0.58, '#8d99ae');
  m.box(-0.43, -0.45, 0.58, 0.43, 0.45, 0.64, '#2b2d42');
  m.decal(b.e, onX(0.402, -0.38, 0.38, 0.44, 0.52), '#1d4e89');
  m.decal(b.e, onX(0.402, -0.09, 0.09, 0, 0.32), '#1d3557');
  const barred = (face, on, at, from, to, z0, z1) => {
    m.decal(face, on(at, from, to, z0, z1), GLASS);
    for (let k = 1; k < 4; k++) {
      const c = from + ((to - from) * k) / 4;
      m.decal(face, on(at + Math.sign(at) * 0.002, c - 0.008, c + 0.008, z0, z1), '#343a40');
    }
  };
  for (const y0 of [-0.33, 0.15]) barred(b.e, onX, 0.402, y0, y0 + 0.18, 0.14, 0.34);
  for (const y0 of [-0.3, 0.06]) barred(b.w, onX, -0.402, y0, y0 + 0.24, 0.22, 0.42);
  barred(b.s, onY, 0.422, -0.12, 0.12, 0.22, 0.42);
  barred(b.n, onY, -0.422, -0.12, 0.12, 0.22, 0.42);
  return m;
}

// The school (two tiles each way) at (x, y), its front toward h: red brick,
// two storeys of windows, white trim, a big front door under a little bell
// tower, and a flag on top.
export function school(x, y, h, t = 0) {
  const m = new Model(x, y, h);
  m.box(-0.9, -0.9, 0, 0.9, 0.9, 0.03, '#a9a9a9');
  const b = m.box(-0.7, -0.82, 0.03, 0.7, 0.82, 0.86, '#c0583b');
  m.box(-0.74, -0.86, 0.86, 0.74, 0.86, 0.92, '#f1faee');
  m.decal(b.e, onX(0.702, -0.14, 0.14, 0.03, 0.36), '#6b4226');
  for (const z0 of [0.14, 0.52]) {
    for (const y0 of [-0.66, -0.4, 0.22, 0.48]) m.decal(b.e, onX(0.702, y0, y0 + 0.18, z0, z0 + 0.22), GLASS);
    for (const y0 of [-0.6, -0.2, 0.2, 0.6]) m.decal(b.w, onX(-0.702, y0 - 0.09, y0 + 0.09, z0, z0 + 0.22), GLASS);
    for (const x0 of [-0.5, -0.1, 0.3]) {
      m.decal(b.s, onY(0.822, x0, x0 + 0.18, z0, z0 + 0.22), GLASS);
      m.decal(b.n, onY(-0.822, x0, x0 + 0.18, z0, z0 + 0.22), GLASS);
    }
  }
  // (The bell tower over the door, and the flag.)
  const tw = m.box(0.38, -0.16, 0.92, 0.66, 0.16, 1.16, '#f1faee');
  m.decal(tw.e, onX(0.662, -0.07, 0.07, 1.0, 1.1), '#ffd166');
  m.roof(0.34, -0.2, 0.7, 0.2, 1.16, 1.3, '#c0392b', '#f1faee');
  m.box(-0.4, -0.012, 0.92, -0.376, 0.012, 1.42, '#6c757d');
  const wave = Math.sin(t * 4) * 0.02;
  m.box(-0.376, -0.01, 1.28 + wave, -0.376 + 0.005, 0.2, 1.4 + wave, '#3a86ff');
  return m;
}

// The bank at (x, y), its front toward h: white stone, columns along the
// front under a pointed roof, and heavy green doors.
export function bank(x, y, h) {
  const m = new Model(x, y, h);
  m.box(-0.42, -0.44, 0, 0.42, 0.44, 0.05, '#ced4da');
  const b = m.box(-0.36, -0.38, 0.05, 0.26, 0.38, 0.56, '#f1f3f5');
  m.decal(b.e, onX(0.262, -0.09, 0.09, 0.05, 0.36), '#2d6a4f');
  for (const y0 of [-0.3, 0.06]) m.decal(b.w, onX(-0.362, y0, y0 + 0.24, 0.24, 0.42), GLASS);
  m.decal(b.s, onY(0.382, -0.12, 0.12, 0.24, 0.42), GLASS);
  m.decal(b.n, onY(-0.382, -0.12, 0.12, 0.24, 0.42), GLASS);
  for (const cy of [-0.32, -0.16, 0.16, 0.32]) m.box(0.31, cy - 0.03, 0.05, 0.37, cy + 0.03, 0.56, '#ffffff');
  m.box(0.24, -0.42, 0.56, 0.41, 0.42, 0.6, '#dee2e6');
  m.roof(-0.4, -0.42, 0.41, 0.42, 0.6, 0.78, '#adb5bd', '#f1f3f5');
  return m;
}

// The grocery store (two tiles each way) at (x, y), its front toward h: a
// big low shop, glass all along the front under a green awning, a stack
// of trolleys by the door.
export function grocery(x, y, h) {
  const m = new Model(x, y, h);
  m.box(-0.9, -0.9, 0, 0.9, 0.9, 0.03, '#a9a9a9');
  const b = m.box(-0.75, -0.82, 0.03, 0.55, 0.82, 0.62, '#f1faee');
  m.box(-0.78, -0.86, 0.62, 0.58, 0.86, 0.68, '#2d6a4f');
  m.decal(b.e, onX(0.552, -0.76, 0.76, 0.06, 0.42), GLASS);
  m.decal(b.e, onX(0.554, -0.14, 0.14, 0.03, 0.4), '#adb5bd');
  m.decal(b.e, onX(0.552, -0.8, 0.8, 0.46, 0.58), '#52b788');
  // (The awning, out over the windows.)
  m.box(0.55, -0.8, 0.44, 0.72, 0.8, 0.47, '#40916c');
  for (const [f, at] of [[b.s, 0.822], [b.n, -0.822]]) for (const x0 of [-0.6, -0.2, 0.15]) m.decal(f, onY(at, x0, x0 + 0.2, 0.24, 0.44), GLASS);
  for (let k = 0; k < 3; k++) m.box(0.62, 0.48 + k * 0.06, 0.03, 0.74, 0.52 + k * 0.06, 0.13, '#adb5bd');
  return m;
}

// The hospital (two tiles each way) at (x, y), its front toward h: tall and
// white, a red cross over the door, rows of windows -- and a helipad on
// the roof (the H in a circle) where the helicopter waits.
export const ROOF = 1.02; // how high the hospital's roof is
export function hospital(x, y, h) {
  const m = new Model(x, y, h);
  m.box(-0.9, -0.9, 0, 0.9, 0.9, 0.03, '#a9a9a9');
  const b = m.box(-0.75, -0.8, 0.03, 0.7, 0.8, ROOF, '#f8f9fa');
  m.box(-0.78, -0.83, ROOF, 0.73, 0.83, ROOF + 0.03, '#dee2e6');
  m.decal(b.e, onX(0.702, -0.16, 0.16, 0.03, 0.34), GLASS);
  m.decal(b.e, onX(0.704, -0.06, 0.06, 0.48, 0.74), '#e63946');
  m.decal(b.e, onX(0.704, -0.16, 0.16, 0.56, 0.66), '#e63946');
  for (const z0 of [0.42, 0.8]) for (const y0 of [-0.66, -0.4, 0.24, 0.5]) m.decal(b.e, onX(0.702, y0, y0 + 0.16, z0, z0 + 0.14), GLASS);
  for (const [f, at] of [[b.s, 0.802], [b.n, -0.802]]) for (const z0 of [0.2, 0.5, 0.8]) for (const x0 of [-0.6, -0.25, 0.1, 0.42]) m.decal(f, onY(at, x0, x0 + 0.16, z0, z0 + 0.14), GLASS);
  // (The helipad.)
  const pad = m.box(-0.45, -0.45, ROOF + 0.03, 0.45, 0.45, ROOF + 0.04, '#495057');
  m.decal(pad.top, [[-0.3, -0.04, ROOF + 0.041], [0.3, -0.04, ROOF + 0.041], [0.3, 0.04, ROOF + 0.041], [-0.3, 0.04, ROOF + 0.041]], '#ffd166');
  m.decal(pad.top, [[-0.3, -0.25, ROOF + 0.041], [-0.22, -0.25, ROOF + 0.041], [-0.22, 0.25, ROOF + 0.041], [-0.3, 0.25, ROOF + 0.041]], '#ffd166');
  m.decal(pad.top, [[0.22, -0.25, ROOF + 0.041], [0.3, -0.25, ROOF + 0.041], [0.3, 0.25, ROOF + 0.041], [0.22, 0.25, ROOF + 0.041]], '#ffd166');
  return m;
}

// The big building site (two tiles each way) at (x, y), step along (see
// town.js's towerBefore): a fence round it; the hole (half dug, then dug);
// a storey of the tower for each step after that -- glass, between steel
// bands, the newest one a bare steel frame -- with a yellow crane beside it
// while it goes up; and, at TOWER (8), the roof on and the crane gone.
const STOREY = 0.36;
export function tower(x, y, h, step, t = 0) {
  const m = new Model(x, y, h);
  const done = step >= 8;
  if (!done) {
    for (const k of [-0.86, -0.43, 0, 0.43, 0.86]) {
      for (const [px, py] of [[k, -0.86], [k, 0.86], [-0.86, k], [0.86, k]]) m.box(px - 0.02, py - 0.02, 0, px + 0.02, py + 0.02, 0.16, '#f77f00');
    }
  }
  if (step > 0 && step < 2) {
    // (The hole: dark, and the dirt heaped up beside it.)
    const r = step >= 1 ? 0.62 : 0.4;
    m.box(-r, -r, 0, r, r, 0.004, step >= 1 ? '#3d2b1f' : '#6b4f3a');
    m.box(-0.8, 0.66, 0, -0.4, 0.84, step >= 1 ? 0.2 : 0.1, '#8d6e4f');
  }
  const floors = Math.max(0, Math.min(6, Math.floor(step) - 1)) + (done ? 0 : 0);
  for (let k = 0; k < floors; k++) {
    const z0 = 0.02 + k * STOREY;
    const top = k === floors - 1 && !done;
    if (top) {
      // (The newest storey: just its steel frame.)
      for (const [px, py] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6], [0, -0.6], [0, 0.6], [-0.6, 0], [0.6, 0]]) m.box(px - 0.03, py - 0.03, z0, px + 0.03, py + 0.03, z0 + STOREY, '#6c757d');
      m.box(-0.63, -0.63, z0 + STOREY - 0.04, 0.63, 0.63, z0 + STOREY, '#6c757d');
    } else {
      const b = m.box(-0.6, -0.6, z0, 0.6, 0.6, z0 + STOREY, '#8ecae6', '#adb5bd');
      for (const f of [b.e, b.w, b.s, b.n]) {
        const ax = f === b.e ? 0.602 : f === b.w ? -0.602 : f === b.s ? 0.602 : -0.602;
        const on = f === b.e || f === b.w ? onX : onY;
        m.decal(f, on(ax, -0.6, 0.6, z0, z0 + 0.05), '#495057');
      }
    }
  }
  if (done) {
    const z = 0.02 + 6 * STOREY;
    m.box(-0.64, -0.64, z, 0.64, 0.64, z + 0.06, '#495057');
    m.box(-0.2, -0.2, z + 0.06, 0.2, 0.2, z + 0.22, '#adb5bd');
  } else if (step >= 1) {
    // (The crane: a yellow mast, and its arm reaching out over the tower.)
    const tall = 0.02 + 7 * STOREY + 0.2;
    m.box(0.68, 0.68, 0, 0.8, 0.8, tall, '#ffb703');
    const a = Math.sin(t * 0.5) * 0.4;
    const L = 1.1;
    m.face([[0.74, 0.74, tall], [0.74 + Math.cos(Math.PI + a) * L, 0.74 + Math.sin(Math.PI + a) * L, tall], [0.74 + Math.cos(Math.PI + a) * L, 0.74 + Math.sin(Math.PI + a) * L, tall + 0.06], [0.74, 0.74, tall + 0.06]], [0, 0, 1], '#ffb703');
    m.box(0.64, 0.64, tall, 0.84, 0.84, tall + 0.1, '#e85d04');
  }
  return m;
}

// The airport's terminal at (x, y), its front toward h: low and glassy,
// and beside it the control tower.
export function terminal(x, y, h) {
  const m = new Model(x, y, h);
  m.box(-0.45, -0.45, 0, 0.45, 0.45, 0.02, '#ced4da');
  const b = m.box(-0.38, -0.4, 0.02, 0.3, 0.4, 0.4, '#e9ecef');
  m.decal(b.e, onX(0.302, -0.38, 0.38, 0.06, 0.34), GLASS);
  m.decal(b.w, onX(-0.382, -0.38, 0.38, 0.06, 0.34), GLASS);
  m.box(-0.42, -0.44, 0.4, 0.34, 0.44, 0.44, '#1d4e89');
  m.box(-0.36, 0.22, 0.44, -0.2, 0.38, 0.95, '#dee2e6');
  m.box(-0.42, 0.16, 0.95, -0.14, 0.44, 1.08, GLASS);
  m.box(-0.44, 0.14, 1.08, -0.12, 0.46, 1.12, '#1d4e89');
  return m;
}

// A palm tree (on the island).
export function palm(x, y, size = 1) {
  const m = new Model(x, y);
  m.box(-0.03 * size, -0.03 * size, 0, 0.03 * size, 0.03 * size, 0.5 * size, '#a0785a');
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    const [c, s2] = [Math.cos(a) * 0.3 * size, Math.sin(a) * 0.3 * size];
    m.face([[0, 0, 0.52 * size], [c - s2 * 0.25, s2 + c * 0.25, 0.42 * size], [c * 1.1, s2 * 1.1, 0.38 * size], [c + s2 * 0.25, s2 - c * 0.25, 0.42 * size]], [0, 0, 1], '#2d6a4f');
  }
  return m;
}

// The farm at (x, y), its front toward h: a little red barn with a white
// trim, and rows of vegetables.
export function farm(x, y, h) {
  const m = new Model(x, y, h);
  m.box(-0.45, -0.45, 0, 0.45, 0.45, 0.02, '#8d6e4f');
  for (const y0 of [-0.38, -0.22, -0.06]) m.box(-0.4, y0, 0.02, 0.4, y0 + 0.08, 0.08, '#52b788');
  const b = m.box(-0.3, 0.04, 0.02, 0.3, 0.42, 0.34, '#bc4749');
  m.decal(b.e, onX(0.302, 0.12, 0.34, 0.02, 0.26), '#f1faee');
  m.decal(b.e, onX(0.304, 0.15, 0.31, 0.05, 0.23), '#8d2b2b');
  m.roof(-0.34, 0.0, 0.34, 0.46, 0.34, 0.5, '#6d2e2e', '#bc4749');
  return m;
}

// The taxi stand at (x, y): a little kiosk with a checked band.
export function taxiStand(x, y, h) {
  const m = new Model(x, y, h);
  m.box(-0.4, -0.4, 0, 0.4, 0.4, 0.02, '#ced4da');
  const b = m.box(-0.18, -0.2, 0.02, 0.18, 0.2, 0.36, '#ffd60a');
  for (let k = 0; k < 4; k++) m.decal(b.e, onX(0.182, -0.2 + k * 0.1, -0.15 + k * 0.1, 0.28, 0.32), '#1b1b1b');
  m.decal(b.e, onX(0.182, -0.12, 0.12, 0.08, 0.24), GLASS);
  m.box(-0.22, -0.24, 0.36, 0.22, 0.24, 0.4, '#1b1b1b');
  return m;
}

// A vehicle at (x, y), heading h: the garbage truck, the mail van, the
// cement mixer (its drum turning with t -- or, with cargo 'roof', a flatbed
// of timbers and tiles), the fire engine, the police car, or a little car
// (in color).
export function vehicle(kind, x, y, h, t = 0, color = '#ef476f', z = 0, open = false, lights = false, cargo = null) {
  const m = new Model(x, y, h, z);
  const L = kind === 'car' || kind === 'family' || kind === 'police' || kind === 'taxi' ? 0.29 : 0.38;
  for (const wx of [-L + 0.11, L - 0.11]) for (const wy of [-0.15, 0.13]) m.box(wx - 0.065, wy, 0, wx + 0.065, wy + 0.02, 0.13, '#222222');
  if (kind === 'car' || kind === 'family') {
    // (A car: the ones out and about -- or the family's, off out to dinner.)
    const b = m.box(-0.29, -0.13, 0.05, 0.29, 0.13, 0.17, color);
    m.decal(b.e, onX(0.292, -0.1, -0.05, 0.1, 0.14), '#fff3b0');
    m.decal(b.e, onX(0.292, 0.05, 0.1, 0.1, 0.14), '#fff3b0');
    m.box(-0.14, -0.11, 0.17, 0.12, 0.11, 0.29, GLASS, color);
    return m;
  }
  if (kind === 'police') {
    // The police car: white, a dark blue stripe down each side, and a light
    // bar on the roof -- flashing red and blue on a call (lights).
    const b = m.box(-0.29, -0.13, 0.05, 0.29, 0.13, 0.17, '#f8f9fa');
    for (const [f, at] of [[b.s, 0.132], [b.n, -0.132]]) m.decal(f, onY(at, -0.27, 0.27, 0.09, 0.13), '#1d3557');
    m.decal(b.e, onX(0.292, -0.1, -0.05, 0.1, 0.14), '#fff3b0');
    m.decal(b.e, onX(0.292, 0.05, 0.1, 0.1, 0.14), '#fff3b0');
    m.box(-0.14, -0.11, 0.17, 0.12, 0.11, 0.29, GLASS, '#f8f9fa');
    const red = Math.floor(t * 6) % 2 === 0;
    m.box(-0.04, -0.1, 0.29, 0.04, -0.005, 0.325, lights ? (red ? '#ff1f1f' : '#5c0a0a') : '#8a1c1c');
    m.box(-0.04, 0.005, 0.29, 0.04, 0.1, 0.325, lights ? (red ? '#0b1f4d' : '#3d8bff') : '#1d3557');
    return m;
  }
  if (kind === 'plane') {
    // The airplane: white with a blue stripe and a row of windows, swept
    // wings with an engine under each, a tall tail.
    for (const [wx, wy] of [[0.3, 0], [-0.08, -0.14], [-0.08, 0.14]]) m.box(wx - 0.03, wy - 0.02, 0, wx + 0.03, wy + 0.02, 0.1, '#343a40');
    const b = m.box(-0.62, -0.09, 0.1, 0.55, 0.09, 0.28, '#f8f9fa');
    m.box(0.55, -0.07, 0.12, 0.66, 0.07, 0.25, '#f8f9fa');
    m.decal(b.e, onX(0.552, -0.06, 0.06, 0.2, 0.26), GLASS);
    for (const [f, at] of [[b.s, 0.092], [b.n, -0.092]]) {
      m.decal(f, onY(at, -0.55, 0.5, 0.13, 0.16), '#1d4e89');
      for (let k = 0; k < 9; k++) m.decal(f, onY(at, -0.45 + k * 0.1, -0.41 + k * 0.1, 0.19, 0.23), '#457b9d');
    }
    m.face([[0.12, -0.09, 0.17], [0.12, 0.09, 0.17], [-0.22, 0.7, 0.17], [-0.36, 0.7, 0.17]], [0, 0, 1], '#dee2e6');
    m.face([[0.12, 0.09, 0.17], [0.12, -0.09, 0.17], [-0.36, -0.7, 0.17], [-0.22, -0.7, 0.17]], [0, 0, 1], '#dee2e6');
    for (const ey of [-0.36, 0.36]) m.box(-0.12, ey - 0.05, 0.08, 0.06, ey + 0.05, 0.16, '#adb5bd');
    m.box(-0.62, -0.015, 0.28, -0.46, 0.015, 0.55, '#1d4e89');
    m.face([[-0.48, -0.02, 0.28], [-0.48, 0.02, 0.28], [-0.62, 0.26, 0.28], [-0.62, -0.26, 0.28]], [0, 0, 1], '#dee2e6');
    return m;
  }
  if (kind === 'digger') {
    // The excavator: yellow, on tracks, its cab to one side, and its arm --
    // boom, stick and bucket -- scooping (cargo: 0 to 1, how far down).
    for (const sy of [-0.15, 0.08]) m.box(-0.3, sy, 0, 0.3, sy + 0.07, 0.08, '#343a40');
    m.box(-0.28, -0.13, 0.08, 0.2, 0.13, 0.22, '#ffb703');
    const cab = m.box(-0.1, -0.13, 0.22, 0.12, 0.04, 0.4, '#ffb703');
    m.decal(cab.e, onX(0.122, -0.11, 0.02, 0.26, 0.37), GLASS);
    const u = cargo || 0;
    const reach = 0.25 + u * 0.15;
    const low = 0.42 - u * 0.36;
    m.box(0.15, 0.05, 0.2, 0.15 + reach, 0.1, 0.25, '#f4a261');
    m.box(0.12 + reach, 0.05, low, 0.18 + reach, 0.1, 0.45, '#f4a261');
    m.box(0.1 + reach, 0.02, Math.max(0, low - 0.06), 0.22 + reach, 0.13, low + 0.02, '#495057');
    return m;
  }
  if (kind === 'steel') {
    // The steel truck: an orange cab and a long flatbed -- with girders on
    // it, loaded (cargo 'steel').
    m.box(-0.38, -0.14, 0.05, 0.38, 0.14, 0.11, '#555555');
    const cab = m.box(0.13, -0.14, 0.11, 0.38, 0.14, 0.4, '#e85d04');
    m.decal(cab.e, onX(0.382, -0.11, 0.11, 0.24, 0.36), GLASS);
    m.decal(cab.s, onY(0.142, 0.2, 0.35, 0.24, 0.36), GLASS);
    m.decal(cab.n, onY(-0.142, 0.2, 0.35, 0.24, 0.36), GLASS);
    m.box(-0.38, -0.15, 0.11, 0.12, 0.15, 0.14, '#6c757d');
    if (cargo === 'steel') for (const [y0, z0] of [[-0.12, 0.14], [-0.03, 0.14], [0.06, 0.14], [-0.075, 0.19], [0.015, 0.19]]) m.box(-0.4, y0, z0, 0.1, y0 + 0.06, z0 + 0.05, '#adb5bd');
    return m;
  }
  if (kind === 'heli') {
    // The helicopter: red and white, a bubble of a window at the front, a
    // tail with its little rotor, skids -- and the big rotor on top,
    // spinning (faster, flying: lights).
    for (const sy of [-0.13, 0.11]) m.box(-0.2, sy, 0, 0.22, sy + 0.02, 0.03, '#343a40');
    const b = m.box(-0.2, -0.12, 0.06, 0.18, 0.12, 0.3, '#e63946');
    m.decal(b.s, onY(0.122, -0.16, 0.12, 0.15, 0.18), '#f8f9fa');
    m.decal(b.n, onY(-0.122, -0.16, 0.12, 0.15, 0.18), '#f8f9fa');
    m.box(0.18, -0.1, 0.08, 0.3, 0.1, 0.26, GLASS);
    m.box(-0.56, -0.025, 0.2, -0.2, 0.025, 0.25, '#e63946');
    m.box(-0.58, -0.01, 0.2, -0.54, 0.01, 0.36, '#f8f9fa');
    m.box(-0.03, -0.03, 0.3, 0.03, 0.03, 0.35, '#343a40');
    const a = t * (lights ? 26 : 4);
    for (const k of [0, 1]) {
      const c = Math.cos(a + (k * Math.PI) / 2);
      const s2 = Math.sin(a + (k * Math.PI) / 2);
      const L2 = 0.42;
      const w = 0.025;
      m.face([
        [c * L2 - s2 * w, s2 * L2 + c * w, 0.352], [c * L2 + s2 * w, s2 * L2 - c * w, 0.352],
        [-c * L2 + s2 * w, -s2 * L2 - c * w, 0.352], [-c * L2 - s2 * w, -s2 * L2 + c * w, 0.352],
      ], [0, 0, 1], '#343a40');
    }
    return m;
  }
  if (kind === 'ambulance') {
    // The ambulance: a white van, a red stripe and a red cross down each
    // side, and a light bar -- flashing on its way (lights).
    m.box(-0.38, -0.14, 0.05, 0.38, 0.14, 0.11, '#555555');
    const cab = m.box(0.13, -0.14, 0.11, 0.38, 0.14, 0.4, '#f8f9fa');
    m.decal(cab.e, onX(0.382, -0.11, 0.11, 0.24, 0.36), GLASS);
    m.decal(cab.s, onY(0.142, 0.2, 0.35, 0.24, 0.36), GLASS);
    m.decal(cab.n, onY(-0.142, 0.2, 0.35, 0.24, 0.36), GLASS);
    const body = m.box(-0.38, -0.15, 0.11, 0.12, 0.15, 0.46, '#f8f9fa');
    for (const [f, at] of [[body.s, 0.152], [body.n, -0.152]]) {
      m.decal(f, onY(at, -0.36, 0.1, 0.16, 0.2), '#e63946');
      m.decal(f, onY(at, -0.18, -0.1, 0.24, 0.42), '#e63946');
      m.decal(f, onY(at, -0.24, -0.04, 0.3, 0.36), '#e63946');
    }
    const red = Math.floor(t * 6) % 2 === 0;
    m.box(0.2, -0.12, 0.4, 0.29, -0.005, 0.45, lights ? (red ? '#ff1f1f' : '#5c0a0a') : '#8a1c1c');
    m.box(0.2, 0.005, 0.4, 0.29, 0.12, 0.45, lights ? (red ? '#0b1f4d' : '#3d8bff') : '#1d3557');
    return m;
  }
  if (kind === 'taxi') {
    // The taxi: yellow, a checked band down each side, a sign on the roof.
    const b = m.box(-0.29, -0.13, 0.05, 0.29, 0.13, 0.17, '#ffd60a');
    for (const [f, at] of [[b.s, 0.132], [b.n, -0.132]]) for (let k = 0; k < 6; k++) m.decal(f, onY(at, -0.27 + k * 0.09, -0.225 + k * 0.09, 0.1, 0.13), '#1b1b1b');
    m.decal(b.e, onX(0.292, -0.1, -0.05, 0.1, 0.14), '#fff3b0');
    m.decal(b.e, onX(0.292, 0.05, 0.1, 0.1, 0.14), '#fff3b0');
    m.box(-0.14, -0.11, 0.17, 0.12, 0.11, 0.29, GLASS, '#ffd60a');
    m.box(-0.05, -0.06, 0.29, 0.04, 0.06, 0.34, '#f8f9fa');
    return m;
  }
  if (kind === 'food') {
    // The food truck: a white refrigerated box with fruit and vegetables
    // painted along it, and a green cab.
    m.box(-0.38, -0.14, 0.05, 0.38, 0.14, 0.11, '#555555');
    const cab = m.box(0.13, -0.14, 0.11, 0.38, 0.14, 0.4, '#52b788');
    m.decal(cab.e, onX(0.382, -0.11, 0.11, 0.24, 0.36), GLASS);
    m.decal(cab.s, onY(0.142, 0.2, 0.35, 0.24, 0.36), GLASS);
    m.decal(cab.n, onY(-0.142, 0.2, 0.35, 0.24, 0.36), GLASS);
    const body = m.box(-0.38, -0.15, 0.11, 0.12, 0.15, 0.46, '#f8f9fa');
    for (const [f, at] of [[body.s, 0.152], [body.n, -0.152]]) {
      for (const [x0, c] of [[-0.33, '#f77f00'], [-0.21, '#e63946'], [-0.09, '#52b788'], [0.01, '#ffd60a']]) m.decal(f, onY(at, x0, x0 + 0.08, 0.22, 0.32), c);
      m.decal(f, onY(at, -0.36, 0.1, 0.15, 0.18), '#2d6a4f');
    }
    return m;
  }
  if (kind === 'bus') {
    // The school bus: long and yellow, a black stripe down each side, a row
    // of windows -- and a head in a window for each child on board
    // (cargo: how many).
    const b = m.box(-0.38, -0.15, 0.05, 0.38, 0.15, 0.42, '#ffb703');
    for (const [f, at] of [[b.s, 0.152], [b.n, -0.152]]) {
      m.decal(f, onY(at, -0.36, 0.36, 0.17, 0.19), '#1b1b1b');
      for (let k = 0; k < 5; k++) m.decal(f, onY(at, -0.33 + k * 0.13, -0.23 + k * 0.13, 0.24, 0.36), GLASS);
    }
    m.decal(b.e, onX(0.382, -0.12, 0.12, 0.22, 0.38), GLASS);
    m.decal(b.e, onX(0.382, -0.13, -0.08, 0.1, 0.14), '#fff3b0');
    m.decal(b.e, onX(0.382, 0.08, 0.13, 0.1, 0.14), '#fff3b0');
    m.decal(b.w, onX(-0.382, -0.1, 0.1, 0.12, 0.32), '#e85d04');
    const kids = Math.min(4, cargo || 0);
    for (let k = 0; k < kids; k++) m.ball(0.17 - k * 0.13, k % 2 ? 0.07 : -0.07, 0.36, 0.045, '#f1c27d');
    return m;
  }
  if (kind === 'money') {
    // The money truck: armoured, dark green, small barred windows, and a
    // gold stripe -- strong enough for all the town's money.
    m.box(-0.38, -0.14, 0.05, 0.38, 0.14, 0.11, '#3d405b');
    const cab = m.box(0.13, -0.14, 0.11, 0.38, 0.14, 0.38, '#2d6a4f');
    m.decal(cab.e, onX(0.382, -0.11, 0.11, 0.24, 0.34), GLASS);
    m.decal(cab.s, onY(0.142, 0.2, 0.33, 0.24, 0.34), GLASS);
    m.decal(cab.n, onY(-0.142, 0.2, 0.33, 0.24, 0.34), GLASS);
    const body = m.box(-0.38, -0.15, 0.11, 0.12, 0.15, 0.44, '#2d6a4f');
    for (const [f, at] of [[body.s, 0.152], [body.n, -0.152]]) {
      m.decal(f, onY(at, -0.36, 0.1, 0.17, 0.2), '#ffd166');
      m.decal(f, onY(at, -0.2, -0.08, 0.3, 0.36), '#1b4332');
      m.decal(f, onY(at, -0.17, -0.11, 0.24, 0.38), '#ffd166');
    }
    m.decal(body.w, onX(-0.382, -0.12, 0.12, 0.13, 0.42), '#1b4332');
    return m;
  }
  m.box(-0.38, -0.14, 0.05, 0.38, 0.14, 0.11, '#555555');
  const cab = m.box(0.13, -0.14, 0.11, 0.38, 0.14, 0.4, CABS[kind]);
  m.decal(cab.e, onX(0.382, -0.11, 0.11, 0.24, 0.36), GLASS);
  m.decal(cab.s, onY(0.142, 0.2, 0.35, 0.24, 0.36), GLASS);
  m.decal(cab.n, onY(-0.142, 0.2, 0.35, 0.24, 0.36), GLASS);
  if (kind === 'fire') {
    // The fire engine: red, a ladder along the top, a light bar on the cab
    // -- flashing red and blue on its way to a fire (lights).
    const body = m.box(-0.38, -0.15, 0.11, 0.12, 0.15, 0.36, '#d62828');
    for (const f of [body.s, body.n]) {
      const at = f === body.s ? 0.152 : -0.152;
      m.decal(f, onY(at, -0.36, 0.1, 0.22, 0.26), '#f1faee');
      for (const x0 of [-0.3, -0.12]) m.decal(f, onY(at, x0, x0 + 0.1, 0.13, 0.2), '#9a1b1b');
    }
    for (const y0 of [-0.1, 0.07]) m.box(-0.42, y0, 0.37, 0.3, y0 + 0.03, 0.4, '#dee2e6');
    for (let x0 = -0.38; x0 < 0.28; x0 += 0.1) m.box(x0, -0.07, 0.37, x0 + 0.025, 0.07, 0.39, '#dee2e6');
    const red = Math.floor(t * 6) % 2 === 0;
    m.box(0.2, -0.12, 0.4, 0.29, -0.005, 0.45, lights ? (red ? '#ff1f1f' : '#5c0a0a') : '#8a1c1c');
    m.box(0.2, 0.005, 0.4, 0.29, 0.12, 0.45, lights ? (red ? '#0b1f4d' : '#3d8bff') : '#1d3557');
    return m;
  }
  if (kind === 'mixer') {
    m.box(-0.38, -0.12, 0.11, 0.12, 0.12, 0.15, '#6c757d');
    if (cargo === 'roof') {
      // For a roof: a flatbed with timbers and a stack of roof tiles on it.
      m.box(-0.38, -0.14, 0.15, 0.12, 0.14, 0.17, '#8d5524');
      for (const [y0, z0] of [[-0.12, 0.17], [-0.07, 0.17], [-0.02, 0.17], [-0.095, 0.21], [-0.045, 0.21]]) m.box(-0.37, y0, z0, 0.1, y0 + 0.045, z0 + 0.04, '#d4a373');
      for (let z0 = 0.17; z0 < 0.3; z0 += 0.03) m.box(-0.2, 0.02, z0, 0.02, 0.13, z0 + 0.025, z0 % 0.06 < 0.03 ? '#b5523b' : '#c8664a');
      return m;
    }
    m.drum(-0.36, 0.1, 0.3, 0.14, ['#ff9f1c', '#ff9f1c', '#ffffff'], Math.floor(t * 8) % 3);
    return m;
  }
  const body = m.box(-0.38, -0.15, 0.11, 0.12, 0.15, 0.46, kind === 'garbage' ? '#2a9d8f' : '#f1faee');
  if (kind === 'garbage') {
    for (const x0 of [-0.32, -0.18, -0.04]) {
      m.decal(body.s, onY(0.152, x0, x0 + 0.04, 0.15, 0.42), '#21867a');
      m.decal(body.n, onY(-0.152, x0, x0 + 0.04, 0.15, 0.42), '#21867a');
    }
  } else {
    for (const f of [body.s, body.n]) {
      const at = f === body.s ? 0.152 : -0.152;
      m.decal(f, onY(at, -0.36, 0.1, 0.2, 0.25), '#e63946');
      m.decal(f, onY(at, -0.36, 0.1, 0.27, 0.31), '#1d4e89');
    }
    // The back doors open (for the letters and parcels inside).
    if (open) {
      m.decal(body.w, onX(-0.382, -0.12, 0.12, 0.13, 0.43), '#3d405b');
      m.decal(body.w, onX(-0.384, -0.06, 0.04, 0.14, 0.24), '#c68642');
      m.box(-0.62, -0.165, 0.12, -0.38, -0.15, 0.44, '#f1faee');
      m.box(-0.62, 0.15, 0.12, -0.38, 0.165, 0.44, '#f1faee');
    }
  }
  return m;
}

// Someone on foot at (x, y), heading h (legs going while walking): in their
// colour; the postal worker in uniform, cap and bag, maybe carrying a letter
// or a parcel; the dog walker with the dog trotting alongside.
export function person(x, y, h, t, color, opts = {}) {
  const m = new Model(x, y, h, opts.z || 0);
  const sw = opts.walking ? Math.sin(t * 10) * 0.04 : 0;
  if (opts.kid) {
    // A child, off to school: smaller, with a backpack.
    m.box(-0.02 + sw * 0.7, 0.01, 0, 0.02 + sw * 0.7, 0.04, 0.1, '#3d405b');
    m.box(-0.02 - sw * 0.7, -0.04, 0, 0.02 - sw * 0.7, -0.01, 0.1, '#3d405b');
    m.box(-0.035, -0.05, 0.1, 0.035, 0.05, 0.22, color);
    m.box(-0.075, -0.04, 0.11, -0.035, 0.04, 0.2, '#e85d04');
    m.ball(0, 0, 0.27, 0.05, '#f1c27d');
    return m;
  }
  m.box(-0.025 + sw, 0.012, 0, 0.025 + sw, 0.05, 0.16, '#3d405b');
  m.box(-0.025 - sw, -0.05, 0, 0.025 - sw, -0.012, 0.16, '#3d405b');
  if (opts.robber) {
    // A robber, as in the cartoons: all in black -- a black turtleneck (up
    // round the neck), a black mask over the eyes, a black beanie -- and
    // the bag of loot on their back, till they're caught.
    m.box(-0.045, -0.065, 0.16, 0.045, 0.065, 0.33, '#1b1b1b');
    m.box(-0.03, -0.035, 0.33, 0.03, 0.035, 0.35, '#1b1b1b');
  } else m.box(-0.045, -0.065, 0.16, 0.045, 0.065, 0.33, color);
  m.ball(0, 0, 0.39, 0.065, '#f1c27d');
  if (opts.robber) {
    m.box(-0.068, -0.068, 0.382, 0.068, 0.068, 0.41, '#111111');
    m.box(-0.067, -0.067, 0.415, 0.067, 0.067, 0.44, '#2b2b2b');
    m.box(-0.06, -0.06, 0.44, 0.06, 0.06, 0.49, '#1b1b1b');
    m.ball(0, 0, 0.5, 0.02, '#1b1b1b');
    if (!opts.cuffed) m.ball(-0.085, 0, 0.27, 0.06, '#c9a227');
  }
  if (opts.police) {
    // A police officer: a peaked cap, and a badge.
    m.box(-0.05, -0.058, 0.43, 0.06, 0.058, 0.47, '#0b1f4d');
    m.box(0.02, -0.058, 0.43, 0.095, 0.058, 0.44, '#0b1f4d');
    m.box(0.045, 0.015, 0.26, 0.05, 0.045, 0.295, '#ffd166');
  }
  if (opts.postie) {
    m.box(-0.05, -0.055, 0.43, 0.075, 0.055, 0.465, '#1d4e89');
    m.box(-0.035, 0.065, 0.17, 0.04, 0.1, 0.27, '#8d5524');
  }
  if (opts.carry === 'letter') m.box(0.05, -0.055, 0.22, 0.065, 0.055, 0.3, '#ffffff');
  if (opts.carry === 'parcel') m.box(0.05, -0.07, 0.19, 0.17, 0.07, 0.31, '#c68642');
  // (A treat: an ice cream cone, or an apple.)
  if (opts.carry === 'cone') {
    m.box(0.06, -0.018, 0.2, 0.096, 0.018, 0.28, '#d4a373');
    m.ball(0.078, 0, 0.3, 0.032, '#ffafcc');
  }
  if (opts.carry === 'apple') m.ball(0.08, 0, 0.27, 0.035, '#e63946');
  // (Shopping: a paper bag with greens on top; for the store: a crate of
  // vegetables.)
  if (opts.carry === 'shop') {
    m.box(0.05, -0.05, 0.18, 0.15, 0.05, 0.3, '#c9a77c');
    m.ball(0.1, 0, 0.31, 0.035, '#52b788');
  }
  if (opts.carry === 'store') {
    m.box(0.04, -0.08, 0.2, 0.2, 0.08, 0.28, '#b08968');
    for (const [y, c] of [[-0.04, '#f77f00'], [0.0, '#e63946'], [0.04, '#52b788']]) m.ball(0.12, y, 0.3, 0.03, c);
  }
  // (A bag of money, for the bank.)
  if (opts.carry === 'cash' || opts.carry === 'bank') {
    m.ball(0.085, 0, 0.25, 0.055, '#c9a227');
    m.box(0.07, -0.015, 0.29, 0.1, 0.015, 0.31, '#8d6e1f');
  }
  if (opts.dog) addDog(m, t, opts.walking);
  return m;
}

// The dog, trotting along at the walker's right.
function addDog(m, t, walking) {
  const b = Math.abs(Math.sin(t * 12)) * (walking ? 0.02 : 0);
  m.box(0.12, 0.1, 0.05 + b, 0.3, 0.18, 0.13 + b, '#a0522d');
  m.box(0.27, 0.105, 0.1 + b, 0.35, 0.175, 0.18 + b, '#a0522d');
  m.box(0.33, 0.125, 0.12 + b, 0.37, 0.155, 0.15 + b, '#5c2e0e');
  m.box(0.06, 0.13, 0.12 + b, 0.13, 0.15, 0.14 + b, '#a0522d');
}

// A tennis ball (for fetch), at height z.
export function ball(x, y, z = 0) {
  const m = new Model(x, y, 0, z);
  m.ball(0, 0, 0.04, 0.04, '#d4e157');
  return m;
}

// Just the dog (seen by its walker).
export function dog(x, y, h, t, walking) {
  const m = new Model(x, y, h);
  addDog(m, t, walking);
  return m;
}

// The dump's heap, the builders' yard's bricks and cones, the stakes round a
// lot, a park bench.
export function heap(x, y) {
  const m = new Model(x, y);
  m.pyramid(-0.3, -0.26, 0.22, 0.26, 0, 0.3, '#6c584c');
  m.pyramid(0, -0.05, 0.32, 0.3, 0, 0.18, '#8a7a6a');
  m.box(-0.33, 0.12, 0, -0.17, 0.3, 0.12, '#2a9d8f');
  return m;
}
export function bricks(x, y) {
  const m = new Model(x, y);
  for (let k = 0; k < 3; k++) m.box(-0.28 + k * 0.03, -0.12, k * 0.07, 0.02 + k * 0.03, 0.08, (k + 1) * 0.07, '#bc4749');
  m.pyramid(0.12, 0.12, 0.24, 0.24, 0, 0.2, '#ff7f11');
  m.pyramid(0.18, -0.28, 0.3, -0.16, 0, 0.2, '#ff7f11');
  return m;
}
export function stakes(x, y) {
  const m = new Model(x, y);
  for (const sx of [-0.36, 0.36]) for (const sy of [-0.36, 0.36]) m.box(sx - 0.02, sy - 0.02, 0, sx + 0.02, sy + 0.02, 0.16, '#ff9f1c');
  return m;
}
export function bench(x, y, h = 0) {
  const m = new Model(x, y, h);
  m.box(-0.16, -0.05, 0.08, 0.16, 0.05, 0.11, '#8d5524');
  m.box(-0.16, 0.04, 0.11, 0.16, 0.06, 0.22, '#8d5524');
  for (const lx of [-0.13, 0.13]) m.box(lx - 0.015, -0.04, 0, lx + 0.015, 0.04, 0.08, '#555555');
  return m;
}

// The town as a block of earth, the grass on top.
export function slab(size) {
  const m = new Model(0, 0);
  m.box(0, 0, -0.45, size, size, 0, '#9c6b43', '#8fd16a');
  return m;
}
