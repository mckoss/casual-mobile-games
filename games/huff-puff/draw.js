// Huff & Puff's pictures: the country round about, the pieces (each drawn as
// what it's made of, with a glow for how hard it's working), the pigs in
// their hard hats, the wolf, the cart and the weather. World in metres, y up;
// a View turns that into pixels.
import { MATS } from './model.js';

const TAU = Math.PI * 2;

export class View {
  constructor() {
    this.x0 = 0; // world x at the screen's left
    this.y0 = -1; // world y at the screen's bottom
    this.s = 40; // pixels a metre
    this.W = 1;
    this.H = 1;
  }
  sx(x) { return (x - this.x0) * this.s; }
  sy(y) { return this.H - (y - this.y0) * this.s; }
  wx(px) { return px / this.s + this.x0; }
  wy(py) { return (this.H - py) / this.s + this.y0; }
}

// The same "random" number for the same k every time (no flicker).
const rnd = (k) => {
  const v = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// ---------------------------------------------------------------- scenery

export const SCENES = {
  meadow: { sky: ['#59b7ea', '#bfe8f4', '#fdf3d3'], far: '#9ccfa8', mid: '#74b86b', grass: '#5aa33f', lip: '#7cc653', soil: '#8a5a37', deep: '#6d4529', sun: '#fff3b8' },
  river: { sky: ['#4aa3df', '#a9dcf0', '#eef8ee'], far: '#8fb9cf', mid: '#5f9f86', grass: '#4d9a4a', lip: '#79c25a', soil: '#7d6250', deep: '#5e4839', sun: '#fff8d2' },
  hills: { sky: ['#ff9e6d', '#ffcf8f', '#fff0c9'], far: '#c98f9b', mid: '#9a7bA0', grass: '#6f9450', lip: '#9cbf5f', soil: '#8b5a4a', deep: '#6b4338', sun: '#fff1b0' },
  dusk: { sky: ['#31346e', '#7d5a96', '#f0a58f'], far: '#5a4f86', mid: '#43406f', grass: '#3f6f58', lip: '#5f9a69', soil: '#5d4552', deep: '#453340', sun: '#f2eedd', night: true },
};
export const sceneOf = (L) => SCENES[['meadow', 'river', 'hills', 'dusk'][Math.max(0, [1, 9, 17, 23].filter((n) => n <= L.n).length - 1)]];

function cloud(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.arc(x + r * 1.1, y - r * 0.45, r * 1.15, 0, TAU);
  g.arc(x + r * 2.3, y, r * 0.9, 0, TAU);
  g.rect(x, y, r * 2.3, r * 0.9);
  g.fill();
}

export function sky(g, v, S, t, wind = 0) {
  const { W, H } = v;
  const base = v.sy(0);
  const gr = g.createLinearGradient(0, 0, 0, Math.max(1, base));
  gr.addColorStop(0, S.sky[0]);
  gr.addColorStop(0.6, S.sky[1]);
  gr.addColorStop(1, S.sky[2]);
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  if (S.night) {
    g.fillStyle = '#ffffff';
    for (let k = 0; k < 40; k++) {
      g.globalAlpha = 0.35 + 0.35 * Math.sin(t * (1 + rnd(k)) + k * 2);
      g.fillRect(rnd(k) * W, rnd(k + 70) * H * 0.42, 2, 2);
    }
  }
  g.fillStyle = S.sun;
  g.globalAlpha = S.night ? 0.14 : 0.35;
  g.beginPath();
  g.arc(W * 0.8, H * 0.17, Math.min(W, H) * 0.12, 0, TAU);
  g.fill();
  g.globalAlpha = 1;
  g.beginPath();
  const R = Math.min(W, H) * (S.night ? 0.06 : 0.08);
  g.arc(W * 0.8, H * 0.17, R, 0, TAU);
  g.fill();
  if (S.night) {
    g.fillStyle = 'rgba(150, 140, 160, 0.35)';
    for (const [x, y, r] of [[-0.35, -0.2, 0.22], [0.25, 0.3, 0.28], [0.3, -0.4, 0.13]]) {
      g.beginPath();
      g.arc(W * 0.8 + x * R, H * 0.17 + y * R, r * R, 0, TAU);
      g.fill();
    }
  }
  g.fillStyle = S.night ? 'rgba(214,205,232,0.45)' : 'rgba(255,255,255,0.82)';
  const span = W + 260;
  for (let k = 0; k < 4; k++) {
    const x = ((((k * 173 + t * (5 + k) + wind) % span) + span) % span) - 160;
    cloud(g, x, H * (0.09 + 0.085 * k), (11 + rnd(k) * 9) * Math.min(1, W / 300));
  }
  // Hills, far and near.
  const hill = (color, up, len, off) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) {
      const u = (x + off) / len;
      g.lineTo(x, base - up * (0.55 + 0.3 * Math.sin(u) + 0.15 * Math.sin(u * 2.3 + 1)));
    }
    g.lineTo(W, H);
    g.fill();
  };
  hill(S.far, Math.min(150, H * 0.24), 95, 40);
  hill(S.mid, Math.min(80, H * 0.13), 62, 220);
}

function soilPath(g, v, L) {
  const { W, H } = v;
  g.beginPath();
  g.moveTo(-2, H + 2);
  if (!L.gap) {
    g.lineTo(-2, v.sy(0));
    g.lineTo(W + 2, v.sy(0));
  } else {
    const [x0, x1, deep] = L.gap;
    const bed = v.sy(-deep - 0.35);
    g.lineTo(-2, v.sy(0));
    g.lineTo(v.sx(x0), v.sy(0));
    g.lineTo(v.sx(x0), v.sy(-deep * 0.6));
    g.quadraticCurveTo(v.sx(x0) + 2, bed, v.sx(x0 + 0.5), bed);
    g.lineTo(v.sx(x1 - 0.5), bed);
    g.quadraticCurveTo(v.sx(x1) - 2, bed, v.sx(x1), v.sy(-deep * 0.6));
    g.lineTo(v.sx(x1), v.sy(0));
    g.lineTo(W + 2, v.sy(0));
  }
  g.lineTo(W + 2, H + 2);
  g.closePath();
}

// The river, behind the pieces; the ground, and what stands in it.
export function ground(g, v, L, S, t) {
  const { W, H, s } = v;
  if (L.gap) {
    const [x0, x1, deep] = L.gap;
    const top = v.sy(-deep + 0.15);
    // (The far bank, in shadow.)
    const back = g.createLinearGradient(0, v.sy(0), 0, top);
    back.addColorStop(0, 'rgba(120, 104, 98, 0.55)');
    back.addColorStop(1, 'rgba(84, 72, 76, 0.95)');
    g.fillStyle = back;
    g.fillRect(v.sx(x0), v.sy(0) + s * 0.2, (x1 - x0) * s, H);
    const gr = g.createLinearGradient(0, top, 0, v.sy(-deep - 0.4));
    gr.addColorStop(0, '#4fb5d8');
    gr.addColorStop(1, '#23769f');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(v.sx(x0), H);
    for (let x = v.sx(x0); x <= v.sx(x1) + 6; x += 6) g.lineTo(x, top + Math.sin(x * 0.06 + t * 1.8) * 1.6);
    g.lineTo(v.sx(x1), H);
    g.fill();
    if (L.boats) {
      const wide = x1 - x0;
      const bx = x0 + 0.7 + ((Math.sin(t * 0.12) + 1) / 2) * (wide - 1.4);
      boat(g, v, bx, -deep + 0.12 + Math.sin(t * 1.4) * 0.03);
    }
  }
  soilPath(g, v, L);
  g.fillStyle = S.soil;
  g.fill();
  g.save();
  soilPath(g, v, L);
  g.clip();
  // Layers, and stones in them.
  g.fillStyle = S.deep;
  g.beginPath();
  g.moveTo(-2, H + 2);
  for (let x = -2; x <= W + 12; x += 12) g.lineTo(x, v.sy(-1.55) + Math.sin(x * 0.025 + 1) * 7);
  g.lineTo(W + 2, H + 2);
  g.fill();
  for (let k = 0; k < 26; k++) {
    const x = (rnd(k) * 16 - 3);
    const y = -0.5 - rnd(k + 50) * 5;
    g.fillStyle = k % 3 ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.12)';
    g.beginPath();
    g.ellipse(v.sx(x), v.sy(y), s * (0.1 + rnd(k + 9) * 0.12), s * (0.06 + rnd(k + 19) * 0.07), rnd(k) * 3, 0, TAU);
    g.fill();
  }
  g.restore();
  // Grass along the top.
  const strip = (a, b) => {
    g.fillStyle = S.grass;
    g.fillRect(a, v.sy(0), b - a, s * 0.2);
    g.fillStyle = S.lip;
    g.fillRect(a, v.sy(0), b - a, s * 0.08);
    g.strokeStyle = S.lip;
    g.lineWidth = Math.max(1, s * 0.035);
    g.beginPath();
    for (let x = Math.floor(v.wx(a) * 3) / 3; x < v.wx(b); x += 1 / 3) {
      const px = v.sx(x + rnd(x * 7) * 0.2);
      if (px < a + 3 || px > b - 3) continue;
      const h = s * (0.07 + rnd(x * 3 + 2) * 0.09);
      g.moveTo(px, v.sy(0) + 1);
      g.lineTo(px + h * 0.3, v.sy(0) - h);
    }
    g.stroke();
  };
  if (!L.gap) strip(-2, W + 2);
  else {
    strip(-2, v.sx(L.gap[0]));
    strip(v.sx(L.gap[1]), W + 2);
    // Rocks in the river, to build on.
    for (let k = 0; k < (L.rock?.length || 0); k += 2) rock(g, v, L.rock[k], L.rock[k + 1], L.gap[2]);
    // Tall posts on the banks.
    if (L.cliffs) for (const x of [L.gap[0], L.gap[1]]) mast(g, v, x, L.cliffs);
  }
}

function rock(g, v, x, y, deep) {
  const { s } = v;
  g.fillStyle = '#7c8088';
  g.beginPath();
  g.moveTo(v.sx(x - 0.75), v.sy(-deep - 0.5));
  g.lineTo(v.sx(x - 0.5), v.sy(y - 0.35));
  g.lineTo(v.sx(x - 0.28), v.sy(y) + 1);
  g.lineTo(v.sx(x + 0.3), v.sy(y) + 1);
  g.lineTo(v.sx(x + 0.55), v.sy(y - 0.5));
  g.lineTo(v.sx(x + 0.8), v.sy(-deep - 0.5));
  g.fill();
  g.fillStyle = '#a2a7af';
  g.beginPath();
  g.moveTo(v.sx(x - 0.28), v.sy(y) + 1);
  g.lineTo(v.sx(x + 0.3), v.sy(y) + 1);
  g.lineTo(v.sx(x + 0.05), v.sy(y - 0.3));
  g.lineTo(v.sx(x - 0.5), v.sy(y - 0.35));
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = Math.max(1, s * 0.05);
  g.beginPath();
  g.ellipse(v.sx(x), v.sy(-deep + 0.13), s * 0.85, s * 0.08, 0, 0, TAU);
  g.stroke();
}

function mast(g, v, x, top) {
  const { s } = v;
  const w = s * 0.26;
  g.fillStyle = '#6b4a34';
  g.fillRect(v.sx(x) - w / 2, v.sy(top) - s * 0.1, w, (top + 0.1) * s);
  g.fillStyle = '#8c6547';
  g.fillRect(v.sx(x) - w / 2, v.sy(top) - s * 0.1, w * 0.35, (top + 0.1) * s);
  g.fillStyle = '#c94f3d';
  g.fillRect(v.sx(x) - w * 0.7, v.sy(top) - s * 0.2, w * 1.4, s * 0.14);
}

function boat(g, v, x, y) {
  const { s } = v;
  g.save();
  g.translate(v.sx(x), v.sy(y));
  g.scale(s, s);
  g.fillStyle = '#d9534a';
  g.beginPath();
  g.moveTo(-0.42, -0.14);
  g.lineTo(0.42, -0.14);
  g.lineTo(0.28, 0.08);
  g.lineTo(-0.28, 0.08);
  g.fill();
  g.fillStyle = '#fff';
  g.fillRect(-0.36, -0.14, 0.72, 0.05);
  g.fillStyle = '#6b4a34';
  g.fillRect(-0.03, -0.62, 0.05, 0.5);
  g.fillStyle = '#fff7e2';
  g.beginPath();
  g.moveTo(0.05, -0.6);
  g.lineTo(0.05, -0.2);
  g.lineTo(0.34, -0.2);
  g.fill();
  g.restore();
}

// ----------------------------------------------------------------- pieces

// How hard it's working, 0 to 1, as a colour: green, yellow, red.
export function strain(u) {
  const k = Math.max(0, Math.min(1, u));
  const a = k < 0.5 ? [64, 190, 90] : [250, 204, 40];
  const b = k < 0.5 ? [250, 204, 40] : [226, 38, 38];
  const w = k < 0.5 ? k * 2 : (k - 0.5) * 2;
  return `rgb(${a.map((c, i) => Math.round(c + (b[i] - c) * w)).join(',')})`;
}

const WIDE = { straw: 0.17, stick: 0.13, brick: 0.26, rope: 0.06, wall: 0.2, roof: 0.24, beam: 0.17, road: 0.18 };

// One piece from (x0, y0) to (x1, y1) in metres. o: { load (0..1; glows),
// push (squeezed: true), bend (metres, sideways), ghost, alpha, arrows, seed }.
export function piece(g, v, mat, x0, y0, x1, y1, o = {}) {
  const { s } = v;
  const ax = v.sx(x0);
  const ay = v.sy(y0);
  const len = Math.hypot(x1 - x0, y1 - y0) * s;
  const turn = Math.atan2(v.sy(y1) - ay, v.sx(x1) - ax);
  const w = WIDE[mat] * s;
  const seed = o.seed || 1;
  g.save();
  g.globalAlpha = o.alpha ?? 1;
  g.translate(ax, ay);
  g.rotate(turn);
  g.lineCap = 'round';
  const bend = (o.bend || 0) * s;
  const mid = (off = 0) => {
    g.beginPath();
    g.moveTo(0, off);
    if (bend) g.quadraticCurveTo(len / 2, bend * 2 + off, len, off);
    else g.lineTo(len, off);
  };
  if (o.load != null) {
    g.strokeStyle = strain(o.load);
    g.lineWidth = w + s * 0.17;
    mid();
    g.stroke();
  }
  if (mat === 'rope') {
    g.strokeStyle = '#8f6a3c';
    g.lineWidth = Math.max(3, w * 1.25);
    mid();
    g.stroke();
    g.strokeStyle = '#ecd09a';
    g.lineWidth = Math.max(1.6, w * 0.7);
    g.setLineDash([s * 0.09, s * 0.06]);
    mid();
    g.stroke();
    g.setLineDash([]);
  } else if (mat === 'straw') {
    g.strokeStyle = '#c99a2c';
    g.lineWidth = w;
    g.lineCap = 'butt';
    mid();
    g.stroke();
    g.lineWidth = Math.max(1, s * 0.03);
    for (let k = 0; k < 5; k++) {
      g.strokeStyle = k % 2 ? '#ffe48a' : '#f0c64e';
      mid((k - 2) * w * 0.21);
      g.stroke();
    }
    // Ends sticking out, and a tie round every bundle.
    g.strokeStyle = '#f0c64e';
    g.beginPath();
    for (let k = 0; k < 4; k++) {
      g.moveTo(0, (k - 1.5) * w * 0.22);
      g.lineTo(-s * 0.07, (k - 1.5) * w * 0.4);
      g.moveTo(len, (k - 1.5) * w * 0.22);
      g.lineTo(len + s * 0.07, (k - 1.5) * w * 0.4);
    }
    g.stroke();
    g.fillStyle = '#c5533c';
    const ties = Math.max(1, Math.round(len / s / 0.7));
    for (let k = 0; k < ties; k++) {
      const u = (k + 0.5) / ties;
      const dy = bend * 4 * u * (1 - u);
      g.fillRect(u * len - s * 0.025, dy - w * 0.58, s * 0.05, w * 1.16);
    }
  } else if (mat === 'brick') {
    g.fillStyle = '#eadbc8';
    g.fillRect(0, -w / 2, len, w);
    const n = Math.max(1, Math.round(len / (s * 0.36)));
    const L = len / n;
    for (let row = 0; row < 2; row++) {
      for (let k = -1; k < n; k++) {
        const a = Math.max(0, (k + (row ? 0.5 : 0)) * L + 1);
        const b = Math.min(len, (k + 1 + (row ? 0.5 : 0)) * L - 1);
        if (b - a < 2) continue;
        g.fillStyle = ['#c4573f', '#b64b36', '#cf6a4c'][Math.floor(rnd(k * 3 + row + seed) * 3)];
        g.fillRect(a, -w / 2 + row * (w / 2) + 1, b - a, w / 2 - 2);
      }
    }
  } else if (mat === 'stick') {
    g.strokeStyle = '#6f452a';
    g.lineWidth = w;
    mid();
    g.stroke();
    g.strokeStyle = '#a06c42';
    g.lineWidth = w * 0.55;
    mid(-w * 0.12);
    g.stroke();
    g.strokeStyle = '#c8935f';
    g.lineWidth = Math.max(1, w * 0.13);
    mid(-w * 0.26);
    g.stroke();
    g.fillStyle = '#6f452a';
    for (let k = 0; k < len / s; k++) {
      const u = Math.min(0.92, (k + 0.3 + rnd(k + seed) * 0.4) / Math.max(1, len / s));
      g.beginPath();
      g.ellipse(u * len, bend * 4 * u * (1 - u), w * 0.26, w * 0.17, 0, 0, TAU);
      g.fill();
    }
  } else {
    const face = { wall: ['#b5764b', '#d39a68', '#8c5634'], roof: ['#b9852c', '#e2b34d', '#8f6420'], beam: ['#7e5233', '#a8764b', '#5d3a22'], road: ['#6b6f7a', '#9ba0ac', '#494d57'] }[mat];
    g.lineCap = 'butt';
    g.fillStyle = face[0];
    g.fillRect(-s * 0.03, -w / 2, len + s * 0.06, w);
    g.fillStyle = face[1];
    g.fillRect(-s * 0.03, -w / 2, len + s * 0.06, w * 0.4);
    g.strokeStyle = face[2];
    g.lineWidth = Math.max(1, s * 0.03);
    g.beginPath();
    const step = mat === 'roof' ? 0.16 : mat === 'road' ? 0.25 : 0.34;
    for (let x = step * s; x < len - 2; x += step * s) {
      g.moveTo(x, -w / 2);
      g.lineTo(x + (mat === 'roof' ? s * 0.06 : 0), w / 2);
    }
    g.stroke();
  }
  if (o.arrows && o.load > 0.2 && len > s * 0.8) {
    // →← squeezed, ←→ pulled.
    const u = 0.5;
    const cy = bend * 4 * u * (1 - u);
    const k = s * 0.13;
    g.translate(len / 2, cy);
    g.fillStyle = 'rgba(20,22,50,0.82)';
    g.beginPath();
    g.roundRect(-k * 2.5, -k * 1.05, k * 5, k * 2.1, k);
    g.fill();
    g.fillStyle = '#fff';
    for (const side of [-1, 1]) {
      const d = o.push ? -side : side; // which way the head points
      const tip = side * k * 1.25 + d * k * 0.75;
      g.beginPath();
      g.moveTo(tip, 0);
      g.lineTo(tip - d * k * 1.1, -k * 0.7);
      g.lineTo(tip - d * k * 1.1, k * 0.7);
      g.fill();
    }
  }
  g.restore();
}

export function joint(g, v, x, y, kind = 'pin', r = 0.11) {
  const { s } = v;
  const X = v.sx(x);
  const Y = v.sy(y);
  if (kind === 'anchor') {
    g.fillStyle = '#565b66';
    g.beginPath();
    g.moveTo(X - s * 0.24, Y + s * 0.2);
    g.lineTo(X - s * 0.13, Y - s * 0.09);
    g.lineTo(X + s * 0.13, Y - s * 0.09);
    g.lineTo(X + s * 0.24, Y + s * 0.2);
    g.fill();
    g.fillStyle = '#878d99';
    g.fillRect(X - s * 0.24, Y + s * 0.12, s * 0.48, s * 0.09);
  }
  g.fillStyle = '#30334f';
  g.beginPath();
  g.arc(X, Y, s * r, 0, TAU);
  g.fill();
  g.fillStyle = kind === 'anchor' ? '#ffd166' : '#eef0f7';
  g.beginPath();
  g.arc(X, Y, s * r * 0.58, 0, TAU);
  g.fill();
}

// ------------------------------------------------------------- characters

const HATS = ['#ffc93c', '#e8483f', '#3f8ae0'];

// A pig, standing with her feet at (x, y). o: { who, mood ('happy',
// 'worried', 'cheer'), tilt, t, size, face (1 or -1), balloon }.
export function pig(g, v, x, y, o = {}) {
  const { s } = v;
  const { who = 0, mood = 'happy', t = 0, size = 0.95, face = 1 } = o;
  const k = (s * size) / 100; // (drawn 100 high)
  const hop = mood === 'cheer' ? Math.abs(Math.sin(t * 7 + who)) * 16 : 0;
  const jit = mood === 'worried' ? Math.sin(t * 38 + who) * 1.4 : 0;
  g.save();
  g.translate(v.sx(x) + jit * k, v.sy(y));
  g.rotate(o.tilt || 0);
  if (o.balloon) {
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = Math.max(1, 2 * k);
    g.beginPath();
    g.moveTo(0, -80 * k);
    g.quadraticCurveTo(10 * k, -110 * k, 0, -135 * k);
    g.stroke();
    g.fillStyle = HATS[(who + 1) % 3];
    g.beginPath();
    g.ellipse(0, -172 * k, 31 * k, 38 * k, 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath();
    g.ellipse(-11 * k, -186 * k, 7 * k, 11 * k, 0.4, 0, TAU);
    g.fill();
  }
  g.scale(k * face, k);
  g.translate(0, -hop);
  g.lineCap = 'round';
  // Tail, legs.
  g.strokeStyle = '#e98a9c';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(-31, -34, 5, 0.5, 5.6);
  g.stroke();
  g.fillStyle = '#e58799';
  g.fillRect(-19, -14, 13, 14);
  g.fillRect(6, -14, 13, 14);
  g.fillStyle = '#7a4a55';
  g.fillRect(-19, -5, 13, 5);
  g.fillRect(6, -5, 13, 5);
  // Body, dungarees.
  g.fillStyle = '#f7a8b8';
  g.beginPath();
  g.ellipse(0, -33, 28, 25, 0, 0, TAU);
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = ['#3d6fb6', '#3a8f6b', '#8a5cab'][who % 3];
  g.fillRect(-32, -31, 64, 30);
  g.fillRect(-13, -45, 26, 18);
  g.restore();
  g.fillStyle = '#ffe08a';
  g.beginPath();
  g.arc(-9, -40, 2.6, 0, TAU);
  g.arc(9, -40, 2.6, 0, TAU);
  g.fill();
  // Arms: up for a cheer, to the mouth when worried.
  g.strokeStyle = '#f7a8b8';
  g.lineWidth = 9;
  g.beginPath();
  if (mood === 'cheer') {
    g.moveTo(-22, -42);
    g.lineTo(-36, -62);
    g.moveTo(22, -42);
    g.lineTo(36, -62);
  } else if (mood === 'worried') {
    g.moveTo(-22, -40);
    g.lineTo(-12, -52);
    g.moveTo(22, -40);
    g.lineTo(26, -52);
  } else {
    g.moveTo(-24, -40);
    g.lineTo(-31, -26);
    g.moveTo(24, -40);
    g.lineTo(31, -28);
  }
  g.stroke();
  // Head.
  g.fillStyle = '#f7a8b8';
  g.beginPath();
  g.ellipse(4, -67, 25, 22, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#e98a9c';
  g.beginPath();
  g.moveTo(-18, -76);
  g.lineTo(-25, -92);
  g.lineTo(-6, -86);
  g.fill();
  g.beginPath();
  g.moveTo(26, -78);
  g.lineTo(34, -92);
  g.lineTo(14, -88);
  g.fill();
  // Hard hat.
  g.fillStyle = HATS[who % 3];
  g.beginPath();
  g.arc(4, -79, 21, Math.PI, 0);
  g.fill();
  g.beginPath();
  g.roundRect(-21, -81, 52, 6, 3);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.4)';
  g.fillRect(1, -99, 6, 18);
  // Face.
  g.fillStyle = '#fff';
  if (mood === 'worried') {
    g.beginPath();
    g.arc(0, -68, 5.5, 0, TAU);
    g.arc(17, -68, 5.5, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#2b2233';
  if (mood === 'cheer') {
    g.strokeStyle = '#2b2233';
    g.lineWidth = 2.6;
    g.beginPath();
    g.arc(0, -66, 4, Math.PI, 0);
    g.moveTo(21, -66);
    g.arc(17, -66, 4, 0, Math.PI, true);
    g.stroke();
  } else {
    g.beginPath();
    g.arc(0, -68, 2.9, 0, TAU);
    g.arc(17, -68, 2.9, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#ee8fa2';
  g.beginPath();
  g.ellipse(11, -58, 10, 7, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#b75f73';
  g.beginPath();
  g.ellipse(8, -58, 1.8, 2.8, 0, 0, TAU);
  g.ellipse(14.5, -58, 1.8, 2.8, 0, 0, TAU);
  g.fill();
  g.strokeStyle = '#a34e62';
  g.lineWidth = 2;
  g.beginPath();
  if (mood === 'worried') g.arc(10, -46, 3, 0, TAU);
  else g.arc(10, -52, 6, 0.3, Math.PI - 0.3);
  g.stroke();
  g.restore();
}

// The wolf, feet at (x, y), facing `face`. o: { breath 0..1 (chest and cheeks
// full), blow (blowing now), mood ('sly', 'dizzy', 'glad'), t, size, hat
// (0..1: how far it's blown off), stomp 0..1 (a foot up) }.
export function wolf(g, v, x, y, o = {}) {
  const { s } = v;
  const { breath = 0, blow = false, mood = 'sly', t = 0, size = 1.75, face = 1, hat = 0, stomp = 0, walk = 0 } = o;
  const k = (s * size) / 100;
  g.save();
  g.translate(v.sx(x), v.sy(y));
  g.scale(k * face, k);
  const lean = blow ? 0.1 : -0.12 * breath;
  const step = walk ? Math.sin(t * 9) * 7 : 0;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const FUR = '#7d86a8';
  const DARK = '#5f6789';
  const PALE = '#d5d9ea';
  // Tail.
  g.strokeStyle = FUR;
  g.lineWidth = 13;
  g.beginPath();
  g.moveTo(-14, -30);
  g.quadraticCurveTo(-36, -30 + Math.sin(t * 3) * 3, -38, -50 + Math.sin(t * 3) * 5);
  g.stroke();
  g.strokeStyle = PALE;
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(-38, -50 + Math.sin(t * 3) * 5);
  g.lineTo(-37, -56 + Math.sin(t * 3) * 5);
  g.stroke();
  // Legs.
  g.strokeStyle = DARK;
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(-7, -26);
  g.lineTo(-9 - step, -4);
  g.moveTo(8, -26);
  g.lineTo(10 + step + stomp * 6, -4 - stomp * 18);
  g.stroke();
  g.fillStyle = DARK;
  g.beginPath();
  g.ellipse(-6 - step, -3, 10, 4.5, 0, 0, TAU);
  g.ellipse(13 + step + stomp * 6, -3 - stomp * 18, 10, 4.5, 0, 0, TAU);
  g.fill();
  // Leaning back to breathe in, forward to blow.
  g.translate(0, -26);
  g.rotate(lean);
  const chest = 17 + breath * 8;
  g.fillStyle = FUR;
  g.beginPath();
  g.ellipse(0, -16, chest, 23 + breath * 3, 0, 0, TAU);
  g.fill();
  g.fillStyle = PALE;
  g.beginPath();
  g.ellipse(5, -14, chest * 0.62, 17 + breath * 3, 0, 0, TAU);
  g.fill();
  // Arms: on his hips, or thrown back.
  g.strokeStyle = FUR;
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(-10, -30);
  if (blow) g.lineTo(-27, -16);
  else if (breath > 0.1) g.lineTo(-26, -34 - breath * 8);
  else g.quadraticCurveTo(-24, -20, -10, -8);
  g.stroke();
  // Scarf.
  g.fillStyle = '#e0573f';
  g.beginPath();
  g.roundRect(-15, -43, 31, 9, 4);
  g.fill();
  g.save();
  g.translate(-11, -38);
  g.rotate((blow ? -0.3 : 0.5) + Math.sin(t * (blow ? 16 : 3)) * 0.1);
  g.fillRect(-20, -4, 20, 8);
  g.fillStyle = '#ffd166';
  g.fillRect(-20, -4, 4, 8);
  g.fillRect(-12, -4, 3, 8);
  g.restore();
  // Head.
  g.translate(4, -52);
  g.fillStyle = DARK;
  for (const ex of [-13, 1]) {
    g.beginPath();
    g.moveTo(ex, -9);
    g.lineTo(ex + 3, -29);
    g.lineTo(ex + 13, -11);
    g.fill();
  }
  g.fillStyle = FUR;
  g.beginPath();
  g.ellipse(0, 0, 17, 15, 0, 0, TAU);
  g.fill();
  // Muzzle, and cheeks: huge when he's full of air.
  const cheek = 7 + breath * 7;
  g.fillStyle = PALE;
  g.beginPath();
  g.ellipse(9, 5, 9 + cheek * 0.5, cheek, 0, 0, TAU);
  g.fill();
  g.fillStyle = FUR;
  g.beginPath();
  g.moveTo(6, -6);
  g.quadraticCurveTo(24, -8, 33, 0);
  g.quadraticCurveTo(28, 6, 12, 5);
  g.fill();
  g.fillStyle = '#2b2233';
  g.beginPath();
  g.ellipse(33, -1, 4.6, 3.8, 0, 0, TAU);
  g.fill();
  if (blow) {
    g.fillStyle = '#6b2b3c';
    g.beginPath();
    g.ellipse(27, 9, 5, 5.5, 0, 0, TAU);
    g.fill();
  } else {
    g.strokeStyle = '#2b2233';
    g.lineWidth = 1.8;
    g.beginPath();
    if (breath > 0.15) g.arc(27, 7, 2.2, 0, TAU);
    else if (mood === 'dizzy') {
      g.moveTo(14, 9);
      g.quadraticCurveTo(18, 6, 21, 9);
      g.quadraticCurveTo(24, 12, 28, 8);
    } else {
      g.moveTo(13, 8);
      g.quadraticCurveTo(21, 14, 29, 6);
    }
    g.stroke();
    if (mood !== 'dizzy' && breath <= 0.15) {
      g.fillStyle = '#fff';
      g.beginPath();
      g.moveTo(22, 10);
      g.lineTo(24, 14);
      g.lineTo(26, 8.6);
      g.fill();
    }
  }
  // Eyes.
  if (mood === 'dizzy') {
    g.strokeStyle = '#2b2233';
    g.lineWidth = 1.7;
    for (const ex of [-2, 10]) {
      g.beginPath();
      for (let a = 0; a < 9; a += 0.4) {
        const r = a * 0.55;
        g.lineTo(ex + Math.cos(a + t * 5) * r, -5 + Math.sin(a + t * 5) * r);
      }
      g.stroke();
    }
  } else {
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(0, -5, 4.6, 5.4, 0, 0, TAU);
    g.ellipse(11, -5, 4.2, 5, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#2b2233';
    g.beginPath();
    g.arc(1.8, -4.5, 2.3, 0, TAU);
    g.arc(12.6, -4.5, 2.2, 0, TAU);
    g.fill();
    if (mood === 'sly') {
      g.strokeStyle = DARK;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(-6, -13);
      g.lineTo(4, -9.5);
      g.moveTo(18, -12);
      g.lineTo(9, -9.5);
      g.stroke();
    }
  }
  // A little green hat, that doesn't stay on.
  if (hat < 1) {
    g.save();
    g.translate(-1 - hat * 60, -13 - Math.sin(Math.min(1, hat * 1.2) * Math.PI) * 46 + hat * 20);
    g.rotate(-0.18 - hat * 7);
    g.fillStyle = '#3f7d5c';
    g.beginPath();
    g.roundRect(-13, -4, 27, 5, 2.5);
    g.fill();
    g.beginPath();
    g.roundRect(-8, -15, 17, 13, [6, 6, 0, 0]);
    g.fill();
    g.fillStyle = '#ffd166';
    g.fillRect(-8, -6.5, 17, 3);
    g.strokeStyle = '#e0573f';
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(-6, -7);
    g.quadraticCurveTo(-13, -16, -11, -22);
    g.stroke();
    g.restore();
  }
  g.restore();
}

// The cart (or the wolf himself, out to dinner with a pie). c: engine's cart.
export function cart(g, v, c, t, mood = 'happy') {
  const { s } = v;
  g.save();
  g.translate(v.sx(c.x), v.sy(c.y));
  g.rotate(-c.tilt);
  const at = new View();
  Object.assign(at, { s, x0: 0, y0: 0, H: 0, W: 0 });
  const spin = c.x * 4.2;
  const wheel = (x, r) => {
    g.save();
    g.translate(x * s, -r * s);
    g.rotate(spin);
    g.fillStyle = '#4a3020';
    g.beginPath();
    g.arc(0, 0, r * s, 0, TAU);
    g.fill();
    g.fillStyle = '#c8935f';
    g.beginPath();
    g.arc(0, 0, r * s * 0.72, 0, TAU);
    g.fill();
    g.strokeStyle = '#4a3020';
    g.lineWidth = Math.max(1, r * s * 0.18);
    g.beginPath();
    for (let k = 0; k < 3; k++) {
      const a = (k * Math.PI) / 3;
      g.moveTo(Math.cos(a) * r * s * 0.7, Math.sin(a) * r * s * 0.7);
      g.lineTo(-Math.cos(a) * r * s * 0.7, -Math.sin(a) * r * s * 0.7);
    }
    g.stroke();
    g.restore();
  };
  if (c.who === 'wolf') {
    wolf(g, at, -0.1, 0, { t, mood: mood === 'worried' ? 'dizzy' : 'glad', walk: c.fell ? 0 : 1, size: 1.7 });
    // His pie, for the table.
    g.fillStyle = '#e8c98d';
    g.beginPath();
    g.ellipse(0.62 * s, -0.72 * s, 0.3 * s, 0.1 * s, 0, 0, TAU);
    g.fill();
    g.fillStyle = '#c9843e';
    g.beginPath();
    g.ellipse(0.62 * s, -0.77 * s, 0.26 * s, 0.14 * s, 0, Math.PI, 0);
    g.fill();
  } else {
    if (c.who === 'pumpkins') {
      for (const [px, py, r] of [[-0.42, -0.72, 0.27], [0.08, -0.74, 0.3], [0.5, -0.68, 0.24], [-0.16, -1.1, 0.26], [0.3, -1.08, 0.22]]) {
        g.fillStyle = '#e07b22';
        g.beginPath();
        g.ellipse(px * s, py * s, r * s, r * s * 0.84, 0, 0, TAU);
        g.fill();
        g.strokeStyle = '#b85a10';
        g.lineWidth = Math.max(1, s * 0.03);
        g.beginPath();
        g.ellipse(px * s, py * s, r * s * 0.45, r * s * 0.84, 0, 0, TAU);
        g.stroke();
        g.fillStyle = '#4e7d3a';
        g.fillRect((px - 0.03) * s, (py - r - 0.03) * s, 0.07 * s, 0.12 * s);
      }
    } else {
      pig(g, at, -0.36, 0.38, { who: 0, mood, t, size: 0.82 });
      pig(g, at, 0.34, 0.38, { who: 1, mood, t: t + 1, size: 0.82 });
    }
    g.fillStyle = '#c0432f';
    g.beginPath();
    g.roundRect(-0.78 * s, -0.62 * s, 1.56 * s, 0.34 * s, 0.08 * s);
    g.fill();
    g.fillStyle = '#e46a4d';
    g.fillRect(-0.72 * s, -0.58 * s, 1.44 * s, 0.09 * s);
    wheel(-0.45, 0.22);
    wheel(0.45, 0.22);
  }
  g.restore();
}

// A water tank on its beam, across two joints.
export function tank(g, v, a, b, t) {
  const { s } = v;
  const w = Math.hypot(b.x - a.x, b.y - a.y);
  g.save();
  g.translate(v.sx((a.x + b.x) / 2), v.sy((a.y + b.y) / 2));
  g.rotate(-Math.atan2(b.y - a.y, b.x - a.x));
  g.scale(s, s);
  g.fillStyle = '#8c5634';
  g.beginPath();
  g.roundRect(-w / 2 + 0.1, -1.35, w - 0.2, 1.3, 0.08);
  g.fill();
  g.strokeStyle = '#6d4025';
  g.lineWidth = 0.035;
  g.beginPath();
  for (let x = -w / 2 + 0.35; x < w / 2 - 0.15; x += 0.25) {
    g.moveTo(x, -1.33);
    g.lineTo(x, -0.07);
  }
  g.stroke();
  g.fillStyle = '#4b5162';
  g.fillRect(-w / 2 + 0.07, -1.12, w - 0.14, 0.09);
  g.fillRect(-w / 2 + 0.07, -0.38, w - 0.14, 0.09);
  g.fillStyle = '#4fb5d8';
  g.beginPath();
  g.arc(0, -0.7, 0.24, 0, TAU);
  g.moveTo(-0.2, -0.82);
  g.quadraticCurveTo(-0.05, -1.02, 0, -1.14);
  g.quadraticCurveTo(0.05, -1.02, 0.2, -0.82);
  g.fill();
  g.fillStyle = '#c94f3d';
  g.beginPath();
  g.moveTo(-w / 2, -1.33);
  g.lineTo(0, -1.85);
  g.lineTo(w / 2, -1.33);
  g.fill();
  g.restore();
}

// The inside of a house, behind its walls: a back wall with a window, moving
// with its corners.
export function room(g, v, pts, S) {
  g.beginPath();
  pts.forEach((p, k) => (k ? g.lineTo(v.sx(p.x), v.sy(p.y)) : g.moveTo(v.sx(p.x), v.sy(p.y))));
  g.closePath();
  g.fillStyle = 'rgba(255, 239, 205, 0.86)';
  g.fill();
}

export function flag(g, v, x, y, t, wind = 0) {
  const { s } = v;
  const X = v.sx(x);
  const Y = v.sy(y);
  g.strokeStyle = '#5d3a22';
  g.lineWidth = Math.max(2, s * 0.05);
  g.beginPath();
  g.moveTo(X, Y);
  g.lineTo(X, Y - s * 0.75);
  g.stroke();
  const d = wind < 0 ? -1 : 1;
  const w = Math.sin(t * (wind ? 18 : 4)) * s * (wind ? 0.05 : 0.04);
  g.fillStyle = '#e8483f';
  g.beginPath();
  g.moveTo(X, Y - s * 0.75);
  g.quadraticCurveTo(X + d * s * 0.25, Y - s * 0.8 + w, X + d * s * 0.5, Y - s * 0.6 + w);
  g.quadraticCurveTo(X + d * s * 0.25, Y - s * 0.52 - w, X, Y - s * 0.45);
  g.fill();
}

export function sign(g, v, x, y0, y1) {
  const { s } = v;
  g.save();
  g.translate(v.sx(x), v.sy((y0 + y1) / 2));
  g.fillStyle = '#fff4d6';
  g.strokeStyle = '#8c5634';
  g.lineWidth = Math.max(2, s * 0.07);
  g.beginPath();
  g.roundRect(-s * 0.45, -s * 0.62, s * 0.9, s * 0.72, s * 0.08);
  g.fill();
  g.stroke();
  g.restore();
}

export function snowOn(g, v, a, b, k) {
  const { s } = v;
  if (k <= 0) return;
  g.save();
  g.strokeStyle = '#ffffff';
  g.lineCap = 'round';
  g.lineWidth = s * 0.42 * k;
  g.beginPath();
  g.moveTo(v.sx(a.x), v.sy(a.y) - s * (0.12 + 0.2 * k));
  g.lineTo(v.sx(b.x), v.sy(b.y) - s * (0.12 + 0.2 * k));
  g.stroke();
  g.restore();
}

// Words in a balloon: from the wolf (or a pig), its tail at (x, y) pixels.
export function speech(g, v, text, x, y, up = 1) {
  g.save();
  g.font = '800 15px ui-rounded, system-ui, sans-serif';
  const w = g.measureText(text).width + 24;
  const h = 34;
  const bx = Math.max(6, Math.min(v.W - w - 6, x - w * 0.3));
  const by = y - h - 12;
  g.fillStyle = '#fff';
  g.beginPath();
  g.roundRect(bx, by, w, h, 14);
  g.fill();
  g.beginPath();
  g.moveTo(Math.max(bx + 14, x - 6), by + h - 1);
  g.lineTo(x, y);
  g.lineTo(Math.max(bx + 14, x - 6) + 14, by + h - 1);
  g.fill();
  g.fillStyle = '#23264a';
  g.textBaseline = 'middle';
  g.fillText(text, bx + 12, by + h / 2 + 1);
  g.restore();
}

// A little picture of a material, for its button.
export function swatch(canvas, mat) {
  const dpr = Math.min(3, globalThis.devicePixelRatio || 1);
  const W = 46;
  const H = 30;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const v = new View();
  Object.assign(v, { W, H, s: mat === 'rope' ? 62 : 46, x0: 0, y0: 0 });
  const e = v.s;
  piece(g, v, mat, 7 / e, 8 / e, (W - 7) / e, (H - 8) / e, { seed: 3 });
}

export const wideOf = (mat) => WIDE[mat];
export const costLabel = (mat) => MATS[mat].cost;
