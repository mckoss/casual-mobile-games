// Benji's Town: the two cameras, as maths -- where a point in the town is
// on the screen, and back. The town itself is drawn in 3D by scene.js
// (three.js), with its cameras set up to match these exactly, so whatever is
// drawn flat over it (the way to go in arrows, the signs over the places,
// taps on the town) lines up with what's under it.
//
// World coordinates are the town's tiles: x east, y south, z up (a tile is
// 1 x 1). Two cameras: View, the town from above at an angle, and Eye, from
// the driver's seat (in perspective).

const COS30 = Math.cos(Math.PI / 6);
export const NEAR = 0.03; // the Eye sees nothing nearer than this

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
    // (Toward the eye.)
    this.eye = [this.s * COS30, this.c * COS30, 0.5];
  }

  // Where a point in the town is on screen.
  at(x, y, z = 0) {
    const dx = x - this.x;
    const dy = y - this.y;
    return [this.ox + (dx * this.c - dy * this.s) * this.k, this.oy + ((dx * this.s + dy * this.c) * 0.5 - z * COS30) * this.k];
  }

  // How near the viewer a point is (more: nearer).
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

  poly(pts) {
    return pts.map((q) => this.at(q[0], q[1], q[2]));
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

  // Nearer: more.
  depth(x, y, z = 0) {
    return -Math.hypot(x - this.x, y - this.y, z - this.z);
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

// A flat shape on the ground (or at height z), drawn over the town: points
// [x, y]. (The arrows along the way to go.)
export function flat(g, view, pts, fill, z = 0) {
  const s = view.poly(pts.map(([x, y]) => [x, y, z]));
  if (!s) return;
  g.beginPath();
  s.forEach(([sx, sy], i) => (i ? g.lineTo(sx, sy) : g.moveTo(sx, sy)));
  g.closePath();
  g.fillStyle = fill;
  g.fill();
}

// The town flat from straight above, onto a canvas (for drawing the ground
// once, to lay on the town in 3D): (x0, y0) at the canvas's top left, ppt
// pixels to a tile.
export class Plan {
  constructor(x0, y0, ppt) {
    Object.assign(this, { x0, y0, ppt });
  }

  at(x, y) {
    return [(x - this.x0) * this.ppt, (y - this.y0) * this.ppt];
  }

  poly(pts) {
    return pts.map((q) => this.at(q[0], q[1]));
  }

  scale() {
    return this.ppt;
  }
}

// A rectangle on the ground, and an ellipse.
export function rect(g, view, x0, y0, x1, y1, fill) {
  flat(g, view, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], fill);
}
export function disc(g, view, x, y, rx, ry, fill) {
  flat(g, view, Array.from({ length: 40 }, (_, k) => [x + Math.cos((k / 40) * Math.PI * 2) * rx, y + Math.sin((k / 40) * Math.PI * 2) * ry]), fill);
}
