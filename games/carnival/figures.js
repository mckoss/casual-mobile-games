// Carnival Shoot-Out: the ball buddies and the gallery's figures, built out
// of three.js shapes (no models to download): a buddy is a ball with a face,
// white gloves and shoes; a figure -- a duck, a star, a ghost, a rocket, a
// frog, an owl, a fish, a bunny, or the golden star -- stands on a post with
// its points on a plaque.
import * as THREE from './lib/three.js';
import { BALL_R } from './model.js';

const mats = new Map();
// One material per colour (and finish), shared by everything that colour.
export function mat(color, { shiny = false, glow = 0 } = {}) {
  const key = `${color}|${shiny}|${glow}`;
  if (!mats.has(key)) {
    const opts = { color };
    if (glow) {
      opts.emissive = color;
      opts.emissiveIntensity = glow;
    }
    mats.set(key, shiny ? new THREE.MeshPhongMaterial({ ...opts, shininess: 70, specular: 0x555555 }) : new THREE.MeshLambertMaterial(opts));
  }
  return mats.get(key);
}

const geos = new Map();
const geo = (key, make) => {
  if (!geos.has(key)) geos.set(key, make());
  return geos.get(key);
};
const sphere = (r, w = 16, h = 12) => geo(`s${r}|${w}`, () => new THREE.SphereGeometry(r, w, h));

function mesh(g, m, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  return o;
}

// Two eyes, looking out of the front (+z): white, with black pupils.
function eyes(group, { x, y, z, r = 0.045, gap = 0 }) {
  const white = mat('#ffffff', { shiny: true });
  const black = mat('#1b1b2f', { shiny: true });
  const pupils = [];
  for (const s of [-1, 1]) {
    group.add(mesh(sphere(r), white, s * x, y, z));
    const p = mesh(sphere(r * 0.5, 10, 8), black, s * x, y + r * 0.1, z + r * 0.72 + gap);
    group.add(p);
    pupils.push(p);
  }
  return pupils;
}

function smile(group, { y, z, r = 0.05, tube = 0.012, color = '#5a1e1e', tilt = -0.25 }) {
  const g = geo(`smile${r}|${tube}`, () => new THREE.TorusGeometry(r, tube, 6, 14, Math.PI));
  const m = mesh(g, mat(color), 0, y, z);
  m.rotation.set(tilt, 0, Math.PI);
  group.add(m);
  return m;
}

// ------------------------------------------------------------- the buddies

export const BUDDY_COLORS = ['#ff4d6d', '#4cc9f0', '#80ed99', '#ffb703', '#b388ff', '#ff8fab', '#06d6a0', '#f77f00', '#4361ee', '#ffd60a'];

// A ball buddy, facing +z (you). userData holds the parts that move.
export function buddy(color) {
  const r = BALL_R;
  const g = new THREE.Group();
  const body = mesh(sphere(r, 24, 18), mat(color, { shiny: true }));
  g.add(body);
  const pupils = eyes(g, { x: 0.055, y: 0.045, z: r * 0.84, r: 0.044 });
  const mouth = smile(g, { y: -0.035, z: r * 0.9, r: 0.05 });
  for (const s of [-1, 1]) g.add(mesh(sphere(0.026, 10, 8), mat('#ff99aa'), s * 0.1, -0.02, r * 0.78).translateZ(0));
  // White gloves at the sides; shoes underneath.
  const hands = [-1, 1].map((s) => {
    const h = mesh(sphere(0.046, 12, 10), mat('#ffffff', { shiny: true }), s * (r + 0.035), -0.01, 0.01);
    g.add(h);
    return h;
  });
  const feet = [-1, 1].map((s) => {
    const f = mesh(sphere(0.05, 12, 10), mat('#ff6b35', { shiny: true }), s * 0.065, -r - 0.012, 0.03);
    f.scale.set(1, 0.6, 1.5);
    g.add(f);
    return f;
  });
  // (A tuft of hair on top: a little different, each one.)
  const tuft = mesh(geo('tuft', () => new THREE.ConeGeometry(0.03, 0.08, 8)), mat(color, { shiny: true }), 0.01, r + 0.02, 0);
  tuft.rotation.z = -0.4;
  g.add(tuft);
  g.userData = { body, pupils, mouth, hands, feet, home: { hands: hands.map((h) => h.position.clone()), feet: feet.map((f) => f.position.clone()) } };
  return g;
}

// Moves a buddy's hands and feet (and bounces it): 'idle' (bouncing on the
// spot), 'run', 'hop', 'pouch' (excited, waving), 'fly' (arms up, wheee).
export function pose(b, mode, t) {
  const { hands, feet, home, mouth } = b.userData;
  const set = (o, base, dx, dy, dz) => o.position.set(base.x + dx, base.y + dy, base.z + dz);
  let lift = 0;
  if (mode === 'run') {
    const s = Math.sin(t * 18);
    feet.forEach((f, k) => set(f, home.feet[k], 0, Math.max(0, (k ? s : -s)) * 0.04, (k ? s : -s) * 0.06));
    hands.forEach((h, k) => set(h, home.hands[k], 0, 0.02, (k ? -s : s) * 0.06));
    lift = Math.abs(Math.sin(t * 18)) * 0.035;
  } else if (mode === 'fly' || mode === 'hop') {
    hands.forEach((h, k) => set(h, home.hands[k], (k ? 1 : -1) * 0.03, 0.12 + Math.sin(t * 30 + k) * 0.015, 0));
    feet.forEach((f, k) => set(f, home.feet[k], (k ? 1 : -1) * 0.03, -0.015, Math.sin(t * 25 + k * 2) * 0.03));
  } else if (mode === 'pouch') {
    hands.forEach((h, k) => set(h, home.hands[k], 0, 0.06 + Math.sin(t * 9 + k * Math.PI) * 0.05, 0.03));
    feet.forEach((f, k) => set(f, home.feet[k], 0, 0, 0));
  } else {
    const s = Math.sin(t * 5);
    hands.forEach((h, k) => set(h, home.hands[k], 0, (k ? s : -s) * 0.015, 0));
    feet.forEach((f, k) => set(f, home.feet[k], 0, 0, 0));
    lift = Math.max(0, Math.sin(t * 5)) * 0.03;
  }
  // (Mouth open in an O while flying.)
  mouth.scale.set(1, mode === 'fly' ? 2.2 : 1, 1);
  return lift;
}

// ------------------------------------------------------------- the figures

// Each kind: how to build it (facing +z, standing from y = 0 up), whether it
// travels side-on (turned to face the way it's going), and its size for the
// physics (half extents, its middle `cy` up).
const FIG = {
  duck: { side: true, half: [0.27, 0.22, 0.15], cy: 0.25, build(g) {
    const yellow = mat('#ffd60a', { shiny: true });
    const b = mesh(sphere(0.2), yellow, -0.03, 0.16, 0);
    b.scale.set(1.35, 0.85, 0.85);
    g.add(b);
    g.add(mesh(sphere(0.13), yellow, 0.14, 0.37, 0));
    const beak = mesh(geo('beak', () => new THREE.ConeGeometry(0.06, 0.14, 10)), mat('#ff7b00'), 0.3, 0.35, 0);
    beak.rotation.z = -Math.PI / 2;
    beak.scale.set(1, 1, 0.55);
    g.add(beak);
    const tail = mesh(geo('dtail', () => new THREE.ConeGeometry(0.07, 0.16, 8)), yellow, -0.3, 0.24, 0);
    tail.rotation.z = 0.9;
    g.add(tail);
    const wing = mesh(sphere(0.1), mat('#ffc300', { shiny: true }), -0.04, 0.17, 0.13);
    wing.scale.set(1.3, 0.7, 0.4);
    g.add(wing);
    for (const s of [-1, 1]) {
      g.add(mesh(sphere(0.035), mat('#ffffff'), 0.2, 0.42, s * 0.09));
      g.add(mesh(sphere(0.019), mat('#1b1b2f'), 0.225, 0.425, s * 0.105));
    }
  } },
  star: { half: [0.3, 0.29, 0.08], cy: 0.29, build(g, gold) {
    const shape = new THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const a = Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 ? 0.13 : 0.3;
      (k ? shape.lineTo : shape.moveTo).call(shape, Math.cos(a) * r, Math.sin(a) * r);
    }
    const g3 = geo('star', () => new THREE.ExtrudeGeometry(shape, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2 }));
    const s = mesh(g3, gold ? mat('#ffcc00', { shiny: true, glow: 0.35 }) : mat('#ff9e00', { shiny: true }), 0, 0.29, -0.04);
    g.add(s);
    eyes(g, { x: 0.06, y: 0.32, z: 0.07, r: 0.04 });
    smile(g, { y: 0.25, z: 0.07, r: 0.045, tube: 0.011 });
  } },
  ghost: { half: [0.22, 0.29, 0.2], cy: 0.29, build(g) {
    const white = mat('#f4f1ff', { shiny: true });
    g.add(mesh(sphere(0.2, 20, 14), white, 0, 0.36, 0));
    g.add(mesh(geo('gbody', () => new THREE.CylinderGeometry(0.2, 0.22, 0.24, 20, 1, true)), white, 0, 0.18, 0));
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      g.add(mesh(sphere(0.06, 10, 8), white, Math.cos(a) * 0.16, 0.06, Math.sin(a) * 0.16));
    }
    for (const s of [-1, 1]) {
      const e = mesh(sphere(0.035), mat('#1b1b2f', { shiny: true }), s * 0.07, 0.4, 0.18);
      e.scale.set(1, 1.5, 0.6);
      g.add(e);
    }
    const o = mesh(sphere(0.035), mat('#1b1b2f'), 0, 0.29, 0.19);
    o.scale.set(1, 1.3, 0.5);
    g.add(o);
    for (const s of [-1, 1]) g.add(mesh(sphere(0.05, 10, 8), white, s * 0.22, 0.25, 0.04));
  } },
  rocket: { half: [0.2, 0.33, 0.14], cy: 0.33, build(g) {
    g.add(mesh(geo('rbody', () => new THREE.CylinderGeometry(0.11, 0.12, 0.38, 18)), mat('#ef233c', { shiny: true }), 0, 0.27, 0));
    g.add(mesh(geo('rnose', () => new THREE.ConeGeometry(0.11, 0.2, 18)), mat('#edf2f4', { shiny: true }), 0, 0.56, 0));
    const win = mesh(geo('rwin', () => new THREE.CircleGeometry(0.06, 18)), mat('#4cc9f0', { shiny: true, glow: 0.3 }), 0, 0.33, 0.121);
    g.add(win);
    g.add(mesh(geo('rwinr', () => new THREE.TorusGeometry(0.06, 0.012, 6, 18)), mat('#edf2f4'), 0, 0.33, 0.12));
    for (let k = 0; k < 3; k++) {
      const f = mesh(geo('rfin', () => new THREE.BoxGeometry(0.02, 0.14, 0.12)), mat('#2b2d42', { shiny: true }), 0, 0.12, 0);
      f.rotation.y = (k * Math.PI * 2) / 3 + Math.PI / 2;
      f.translateZ(0.13);
      g.add(f);
    }
    const flame = mesh(geo('flame', () => new THREE.ConeGeometry(0.07, 0.14, 12)), mat('#ffb703', { glow: 0.8 }), 0, 0.02, 0);
    flame.rotation.x = Math.PI;
    g.add(flame);
    g.userData.flame = flame;
  } },
  frog: { half: [0.26, 0.22, 0.2], cy: 0.2, build(g) {
    const green = mat('#38b000', { shiny: true });
    const b = mesh(sphere(0.21, 20, 14), green, 0, 0.18, 0);
    b.scale.set(1.25, 0.8, 1);
    g.add(b);
    for (const s of [-1, 1]) {
      g.add(mesh(sphere(0.075), green, s * 0.11, 0.33, 0.05));
      g.add(mesh(sphere(0.05), mat('#ffffff', { shiny: true }), s * 0.11, 0.35, 0.1));
      g.add(mesh(sphere(0.026), mat('#1b1b2f'), s * 0.11, 0.355, 0.145));
      const leg = mesh(sphere(0.07), green, s * 0.18, 0.04, 0.1);
      leg.scale.set(1.2, 0.5, 1.1);
      g.add(leg);
    }
    smile(g, { y: 0.17, z: 0.19, r: 0.1, tube: 0.014, color: '#9d0208', tilt: -0.5 });
  } },
  owl: { half: [0.22, 0.3, 0.18], cy: 0.3, build(g) {
    const brown = mat('#8d5524', { shiny: true });
    const b = mesh(sphere(0.2, 20, 14), brown, 0, 0.28, 0);
    b.scale.set(1, 1.3, 0.9);
    g.add(b);
    const belly = mesh(sphere(0.14), mat('#e8c39e'), 0, 0.22, 0.08);
    belly.scale.set(1, 1.2, 0.6);
    g.add(belly);
    for (const s of [-1, 1]) {
      g.add(mesh(sphere(0.075), mat('#ffffff', { shiny: true }), s * 0.08, 0.38, 0.12));
      g.add(mesh(sphere(0.04), mat('#1b1b2f', { shiny: true }), s * 0.08, 0.385, 0.175));
      const ear = mesh(geo('ear', () => new THREE.ConeGeometry(0.05, 0.12, 8)), brown, s * 0.13, 0.55, 0);
      ear.rotation.z = -s * 0.35;
      g.add(ear);
    }
    const beak = mesh(geo('obeak', () => new THREE.ConeGeometry(0.03, 0.08, 8)), mat('#ffb703'), 0, 0.31, 0.18);
    beak.rotation.x = Math.PI / 2 + 0.6;
    g.add(beak);
  } },
  fish: { side: true, half: [0.3, 0.17, 0.12], cy: 0.22, build(g) {
    const orange = mat('#ff7b00', { shiny: true });
    const b = mesh(sphere(0.18, 20, 14), orange, 0.02, 0.22, 0);
    b.scale.set(1.4, 0.95, 0.6);
    g.add(b);
    const tail = mesh(geo('ftail', () => new THREE.ConeGeometry(0.13, 0.18, 4)), mat('#ffb703', { shiny: true }), -0.3, 0.22, 0);
    tail.rotation.z = -Math.PI / 2;
    tail.scale.set(1, 1, 0.35);
    g.add(tail);
    const fin = mesh(geo('ffin', () => new THREE.ConeGeometry(0.07, 0.12, 4)), mat('#ffb703', { shiny: true }), 0, 0.39, 0);
    fin.scale.set(1, 1, 0.3);
    g.add(fin);
    for (const s of [-1, 1]) {
      g.add(mesh(sphere(0.04), mat('#ffffff', { shiny: true }), 0.15, 0.26, s * 0.08));
      g.add(mesh(sphere(0.022), mat('#1b1b2f'), 0.17, 0.265, s * 0.1));
    }
    for (let k = 0; k < 3; k++) g.add(mesh(sphere(0.03, 8, 6), mat('#ffffff'), -0.08 + k * 0.08, 0.2 - k * 0.02, 0.1));
  } },
  bunny: { half: [0.2, 0.34, 0.16], cy: 0.32, build(g) {
    const white = mat('#fff0f6', { shiny: true });
    const b = mesh(sphere(0.16, 20, 14), white, 0, 0.14, 0);
    b.scale.set(1, 0.9, 0.9);
    g.add(b);
    g.add(mesh(sphere(0.14, 20, 14), white, 0, 0.36, 0.02));
    for (const s of [-1, 1]) {
      const ear = mesh(sphere(0.05), white, s * 0.06, 0.58, 0);
      ear.scale.set(0.8, 2.6, 0.5);
      ear.rotation.z = -s * 0.15;
      g.add(ear);
      const inner = mesh(sphere(0.03), mat('#ff99c8'), s * 0.062, 0.58, 0.02);
      inner.scale.set(0.7, 2.6, 0.4);
      inner.rotation.z = -s * 0.15;
      g.add(inner);
    }
    eyes(g, { x: 0.05, y: 0.4, z: 0.13, r: 0.032 });
    g.add(mesh(sphere(0.025), mat('#ff5d8f', { shiny: true }), 0, 0.34, 0.155));
    for (const s of [-1, 1]) g.add(mesh(sphere(0.05, 10, 8), white, s * 0.08, 0.02, 0.1));
  } },
};
FIG.gold = { ...FIG.star, build: (g) => FIG.star.build(g, true) };

export const isSide = (kind) => !!FIG[kind].side;
// For the physics: the figure's box (half extents), its middle `cy` above
// the top of its post.
export const figureBox = (kind, s = 1) => ({ half: FIG[kind].half.map((h) => h * s), cy: (POST + FIG[kind].cy) * s });

export const POST = 0.16;

const labels = new Map();
// The points on a round plaque: a texture per value, shared.
function plaque(value) {
  if (!labels.has(value)) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    x.fillStyle = value >= 100 ? '#ffd60a' : '#fff8e7';
    x.beginPath();
    x.arc(64, 64, 60, 0, Math.PI * 2);
    x.fill();
    x.lineWidth = 8;
    x.strokeStyle = value >= 100 ? '#d00000' : '#e63946';
    x.stroke();
    x.fillStyle = '#d00000';
    x.font = `900 ${value >= 100 ? 50 : 62}px system-ui, sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(String(value), 64, 68);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    labels.set(value, new THREE.MeshBasicMaterial({ map: t }));
  }
  return labels.get(value);
}

// A figure on its post: root.userData.fig is the part that turns to face
// the way it travels (side-on kinds).
export function figure(kind, value) {
  const root = new THREE.Group();
  root.add(mesh(geo('post', () => new THREE.CylinderGeometry(0.03, 0.04, POST, 8)), mat('#6c757d', { shiny: true }), 0, POST / 2, -0.02));
  root.add(mesh(geo('foot', () => new THREE.CylinderGeometry(0.1, 0.12, 0.04, 14)), mat('#495057'), 0, 0.02, -0.02));
  const fig = new THREE.Group();
  fig.position.y = POST;
  FIG[kind].build(fig);
  root.add(fig);
  const p = mesh(geo('plaque', () => new THREE.CircleGeometry(0.11, 24)), plaque(value), 0, 0.1, 0.09);
  root.add(p);
  root.userData = { fig, kind, flame: fig.userData.flame };
  return root;
}
