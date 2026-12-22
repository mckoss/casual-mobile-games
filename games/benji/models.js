// Benji's Town in 3D: the models -- the houses and the town's buildings,
// the trucks and cars, the people, the trees -- built with three.js, with
// proper materials: siding, brick, stone and shingles (drawn here, as
// textures, so nothing is downloaded), glossy car paint, chrome, glass,
// rubber.
//
// Every model is built in its own frame -- x forward (its front, the door,
// the way it drives), y to its right, z up -- in tiles (a house is about
// 0.6 across), and placed in the town by scene.js. The town's own frame is
// x east, y south, z up.
import * as THREE from '../carnival/lib/three.js';

// ------------------------------------------------------------- textures

const textures = new Map();
function texture(key, size, draw, { repeat = true } = {}) {
  if (textures.has(key)) return textures.get(key);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16; // (three.js holds it to what the phone has)
  textures.set(key, t);
  return t;
}
// The same picture, as a bump map (no colour space: it's heights).
function bumpOf(t) {
  if (t.userData.bump) return t.userData.bump;
  const b = new THREE.CanvasTexture(t.image);
  b.wrapS = b.wrapT = THREE.RepeatWrapping;
  b.anisotropy = 16;
  t.userData.bump = b;
  return b;
}
// (Seeded, so the town looks the same every time.)
function rnd(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
const grey = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;

// Clapboard siding: boards one over the next, each casting a thin shadow
// on the one below.
const SIDING = () => texture('siding', 256, (g, n) => {
  const rows = 10;
  const h = n / rows;
  for (let r = 0; r < rows; r++) {
    const grad = g.createLinearGradient(0, r * h, 0, (r + 1) * h);
    grad.addColorStop(0, grey(250));
    grad.addColorStop(0.82, grey(226));
    grad.addColorStop(1, grey(150));
    g.fillStyle = grad;
    g.fillRect(0, r * h, n, h);
  }
  const u = rnd(7);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(0,0,0,${u() * 0.04})`;
    g.fillRect(u() * n, u() * n, 8 + u() * 30, 1);
  }
});
// Bricks, in running bond, each its own shade, in pale mortar.
const BRICK = () => texture('brick', 512, (g, n) => {
  g.fillStyle = grey(205);
  g.fillRect(0, 0, n, n);
  const rows = 16;
  const per = 6;
  const bh = n / rows;
  const bw = n / per;
  const u = rnd(3);
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? bw / 2 : 0;
    for (let k = -1; k <= per; k++) {
      const v = 150 + u() * 70;
      g.fillStyle = grey(v);
      g.fillRect(k * bw + off + 2, r * bh + 2, bw - 4, bh - 4);
      g.fillStyle = `rgba(0,0,0,${0.05 + u() * 0.08})`;
      g.fillRect(k * bw + off + 2, r * bh + bh - 5, bw - 4, 3);
    }
  }
  for (let i = 0; i < 4000; i++) {
    g.fillStyle = `rgba(${u() < 0.5 ? '0,0,0' : '255,255,255'},${u() * 0.08})`;
    g.fillRect(u() * n, u() * n, 2, 2);
  }
});
// Cut stone: big blocks, lightly grained.
const STONE = () => texture('stone', 512, (g, n) => {
  g.fillStyle = grey(170);
  g.fillRect(0, 0, n, n);
  const rows = 8;
  const bh = n / rows;
  const u = rnd(11);
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? n / 6 : 0;
    for (let k = -1; k < 3; k++) {
      const v = 205 + u() * 40;
      g.fillStyle = grey(v);
      g.fillRect(k * (n / 3) + off + 2, r * bh + 2, n / 3 - 4, bh - 4);
    }
  }
  for (let i = 0; i < 6000; i++) {
    g.fillStyle = `rgba(${u() < 0.5 ? '0,0,0' : '255,255,255'},${u() * 0.07})`;
    g.fillRect(u() * n, u() * n, 2, 2);
  }
});
// Roof shingles: rows of tabs, each row overlapping the one below.
const SHINGLE = () => texture('shingle', 256, (g, n) => {
  const rows = 8;
  const h = n / rows;
  const u = rnd(5);
  for (let r = 0; r < rows; r++) {
    const off = r % 2 ? n / 12 : 0;
    for (let k = -1; k < 6; k++) {
      const v = 175 + u() * 60;
      const grad = g.createLinearGradient(0, r * h, 0, (r + 1) * h);
      grad.addColorStop(0, grey(v * 0.75));
      grad.addColorStop(1, grey(v));
      g.fillStyle = grad;
      g.fillRect(k * (n / 6) + off, r * h, n / 6 - 2, h);
    }
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillRect(0, (r + 1) * h - 2, n, 2);
  }
});
// Plaster (or concrete): faintly mottled.
const PLASTER = () => texture('plaster', 256, (g, n) => {
  g.fillStyle = grey(236);
  g.fillRect(0, 0, n, n);
  const u = rnd(13);
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = `rgba(${u() < 0.5 ? '0,0,0' : '255,255,255'},${u() * 0.05})`;
    g.fillRect(u() * n, u() * n, 1 + u() * 3, 1 + u() * 3);
  }
});
// Wooden boards, with their grain.
const PLANKS = () => texture('planks', 256, (g, n) => {
  const per = 6;
  const w = n / per;
  const u = rnd(17);
  for (let k = 0; k < per; k++) {
    g.fillStyle = grey(185 + u() * 50);
    g.fillRect(k * w, 0, w, n);
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(0,0,0,${u() * 0.08})`;
      g.fillRect(k * w + u() * w, 0, 1, n);
    }
    g.fillStyle = 'rgba(0,0,0,0.4)';
    g.fillRect(k * w, 0, 2, n);
  }
});
// Ribbed sheet metal (truck boxes, the garage door).
const RIBS = () => texture('ribs', 128, (g, n) => {
  for (let x = 0; x < n; x++) {
    const v = 215 + Math.sin((x / n) * Math.PI * 16) * 30;
    g.fillStyle = grey(v);
    g.fillRect(x, 0, 1, n);
  }
});
// A checked band (the taxi's).
const CHECKS = () => texture('checks', 64, (g, n) => {
  for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
    g.fillStyle = (i + j) % 2 ? '#1b1b1b' : '#ffd60a';
    g.fillRect((i * n) / 4, (j * n) / 2, n / 4, n / 2);
  }
});
// Tree leaves: a speckle of greens (the colour comes from the material).
const LEAVES = () => texture('leaves', 128, (g, n) => {
  g.fillStyle = grey(200);
  g.fillRect(0, 0, n, n);
  const u = rnd(23);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = grey(120 + u() * 135);
    g.beginPath();
    g.arc(u() * n, u() * n, 1.5 + u() * 3.5, 0, Math.PI * 2);
    g.fill();
  }
});
// Bark: streaks up the trunk.
const BARK = () => texture('bark', 64, (g, n) => {
  const u = rnd(29);
  for (let x = 0; x < n; x++) {
    g.fillStyle = grey(140 + u() * 90);
    g.fillRect(x, 0, 1, n);
  }
});

// ------------------------------------------------------------- materials

// Each textured material says how many tiles one copy of its picture
// covers (userData.tile): the models' surfaces get their texture
// coordinates from where they are, so a brick is the same size on every
// wall.
const mats = new Map();
function mat(key, make) {
  if (!mats.has(key)) mats.set(key, make());
  return mats.get(key);
}
const std = (key, o, tile = 0) => mat(key, () => {
  const m = new THREE.MeshStandardMaterial(o);
  m.userData.tile = tile;
  return m;
});
export const M = {
  // Painted siding, brick, stone, shingles -- in a colour.
  siding: (c) => std(`siding${c}`, { color: c, map: SIDING(), bumpMap: bumpOf(SIDING()), bumpScale: 0.6, roughness: 0.85 }, 0.3),
  brick: (c = '#b5523b') => std(`brick${c}`, { color: c, map: BRICK(), bumpMap: bumpOf(BRICK()), bumpScale: 1.2, roughness: 0.9 }, 0.42),
  stone: (c = '#e9ecef') => std(`stone${c}`, { color: c, map: STONE(), bumpMap: bumpOf(STONE()), bumpScale: 0.8, roughness: 0.8 }, 0.55),
  shingle: (c) => std(`shingle${c}`, { color: c, map: SHINGLE(), bumpMap: bumpOf(SHINGLE()), bumpScale: 1.5, roughness: 0.75 }, 0.2),
  plaster: (c) => std(`plaster${c}`, { color: c, map: PLASTER(), roughness: 0.9 }, 0.5),
  wood: (c = '#b08968') => std(`wood${c}`, { color: c, map: PLANKS(), bumpMap: bumpOf(PLANKS()), bumpScale: 0.5, roughness: 0.8 }, 0.3),
  ribs: (c) => std(`ribs${c}`, { color: c, map: RIBS(), bumpMap: bumpOf(RIBS()), bumpScale: 0.6, roughness: 0.45, metalness: 0.3 }, 0.12),
  checks: () => std('checks', { map: CHECKS(), roughness: 0.4 }, 0.09),
  leaves: (c) => std(`leaves${c}`, { color: c, map: LEAVES(), bumpMap: bumpOf(LEAVES()), bumpScale: 1.5, roughness: 0.9 }, 0.25),
  bark: () => std('bark', { color: '#8d6346', map: BARK(), roughness: 1 }, 0.12),
  // Plain paint, plastic, metal.
  matte: (c) => std(`matte${c}`, { color: c, roughness: 0.85 }),
  plastic: (c) => std(`plastic${c}`, { color: c, roughness: 0.4 }),
  metal: (c = '#adb5bd') => std(`metal${c}`, { color: c, roughness: 0.35, metalness: 0.85 }),
  chrome: () => std('chrome', { color: '#f1f3f5', roughness: 0.12, metalness: 1 }),
  rubber: () => std('rubber', { color: '#1c1c1e', roughness: 0.92 }),
  skin: (c = '#f1c27d') => std(`skin${c}`, { color: c, roughness: 0.65 }),
  cloth: (c) => std(`cloth${c}`, { color: c, roughness: 0.95 }),
  // Car paint: a coloured base under a clear coat -- the shine on the cars.
  paint: (c) => mat(`paint${c}`, () => new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.42, metalness: 0.25, clearcoat: 1, clearcoatRoughness: 0.06 })),
  // Glass: dark, and mirror-smooth (it shows the sky); windows light up at
  // night (windows(), from scene.js).
  glass: () => std('glass', { color: '#1d2b38', roughness: 0.04, metalness: 0.9, side: THREE.DoubleSide }),
  window: () => std('window', { color: '#22323f', roughness: 0.05, metalness: 0.85, emissive: '#ffcf7a', emissiveIntensity: 0, side: THREE.DoubleSide }),
  // Lights: lamps that glow (their brightness set by scene.js).
  head: () => std('head', { color: '#fffbe6', emissive: '#fff3c4', emissiveIntensity: 0.25, roughness: 0.1, metalness: 0.2 }),
  tail: () => std('tail', { color: '#b3001b', emissive: '#ff1a1a', emissiveIntensity: 0.3, roughness: 0.2 }),
  glow: (c) => mat(`glow${c}`, () => new THREE.MeshBasicMaterial({ color: c, toneMapped: false })),
  bulb: () => std('bulb', { color: '#d9d9d0', emissive: '#ffe2a8', emissiveIntensity: 0, roughness: 0.3 }),
  water: () => std('water', { color: '#3a8fc4', roughness: 0.18, metalness: 0.1 }),
};

// How bright the windows are, and the car lamps (0 by day to 1 at night).
export function nightLights(k) {
  M.window().emissiveIntensity = 1.6 * k;
  M.head().emissiveIntensity = 0.25 + 2.2 * k;
  M.tail().emissiveIntensity = 0.3 + 1.2 * k;
  M.bulb().emissiveIntensity = 4 * k;
}

// ------------------------------------------------------------- the kit

// A model's parts, gathered by material and merged into one mesh each when
// it's done (a few draws a model, not hundreds).
class Kit {
  constructor() {
    this.parts = new Map();
  }

  add(m, geo, at = null) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    if (at) g.applyMatrix4(at);
    if (!this.parts.has(m)) this.parts.set(m, []);
    this.parts.get(m).push(g);
    return this;
  }

  box(m, x0, y0, z0, x1, y1, z1) {
    const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0));
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return this.add(m, g);
  }

  // A rounded box (a body, a cushion): bevelled edges r.
  rbox(m, x0, y0, z0, x1, y1, z1, r) {
    const w = x1 - x0;
    const h = z1 - z0;
    const s = new THREE.Shape();
    const rr = Math.min(r, w / 2, h / 2);
    s.moveTo(x0 + rr, z0);
    s.lineTo(x1 - rr, z0);
    s.quadraticCurveTo(x1, z0, x1, z0 + rr);
    s.lineTo(x1, z1 - rr);
    s.quadraticCurveTo(x1, z1, x1 - rr, z1);
    s.lineTo(x0 + rr, z1);
    s.quadraticCurveTo(x0, z1, x0, z1 - rr);
    s.lineTo(x0, z0 + rr);
    s.quadraticCurveTo(x0, z0, x0 + rr, z0);
    return this.side(m, s, y0, y1, Math.min(rr, (y1 - y0) / 4));
  }

  // A shape in the side view (x along, y up), made solid across from y0 to
  // y1, its edges bevelled.
  side(m, shape, y0, y1, bevel = 0) {
    const depth = y1 - y0 - 2 * bevel;
    const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, depth), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 });
    // (Extruded along z; turned so the shape stands up and goes across y.)
    g.rotateX(Math.PI / 2);
    g.translate(0, y1 - bevel, 0);
    return this.add(m, g);
  }

  // A cylinder from a to b (points), radius r (r1 at b, if it narrows).
  rod(m, a, b, r, r1 = r, seg = 10) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const len = d.length();
    const g = new THREE.CylinderGeometry(r1, r, len, seg);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    const at = new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(1, 1, 1));
    return this.add(m, g, at);
  }

  ball(m, x, y, z, r, seg = 12, sz = 1) {
    const g = new THREE.SphereGeometry(r, seg, Math.max(6, seg * 0.75));
    g.scale(1, 1, sz);
    g.translate(x, y, z);
    return this.add(m, g);
  }

  // A flat shape on a plane (a sign, a decal): points [x, y, z], facing
  // along n.
  quad(m, pts) {
    const [a, b, c, d] = pts.map((p) => new THREE.Vector3(...p));
    const g = new THREE.BufferGeometry().setFromPoints(d ? [a, b, c, a, c, d] : [a, b, c]);
    g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((d ? 6 : 3) * 2).fill(0), 2));
    return this.add(m, g);
  }

  // A pitched roof: ridge along y, eaves at x0 and x1 (overhanging), slabs
  // t thick.
  roof(m, x0, y0, x1, y1, z0, z1, t = 0.03) {
    const xm = (x0 + x1) / 2;
    const run = (x1 - x0) / 2;
    const rise = z1 - z0;
    const len = Math.hypot(run, rise);
    const a = Math.atan2(rise, run);
    for (const s of [-1, 1]) {
      const g = new THREE.BoxGeometry(len, y1 - y0, t);
      g.rotateY(s * a);
      g.translate(xm + s * (run / 2), (y0 + y1) / 2, (z0 + z1) / 2 + t / 2);
      this.add(m, g);
    }
    return this;
  }

  // A gable: the triangle of wall under the roof's end, at y = at.
  gable(m, x0, x1, z0, z1, at, t = 0.01) {
    const s = new THREE.Shape([new THREE.Vector2(x0, z0), new THREE.Vector2(x1, z0), new THREE.Vector2((x0 + x1) / 2, z1)]);
    return this.side(m, s, at - t, at + t);
  }

  // Another kit's parts, put at (x, y, z) facing h (and s times the size).
  place(other, x, y, z = 0, h = 0, s = 1) {
    const at = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), h), new THREE.Vector3(s, s, s));
    for (const [m, list] of other.parts) for (const g of list) this.add(m, g.clone(), at);
    return this;
  }

  // Done: a group of meshes, one a material; texture coordinates from where
  // each face is (for the textured materials), shadows cast and received.
  build({ cast = true } = {}) {
    const group = new THREE.Group();
    for (const [m, list] of this.parts) {
      const g = merge(list);
      if (m.userData?.tile) planarUV(g, m.userData.tile);
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = cast && !(m instanceof THREE.MeshBasicMaterial);
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }
}

// Geometries (unindexed, each with position, normal and uv) as one.
function merge(list) {
  const out = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv']) {
    const size = name === 'uv' ? 2 : 3;
    let n = 0;
    for (const g of list) n += g.attributes.position.count;
    const arr = new Float32Array(n * size);
    let o = 0;
    for (const g of list) {
      const a = g.attributes[name];
      if (a) arr.set(a.array.subarray(0, a.count * size), o);
      o += g.attributes.position.count * size;
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return out;
}

// Texture coordinates from position: each face mapped from the side it most
// faces (u along the wall, v up it), `tile` tiles to one copy.
function planarUV(g, tile) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i += 3) {
    // (By the triangle's own normal, so all three corners agree.)
    let nx = 0;
    let ny = 0;
    let nz = 0;
    for (let k = 0; k < 3; k++) {
      nx += n.getX(i + k);
      ny += n.getY(i + k);
      nz += n.getZ(i + k);
    }
    const [ax, ay, az] = [Math.abs(nx), Math.abs(ny), Math.abs(nz)];
    for (let k = 0; k < 3; k++) {
      const [x, y, z] = [p.getX(i + k), p.getY(i + k), p.getZ(i + k)];
      let u;
      let v;
      if (az >= ax && az >= ay) [u, v] = [x, y];
      else if (ax >= ay) [u, v] = [y * Math.sign(nx || 1), z];
      else [u, v] = [-x * Math.sign(ny || 1), z];
      uv.setXY(i + k, u / tile, v / tile);
    }
  }
  uv.needsUpdate = true;
}

// A window on the wall facing +x at x = at: glass in a white frame, with a
// cross of glazing bars (and shutters, if they're coloured).
function windowX(k, at, y0, y1, z0, z1, { frame = M.matte('#f8f9fa'), bars = true, shutters = null, dir = 1 } = {}) {
  const t = 0.012;
  const f = 0.012;
  const out = at + dir * t;
  k.box(M.window(), at - 0.004, y0, z0, at + dir * 0.004, y1, z1);
  k.box(frame, Math.min(at, out), y0 - f, z0 - f, Math.max(at, out), y1 + f, z0);
  k.box(frame, Math.min(at, out), y0 - f, z1, Math.max(at, out), y1 + f, z1 + f);
  k.box(frame, Math.min(at, out), y0 - f, z0, Math.max(at, out), y0, z1);
  k.box(frame, Math.min(at, out), y1, z0, Math.max(at, out), y1 + f, z1);
  // (A sill below.)
  k.box(frame, Math.min(at, at + dir * 0.025), y0 - f * 1.5, z0 - f - 0.008, Math.max(at, at + dir * 0.025), y1 + f * 1.5, z0 - f);
  if (bars) {
    const ym = (y0 + y1) / 2;
    const zm = (z0 + z1) / 2;
    k.box(frame, Math.min(at, at + dir * 0.006), ym - 0.003, z0, Math.max(at, at + dir * 0.006), ym + 0.003, z1);
    k.box(frame, Math.min(at, at + dir * 0.006), y0, zm - 0.003, Math.max(at, at + dir * 0.006), y1, zm + 0.003);
  }
  if (shutters) {
    const w = (y1 - y0) * 0.42;
    for (const [a, b] of [[y0 - f - w, y0 - f], [y1 + f, y1 + f + w]]) k.box(shutters, Math.min(at, out), a, z0, Math.max(at, out), b, z1);
  }
}
// The same, on a wall facing +y (or -y) at y = at.
function windowY(k, at, x0, x1, z0, z1, o = {}) {
  const sub = new Kit();
  const out = (o.dir ?? 1) > 0;
  // (Built facing +x, then turned a quarter: +x to +y takes y to -x, so
  // the span is given reversed for that way round.)
  if (out) windowX(sub, 0, -x1, -x0, z0, z1, { ...o, dir: 1 });
  else windowX(sub, 0, x0, x1, z0, z1, { ...o, dir: 1 });
  const at4 = new THREE.Matrix4().makeTranslation(0, at, 0).multiply(new THREE.Matrix4().makeRotationZ(out ? Math.PI / 2 : -Math.PI / 2));
  for (const [m, list] of sub.parts) for (const g of list) k.add(m, g.clone(), at4);
}

// A door on the wall facing +x: a panelled door in a frame, a knob, a step.
function doorX(k, at, y0, y1, z0, z1, color = '#6b4226') {
  const f = 0.014;
  k.box(M.plastic(color), at - 0.004, y0, z0, at + 0.006, y1, z1);
  const w = (y1 - y0) / 2;
  for (const zz of [[z0 + 0.03, z0 + (z1 - z0) * 0.45], [z0 + (z1 - z0) * 0.55, z1 - 0.03]]) {
    for (const yy of [[y0 + 0.012, y0 + w - 0.006], [y0 + w + 0.006, y1 - 0.012]]) k.box(M.plastic(shade(color, 0.8)), at + 0.006, yy[0], zz[0], at + 0.009, yy[1], zz[1]);
  }
  k.box(M.matte('#f8f9fa'), at, y0 - f, z1, at + 0.014, y1 + f, z1 + f);
  k.box(M.matte('#f8f9fa'), at, y0 - f, z0, at + 0.014, y0, z1);
  k.box(M.matte('#f8f9fa'), at, y1, z0, at + 0.014, y1 + f, z1);
  k.ball(M.chrome(), at + 0.014, y1 - 0.02, z0 + (z1 - z0) * 0.48, 0.007, 6);
}

// A colour made lighter or darker (f: 1 as it is).
export function shade(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return `#${c.getHexString()}`;
}

// ------------------------------------------------------------- buildings

// A house, its front (with the door) toward +x. stage, while it's being
// built: 1 the slab and the first course of blocks, 2 the frame up, 3 done.
export function house(color, stage = 3, seed = 1) {
  const k = new Kit();
  const u = rnd(seed * 97 + 13);
  k.box(M.plaster('#bfbfbf'), -0.37, -0.39, 0, 0.37, 0.39, 0.03);
  if (stage < 3) {
    if (stage === 1) {
      // Blocks: a course or two round the slab.
      for (const [x0, y0, x1, y1] of [[-0.3, -0.33, 0.3, -0.29], [-0.3, 0.29, 0.3, 0.33], [-0.3, -0.29, -0.26, 0.29], [0.26, -0.29, 0.3, -0.08], [0.26, 0.08, 0.3, 0.29]]) k.box(M.stone('#b8b8b8'), x0, y0, 0.03, x1, y1, 0.12);
      return k.build();
    }
    // The frame: studs, plates, the doorway -- timber.
    const timber = M.wood('#e0b77e');
    const top = 0.42;
    const wall = (along, at, axis, from, to) => {
      for (let s = from; s <= to + 1e-6; s += 0.075) {
        if (axis === 'x' && at > 0 && Math.abs(s) < 0.08) continue; // (the doorway)
        if (axis === 'x') k.box(timber, at - 0.012, s - 0.01, 0.03, at + 0.012, s + 0.01, top);
        else k.box(timber, s - 0.01, at - 0.012, 0.03, s + 0.01, at + 0.012, top);
      }
      if (axis === 'x') for (const z of [0.03, top - 0.02]) k.box(timber, at - 0.014, from, z, at + 0.014, to, z + 0.02);
      else for (const z of [0.03, top - 0.02]) k.box(timber, from, at - 0.014, z, to, at + 0.014, z + 0.02);
    };
    wall('y', 0.3, 'x', -0.31, 0.31);
    wall('y', -0.3, 'x', -0.31, 0.31);
    wall('x', 0.33, 'y', -0.29, 0.29);
    wall('x', -0.33, 'y', -0.29, 0.29);
    k.box(timber, 0.28, -0.09, 0.28, 0.32, 0.09, 0.3);
    return k.build();
  }
  const walls = M.siding(color);
  k.box(walls, -0.3, -0.33, 0.03, 0.3, 0.33, 0.42);
  // Corner boards.
  const trim = M.matte('#f8f9fa');
  for (const [x, y] of [[0.3, 0.33], [0.3, -0.33], [-0.3, 0.33], [-0.3, -0.33]]) k.box(trim, x - 0.014, y - 0.014, 0.03, x + 0.014, y + 0.014, 0.42);
  k.box(trim, -0.31, -0.34, 0.4, 0.31, 0.34, 0.425);
  // The roof: shingles on two slopes, overhanging, a fascia board under
  // the edge; the gables in siding.
  const roofs = ['#7f2a1e', '#3d405b', '#5c4033', '#2f3e46', '#8d3b2f'];
  k.roof(M.shingle(roofs[Math.floor(u() * roofs.length)]), -0.38, -0.39, 0.38, 0.39, 0.415, 0.68, 0.025);
  k.gable(walls, -0.3, 0.3, 0.42, 0.62, 0.33);
  k.gable(walls, -0.3, 0.3, 0.42, 0.62, -0.33);
  // A chimney.
  const cx = -0.14;
  const cy = u() < 0.5 ? -0.2 : 0.2;
  k.box(M.brick('#a4492f'), cx - 0.045, cy - 0.045, 0.45, cx + 0.045, cy + 0.045, 0.74);
  k.box(M.plaster('#9a9a9a'), cx - 0.055, cy - 0.055, 0.74, cx + 0.055, cy + 0.055, 0.755);
  // The front: the door under a little porch roof, a window either side;
  // windows round the sides and back.
  const shutter = M.plastic(shade(color, 0.55));
  doorX(k, 0.3, -0.06, 0.06, 0.03, 0.27);
  k.box(M.plaster('#c8c8c8'), 0.3, -0.1, 0.0, 0.38, 0.1, 0.03);
  k.roof(M.shingle('#5c4033'), 0.3, -0.11, 0.39, 0.11, 0.29, 0.33, 0.012);
  for (const y0 of [-0.25, 0.14]) {
    windowX(k, 0.3, y0, y0 + 0.11, 0.18, 0.33, { shutters: shutter });
    windowX(k, -0.3, y0, y0 + 0.11, 0.18, 0.33, { dir: -1 });
  }
  windowY(k, 0.33, -0.07, 0.07, 0.18, 0.33, { dir: 1 });
  windowY(k, -0.33, -0.07, 0.07, 0.18, 0.33, { dir: -1 });
  // (A little round window up in each gable.)
  for (const s of [1, -1]) k.add(M.window(), new THREE.CylinderGeometry(0.03, 0.03, 0.01, 12), new THREE.Matrix4().makeTranslation(0, s * 0.334, 0.52));
  return k.build();
}

// A shop-front building (the post office, the shop, the café): a flat roof
// behind a parapet, big windows, an awning over them, the door in front.
export function building(wall, roof) {
  const k = new Kit();
  k.box(M.plaster(wall), -0.38, -0.4, 0, 0.38, 0.4, 0.54);
  k.box(M.plaster(shade(roof, 1)), -0.41, -0.43, 0.54, 0.41, 0.43, 0.6);
  k.box(M.plaster('#6c757d'), -0.37, -0.39, 0.6, 0.37, 0.39, 0.585);
  // (A rooftop unit.)
  k.box(M.metal('#ced4da'), -0.22, -0.15, 0.6, -0.04, 0.05, 0.68);
  // The shop front: plate glass in dark frames, the door between.
  const frame = M.metal('#343a40');
  for (const [y0, y1] of [[-0.34, -0.12], [0.12, 0.34]]) {
    k.box(M.glass(), 0.379, y0, 0.06, 0.385, y1, 0.34);
    for (const y of [y0, y1, (y0 + y1) / 2]) k.box(frame, 0.379, y - 0.006, 0.06, 0.392, y + 0.006, 0.34);
    for (const z of [0.06, 0.34]) k.box(frame, 0.379, y0, z - 0.008, 0.392, y1, z + 0.008);
  }
  k.box(M.glass(), 0.379, -0.08, 0.0, 0.385, 0.08, 0.3);
  k.box(frame, 0.379, -0.088, 0.3, 0.392, 0.088, 0.312);
  k.box(frame, 0.379, -0.088, 0, 0.392, -0.075, 0.3);
  k.box(frame, 0.379, 0.075, 0, 0.392, 0.088, 0.3);
  k.box(M.chrome(), 0.392, 0.03, 0.12, 0.398, 0.05, 0.18);
  // The awning: striped fabric, sloping out.
  const g = new THREE.BoxGeometry(0.12, 0.76, 0.012);
  g.rotateY(0.45);
  g.translate(0.43, 0, 0.385);
  k.add(M.cloth(roof), g);
  for (let y = -0.36; y < 0.36; y += 0.12) {
    const s = new THREE.BoxGeometry(0.121, 0.05, 0.013);
    s.rotateY(0.45);
    s.translate(0.43, y + 0.03, 0.3855);
    k.add(M.cloth('#f8f9fa'), s);
  }
  // Windows round the sides and back.
  for (const y0 of [-0.3, 0.06]) windowX(k, -0.38, y0, y0 + 0.24, 0.24, 0.42, { dir: -1, bars: false });
  windowY(k, 0.4, -0.12, 0.12, 0.24, 0.42, { dir: 1, bars: false });
  windowY(k, -0.4, -0.12, 0.12, 0.24, 0.42, { dir: -1, bars: false });
  return k.build();
}

// The firehouse: red brick, a parapet, a big sectional garage door.
export function firehouse() {
  const k = new Kit();
  k.box(M.brick('#b5261e'), -0.4, -0.42, 0, 0.4, 0.42, 0.62);
  k.box(M.stone('#d8d0c4'), -0.43, -0.45, 0.62, 0.43, 0.45, 0.68);
  k.box(M.stone('#d8d0c4'), 0.4, -0.42, 0.44, 0.415, 0.42, 0.47);
  // The garage door: panels of ribbed white metal, windows across the top
  // row.
  k.box(M.ribs('#f1f3f5'), 0.4, -0.3, 0, 0.408, 0.3, 0.42);
  for (const z of [0.105, 0.21, 0.315]) k.box(M.matte('#ced4da'), 0.408, -0.3, z - 0.004, 0.411, 0.3, z + 0.004);
  for (let y = -0.26; y < 0.25; y += 0.1) k.box(M.glass(), 0.408, y, 0.33, 0.412, y + 0.07, 0.39);
  k.box(M.plaster('#f8f9fa'), 0.4, -0.32, 0.42, 0.416, 0.32, 0.44);
  windowX(k, 0.4, -0.12, 0.12, 0.49, 0.58, { bars: true });
  for (const y0 of [-0.3, 0.06]) windowX(k, -0.4, y0, y0 + 0.24, 0.3, 0.48, { dir: -1 });
  windowY(k, 0.42, -0.12, 0.12, 0.3, 0.48, { dir: 1 });
  windowY(k, -0.42, -0.12, 0.12, 0.3, 0.48, { dir: -1 });
  // A lamp either side of the door.
  for (const y of [-0.34, 0.34]) k.box(M.glow('#ffe8a3'), 0.405, y - 0.015, 0.44, 0.43, y + 0.015, 0.48);
  return k.build();
}

// The police station: grey stone, a blue band, a blue door, bars on the
// windows (for the jail).
export function policeStation() {
  const k = new Kit();
  k.box(M.stone('#aab4c3'), -0.4, -0.42, 0, 0.4, 0.42, 0.58);
  k.box(M.plaster('#2b2d42'), -0.43, -0.45, 0.58, 0.43, 0.45, 0.64);
  k.box(M.plastic('#1d4e89'), 0.4, -0.42, 0.44, 0.408, 0.42, 0.52);
  doorX(k, 0.4, -0.09, 0.09, 0.02, 0.32, '#1d3557');
  k.box(M.stone('#c9ced6'), 0.4, -0.14, 0, 0.46, 0.14, 0.02);
  const bars = M.metal('#343a40');
  const barred = (side, from, to, z0, z1) => {
    if (side === 'e' || side === 'w') {
      const dir = side === 'e' ? 1 : -1;
      windowX(k, dir * 0.4, from, to, z0, z1, { dir, bars: false });
      for (let q = 1; q < 4; q++) k.rod(bars, [dir * 0.41, from + ((to - from) * q) / 4, z0], [dir * 0.41, from + ((to - from) * q) / 4, z1], 0.004, 0.004, 5);
    } else {
      const dir = side === 's' ? 1 : -1;
      windowY(k, dir * 0.42, from, to, z0, z1, { dir, bars: false });
      for (let q = 1; q < 4; q++) k.rod(bars, [from + ((to - from) * q) / 4, dir * 0.43, z0], [from + ((to - from) * q) / 4, dir * 0.43, z1], 0.004, 0.004, 5);
    }
  };
  for (const y0 of [-0.33, 0.15]) barred('e', y0, y0 + 0.18, 0.14, 0.34);
  for (const y0 of [-0.3, 0.06]) barred('w', y0, y0 + 0.24, 0.22, 0.42);
  barred('s', -0.12, 0.12, 0.22, 0.42);
  barred('n', -0.12, 0.12, 0.22, 0.42);
  // The blue lamp over the door.
  k.box(M.glow('#4ea8ff'), 0.41, -0.03, 0.36, 0.44, 0.03, 0.42);
  return k.build();
}

// The school (two tiles each way): red brick, two storeys of windows, a
// white cornice, the door under a bell tower, a flag on a pole. The flag is
// its own part ('flag'), to wave.
export function school() {
  const k = new Kit();
  k.box(M.plaster('#bfbfbf'), -0.9, -0.9, 0, 0.9, 0.9, 0.03);
  k.box(M.brick('#c0583b'), -0.7, -0.82, 0.03, 0.7, 0.82, 0.86);
  k.box(M.plaster('#f1faee'), -0.74, -0.86, 0.86, 0.74, 0.86, 0.92);
  k.box(M.plaster('#f1faee'), -0.705, -0.825, 0.45, 0.705, 0.825, 0.47);
  doorX(k, 0.7, -0.14, 0.14, 0.03, 0.36);
  k.box(M.plaster('#d0d0d0'), 0.7, -0.2, 0.0, 0.82, 0.2, 0.03);
  for (const z0 of [0.14, 0.55]) {
    for (const y0 of [-0.66, -0.4, 0.22, 0.48]) windowX(k, 0.7, y0, y0 + 0.18, z0, z0 + 0.22);
    for (const y0 of [-0.6, -0.2, 0.2, 0.6]) windowX(k, -0.7, y0 - 0.09, y0 + 0.09, z0, z0 + 0.22, { dir: -1 });
    for (const x0 of [-0.5, -0.1, 0.3]) {
      windowY(k, 0.82, x0, x0 + 0.18, z0, z0 + 0.22, { dir: 1 });
      windowY(k, -0.82, x0, x0 + 0.18, z0, z0 + 0.22, { dir: -1 });
    }
  }
  // The bell tower, its bell, its roof.
  k.box(M.plaster('#f1faee'), 0.38, -0.16, 0.92, 0.66, 0.16, 1.16);
  k.box(M.matte('#3d2b1f'), 0.4, -0.1, 0.98, 0.665, 0.1, 1.12);
  k.ball(M.metal('#d4a017'), 0.53, 0, 1.06, 0.05, 10, 1.1);
  k.roof(M.shingle('#9b2226'), 0.34, -0.2, 0.7, 0.2, 1.16, 1.32, 0.02);
  k.gable(M.plaster('#f1faee'), 0.38, 0.66, 1.16, 1.3, 0.16);
  k.gable(M.plaster('#f1faee'), 0.38, 0.66, 1.16, 1.3, -0.16);
  k.rod(M.metal('#adb5bd'), [-0.39, 0, 0.92], [-0.39, 0, 1.45], 0.01);
  k.ball(M.metal('#d4a017'), -0.39, 0, 1.455, 0.016, 8);
  const g = k.build();
  const flag = new Kit();
  flag.add(M.cloth('#3a86ff'), new THREE.PlaneGeometry(0.2, 0.12, 6, 2).rotateX(Math.PI / 2).translate(0.1, 0, 0));
  const f = flag.build({ cast: false });
  f.children[0].material = mat('flagcloth', () => new THREE.MeshStandardMaterial({ color: '#3a86ff', roughness: 0.9, side: THREE.DoubleSide }));
  f.name = 'flag';
  f.position.set(-0.385, 0, 1.36);
  f.rotation.z = Math.PI / 2;
  g.add(f);
  return g;
}

// The bank: white stone, columns under a pediment, green doors, steps.
export function bank() {
  const k = new Kit();
  for (let s = 0; s < 3; s++) k.box(M.stone('#dee2e6'), -0.42 + s * 0, -0.44, s * 0.017, 0.42 - s * 0.02 + (s ? 0 : 0), 0.44, (s + 1) * 0.017);
  k.box(M.stone('#f1f3f5'), -0.36, -0.38, 0.05, 0.26, 0.38, 0.56);
  doorX(k, 0.26, -0.09, 0.09, 0.05, 0.36, '#2d6a4f');
  for (const y0 of [-0.3, 0.06]) windowX(k, -0.36, y0, y0 + 0.24, 0.24, 0.42, { dir: -1 });
  windowY(k, 0.38, -0.12, 0.12, 0.24, 0.42, { dir: 1 });
  windowY(k, -0.38, -0.12, 0.12, 0.24, 0.42, { dir: -1 });
  for (const cy of [-0.32, -0.16, 0.16, 0.32]) {
    k.rod(M.stone('#ffffff'), [0.34, cy, 0.06], [0.34, cy, 0.53], 0.028, 0.024, 14);
    k.box(M.stone('#ffffff'), 0.305, cy - 0.035, 0.05, 0.375, cy + 0.035, 0.065);
    k.box(M.stone('#ffffff'), 0.305, cy - 0.035, 0.53, 0.375, cy + 0.035, 0.56);
  }
  k.box(M.stone('#e9ecef'), 0.24, -0.42, 0.56, 0.41, 0.42, 0.6);
  k.roof(M.stone('#ced4da'), -0.4, -0.42, 0.41, 0.42, 0.6, 0.78, 0.02);
  k.gable(M.stone('#f1f3f5'), -0.36, 0.4, 0.6, 0.76, 0.42);
  k.gable(M.stone('#f1f3f5'), -0.36, 0.4, 0.6, 0.76, -0.42);
  return k.build();
}

// The grocery store (two tiles each way): a big low shop, glass all along
// the front under a green awning, trolleys by the door.
export function grocery() {
  const k = new Kit();
  k.box(M.plaster('#bfbfbf'), -0.9, -0.9, 0, 0.9, 0.9, 0.03);
  k.box(M.plaster('#f1faee'), -0.75, -0.82, 0.03, 0.55, 0.82, 0.62);
  k.box(M.plaster('#2d6a4f'), -0.78, -0.86, 0.62, 0.58, 0.86, 0.68);
  k.box(M.plaster('#52b788'), 0.55, -0.82, 0.48, 0.56, 0.82, 0.6);
  k.box(M.glass(), 0.55, -0.78, 0.06, 0.556, 0.78, 0.42);
  const frame = M.metal('#495057');
  for (let y = -0.78; y <= 0.781; y += 0.26) k.box(frame, 0.55, y - 0.008, 0.03, 0.562, y + 0.008, 0.42);
  k.box(frame, 0.55, -0.79, 0.42, 0.562, 0.79, 0.435);
  // The awning, out over the windows, striped.
  const g = new THREE.BoxGeometry(0.2, 1.6, 0.014);
  g.rotateY(0.35);
  g.translate(0.64, 0, 0.47);
  k.add(M.cloth('#2d6a4f'), g);
  for (let y = -0.78; y < 0.78; y += 0.16) {
    const s = new THREE.BoxGeometry(0.201, 0.07, 0.015);
    s.rotateY(0.35);
    s.translate(0.64, y + 0.04, 0.4705);
    k.add(M.cloth('#f8f9fa'), s);
  }
  for (const at of [0.82, -0.82]) for (const x0 of [-0.6, -0.2, 0.15]) windowY(k, at, x0, x0 + 0.2, 0.24, 0.44, { dir: Math.sign(at), bars: false });
  // The trolleys: a row of wire baskets on wheels.
  for (let q = 0; q < 4; q++) {
    const y = 0.48 + q * 0.035;
    k.box(M.chrome(), 0.62, y, 0.07, 0.74, y + 0.03, 0.14);
    for (const x of [0.63, 0.73]) k.ball(M.rubber(), x, y + 0.015, 0.035, 0.012, 6);
  }
  // The cart return roof.
  k.box(M.metal('#ced4da'), 0.6, 0.45, 0.2, 0.76, 0.62, 0.21);
  return k.build();
}

// The hospital (two tiles each way): tall and white, rows of windows, a red
// cross over the entrance canopy -- and the helipad on the roof.
export const ROOF = 1.02; // how high the hospital's roof is
export function hospital() {
  const k = new Kit();
  k.box(M.plaster('#bfbfbf'), -0.9, -0.9, 0, 0.9, 0.9, 0.03);
  k.box(M.plaster('#f8f9fa'), -0.75, -0.8, 0.03, 0.7, 0.8, ROOF);
  k.box(M.plaster('#dee2e6'), -0.78, -0.83, ROOF, 0.73, 0.83, ROOF + 0.03);
  // The entrance: sliding glass doors under a canopy on posts.
  k.box(M.glass(), 0.7, -0.16, 0.03, 0.706, 0.16, 0.34);
  k.box(M.plaster('#e9ecef'), 0.7, -0.24, 0.34, 0.92, 0.24, 0.37);
  for (const y of [-0.21, 0.21]) k.rod(M.chrome(), [0.89, y, 0.03], [0.89, y, 0.34], 0.012);
  // The red cross.
  k.box(M.plastic('#e63946'), 0.7, -0.035, 0.46, 0.712, 0.035, 0.76);
  k.box(M.plastic('#e63946'), 0.7, -0.15, 0.575, 0.712, 0.15, 0.645);
  for (const z0 of [0.42, 0.8]) for (const y0 of [-0.66, -0.4, 0.24, 0.5]) windowX(k, 0.7, y0, y0 + 0.16, z0, z0 + 0.14, { bars: false });
  for (const at of [0.8, -0.8]) for (const z0 of [0.2, 0.5, 0.8]) for (const x0 of [-0.6, -0.25, 0.1, 0.42]) windowY(k, at, x0, x0 + 0.16, z0, z0 + 0.14, { dir: Math.sign(at), bars: false });
  for (const z0 of [0.2, 0.5, 0.8]) for (const y0 of [-0.6, -0.25, 0.1, 0.42]) windowX(k, -0.75, y0, y0 + 0.16, z0, z0 + 0.14, { dir: -1, bars: false });
  // The helipad: a dark disc in a yellow ring, an H.
  k.add(M.matte('#495057'), new THREE.CylinderGeometry(0.46, 0.46, 0.012, 32).rotateX(Math.PI / 2).translate(0, 0, ROOF + 0.036));
  k.add(M.matte('#ffd166'), new THREE.TorusGeometry(0.4, 0.015, 4, 40).scale(1, 1, 0.2).translate(0, 0, ROOF + 0.043));
  for (const [x0, y0, x1, y1] of [[-0.24, -0.04, 0.24, 0.04], [-0.24, -0.25, -0.16, 0.25], [0.16, -0.25, 0.24, 0.25]]) k.box(M.matte('#ffd166'), y0, x0, ROOF + 0.042, y1, x1, ROOF + 0.045);
  return k.build();
}

// The big building site (two tiles each way), step along (see town.js's
// towerBefore): a fence; the hole; a storey of the tower for each step after
// that -- glass between steel bands, the newest a bare steel frame -- with a
// crane beside it ('jib', turning); at 8, the roof on and the crane gone.
const STOREY = 0.36;
export function tower(step) {
  const k = new Kit();
  const done = step >= 8;
  if (!done) {
    for (const q of [-0.86, -0.43, 0, 0.43, 0.86]) {
      for (const [px, py] of [[q, -0.86], [q, 0.86], [-0.86, q], [0.86, q]]) k.box(M.plastic('#f77f00'), px - 0.02, py - 0.02, 0, px + 0.02, py + 0.02, 0.16);
    }
    for (const s of [-0.86, 0.86]) {
      k.box(M.plastic('#f8f9fa'), -0.86, s - 0.004, 0.1, 0.86, s + 0.004, 0.13);
      k.box(M.plastic('#f8f9fa'), s - 0.004, -0.86, 0.1, s + 0.004, 0.86, 0.13);
    }
  }
  if (step > 0 && step < 2) {
    const r = step >= 1 ? 0.62 : 0.4;
    k.box(M.matte(step >= 1 ? '#3d2b1f' : '#6b4f3a'), -r, -r, 0, r, r, 0.006);
    k.add(M.matte('#8d6e4f'), new THREE.ConeGeometry(0.28, step >= 1 ? 0.22 : 0.12, 10).rotateX(Math.PI / 2).translate(-0.6, 0.72, step >= 1 ? 0.11 : 0.06));
  }
  const floors = Math.max(0, Math.min(6, Math.floor(step) - 1));
  const steel = M.metal('#6c757d');
  for (let q = 0; q < floors; q++) {
    const z0 = 0.02 + q * STOREY;
    const top = q === floors - 1 && !done;
    if (top) {
      for (const [px, py] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6], [0, -0.6], [0, 0.6], [-0.6, 0], [0.6, 0]]) k.box(steel, px - 0.03, py - 0.03, z0, px + 0.03, py + 0.03, z0 + STOREY);
      k.box(steel, -0.63, -0.63, z0 + STOREY - 0.04, 0.63, 0.63, z0 + STOREY);
    } else {
      k.box(M.glass(), -0.6, -0.6, z0, 0.6, 0.6, z0 + STOREY);
      k.box(M.metal('#495057'), -0.61, -0.61, z0, 0.61, 0.61, z0 + 0.05);
      for (let s = -0.6; s <= 0.601; s += 0.2) {
        for (const [a, b] of [[s, -0.605], [s, 0.605], [-0.605, s], [0.605, s]]) k.box(M.metal('#495057'), a - 0.006, b - 0.006, z0, a + 0.006, b + 0.006, z0 + STOREY);
      }
      k.box(M.window(), -0.598, -0.598, z0 + 0.05, 0.598, 0.598, z0 + STOREY - 0.002);
    }
  }
  const g = new THREE.Group();
  if (done) {
    const z = 0.02 + 6 * STOREY;
    k.box(M.metal('#495057'), -0.64, -0.64, z, 0.64, 0.64, z + 0.06);
    k.box(M.metal('#adb5bd'), -0.2, -0.2, z + 0.06, 0.2, 0.2, z + 0.22);
    k.rod(M.metal('#adb5bd'), [0.3, 0.3, z + 0.06], [0.3, 0.3, z + 0.5], 0.01);
    k.ball(M.glow('#ff2222'), 0.3, 0.3, z + 0.5, 0.02, 6);
  } else if (step >= 1) {
    // The crane: a lattice mast, the cab on top, and the jib (its own part,
    // turning).
    const tall = 0.02 + 7 * STOREY + 0.2;
    const yellow = M.metal('#ffb703');
    for (const [px, py] of [[0.69, 0.69], [0.79, 0.69], [0.69, 0.79], [0.79, 0.79]]) k.rod(yellow, [px, py, 0], [px, py, tall], 0.008, 0.008, 5);
    for (let z = 0; z < tall; z += 0.12) {
      k.rod(yellow, [0.69, 0.69, z], [0.79, 0.69, z + 0.12], 0.004, 0.004, 4);
      k.rod(yellow, [0.79, 0.79, z], [0.69, 0.79, z + 0.12], 0.004, 0.004, 4);
      k.rod(yellow, [0.69, 0.79, z], [0.69, 0.69, z + 0.12], 0.004, 0.004, 4);
      k.rod(yellow, [0.79, 0.69, z], [0.79, 0.79, z + 0.12], 0.004, 0.004, 4);
    }
    const jib = new Kit();
    jib.box(M.metal('#e85d04'), -0.08, -0.08, 0, 0.08, 0.08, 0.1);
    jib.box(M.glass(), 0.03, -0.07, 0.02, 0.085, 0.07, 0.09);
    jib.box(yellow, -1.15, -0.03, 0.1, 0.25, 0.03, 0.15);
    jib.box(M.plaster('#6c757d'), 0.15, -0.05, 0.03, 0.3, 0.05, 0.12);
    jib.rod(M.metal('#343a40'), [-0.9, 0, 0.1], [-0.9, 0, -0.5], 0.003, 0.003, 4);
    jib.box(M.metal('#343a40'), -0.93, -0.02, -0.55, -0.87, 0.02, -0.5);
    const j = jib.build();
    j.name = 'jib';
    j.position.set(0.74, 0.74, tall);
    g.add(j);
  }
  g.add(k.build());
  return g;
}

// The airport's terminal: low and glassy, and the control tower.
export function terminal() {
  const k = new Kit();
  k.box(M.plaster('#ced4da'), -0.45, -0.45, 0, 0.45, 0.45, 0.02);
  k.box(M.plaster('#e9ecef'), -0.38, -0.4, 0.02, 0.3, 0.4, 0.4);
  k.box(M.glass(), 0.3, -0.38, 0.06, 0.306, 0.38, 0.34);
  k.box(M.glass(), -0.386, -0.38, 0.06, -0.38, 0.38, 0.34);
  for (let y = -0.38; y <= 0.381; y += 0.095) k.box(M.metal('#495057'), 0.3, y - 0.005, 0.06, 0.31, y + 0.005, 0.34);
  k.box(M.plaster('#1d4e89'), -0.42, -0.44, 0.4, 0.34, 0.44, 0.44);
  k.rod(M.plaster('#dee2e6'), [-0.28, 0.3, 0.44], [-0.28, 0.3, 0.95], 0.06, 0.05, 16);
  k.add(M.glass(), new THREE.CylinderGeometry(0.15, 0.12, 0.13, 12).rotateX(Math.PI / 2).translate(-0.28, 0.3, 1.015));
  k.add(M.plaster('#1d4e89'), new THREE.CylinderGeometry(0.17, 0.17, 0.04, 12).rotateX(Math.PI / 2).translate(-0.28, 0.3, 1.1));
  k.rod(M.metal('#adb5bd'), [-0.28, 0.3, 1.12], [-0.28, 0.3, 1.25], 0.006);
  return k.build();
}

// The ferry terminal: blue boards, a white roof, a wide door onto the quay,
// life rings on the walls.
export function ferryTerminal() {
  const k = new Kit();
  k.box(M.wood('#48cae4'), -0.32, -0.34, 0, 0.32, 0.34, 0.4);
  doorX(k, 0.32, -0.09, 0.09, 0, 0.26);
  k.box(M.matte('#264653'), -0.326, -0.22, 0, -0.32, 0.22, 0.3);
  for (const s of [1, -1]) k.add(M.plastic('#e63946'), new THREE.TorusGeometry(0.05, 0.015, 6, 16).rotateX(Math.PI / 2).translate(0, s * 0.345, 0.24));
  k.roof(M.shingle('#f1f3f5'), -0.38, -0.4, 0.38, 0.4, 0.39, 0.62, 0.02);
  k.gable(M.wood('#48cae4'), -0.32, 0.32, 0.4, 0.58, 0.34);
  k.gable(M.wood('#48cae4'), -0.32, 0.32, 0.4, 0.58, -0.34);
  windowX(k, 0.32, -0.27, -0.15, 0.16, 0.3, {});
  windowX(k, 0.32, 0.15, 0.27, 0.16, 0.3, {});
  return k.build();
}

// A ramp out over the water, length len along x: boards on posts.
export function quay(len) {
  const k = new Kit();
  for (let px = -len / 2 + 0.06; px <= len / 2; px += 0.4) for (const py of [-0.15, 0.15]) k.rod(M.wood('#6f4e37'), [px, py, -0.2], [px, py, 0.08], 0.022, 0.022, 8);
  k.box(M.wood('#b08968'), -len / 2, -0.17, 0.06, len / 2, 0.17, 0.09);
  for (const py of [-0.165, 0.165]) k.box(M.wood('#8d6e4f'), -len / 2, py - 0.008, 0.09, len / 2, py + 0.008, 0.16);
  return k.build();
}

// The car ferry: a white double-ended hull with a blue band, a grey car
// deck with rails down its sides, the wheelhouse to one side, its funnel red.
export function ferry() {
  const k = new Kit();
  const hull = new THREE.Shape();
  hull.moveTo(-0.66, 0.1);
  hull.lineTo(-0.6, -0.06);
  hull.lineTo(0.6, -0.06);
  hull.lineTo(0.66, 0.1);
  hull.lineTo(-0.66, 0.1);
  k.side(M.paint('#f8f9fa'), hull, -0.27, 0.27, 0.02);
  k.box(M.paint('#0077b6'), -0.64, -0.29, 0.0, 0.64, 0.29, 0.04);
  k.box(M.matte('#868e96'), -0.64, -0.25, 0.1, 0.64, 0.25, 0.115);
  for (const ry of [-0.25, 0.22]) {
    for (let x = -0.5; x <= 0.5; x += 0.1) k.rod(M.chrome(), [x, ry + 0.015, 0.115], [x, ry + 0.015, 0.19], 0.004, 0.004, 4);
    k.rod(M.chrome(), [-0.5, ry + 0.015, 0.19], [0.5, ry + 0.015, 0.19], 0.006, 0.006, 6);
  }
  k.box(M.paint('#f8f9fa'), -0.16, 0.255, 0.1, 0.16, 0.36, 0.42);
  for (const s of [1, -1]) k.box(M.glass(), s * 0.16 - 0.003, 0.27, 0.3, s * 0.16 + 0.003, 0.35, 0.38);
  k.box(M.glass(), -0.12, 0.25, 0.3, 0.12, 0.256, 0.38);
  k.box(M.paint('#f8f9fa'), -0.18, 0.24, 0.42, 0.18, 0.375, 0.44);
  k.rod(M.paint('#e63946'), [0, 0.31, 0.44], [0, 0.31, 0.54], 0.035, 0.03, 12);
  k.rod(M.matte('#1b1b1b'), [0, 0.31, 0.54], [0, 0.31, 0.56], 0.03, 0.03, 12);
  return k.build();
}

// A tree: a trunk, and a crown of leaves -- a few clumps, not one ball.
export function tree(size = 1, seed = 1) {
  const k = new Kit();
  const u = rnd(seed * 31 + 5);
  const greens = ['#3aa457', '#2d8a4a', '#4caf50', '#3c9a3f'];
  const leaves = M.leaves(greens[Math.floor(u() * greens.length)]);
  k.rod(M.bark(), [0, 0, 0], [0, 0, 0.3 * size], 0.035 * size, 0.022 * size, 7);
  // (Clumps of leaves: rough balls, few faces -- there are a lot of trees.)
  const clump = (x, y, z, r) => k.add(leaves, new THREE.IcosahedronGeometry(r, 1).translate(x, y, z));
  clump(0, 0, 0.4 * size, 0.18 * size);
  for (let q = 0; q < 3; q++) {
    const a = (q / 3) * Math.PI * 2 + u();
    clump(Math.cos(a) * 0.1 * size, Math.sin(a) * 0.1 * size, (0.33 + u() * 0.1) * size, (0.11 + u() * 0.04) * size);
  }
  clump(0, 0, 0.53 * size, 0.1 * size);
  return k;
}

// A palm tree (on the island): a leaning ringed trunk, and fronds.
export function palm(size = 1, seed = 1) {
  const k = new Kit();
  const u = rnd(seed * 17 + 3);
  const lean = (u() - 0.5) * 0.16 * size;
  let prev = [0, 0, 0];
  for (let q = 1; q <= 5; q++) {
    const f = q / 5;
    const p = [lean * f * f, 0, 0.5 * size * f];
    k.rod(M.bark(), prev, p, 0.034 * size * (1 - f * 0.3), 0.03 * size * (1 - f * 0.3), 7);
    prev = p;
  }
  const top = prev;
  const frond = mat('frond', () => new THREE.MeshStandardMaterial({ color: '#2d6a4f', roughness: 0.8, side: THREE.DoubleSide }));
  for (let q = 0; q < 7; q++) {
    const a = (q / 7) * Math.PI * 2 + u() * 0.3;
    const g = new THREE.PlaneGeometry(0.36 * size, 0.09 * size, 4, 1);
    // (Drooping: bent down along its length.)
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + 0.18 * size;
      pos.setXYZ(i, x, pos.getY(i) * (1 - x / (0.4 * size)), -((x / size) ** 2) * 0.9);
    }
    g.computeVertexNormals();
    g.rotateZ(a);
    g.translate(top[0], top[1], top[2]);
    k.add(frond, g);
  }
  k.ball(M.matte('#6b4f3a'), top[0], top[1], top[2] - 0.02, 0.03 * size, 6);
  return k;
}

// A wheelie bin, out for collection: trash (green) or recycling (blue).
export function bin(recycling = false) {
  const k = new Kit();
  const c = recycling ? '#3a86ff' : '#2a9d8f';
  k.add(M.plastic(c), new THREE.BoxGeometry(0.11, 0.11, 0.17).translate(0, 0, 0.095).scale(1, 1, 1));
  k.box(M.plastic(shade(c, 0.8)), -0.065, -0.065, 0.18, 0.065, 0.065, 0.2);
  for (const y of [-0.045, 0.045]) k.add(M.rubber(), new THREE.CylinderGeometry(0.022, 0.022, 0.015, 8).translate(-0.05, y, 0.022));
  return k.build();
}

// A traffic light on its post (facing +x): three lamps in a black housing
// ('red', 'yellow', 'green': their meshes, to light).
export function trafficLight(height) {
  const k = new Kit();
  k.rod(M.metal('#5c636a'), [0, 0, 0], [0, 0, height + 0.08], 0.014, 0.012, 8);
  k.rbox(M.plastic('#1b1b1b'), -0.03, -0.035, height, 0.03, 0.035, height + 0.17, 0.01);
  for (let q = 0; q < 3; q++) k.box(M.plastic('#1b1b1b'), 0.03, -0.034, height + 0.135 - q * 0.05, 0.05, 0.034, height + 0.14 - q * 0.05);
  const g = k.build();
  for (const [name, q] of [['red', 0], ['yellow', 1], ['green', 2]]) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.019, 10, 8).scale(0.5, 1, 1), LAMPS[name][0]);
    lamp.position.set(0.031, 0, height + 0.135 - q * 0.05 - 0.02);
    lamp.name = name;
    g.add(lamp);
  }
  return g;
}
// The lamps' colours, off and on.
const LAMPS = {
  red: [new THREE.MeshStandardMaterial({ color: '#4a1512', roughness: 0.3 }), new THREE.MeshBasicMaterial({ color: '#ff3b30', toneMapped: false })],
  yellow: [new THREE.MeshStandardMaterial({ color: '#4a3d10', roughness: 0.3 }), new THREE.MeshBasicMaterial({ color: '#ffcc00', toneMapped: false })],
  green: [new THREE.MeshStandardMaterial({ color: '#163d20', roughness: 0.3 }), new THREE.MeshBasicMaterial({ color: '#34e05c', toneMapped: false })],
};
export function setLight(g, colour) {
  for (const name of ['red', 'yellow', 'green']) {
    const lamp = g.getObjectByName(name);
    if (lamp) lamp.material = LAMPS[name][name === colour ? 1 : 0];
  }
}

// A walk signal on its post (facing +x): the red hand, or the walking man
// in white ('panel', to light).
export function walkLight(height) {
  const k = new Kit();
  k.rod(M.metal('#5c636a'), [0, 0, 0], [0, 0, height + 0.06], 0.012, 0.01, 8);
  k.rbox(M.plastic('#1b1b1b'), -0.025, -0.04, height, 0.025, 0.04, height + 0.08, 0.008);
  const g = k.build();
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 0.06).rotateY(Math.PI / 2), WALK.stop);
  panel.position.set(0.026, 0, height + 0.04);
  panel.name = 'panel';
  g.add(panel);
  return g;
}
// The walk signal's faces, drawn as pictures.
const walkFace = (draw) => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#111';
  g.fillRect(0, 0, 64, 64);
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
};
const WALK = {
  stop: walkFace((g) => {
    g.fillStyle = '#ff5a36';
    g.beginPath();
    g.roundRect(20, 18, 24, 30, 6);
    g.fill();
    for (let q = 0; q < 4; q++) g.fillRect(20 + q * 6, 8, 4, 14);
    g.fillRect(10, 26, 12, 6);
  }),
  walk: walkFace((g) => {
    g.fillStyle = '#f8f9fa';
    g.beginPath();
    g.arc(34, 12, 6, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 6;
    g.lineCap = 'round';
    g.strokeStyle = '#f8f9fa';
    g.beginPath();
    g.moveTo(32, 20);
    g.lineTo(28, 38);
    g.lineTo(20, 56);
    g.moveTo(28, 38);
    g.lineTo(38, 54);
    g.moveTo(30, 24);
    g.lineTo(18, 32);
    g.moveTo(31, 24);
    g.lineTo(44, 30);
    g.stroke();
  }),
  off: new THREE.MeshStandardMaterial({ color: '#222' }),
};
export function setWalk(g, sign, t) {
  const p = g.getObjectByName('panel');
  if (!p) return;
  // (Flashing the hand, just before it changes.)
  const flash = sign === 'flash' && Math.floor(t * 3) % 2;
  p.material = sign === 'walk' ? WALK.walk : flash ? WALK.off : WALK.stop;
}

// A street lamp: a post, an arm out, a lamp that glows at night.
export function streetLamp() {
  const k = new Kit();
  k.rod(M.metal('#3d4247'), [0, 0, 0], [0, 0, 0.62], 0.014, 0.01, 8);
  k.rod(M.metal('#3d4247'), [0, 0, 0.6], [0.16, 0, 0.63], 0.007, 0.007, 6);
  k.rbox(M.metal('#3d4247'), 0.12, -0.025, 0.61, 0.21, 0.025, 0.64, 0.01);
  const g = k.build();
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.04, 0.008), M.bulb());
  lamp.position.set(0.165, 0, 0.607);
  lamp.name = 'bulb';
  g.add(lamp);
  return g;
}

// A park bench.
export function bench() {
  const k = new Kit();
  for (let q = 0; q < 3; q++) k.box(M.wood('#8d5524'), -0.16, -0.05 + q * 0.034, 0.08, 0.16, -0.022 + q * 0.034, 0.095);
  for (let q = 0; q < 2; q++) k.box(M.wood('#8d5524'), -0.16, 0.05, 0.12 + q * 0.045, 0.16, 0.06, 0.155 + q * 0.045);
  for (const lx of [-0.13, 0.13]) {
    k.box(M.metal('#343a40'), lx - 0.008, -0.05, 0, lx + 0.008, -0.04, 0.08);
    k.box(M.metal('#343a40'), lx - 0.008, 0.045, 0, lx + 0.008, 0.06, 0.22);
  }
  return k;
}

// The dump's heap, the builders' yard's bricks and cones, the stakes round
// an empty lot.
export function heap() {
  const k = new Kit();
  k.add(M.matte('#6c584c'), new THREE.ConeGeometry(0.3, 0.3, 9).rotateX(Math.PI / 2).translate(-0.04, 0, 0.15));
  k.add(M.matte('#8a7a6a'), new THREE.ConeGeometry(0.18, 0.18, 8).rotateX(Math.PI / 2).translate(0.16, 0.12, 0.09));
  k.box(M.ribs('#2a9d8f'), -0.33, 0.12, 0, -0.17, 0.3, 0.12);
  k.box(M.metal('#495057'), -0.17, 0.12, 0.1, -0.16, 0.3, 0.12);
  return k.build();
}
export function bricks() {
  const k = new Kit();
  for (let q = 0; q < 3; q++) k.box(M.brick('#bc4749'), -0.28 + q * 0.03, -0.12, q * 0.07, 0.02 + q * 0.03, 0.08, (q + 1) * 0.07);
  k.box(M.wood('#c9a77c'), -0.31, -0.15, 0, 0.05, 0.11, 0.02);
  for (const [x, y] of [[0.18, 0.18], [0.24, -0.22]]) {
    k.add(M.plastic('#ff7f11'), new THREE.ConeGeometry(0.05, 0.18, 12).rotateX(Math.PI / 2).translate(x, y, 0.1));
    k.add(M.plastic('#f8f9fa'), new THREE.CylinderGeometry(0.03, 0.035, 0.03, 12).rotateX(Math.PI / 2).translate(x, y, 0.1));
    k.box(M.plastic('#ff7f11'), x - 0.06, y - 0.06, 0, x + 0.06, y + 0.06, 0.012);
  }
  return k.build();
}
export function stakes() {
  const k = new Kit();
  for (const sx of [-0.36, 0.36]) for (const sy of [-0.36, 0.36]) k.box(M.wood('#e0b77e'), sx - 0.015, sy - 0.015, 0, sx + 0.015, sy + 0.015, 0.16);
  for (const [a, b] of [[[-0.36, -0.36], [0.36, -0.36]], [[0.36, -0.36], [0.36, 0.36]], [[0.36, 0.36], [-0.36, 0.36]], [[-0.36, 0.36], [-0.36, -0.36]]]) k.rod(M.plastic('#ff9f1c'), [a[0], a[1], 0.13], [b[0], b[1], 0.13], 0.003, 0.003, 4);
  return k.build();
}

// The island city's tall bright buildings.
export function tallBuilding(tall, color) {
  const k = new Kit();
  k.box(M.plaster(color), -0.3, -0.3, 0, 0.3, 0.3, tall);
  k.box(M.plaster('#495057'), -0.33, -0.33, tall, 0.33, 0.33, tall + 0.05);
  for (let z = 0.08; z < tall - 0.1; z += 0.16) {
    for (const s of [1, -1]) {
      k.box(M.window(), s * 0.3 - 0.003, -0.26, z, s * 0.3 + 0.003, 0.26, z + 0.09);
      k.box(M.window(), -0.26, s * 0.3 - 0.003, z, 0.26, s * 0.3 + 0.003, z + 0.09);
    }
  }
  return k.build();
}

// The farm: a red barn with white trim and a gambrel roof, rows of crops.
export function farm() {
  const k = new Kit();
  k.box(M.matte('#7a5c43'), -0.45, -0.45, 0, 0.45, 0.45, 0.02);
  for (const y0 of [-0.38, -0.22, -0.06]) {
    k.box(M.matte('#6b4f3a'), -0.4, y0, 0.02, 0.4, y0 + 0.08, 0.04);
    for (let x = -0.36; x < 0.4; x += 0.08) k.ball(M.leaves('#52b788'), x, y0 + 0.04, 0.07, 0.035, 6, 0.9);
  }
  k.box(M.wood('#bc4749'), -0.3, 0.04, 0.02, 0.3, 0.42, 0.3);
  // (The gambrel: steep, then shallow.)
  const s = new THREE.Shape([new THREE.Vector2(-0.34, 0.29), new THREE.Vector2(0.34, 0.29), new THREE.Vector2(0.24, 0.43), new THREE.Vector2(0, 0.5), new THREE.Vector2(-0.24, 0.43)]);
  const r = new THREE.ExtrudeGeometry(s, { depth: 0.46, bevelEnabled: false });
  r.rotateX(Math.PI / 2);
  r.translate(0, 0.46, 0);
  k.add(M.shingle('#6d2e2e'), r);
  k.box(M.wood('#f1faee'), 0.3, 0.12, 0.02, 0.304, 0.34, 0.26);
  k.box(M.wood('#8d2b2b'), 0.302, 0.135, 0.035, 0.306, 0.325, 0.245);
  for (const d of [1, -1]) {
    const g = new THREE.BoxGeometry(0.004, 0.27, 0.014);
    g.rotateX(d * Math.atan2(0.21, 0.19));
    g.translate(0.307, 0.23, 0.14);
    k.add(M.wood('#f1faee'), g);
  }
  windowX(k, 0.3, 0.17, 0.29, 0.31, 0.38, { bars: false });
  return k.build();
}

// The taxi stand: a little kiosk with a checked band.
export function taxiStand() {
  const k = new Kit();
  k.box(M.plaster('#ced4da'), -0.4, -0.4, 0, 0.4, 0.4, 0.02);
  k.box(M.plaster('#ffd60a'), -0.18, -0.2, 0.02, 0.18, 0.2, 0.36);
  k.box(M.checks(), 0.18, -0.2, 0.28, 0.184, 0.2, 0.32);
  k.box(M.glass(), 0.18, -0.12, 0.08, 0.185, 0.12, 0.24);
  k.box(M.plaster('#1b1b1b'), -0.22, -0.24, 0.36, 0.22, 0.24, 0.4);
  k.box(M.plaster('#dee2e6'), 0.2, -0.38, 0.02, 0.38, 0.38, 0.021);
  return k.build();
}

// ------------------------------------------------------------- vehicles

// A flat plate (a wing, a tailplane) from points [x, y] -- on the right
// (s 1) or mirrored to the left (s -1) -- t thick.
function flatShape(pts, s, t) {
  const q = pts.map(([x, y]) => new THREE.Vector2(x, s * y));
  return new THREE.ExtrudeGeometry(new THREE.Shape(s < 0 ? q.reverse() : q), { depth: t, bevelEnabled: false });
}

const CABS = { garbage: '#e9c46a', mail: '#e63946', mixer: '#ffd166', fire: '#d62828' };
const SMALL = new Set(['car', 'family', 'police', 'taxi']);

// A wheel: tyre and hub, its own part (to turn). Facing out along +y (or
// -y).
function wheel(r = 0.065, w = 0.04, side = 1) {
  const k = new Kit();
  k.add(M.rubber(), new THREE.CylinderGeometry(r, r, w, 18).translate(0, 0, 0));
  k.add(M.chrome(), new THREE.CylinderGeometry(r * 0.58, r * 0.58, w * 1.02, 12));
  k.add(M.metal('#495057'), new THREE.CylinderGeometry(r * 0.2, r * 0.2, w * 1.06, 6));
  const g = k.build();
  // (Cylinders stand along y already: just which way the hub faces.)
  g.scale.y = side;
  g.name = 'wheel';
  return g;
}

// A car's body, from the side: rounded bonnet and boot, the cabin, in
// paint; the windows glass, set in.
function carBody(k, paint, L = 0.29) {
  const s = new THREE.Shape();
  s.moveTo(-L, 0.06);
  s.lineTo(L - 0.01, 0.06);
  s.quadraticCurveTo(L + 0.01, 0.065, L + 0.008, 0.11);
  s.quadraticCurveTo(L, 0.165, L - 0.06, 0.168);
  s.lineTo(0.1, 0.18);
  s.quadraticCurveTo(0.06, 0.24, 0.02, 0.278);
  s.lineTo(-0.12, 0.28);
  s.quadraticCurveTo(-0.17, 0.26, -0.21, 0.185);
  s.lineTo(-L + 0.03, 0.175);
  s.quadraticCurveTo(-L - 0.005, 0.17, -L - 0.005, 0.12);
  s.lineTo(-L, 0.06);
  k.side(paint, s, -0.125, 0.125, 0.018);
  // The windows: the side glass in each door, the windscreen, the back.
  const sideWin = (y) => {
    const w = new THREE.Shape();
    w.moveTo(0.085, 0.185);
    w.quadraticCurveTo(0.05, 0.24, 0.018, 0.268);
    w.lineTo(-0.115, 0.27);
    w.quadraticCurveTo(-0.16, 0.25, -0.19, 0.188);
    w.lineTo(0.085, 0.185);
    const g = new THREE.ShapeGeometry(w);
    g.rotateX(Math.PI / 2);
    g.translate(0, y, 0);
    k.add(M.glass(), g);
  };
  sideWin(0.1255);
  sideWin(-0.1255);
  // (The B pillar, between the doors.)
  for (const y of [0.1262, -0.1262]) k.box(paint, -0.045, y - 0.001, 0.18, -0.03, y + 0.001, 0.272);
  k.quad(M.glass(), [[0.098, -0.11, 0.184], [0.098, 0.11, 0.184], [0.024, 0.1, 0.276], [0.024, -0.1, 0.276]].map(([x, y, z]) => [x + 0.004, y, z + 0.004]));
  k.quad(M.glass(), [[-0.2, 0.1, 0.19], [-0.2, -0.1, 0.19], [-0.125, -0.095, 0.277], [-0.125, 0.095, 0.277]].map(([x, y, z]) => [x - 0.004, y, z + 0.004]));
  // Lamps, the grille, the bumpers.
  for (const y of [-0.085, 0.085]) {
    k.rbox(M.head(), L - 0.012, y - 0.03, 0.12, L + 0.012, y + 0.03, 0.145, 0.008);
    k.box(M.tail(), -L - 0.009, y - 0.035, 0.13, -L + 0.004, y + 0.035, 0.155);
  }
  k.box(M.matte('#212529'), L + 0.006, -0.045, 0.085, L + 0.012, 0.045, 0.11);
  k.box(M.matte('#2b2b2b'), L - 0.01, -0.12, 0.055, L + 0.018, 0.12, 0.075);
  k.box(M.matte('#2b2b2b'), -L - 0.016, -0.12, 0.055, -L + 0.01, 0.12, 0.075);
  // (Mirrors.)
  for (const s2 of [1, -1]) k.rbox(paint, 0.07, s2 * 0.125, 0.18, 0.1, s2 * 0.15, 0.2, 0.005);
}

// A truck's cab (at the front, x from x0 to L): a rounded box, the
// windscreen and side windows, lamps and a grille.
function cab(k, paint, x0 = 0.13, L = 0.38, top = 0.4) {
  const s = new THREE.Shape();
  s.moveTo(x0, 0.08);
  s.lineTo(L - 0.005, 0.08);
  s.quadraticCurveTo(L + 0.005, 0.08, L + 0.005, 0.12);
  s.lineTo(L, top - 0.13);
  s.quadraticCurveTo(L - 0.01, top - 0.02, L - 0.05, top);
  s.lineTo(x0, top);
  s.lineTo(x0, 0.08);
  k.side(paint, s, -0.14, 0.14, 0.015);
  k.quad(M.glass(), [[L + 0.002, -0.115, top - 0.16], [L + 0.002, 0.115, top - 0.16], [L - 0.035, 0.11, top - 0.02], [L - 0.035, -0.11, top - 0.02]]);
  for (const y of [0.1405, -0.1405]) k.box(M.glass(), x0 + 0.06, y - 0.002, top - 0.16, L - 0.04, y + 0.002, top - 0.04);
  for (const y of [-0.095, 0.095]) k.rbox(M.head(), L - 0.005, y - 0.025, 0.12, L + 0.012, y + 0.025, 0.15, 0.007);
  k.box(M.chrome(), L + 0.004, -0.06, 0.1, L + 0.012, 0.06, 0.16);
  k.box(M.matte('#2b2b2b'), L - 0.005, -0.145, 0.06, L + 0.02, 0.145, 0.085);
  for (const s2 of [1, -1]) {
    k.rod(M.metal('#343a40'), [L - 0.04, s2 * 0.14, top - 0.08], [L - 0.04, s2 * 0.18, top - 0.08], 0.004, 0.004, 4);
    k.rbox(M.matte('#212529'), L - 0.05, s2 * 0.17, top - 0.13, L - 0.03, s2 * 0.2, top - 0.05, 0.006);
  }
}
// A light bar: two lamps, red and blue ('beacon-red', 'beacon-blue': to
// flash).
function lightBar(g, x, z, w = 0.1) {
  const k = new Kit();
  k.rbox(M.matte('#212529'), x - 0.04, -w, z, x + 0.04, w, z + 0.012, 0.004);
  g.add(k.build());
  for (const [name, y] of [['beacon-red', -w / 2], ['beacon-blue', w / 2]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.07, w * 0.9, 0.03), BEACON[name][0]);
    m.position.set(x, y, z + 0.027);
    m.name = name;
    g.add(m);
  }
}
const BEACON = {
  'beacon-red': [new THREE.MeshStandardMaterial({ color: '#7a1010', roughness: 0.2, transparent: true, opacity: 0.9 }), new THREE.MeshBasicMaterial({ color: '#ff2626', toneMapped: false })],
  'beacon-blue': [new THREE.MeshStandardMaterial({ color: '#10257a', roughness: 0.2, transparent: true, opacity: 0.9 }), new THREE.MeshBasicMaterial({ color: '#3d8bff', toneMapped: false })],
};

// A vehicle, heading +x, on its wheels: the garbage truck, the mail van,
// the cement mixer (or, with cargo 'roof', a flatbed of timbers and tiles),
// the fire engine, the police car, the taxi, the ambulance, the food truck,
// the school bus (cargo: children aboard), the money truck, the steel truck
// (cargo 'steel'), the digger, the helicopter, the airplane -- or a car (in
// color). Its moving parts are named: 'wheel's (to turn), 'drum', 'rotor',
// 'tail-rotor', 'arm' (the digger's), 'door-l'/'door-r' (the van's), the
// beacons.
export function vehicle(kind, color = '#ef476f', cargo = null) {
  const k = new Kit();
  const g = new THREE.Group();
  const L = SMALL.has(kind) ? 0.29 : 0.38;
  const wheels = (xs, r = 0.065, w = 0.04, half = 0.13) => {
    for (const x of xs) {
      for (const side of [1, -1]) {
        const wh = wheel(r, w, side);
        wh.position.set(x, side * half, r);
        g.add(wh);
      }
    }
  };
  if (kind === 'plane') {
    // The airliner: a fuselage with a pointed nose, a row of windows, swept
    // wings with engines, a tall tail.
    const body = M.paint('#f8f9fa');
    k.add(body, new THREE.CylinderGeometry(0.09, 0.09, 0.95, 20).rotateZ(Math.PI / 2).translate(-0.06, 0, 0.19));
    k.add(body, new THREE.SphereGeometry(0.09, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.9, 1).rotateZ(-Math.PI / 2).translate(0.415, 0, 0.19));
    k.add(body, new THREE.ConeGeometry(0.09, 0.25, 20).rotateZ(Math.PI / 2).translate(-0.655, 0, 0.21));
    k.add(M.paint('#1d4e89'), new THREE.CylinderGeometry(0.0905, 0.0905, 0.95, 20, 1, true, Math.PI * 0.62, Math.PI * 0.26).rotateZ(Math.PI / 2).translate(-0.06, 0, 0.19));
    k.add(M.paint('#1d4e89'), new THREE.CylinderGeometry(0.0905, 0.0905, 0.95, 20, 1, true, Math.PI * 1.12, Math.PI * 0.26).rotateZ(Math.PI / 2).translate(-0.06, 0, 0.19));
    for (const s of [1, -1]) {
      for (let q = 0; q < 10; q++) k.ball(M.glass(), 0.32 - q * 0.08, s * 0.087, 0.22, 0.012, 6);
      k.quad(M.glass(), [[0.45, s * 0.03, 0.235], [0.45, s * 0.07, 0.21], [0.48, s * 0.04, 0.2], [0.48, s * 0.015, 0.21]]);
      // (A wing, swept back; under it an engine.)
      k.add(M.paint('#dee2e6'), flatShape([[0.14, 0], [-0.22, 0.7], [-0.34, 0.7], [-0.1, 0]], s, 0.014).translate(0, 0, 0.15));
      k.add(M.metal('#adb5bd'), new THREE.CylinderGeometry(0.04, 0.035, 0.18, 14).rotateZ(Math.PI / 2).translate(-0.03, s * 0.36, 0.115));
      k.add(M.matte('#1b1b1b'), new THREE.CircleGeometry(0.034, 12).rotateY(Math.PI / 2).translate(0.061, s * 0.36, 0.115));
      k.add(M.paint('#dee2e6'), flatShape([[-0.48, 0], [-0.62, 0.26], [-0.66, 0.26], [-0.6, 0]], s, 0.01).translate(0, 0, 0.24));
    }
    const fin = new THREE.Shape([new THREE.Vector2(-0.44, 0.26), new THREE.Vector2(-0.6, 0.56), new THREE.Vector2(-0.67, 0.56), new THREE.Vector2(-0.66, 0.26)]);
    k.side(M.paint('#1d4e89'), fin, -0.012, 0.012, 0.003);
    for (const [wx, wy] of [[0.3, 0], [-0.08, -0.14], [-0.08, 0.14]]) {
      k.rod(M.metal('#495057'), [wx, wy, 0.04], [wx, wy, 0.12], 0.008);
      k.add(M.rubber(), new THREE.CylinderGeometry(0.03, 0.03, 0.03, 12).translate(wx, wy, 0.03));
    }
    g.add(k.build());
    return g;
  }
  if (kind === 'heli') {
    // The helicopter: a red body, a glass bubble, a tail boom with its
    // little rotor, skids -- and the big rotor on top.
    k.add(M.paint('#e63946'), new THREE.SphereGeometry(0.15, 18, 12).scale(1.4, 0.85, 0.9).translate(0, 0, 0.19));
    k.add(M.glass(), new THREE.SphereGeometry(0.12, 18, 12, 0, Math.PI, 0, Math.PI).rotateZ(-Math.PI / 2).scale(1.05, 0.9, 0.95).translate(0.09, 0, 0.2));
    k.add(M.paint('#f8f9fa'), new THREE.CylinderGeometry(0.128, 0.128, 0.03, 18, 1, true).rotateZ(Math.PI / 2).scale(1, 1, 0.9).translate(-0.02, 0, 0.19).scale(1, 1, 1));
    k.rod(M.paint('#e63946'), [-0.18, 0, 0.22], [-0.56, 0, 0.24], 0.035, 0.018, 10);
    k.side(M.paint('#e63946'), new THREE.Shape([new THREE.Vector2(-0.5, 0.22), new THREE.Vector2(-0.56, 0.36), new THREE.Vector2(-0.6, 0.36), new THREE.Vector2(-0.58, 0.22)]), -0.008, 0.008);
    for (const sy of [-0.12, 0.12]) {
      k.rod(M.metal('#343a40'), [-0.2, sy, 0.012], [0.22, sy, 0.012], 0.01);
      k.rod(M.metal('#343a40'), [0.22, sy, 0.012], [0.26, sy, 0.035], 0.01);
      for (const x of [-0.08, 0.1]) k.rod(M.metal('#343a40'), [x, sy, 0.012], [x, sy * 0.6, 0.1], 0.007);
    }
    k.rod(M.metal('#343a40'), [0, 0, 0.3], [0, 0, 0.35], 0.018);
    g.add(k.build());
    const rotor = new Kit();
    for (const a of [0, Math.PI / 2]) rotor.add(M.matte('#2b2b2b'), new THREE.BoxGeometry(0.86, 0.04, 0.008).rotateZ(a));
    rotor.ball(M.metal('#343a40'), 0, 0, 0, 0.025, 8);
    const r = rotor.build();
    r.name = 'rotor';
    r.position.set(0, 0, 0.355);
    g.add(r);
    const tr = new Kit();
    tr.add(M.matte('#2b2b2b'), new THREE.BoxGeometry(0.16, 0.004, 0.025));
    const t = tr.build();
    t.name = 'tail-rotor';
    t.position.set(-0.57, 0.02, 0.3);
    g.add(t);
    return g;
  }
  if (kind === 'digger') {
    // The excavator: tracks, a yellow body that turns on them, the cab to
    // one side -- and the arm ('arm': boom, stick and bucket).
    for (const sy of [-0.15, 0.15]) {
      k.rbox(M.rubber(), -0.3, sy - 0.04, 0, 0.3, sy + 0.04, 0.09, 0.04);
      for (const x of [-0.24, -0.08, 0.08, 0.24]) k.add(M.metal('#6c757d'), new THREE.CylinderGeometry(0.032, 0.032, 0.082, 10).translate(x, sy, 0.045));
    }
    k.rbox(M.paint('#ffb703'), -0.28, -0.13, 0.09, 0.2, 0.13, 0.22, 0.02);
    k.rbox(M.matte('#343a40'), -0.3, -0.12, 0.12, -0.22, 0.12, 0.2, 0.01);
    k.rbox(M.paint('#ffb703'), -0.1, -0.13, 0.22, 0.12, 0.04, 0.42, 0.02);
    k.box(M.glass(), 0.12, -0.11, 0.25, 0.124, 0.02, 0.39);
    for (const y of [-0.132, 0.042]) k.box(M.glass(), -0.06, y - 0.002, 0.27, 0.09, y + 0.002, 0.39);
    g.add(k.build());
    const arm = new THREE.Group();
    arm.name = 'arm';
    arm.position.set(0.15, 0.075, 0.22);
    const boom = new Kit();
    boom.box(M.paint('#f4a261'), 0, -0.025, -0.02, 0.32, 0.025, 0.03);
    const b = boom.build();
    b.name = 'boom';
    arm.add(b);
    const stick = new Kit();
    stick.box(M.paint('#f4a261'), -0.02, -0.022, -0.3, 0.02, 0.022, 0);
    stick.box(M.metal('#495057'), -0.06, -0.05, -0.36, 0.05, 0.05, -0.3);
    const st = stick.build();
    st.name = 'stick';
    b.add(st);
    st.position.set(0.32, 0, 0.0);
    g.add(arm);
    return g;
  }
  if (kind === 'car' || kind === 'family' || kind === 'police' || kind === 'taxi') {
    const paint = M.paint(kind === 'police' ? '#f8f9fa' : kind === 'taxi' ? '#ffd60a' : color);
    carBody(k, paint);
    if (kind === 'police') {
      for (const y of [0.1445, -0.1445]) k.box(M.paint('#1d3557'), -0.26, y - 0.002, 0.095, 0.27, y + 0.002, 0.13);
      lightBar(g, -0.05, 0.28, 0.09);
    }
    if (kind === 'taxi') {
      for (const y of [0.1445, -0.1445]) k.box(M.checks(), -0.25, y - 0.002, 0.1, 0.25, y + 0.002, 0.13);
      k.rbox(M.plastic('#f8f9fa'), -0.09, -0.06, 0.28, -0.01, 0.06, 0.32, 0.01);
      k.box(M.glow('#fff3b0'), -0.091, -0.04, 0.29, -0.089, 0.04, 0.31);
    }
    g.add(k.build());
    wheels([-L + 0.09, L - 0.09], 0.055, 0.036, 0.115);
    return g;
  }
  if (kind === 'bus') {
    // The school bus: long and yellow, a black stripe, a row of windows --
    // and a head in a window for each child aboard (cargo: how many).
    const paint = M.paint('#ffb703');
    const s = new THREE.Shape();
    s.moveTo(-0.38, 0.07);
    s.lineTo(0.38, 0.07);
    s.lineTo(0.385, 0.2);
    s.quadraticCurveTo(0.385, 0.4, 0.33, 0.42);
    s.lineTo(-0.36, 0.42);
    s.quadraticCurveTo(-0.385, 0.42, -0.385, 0.38);
    s.lineTo(-0.38, 0.07);
    k.side(paint, s, -0.15, 0.15, 0.012);
    for (const y of [0.1505, -0.1505]) {
      k.box(M.matte('#1b1b1b'), -0.36, y - 0.002, 0.17, 0.36, y + 0.002, 0.19);
      for (let q = 0; q < 5; q++) k.box(M.glass(), -0.33 + q * 0.13, y - 0.002, 0.24, -0.23 + q * 0.13, y + 0.002, 0.36);
    }
    k.box(M.glass(), 0.384, -0.12, 0.23, 0.388, 0.12, 0.36);
    for (const y of [-0.105, 0.105]) k.box(M.head(), 0.382, y - 0.025, 0.1, 0.392, y + 0.025, 0.14);
    for (const y of [-0.12, 0.12]) k.box(M.tail(), -0.392, y - 0.02, 0.1, -0.382, y + 0.02, 0.15);
    k.box(M.plastic('#e85d04'), -0.39, -0.1, 0.12, -0.384, 0.1, 0.32);
    k.box(M.matte('#2b2b2b'), -0.4, -0.15, 0.055, 0.4, 0.15, 0.08);
    const kids = Math.min(4, cargo || 0);
    for (let q = 0; q < kids; q++) {
      const y = q % 2 ? 0.07 : -0.07;
      k.ball(M.skin(), 0.17 - q * 0.13, y, 0.3, 0.04, 10);
      k.ball(M.cloth(['#3d2b1f', '#e9c46a', '#1b1b1b', '#8d5524'][q]), 0.17 - q * 0.13, y, 0.32, 0.038, 10, 0.7);
    }
    g.add(k.build());
    wheels([-0.25, 0.25]);
    return g;
  }
  // The trucks: a chassis, a cab at the front, and what's behind it.
  k.box(M.metal('#343a40'), -0.38, -0.1, 0.05, 0.34, 0.1, 0.09);
  k.box(M.matte('#2b2b2b'), -0.39, -0.14, 0.06, -0.37, 0.14, 0.09);
  const cabColor = { money: '#2d6a4f', steel: '#e85d04', ambulance: '#f8f9fa', food: '#52b788' }[kind] || CABS[kind] || '#adb5bd';
  cab(k, M.paint(cabColor), 0.13, 0.38, kind === 'money' ? 0.38 : 0.4);
  const tails = () => { for (const y of [-0.11, 0.11]) k.box(M.tail(), -0.392, y - 0.018, 0.13, -0.382, y + 0.018, 0.17); };
  const boxBody = (c, top = 0.46, ribs = false) => {
    k.rbox(ribs ? M.ribs(c) : M.paint(c), -0.38, -0.15, 0.09, 0.12, 0.15, top, 0.012);
    tails();
  };
  if (kind === 'ambulance') {
    boxBody('#f8f9fa');
    for (const y of [0.1515, -0.1515]) {
      k.box(M.paint('#e63946'), -0.36, y - 0.002, 0.16, 0.1, y + 0.002, 0.2);
      k.box(M.paint('#e63946'), -0.18, y - 0.002, 0.24, -0.1, y + 0.002, 0.42);
      k.box(M.paint('#e63946'), -0.24, y - 0.002, 0.3, -0.04, y + 0.002, 0.36);
    }
    lightBar(g, 0.24, 0.4, 0.11);
  } else if (kind === 'food') {
    boxBody('#f8f9fa');
    for (const y of [0.1515, -0.1515]) {
      for (const [x0, c] of [[-0.33, '#f77f00'], [-0.21, '#e63946'], [-0.09, '#52b788'], [0.01, '#ffd60a']]) k.ball(M.plastic(c), x0 + 0.04, y, 0.27, 0.04, 10, 1).box(M.plastic('#2d6a4f'), x0 + 0.035, y - 0.003, 0.3, x0 + 0.045, y + 0.003, 0.33);
      k.box(M.paint('#2d6a4f'), -0.36, y - 0.002, 0.15, 0.1, y + 0.002, 0.18);
    }
  } else if (kind === 'money') {
    boxBody('#2d6a4f', 0.44);
    for (const y of [0.1515, -0.1515]) {
      k.box(M.metal('#d4a017'), -0.36, y - 0.002, 0.17, 0.1, y + 0.002, 0.2);
      k.box(M.glass(), -0.2, y - 0.002, 0.3, -0.08, y + 0.002, 0.36);
      for (let x = -0.19; x < -0.08; x += 0.03) k.box(M.metal('#d4a017'), x, y - 0.004, 0.3, x + 0.006, y + 0.004, 0.36);
    }
    k.box(M.metal('#1b4332'), -0.385, -0.12, 0.13, -0.381, 0.12, 0.42);
    for (const y of [-0.1, 0.1]) for (const z of [0.18, 0.36]) k.ball(M.chrome(), -0.386, y, z, 0.008, 6);
  } else if (kind === 'steel') {
    k.box(M.wood('#6c757d'), -0.38, -0.15, 0.09, 0.12, 0.15, 0.12);
    for (const s2 of [-1, 1]) for (let x = -0.36; x < 0.12; x += 0.12) k.rod(M.metal('#343a40'), [x, s2 * 0.145, 0.12], [x, s2 * 0.145, 0.18], 0.004);
    tails();
    if (cargo === 'steel') {
      for (const [y0, z0] of [[-0.12, 0.12], [-0.03, 0.12], [0.06, 0.12], [-0.075, 0.17], [0.015, 0.17]]) {
        // (An I-beam: flanges and a web.)
        k.box(M.metal('#adb5bd'), -0.4, y0, z0, 0.1, y0 + 0.06, z0 + 0.008);
        k.box(M.metal('#adb5bd'), -0.4, y0, z0 + 0.042, 0.1, y0 + 0.06, z0 + 0.05);
        k.box(M.metal('#adb5bd'), -0.4, y0 + 0.026, z0, 0.1, y0 + 0.034, z0 + 0.05);
      }
    }
  } else if (kind === 'fire') {
    boxBody('#d62828', 0.36);
    for (const y of [0.1515, -0.1515]) {
      k.box(M.paint('#f1faee'), -0.36, y - 0.002, 0.22, 0.1, y + 0.002, 0.25);
      for (const x0 of [-0.3, -0.12]) k.box(M.ribs('#adb5bd'), x0, y - 0.003, 0.11, x0 + 0.12, y + 0.003, 0.2);
    }
    // The ladder, along the top; hose reels.
    for (const y0 of [-0.1, 0.07]) k.box(M.chrome(), -0.44, y0, 0.37, 0.3, y0 + 0.025, 0.39);
    for (let x0 = -0.42; x0 < 0.28; x0 += 0.07) k.rod(M.chrome(), [x0, -0.09, 0.38], [x0, 0.085, 0.38], 0.005, 0.005, 5);
    k.add(M.plastic('#f1faee'), new THREE.CylinderGeometry(0.04, 0.04, 0.05, 14).translate(-0.3, 0.12, 0.4));
    lightBar(g, 0.24, 0.4, 0.11);
  } else if (kind === 'mixer') {
    k.box(M.metal('#6c757d'), -0.38, -0.12, 0.09, 0.12, 0.12, 0.15);
    tails();
    if (cargo === 'roof') {
      k.box(M.wood('#8d5524'), -0.38, -0.14, 0.15, 0.12, 0.14, 0.17);
      for (const [y0, z0] of [[-0.12, 0.17], [-0.07, 0.17], [-0.02, 0.17], [-0.095, 0.21], [-0.045, 0.21]]) k.box(M.wood('#d4a373'), -0.37, y0, z0, 0.1, y0 + 0.045, z0 + 0.04);
      for (let z0 = 0.17; z0 < 0.3; z0 += 0.03) k.box(M.shingle(z0 % 0.06 < 0.03 ? '#b5523b' : '#c8664a'), -0.2, 0.02, z0, 0.02, 0.13, z0 + 0.025);
    } else {
      // The drum ('drum', turning): a barrel with stripes spiralling round.
      const d = new Kit();
      const pts = [[0, 0.02], [0.06, 0.04], [0.13, 0.12], [0.145, 0.2], [0.14, 0.32], [0.1, 0.43], [0.05, 0.46], [0.0, 0.46]].map(([r, y]) => new THREE.Vector2(r, y));
      const lathe = new THREE.LatheGeometry(pts, 20);
      lathe.rotateZ(Math.PI / 2).translate(0.1, 0, 0);
      d.add(M.paint('#ff9f1c'), lathe);
      for (let q = 0; q < 3; q++) {
        const curve = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => {
          const f = i / 11;
          const a = f * Math.PI * 2 + (q * Math.PI * 2) / 3;
          const r = 0.147 * Math.sin(0.25 + f * 2.7) + 0.004;
          return new THREE.Vector3(0.08 - f * 0.4, Math.cos(a) * r, Math.sin(a) * r);
        }));
        d.add(M.plastic('#f8f9fa'), new THREE.TubeGeometry(curve, 30, 0.012, 5));
      }
      const drum = d.build();
      drum.name = 'drum';
      drum.position.set(0, 0, 0.3);
      drum.rotation.order = 'YXZ';
      drum.rotation.y = -0.18;
      g.add(drum);
    }
  } else if (kind === 'garbage') {
    boxBody('#2a9d8f', 0.46, true);
    k.rbox(M.paint('#21867a'), -0.42, -0.14, 0.1, -0.37, 0.14, 0.42, 0.02);
    k.box(M.matte('#1b1b1b'), -0.425, -0.1, 0.12, -0.42, 0.1, 0.24);
  } else {
    // The mail van: white, a red and a blue stripe -- the back doors open
    // (for the letters and parcels inside).
    boxBody('#f1faee');
    for (const y of [0.1515, -0.1515]) {
      k.box(M.paint('#e63946'), -0.36, y - 0.002, 0.2, 0.1, y + 0.002, 0.25);
      k.box(M.paint('#1d4e89'), -0.36, y - 0.002, 0.27, 0.1, y + 0.002, 0.31);
    }
    k.box(M.matte('#3d405b'), -0.382, -0.13, 0.11, -0.38, 0.13, 0.44);
    k.box(M.wood('#c68642'), -0.37, -0.06, 0.12, -0.27, 0.04, 0.22);
    for (const s2 of [1, -1]) {
      const d = new Kit();
      d.box(M.paint('#f1faee'), -0.008, s2 > 0 ? -0.14 : 0, 0, 0.0, s2 > 0 ? 0 : 0.14, 0.34);
      const door = d.build();
      door.name = s2 > 0 ? 'door-r' : 'door-l';
      door.position.set(-0.382, s2 * 0.145, 0.105);
      g.add(door);
    }
  }
  g.add(k.build());
  wheels([-0.26, 0.26], 0.065, 0.045, 0.125);
  return g;
}

// Sets a vehicle's moving parts: its wheels turned (by `roll`, how far it
// has gone), the drum, the rotors, the beacons flashing, the mail van's
// doors (open), the digger's arm (0 to 1: how far down).
export function poseVehicle(g, { roll = 0, t = 0, lights = false, open = false, dig = 0, kind }) {
  g.traverse((o) => {
    if (o.name === 'wheel') o.rotation.y = roll / (kind && SMALL.has(kind) ? 0.055 : 0.065);
    else if (o.name === 'drum') o.rotation.x = t * 3;
    else if (o.name === 'rotor') o.rotation.z = t * (lights ? 26 : 4);
    else if (o.name === 'tail-rotor') o.rotation.y = t * 30;
    else if (o.name === 'beacon-red' || o.name === 'beacon-blue') {
      const red = Math.floor(t * 6) % 2 === 0;
      const on = lights && (o.name === 'beacon-red' ? red : !red);
      o.material = BEACON[o.name][on ? 1 : 0];
    } else if (o.name === 'door-r') o.rotation.z = open ? -1.9 : 0;
    else if (o.name === 'door-l') o.rotation.z = open ? 1.9 : 0;
    else if (o.name === 'boom') o.rotation.y = -0.6 + dig * 0.9;
    else if (o.name === 'stick') o.rotation.y = 0.7 - dig * 0.4;
  });
}

// ------------------------------------------------------------- people

// Someone on foot, facing +x: legs and arms (to swing, walking -- 'leg-l',
// 'leg-r', 'arm-l', 'arm-r'), in their colour; with what they wear and
// carry (opts: kid, robber, cuffed, police, postie,
// carry, dog).
export function person(color, opts = {}) {
  const g = new THREE.Group();
  const kid = !!opts.kid;
  const s = kid ? 0.68 : 1;
  const body = new THREE.Group();
  body.scale.setScalar(s);
  g.add(body);
  const top = opts.robber ? '#1b1b1b' : color;
  const k = new Kit();
  // Torso, hips, neck, head, hair.
  k.add(M.cloth(top), new THREE.CapsuleGeometry(0.045, 0.1, 4, 10).rotateX(Math.PI / 2).scale(0.85, 1.25, 1).translate(0, 0, 0.26));
  k.add(M.cloth('#3d405b'), new THREE.CapsuleGeometry(0.042, 0.02, 4, 10).rotateX(Math.PI / 2).scale(0.85, 1.25, 1).translate(0, 0, 0.17));
  k.rod(M.skin(), [0, 0, 0.32], [0, 0, 0.35], 0.018);
  k.ball(M.skin(), 0, 0, 0.39, 0.058, 14, 1.1);
  const hair = opts.robber ? '#1b1b1b' : ['#3d2b1f', '#8d5524', '#1b1b1b', '#e9c46a', '#a0522d'][Math.abs(hashColor(color)) % 5];
  k.add(M.cloth(hair), new THREE.SphereGeometry(0.061, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.5).rotateX(Math.PI / 2).rotateY(-0.35).translate(-0.004, 0, 0.395));
  // (Eyes, a nose.)
  for (const y of [-0.02, 0.02]) k.ball(M.matte('#1b1b1b'), 0.052, y, 0.4, 0.008, 6);
  k.ball(M.skin('#e0a96d'), 0.06, 0, 0.385, 0.01, 6);
  if (opts.robber) {
    k.add(M.cloth('#111111'), new THREE.CylinderGeometry(0.06, 0.06, 0.022, 14).rotateX(Math.PI / 2).translate(0, 0, 0.402));
    k.add(M.cloth('#2b2b2b'), new THREE.SphereGeometry(0.064, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45).rotateX(Math.PI / 2).translate(0, 0, 0.412));
    k.ball(M.cloth('#1b1b1b'), 0, 0, 0.48, 0.018, 8);
    k.add(M.cloth('#1b1b1b'), new THREE.CylinderGeometry(0.03, 0.035, 0.03, 10).rotateX(Math.PI / 2).translate(0, 0, 0.34));
    if (!opts.cuffed) {
      k.ball(M.cloth('#c9a227'), -0.085, 0, 0.27, 0.065, 12);
      k.rod(M.cloth('#8d6e1f'), [-0.085, 0, 0.32], [-0.085, 0, 0.345], 0.012);
    }
  }
  if (opts.police) {
    k.add(M.cloth('#0b1f4d'), new THREE.CylinderGeometry(0.063, 0.06, 0.04, 14).rotateX(Math.PI / 2).translate(0, 0, 0.445));
    k.add(M.matte('#111'), new THREE.CylinderGeometry(0.04, 0.04, 0.006, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0.04, 0, 0.43));
    k.box(M.metal('#ffd166'), 0.04, 0.012, 0.27, 0.046, 0.035, 0.295);
  }
  if (opts.postie) {
    k.add(M.cloth('#1d4e89'), new THREE.CylinderGeometry(0.063, 0.06, 0.035, 14).rotateX(Math.PI / 2).translate(0, 0, 0.445));
    k.add(M.cloth('#1d4e89'), new THREE.CylinderGeometry(0.035, 0.035, 0.006, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).translate(0.045, 0, 0.43));
    k.rbox(M.cloth('#8d5524'), -0.035, 0.06, 0.17, 0.04, 0.095, 0.26, 0.01);
    k.rod(M.cloth('#5c3a1a'), [0.03, -0.04, 0.32], [-0.02, 0.07, 0.24], 0.006);
  }
  if (kid) k.rbox(M.cloth('#e85d04'), -0.1, -0.045, 0.17, -0.04, 0.045, 0.31, 0.015);
  const carry = opts.carry;
  if (carry === 'letter') k.box(M.matte('#ffffff'), 0.05, -0.04, 0.2, 0.058, 0.04, 0.26);
  if (carry === 'parcel') k.box(M.wood('#c68642'), 0.05, -0.07, 0.18, 0.17, 0.07, 0.3);
  if (carry === 'cone') {
    k.add(M.wood('#d4a373'), new THREE.ConeGeometry(0.018, 0.07, 8).rotateX(-Math.PI / 2).translate(0.078, 0, 0.24));
    k.ball(M.plastic('#ffafcc'), 0.078, 0, 0.285, 0.024, 8);
  }
  if (carry === 'apple') k.ball(M.plastic('#e63946'), 0.08, 0, 0.26, 0.03, 10);
  if (carry === 'shop') {
    k.box(M.wood('#c9a77c'), 0.05, -0.05, 0.17, 0.15, 0.05, 0.29);
    k.ball(M.leaves('#52b788'), 0.1, 0, 0.3, 0.035, 8);
  }
  if (carry === 'store') {
    k.box(M.wood('#b08968'), 0.04, -0.08, 0.19, 0.2, 0.08, 0.27);
    for (const [y, c] of [[-0.04, '#f77f00'], [0.0, '#e63946'], [0.04, '#52b788']]) k.ball(M.plastic(c), 0.12, y, 0.285, 0.028, 8);
  }
  if (carry === 'cash' || carry === 'bank') {
    k.ball(M.cloth('#c9a227'), 0.085, 0, 0.24, 0.05, 10);
    k.rod(M.cloth('#8d6e1f'), [0.085, 0, 0.28], [0.085, 0, 0.305], 0.012);
  }
  body.add(k.build());
  // Legs and arms, hung from the hip and the shoulder.
  const limb = (name, y, z, len, r, m) => {
    const p = new THREE.Group();
    p.name = name;
    p.position.set(0, y, z);
    const lk = new Kit();
    lk.add(m, new THREE.CapsuleGeometry(r, len - 2 * r, 3, 8).rotateX(Math.PI / 2).translate(0, 0, -len / 2));
    if (name.startsWith('leg')) lk.rbox(M.matte('#212529'), -0.02, -0.018, -len - 0.01, 0.04, 0.018, -len + 0.012, 0.008);
    else lk.ball(M.skin(), 0, 0, -len, r * 1.05, 8);
    p.add(lk.build());
    body.add(p);
    return p;
  };
  limb('leg-l', -0.025, 0.17, 0.16, 0.021, M.cloth('#3d405b'));
  limb('leg-r', 0.025, 0.17, 0.16, 0.021, M.cloth('#3d405b'));
  const arms = M.cloth(top);
  const al = limb('arm-l', -0.06, 0.31, 0.13, 0.016, arms);
  const ar = limb('arm-r', 0.06, 0.31, 0.13, 0.016, arms);
  // (Carrying something: the arms forward round it; cuffed: behind.)
  if (carry) al.rotation.y = ar.rotation.y = -0.9;
  if (opts.cuffed) {
    al.rotation.y = ar.rotation.y = 0.5;
    al.rotation.x = -0.25;
    ar.rotation.x = 0.25;
  }
  g.userData.fixedArms = !!carry || !!opts.cuffed;
  if (opts.dog) g.add(dog());
  return g;
}
const hashColor = (c) => [...String(c)].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 0);

// Walking (or standing still): the legs and arms swinging, the body
// bobbing; the dog with them trotting.
export function posePerson(g, t, walking) {
  const sw = walking ? Math.sin(t * 10) * 0.55 : 0;
  g.traverse((o) => {
    if (o.name === 'leg-l') o.rotation.y = sw;
    else if (o.name === 'leg-r') o.rotation.y = -sw;
    else if (!g.userData.fixedArms && o.name === 'arm-l') o.rotation.y = -sw * 0.8;
    else if (!g.userData.fixedArms && o.name === 'arm-r') o.rotation.y = sw * 0.8;
    else if (o.name === 'dog') poseDog(o, t, walking);
  });
}

// The dog: a brown body, a head with floppy ears, a tail up, four legs
// (trotting) -- at its walker's right (where it stands is the walker's
// spot, as before).
export function dog() {
  const out = new THREE.Group();
  const g = new THREE.Group();
  g.name = 'dog';
  g.position.set(0.1, 0.14, 0);
  g.scale.setScalar(0.9);
  out.add(g);
  const k = new Kit();
  const fur = M.cloth('#a0522d');
  k.add(fur, new THREE.CapsuleGeometry(0.04, 0.1, 4, 10).rotateZ(Math.PI / 2).translate(0.09, 0, 0.11));
  k.ball(fur, 0.19, 0, 0.16, 0.042, 10);
  k.add(fur, new THREE.CapsuleGeometry(0.022, 0.03, 3, 8).rotateZ(Math.PI / 2).translate(0.235, 0, 0.15));
  k.ball(M.matte('#1b1b1b'), 0.262, 0, 0.152, 0.012, 6);
  for (const y of [-0.028, 0.028]) {
    k.ball(M.cloth('#5c2e0e'), 0.18, y * 1.3, 0.165, 0.02, 6, 1.6);
    k.ball(M.matte('#1b1b1b'), 0.222, y * 0.7, 0.172, 0.007, 5);
  }
  k.rod(fur, [0.02, 0, 0.13], [-0.04, 0, 0.2], 0.011, 0.006, 6);
  g.add(k.build());
  for (const [name, x, y] of [['paw-1', 0.15, -0.025], ['paw-2', 0.15, 0.025], ['paw-3', 0.03, -0.025], ['paw-4', 0.03, 0.025]]) {
    const p = new THREE.Group();
    p.name = name;
    p.position.set(x, y, 0.1);
    const lk = new Kit();
    lk.rod(fur, [0, 0, 0], [0, 0, -0.1], 0.012, 0.011, 6);
    p.add(lk.build());
    g.add(p);
  }
  return out;
}
export function poseDog(g, t, walking) {
  const b = walking ? Math.abs(Math.sin(t * 12)) * 0.02 : 0;
  g.position.z = b;
  g.traverse((o) => {
    if (o.name?.startsWith('paw-')) {
      const n = +o.name.slice(4);
      o.rotation.y = walking ? Math.sin(t * 12 + (n === 1 || n === 4 ? 0 : Math.PI)) * 0.5 : 0;
    }
  });
}

// A tennis ball (for fetch).
export function ball() {
  const k = new Kit();
  k.ball(mat('tennis', () => new THREE.MeshStandardMaterial({ color: '#d4e157', roughness: 0.95 })), 0, 0, 0.04, 0.04, 12);
  return k.build();
}

// The island's shore: a bank of sand under its grass, down into the sea.
export function island(r) {
  const k = new Kit();
  k.add(M.plaster('#d8c48f'), new THREE.CylinderGeometry(r * 0.98, r * 1.04, 0.14, 48).rotateX(Math.PI / 2).scale(1, 0.95, 1).translate(0, 0, -0.105));
  return k.build({ cast: false });
}

// Models together, each [model, x, y, z, h], merged into one mesh for
// each material (a few draws for the whole lot, not one for every part of
// every model: much quicker to draw).
export function group(list) {
  const g = new THREE.Group();
  for (const [o, x, y, z, h] of list) {
    o.position.set(x, y, z);
    o.rotation.z = h;
    g.add(o);
  }
  g.updateMatrixWorld(true);
  // (In blocks of the town, CHUNK tiles across, each merged on its own: so
  // the blocks out of sight aren't drawn at all.)
  const CHUNK = 4;
  const kits = new Map();
  const at = new THREE.Vector3();
  for (const top of g.children) {
    top.getWorldPosition(at);
    const key = `${Math.floor(at.x / CHUNK)},${Math.floor(at.y / CHUNK)}`;
    if (!kits.has(key)) kits.set(key, new Kit());
    const kk = kits.get(key);
    top.traverse((o) => {
      if (o.isMesh) kk.add(o.material, o.geometry.clone(), o.matrixWorld);
    });
  }
  g.traverse((o) => o.geometry?.dispose());
  const out = new THREE.Group();
  for (const kk of kits.values()) out.add(kk.build());
  return out;
}

export { Kit, merge, rnd };
