// Mad Fish: drawing (Canvas 2D). The sky and the sea, the beach with its
// palm and the driftwood slingshot, the pilings and docks and everything
// built on them, the fishermen (in raincoats and sou'westers; the captain in
// his cap), and the mad fish themselves -- round, tropical, cross.
import { KINDS, FISHERMEN, SHORE, WATER, SEABED, BEACH, POUCH } from './model.js';

// The view: world (metres, y up) to screen (CSS pixels, y down).
export class View {
  constructor() {
    this.x0 = -4; // world x at the screen's left
    this.y0 = -1.4; // world y at the screen's bottom
    this.s = 30; // pixels a metre
    this.W = 1;
    this.H = 1;
  }
  sx(x) { return (x - this.x0) * this.s; }
  sy(y) { return this.H - (y - this.y0) * this.s; }
  wx(px) { return px / this.s + this.x0; }
  wy(py) { return (this.H - py) / this.s + this.y0; }
}

const TAU = Math.PI * 2;

// ---------------------------------------------------------------- scenery

export function sky(g, v, t) {
  const { W, H } = v;
  const sea = v.sy(WATER);
  const gr = g.createLinearGradient(0, 0, 0, Math.max(1, sea));
  gr.addColorStop(0, '#5ec2e8');
  gr.addColorStop(0.75, '#bde7f2');
  gr.addColorStop(1, '#fff1d0');
  g.fillStyle = gr;
  g.fillRect(0, 0, W, H);
  // The sun, low over the sea; clouds drifting.
  const par = (x, k) => (x - v.x0 * k) * v.s * 0.35;
  g.fillStyle = 'rgba(255, 236, 160, 0.9)';
  g.beginPath();
  g.arc(W * 0.78, Math.min(sea - v.s * 3, H * 0.22), Math.max(18, v.s * 1.1), 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  for (let k = 0; k < 6; k++) {
    const cx = ((((par(k * 13 + t * 0.4, 0.3) % (W + 300)) + W + 300) % (W + 300))) - 150;
    const cy = sea - v.s * (6 + (k % 3) * 2.2);
    const r = v.s * (0.7 + (k % 2) * 0.3);
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.arc(cx + r * 1.1, cy - r * 0.4, r * 1.2, 0, TAU);
    g.arc(cx + r * 2.3, cy, r * 0.9, 0, TAU);
    g.fill();
  }
  // A far headland.
  g.fillStyle = '#7fb7a4';
  g.beginPath();
  g.moveTo(0, sea);
  for (let x = 0; x <= W + 20; x += 20) {
    const wx = v.wx(x) * 0.5 + v.x0 * 0.5;
    g.lineTo(x, sea - v.s * (0.9 + 0.7 * Math.sin(wx * 0.21) + 0.4 * Math.sin(wx * 0.53)));
  }
  g.lineTo(W, sea);
  g.fill();
  // Seagulls.
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2;
  for (let k = 0; k < 3; k++) {
    const x = ((t * (14 + k * 4) + k * 260) % (W + 120)) - 60;
    const y = sea - v.s * (7.5 + k * 1.6) + Math.sin(t * 2 + k) * 6;
    const f = Math.sin(t * 7 + k * 2) * 4;
    g.beginPath();
    g.moveTo(x - 9, y - f);
    g.quadraticCurveTo(x - 4, y - 6, x, y);
    g.quadraticCurveTo(x + 4, y - 6, x + 9, y - f);
    g.stroke();
  }
}

// The sea, behind everything: deep water from the surface to the seabed.
export function seaBack(g, v) {
  const top = v.sy(WATER);
  const gr = g.createLinearGradient(0, top, 0, v.sy(SEABED));
  gr.addColorStop(0, '#1fa3b5');
  gr.addColorStop(1, '#0b4f6c');
  g.fillStyle = gr;
  g.fillRect(v.sx(SHORE - 1), top, v.W, v.H - top);
}

// Under the seabed (a phone held upright sees a long way down): layers of
// sand, a few pebbles and a starfish, drawn in front of everything.
export function ground(g, v) {
  const bed = v.sy(SEABED);
  if (bed >= v.H) return;
  const gr = g.createLinearGradient(0, bed, 0, Math.max(bed + 1, v.H));
  gr.addColorStop(0, '#d9b26a');
  gr.addColorStop(1, '#a87a3e');
  g.fillStyle = gr;
  g.fillRect(0, bed, v.W, v.H - bed);
  g.fillStyle = '#c99e57';
  g.fillRect(0, bed, v.W, Math.max(2, v.s * 0.18));
  g.strokeStyle = 'rgba(120, 80, 30, 0.25)';
  g.lineWidth = Math.max(1, v.s * 0.06);
  for (let d = 1.5; v.sy(SEABED - d) < v.H; d += 1.8) {
    g.beginPath();
    for (let px = 0; px <= v.W + 10; px += 10) {
      const y = v.sy(SEABED - d + Math.sin(v.wx(px) * 0.5 + d) * 0.25);
      if (px === 0) g.moveTo(px, y); else g.lineTo(px, y);
    }
    g.stroke();
  }
  const x0 = Math.floor(v.wx(0)) - 1;
  const x1 = v.wx(v.W) + 1;
  for (let x = x0; x < x1; x++) {
    const k = Math.abs((Math.sin(x * 78.233) * 43758.5453) % 1);
    const d = 0.6 + k * 6;
    if (v.sy(SEABED - d) > v.H || k < 0.3) continue;
    g.fillStyle = k > 0.8 ? '#8d7b68' : '#b89466';
    g.beginPath();
    g.ellipse(v.sx(x + k), v.sy(SEABED - d), v.s * (0.15 + k * 0.2), v.s * (0.1 + k * 0.12), 0, 0, TAU);
    g.fill();
  }
  // A starfish, just under the surface of the sand.
  const sx = v.sx(15.5);
  const sy = v.sy(SEABED - 0.9);
  if (sy < v.H) {
    g.fillStyle = '#ef8354';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = (i % 2 ? 0.16 : 0.42) * v.s;
      g.lineTo(sx + Math.cos(a) * r, sy + Math.sin(a) * r);
    }
    g.closePath();
    g.fill();
  }
}

// Down on the seabed (when the view goes that deep): weed swaying, a few
// bubbles rising.
export function seabed(g, v, t) {
  const bed = v.sy(SEABED);
  if (bed > v.H + 4) return;
  const x0 = Math.ceil(v.wx(0));
  const x1 = v.wx(v.W);
  g.lineCap = 'round';
  for (let x = Math.max(x0, 7); x < x1; x += 1) {
    const k = (Math.sin(x * 12.9898) * 43758.5453) % 1;
    if (Math.abs(k) < 0.45) continue;
    const h = (0.8 + Math.abs(k) * 1.4) * v.s;
    g.strokeStyle = Math.abs(k) > 0.75 ? '#2d9b4e' : '#3f7d3a';
    g.lineWidth = Math.max(2, v.s * 0.12);
    g.beginPath();
    g.moveTo(v.sx(x), bed);
    g.quadraticCurveTo(v.sx(x) + Math.sin(t * 1.3 + x) * v.s * 0.3, bed - h * 0.5, v.sx(x) + Math.sin(t * 1.3 + x + 1) * v.s * 0.2, bed - h);
    g.stroke();
  }
  g.strokeStyle = 'rgba(255,255,255,0.6)';
  g.lineWidth = 1.5;
  for (let k = 0; k < 8; k++) {
    const x = 8 + ((k * 3.7) % 18);
    const y = SEABED + (((t * 0.6 + k * 0.37) % 1) * -SEABED);
    g.beginPath();
    g.arc(v.sx(x + Math.sin(t * 2 + k) * 0.1), v.sy(y), Math.max(2, v.s * 0.07), 0, TAU);
    g.stroke();
  }
}

// The beach (and its palm), in front of the sea.
export function beach(g, v, t) {
  g.fillStyle = '#f2d28b';
  g.beginPath();
  g.moveTo(v.sx(-60), v.sy(SEABED));
  g.lineTo(v.sx(SHORE + 3), v.sy(SEABED));
  g.lineTo(v.sx(SHORE), v.sy(BEACH));
  g.lineTo(v.sx(-60), v.sy(BEACH));
  g.closePath();
  g.fill();
  g.fillStyle = '#e4bd6f';
  g.fillRect(v.sx(-60), v.sy(BEACH), v.sx(SHORE) - v.sx(-60), Math.max(2, v.s * 0.12));
  // Shells.
  g.fillStyle = '#ffffff';
  for (const x of [-3.2, -0.8, 2.6, 4.4]) {
    g.beginPath();
    g.ellipse(v.sx(x), v.sy(BEACH) + v.s * 0.25, v.s * 0.1, v.s * 0.07, 0, 0, TAU);
    g.fill();
  }
  // The palm, swaying.
  const bx = v.sx(-5);
  const by = v.sy(BEACH);
  const sway = Math.sin(t * 0.8) * v.s * 0.15;
  g.strokeStyle = '#9c6b30';
  g.lineWidth = v.s * 0.35;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(bx, by);
  g.quadraticCurveTo(bx + v.s * 0.8, by - v.s * 2.5, bx + v.s * 0.4 + sway, by - v.s * 4.6);
  g.stroke();
  const tx = bx + v.s * 0.4 + sway;
  const ty = by - v.s * 4.6;
  g.fillStyle = '#2d9b4e';
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + (k - 2.5) * 0.55 + Math.sin(t + k) * 0.05;
    g.save();
    g.translate(tx, ty);
    g.rotate(a);
    g.beginPath();
    g.ellipse(v.s * 1.1, 0, v.s * 1.2, v.s * 0.28, 0.25, 0, TAU);
    g.fill();
    g.restore();
  }
  g.fillStyle = '#7a4a1d';
  for (const d of [-0.2, 0.15]) {
    g.beginPath();
    g.arc(tx + d * v.s, ty + v.s * 0.25, v.s * 0.18, 0, TAU);
    g.fill();
  }
}

// The water over what's in it: see-through, and the waves along the top.
export function seaFront(g, v, t) {
  const top = v.sy(WATER);
  const x0 = Math.max(0, v.sx(SHORE - 1));
  g.fillStyle = 'rgba(16, 120, 150, 0.45)';
  g.fillRect(x0, top, v.W - x0, v.sy(SEABED) - top);
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.beginPath();
  const amp = Math.max(1.5, v.s * 0.08);
  g.moveTo(x0, top);
  for (let x = x0; x <= v.W + 12; x += 12) g.lineTo(x, top + Math.sin(v.wx(x) * 1.7 + t * 2.4) * amp);
  for (let x = v.W + 12; x >= x0; x -= 12) g.lineTo(x, top + amp * 1.6 + Math.sin(v.wx(x) * 1.7 + t * 2.4) * amp);
  g.fill();
}

export function piling(g, v, p) {
  const x = v.sx(p.x - p.w / 2);
  const y = v.sy(p.y + p.h / 2);
  const w = p.w * v.s;
  const h = p.h * v.s;
  g.fillStyle = '#6b4226';
  g.fillRect(x, y, w, h);
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fillRect(x + w * 0.65, y, w * 0.35, h);
  // Weed and barnacles at the waterline.
  const wl = v.sy(WATER);
  g.fillStyle = '#3f7d3a';
  g.fillRect(x, wl - v.s * 0.15, w, v.s * 0.6);
  g.fillStyle = '#e8e2d0';
  for (let k = 0; k < 3; k++) {
    g.beginPath();
    g.arc(x + w * (0.25 + k * 0.25), wl + v.s * (0.6 + (k % 2) * 0.4), v.s * 0.05, 0, TAU);
    g.fill();
  }
}

// --------------------------------------------------------- the docks

const WOOD = '#c98b55';
// A piece of a dock (or a building): where its body is now.
export function piece(g, v, t, pos, angle) {
  const p = t.piece;
  const s = v.s;
  g.save();
  g.translate(v.sx(pos.x), v.sy(pos.y));
  g.rotate(-angle);
  const w = p.w * s;
  const h = p.h * s;
  const worn = 1 - Math.max(0, t.hp) / t.max;
  if (p.shape === 'ball') {
    // A barrel, from the end: hoops.
    g.fillStyle = '#a0662f';
    g.beginPath();
    g.arc(0, 0, w / 2, 0, TAU);
    g.fill();
    g.strokeStyle = '#4a4e69';
    g.lineWidth = Math.max(1, s * 0.06);
    for (const r of [0.42, 0.24]) {
      g.beginPath();
      g.arc(0, 0, w * r, 0, TAU);
      g.stroke();
    }
  } else if (p.shape === 'roof') {
    g.fillStyle = t.mat === 'stone' ? '#5c677d' : t.mat === 'glass' ? 'rgba(190,235,255,0.6)' : '#d1495b';
    g.beginPath();
    g.moveTo(-w / 2, h / 2);
    g.lineTo(w / 2, h / 2);
    g.lineTo(0, -h / 2);
    g.closePath();
    g.fill();
    // Shingles.
    g.strokeStyle = 'rgba(0,0,0,0.18)';
    g.lineWidth = Math.max(1, s * 0.04);
    for (let k = 1; k < 3; k++) {
      const y = h / 2 - (k * h) / 3;
      const half = (w / 2) * (1 - k / 3);
      g.beginPath();
      g.moveTo(-half, y);
      g.lineTo(half, y);
      g.stroke();
    }
  } else {
    if (t.mat === 'wood') {
      g.fillStyle = WOOD;
      g.fillRect(-w / 2, -h / 2, w, h);
      g.strokeStyle = 'rgba(90,50,20,0.35)';
      g.lineWidth = Math.max(1, s * 0.03);
      const along = w >= h;
      for (let k = 1; k < 3; k++) {
        g.beginPath();
        if (along) {
          g.moveTo(-w / 2, -h / 2 + (k * h) / 3);
          g.lineTo(w / 2, -h / 2 + (k * h) / 3);
        } else {
          g.moveTo(-w / 2 + (k * w) / 3, -h / 2);
          g.lineTo(-w / 2 + (k * w) / 3, h / 2);
        }
        g.stroke();
      }
    } else if (t.mat === 'glass') {
      g.fillStyle = 'rgba(190,235,255,0.55)';
      g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = 'rgba(255,255,255,0.7)';
      g.beginPath();
      g.moveTo(-w / 2 + w * 0.15, h / 2);
      g.lineTo(-w / 2 + w * 0.35, h / 2);
      g.lineTo(w / 2 - w * 0.15, -h / 2);
      g.lineTo(w / 2 - w * 0.35, -h / 2);
      g.fill();
    } else {
      g.fillStyle = '#a7b0bb';
      g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = 'rgba(60,70,80,0.3)';
      for (let k = 0; k < 6; k++) {
        g.beginPath();
        g.arc(-w / 2 + (((k * 0.37) % 1) * w), -h / 2 + (((k * 0.61) % 1) * h), Math.max(1, s * 0.05), 0, TAU);
        g.fill();
      }
    }
    g.strokeStyle = t.mat === 'glass' ? '#8fd3ef' : 'rgba(40,25,10,0.55)';
    g.lineWidth = Math.max(1, s * 0.04);
    g.strokeRect(-w / 2, -h / 2, w, h);
  }
  // Cracks, as it's knocked about.
  if (worn > 0.3) {
    g.strokeStyle = t.mat === 'glass' ? 'rgba(255,255,255,0.9)' : 'rgba(30,20,10,0.6)';
    g.lineWidth = Math.max(1, s * 0.035);
    g.beginPath();
    g.moveTo(-w * 0.2, -h * 0.4);
    g.lineTo(0, 0);
    g.lineTo(w * 0.15, h * 0.35);
    if (worn > 0.6) {
      g.moveTo(0, 0);
      g.lineTo(w * 0.3, -h * 0.1);
      g.moveTo(-w * 0.1, h * 0.1);
      g.lineTo(-w * 0.35, h * 0.3);
    }
    g.stroke();
  }
  g.restore();
}

// A fisherman: a deckhand in a yellow raincoat and sou'wester, or the
// captain in a navy coat and his cap. Knocked about: dizzy.
export function fisherman(g, v, t, pos, angle, time) {
  const r = FISHERMEN[t.size].r * v.s;
  const cap = t.size === 'captain';
  const dizzy = t.hp < t.max * 0.55;
  g.save();
  g.translate(v.sx(pos.x), v.sy(pos.y));
  g.rotate(-angle);
  // Coat (the body), face, beard.
  g.fillStyle = cap ? '#1d3557' : '#ffc300';
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.25)';
  g.lineWidth = Math.max(1, r * 0.06);
  g.stroke();
  g.fillStyle = '#f1c27d';
  g.beginPath();
  g.arc(0, -r * 0.18, r * 0.58, 0, TAU);
  g.fill();
  g.fillStyle = cap ? '#f1f1f1' : '#8d5524';
  g.beginPath();
  g.arc(0, r * 0.08, r * 0.48, 0.15, Math.PI - 0.15);
  g.lineTo(-r * 0.3, r * 0.05);
  g.fill();
  // Eyes (and brows): surprised, or dizzy spirals.
  for (const d of [-1, 1]) {
    const ex = d * r * 0.22;
    const ey = -r * 0.3;
    if (dizzy) {
      g.strokeStyle = '#1b1b2f';
      g.lineWidth = Math.max(1, r * 0.06);
      g.beginPath();
      for (let k = 0; k < 14; k++) {
        const a = k * 0.9 + time * 8 * d;
        const rr = (k / 14) * r * 0.14;
        g.lineTo(ex + Math.cos(a) * rr, ey + Math.sin(a) * rr);
      }
      g.stroke();
    } else {
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(ex, ey, r * 0.13, 0, TAU);
      g.fill();
      g.fillStyle = '#1b1b2f';
      g.beginPath();
      g.arc(ex + r * 0.03, ey, r * 0.065, 0, TAU);
      g.fill();
    }
  }
  g.fillStyle = '#e07a5f';
  g.beginPath();
  g.arc(0, -r * 0.13, r * 0.1, 0, TAU);
  g.fill();
  // The hat.
  if (cap) {
    g.fillStyle = '#ffffff';
    g.fillRect(-r * 0.62, -r * 0.98, r * 1.24, r * 0.32);
    g.fillStyle = '#1b1b2f';
    g.fillRect(-r * 0.66, -r * 0.7, r * 1.32, r * 0.1);
    g.fillStyle = '#ffd60a';
    g.beginPath();
    g.arc(0, -r * 0.83, r * 0.09, 0, TAU);
    g.fill();
  } else {
    g.fillStyle = '#ffd60a';
    g.beginPath();
    g.ellipse(0, -r * 0.62, r * 0.85, r * 0.17, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(0, -r * 0.66, r * 0.5, Math.PI, 0);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.2)';
    g.stroke();
  }
  g.restore();
}

// ------------------------------------------------------------ the fish

// A fish, `r` metres round, at (x, y), facing `dir` (radians; 0 = right).
// `puffed` for a pufferfish blown up; `mood` 'mad' (brows down) or 'wee'.
export function fish(g, v, kind, x, y, r, dir = 0, time = 0, { puffed = false, flip = false } = {}) {
  const K = KINDS[kind];
  const [c1, c2] = K.colors;
  const R = r * v.s;
  g.save();
  g.translate(v.sx(x), v.sy(y));
  g.rotate(-dir);
  if (flip) g.scale(1, -1);
  const wag = Math.sin(time * 14) * 0.25;
  // Tail, and the fin on top.
  g.fillStyle = kind === 'zip' ? c2 : kind === 'bop' ? c1 : kind === 'school' ? c1 : c1;
  g.save();
  g.translate(-R * 0.92, 0);
  g.rotate(wag);
  g.beginPath();
  g.moveTo(R * 0.1, 0);
  g.lineTo(-R * 0.6, -R * 0.55);
  g.quadraticCurveTo(-R * 0.4, 0, -R * 0.6, R * 0.55);
  g.closePath();
  g.fill();
  g.restore();
  if (kind !== 'puff') {
    g.beginPath();
    g.moveTo(-R * 0.45, -R * 0.82);
    g.quadraticCurveTo(-R * 0.1, -R * 1.45, R * 0.35, -R * 0.9);
    g.closePath();
    g.fill();
  }
  // Puffer's spikes.
  if (kind === 'puff') {
    g.fillStyle = '#c9a227';
    const n = puffed ? 22 : 12;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      const l = puffed ? 1.28 : 1.12;
      g.beginPath();
      g.moveTo(Math.cos(a - 0.12) * R * 0.95, Math.sin(a - 0.12) * R * 0.95);
      g.lineTo(Math.cos(a) * R * l, Math.sin(a) * R * l);
      g.lineTo(Math.cos(a + 0.12) * R * 0.95, Math.sin(a + 0.12) * R * 0.95);
      g.fill();
    }
  }
  // The body: round, in its colours.
  g.save();
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.clip();
  g.fillStyle = c1;
  g.fillRect(-R, -R, 2 * R, 2 * R);
  g.fillStyle = c2;
  if (kind === 'bop') {
    // Clownfish: white bands, edged dark.
    for (const bx of [-0.45, 0.25]) {
      g.fillRect(bx * R, -R, R * 0.28, 2 * R);
      g.fillStyle = '#1b1b2f';
      g.fillRect(bx * R - R * 0.05, -R, R * 0.05, 2 * R);
      g.fillRect(bx * R + R * 0.28, -R, R * 0.05, 2 * R);
      g.fillStyle = c2;
    }
  } else if (kind === 'school') {
    // Neon tetra: a red belly under the blue.
    g.fillRect(-R, R * 0.12, 2 * R, R);
    g.fillStyle = '#9bf6ff';
    g.fillRect(-R, -R * 0.1, 2 * R, R * 0.2);
  } else if (kind === 'zip') {
    // Royal gramma: purple at the front, yellow behind.
    g.fillRect(-R, -R, R * 0.95, 2 * R);
  } else if (kind === 'puff') {
    for (let k = 0; k < 9; k++) {
      g.beginPath();
      g.arc(((k * 0.37) % 1 - 0.5) * R * 1.6, ((k * 0.61) % 1 - 0.5) * R * 1.4, R * 0.1, 0, TAU);
      g.fill();
    }
    g.fillStyle = '#fff3d6';
    g.fillRect(-R, R * 0.35, 2 * R, R);
  } else if (kind === 'dive') {
    g.fillStyle = '#4a4e69';
    g.fillRect(-R, R * 0.3, 2 * R, R);
  }
  // A shine.
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.beginPath();
  g.arc(-R * 0.3, -R * 0.45, R * 0.35, 0, TAU);
  g.fill();
  g.restore();
  // The anglerfish's lure.
  if (kind === 'dive') {
    g.strokeStyle = '#4a4e69';
    g.lineWidth = Math.max(1, R * 0.08);
    g.beginPath();
    g.moveTo(R * 0.3, -R * 0.9);
    g.quadraticCurveTo(R * 0.8, -R * 1.7, R * 1.2, -R * 1.1);
    g.stroke();
    g.fillStyle = c2;
    g.shadowColor = c2;
    g.shadowBlur = R * 0.6;
    g.beginPath();
    g.arc(R * 1.2, -R * 1.05, R * 0.17, 0, TAU);
    g.fill();
    g.shadowBlur = 0;
  }
  // The face: one big eye (side on), a cross brow -- mad! -- and a mouth.
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(R * 0.42, -R * 0.2, R * 0.3, 0, TAU);
  g.fill();
  g.fillStyle = '#1b1b2f';
  g.beginPath();
  g.arc(R * 0.5, -R * 0.15, R * 0.15, 0, TAU);
  g.fill();
  g.strokeStyle = '#1b1b2f';
  g.lineWidth = Math.max(1.5, R * 0.13);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(R * 0.15, -R * 0.62);
  g.lineTo(R * 0.72, -R * 0.4);
  g.stroke();
  g.lineWidth = Math.max(1, R * 0.08);
  g.beginPath();
  g.moveTo(R * 0.62, R * 0.32);
  g.quadraticCurveTo(R * 0.82, R * 0.22, R * 0.93, R * 0.36);
  g.stroke();
  if (kind === 'dive') {
    g.fillStyle = '#ffffff';
    for (let k = 0; k < 3; k++) {
      g.beginPath();
      g.moveTo(R * (0.62 + k * 0.1), R * 0.3);
      g.lineTo(R * (0.66 + k * 0.1), R * 0.45);
      g.lineTo(R * (0.7 + k * 0.1), R * 0.29);
      g.fill();
    }
  }
  // A pectoral fin.
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.beginPath();
  g.ellipse(-R * 0.1, R * 0.25, R * 0.28, R * 0.13, 0.5 + wag, 0, TAU);
  g.fill();
  g.restore();
}

// The slingshot: a forked bit of driftwood planted in the sand. Drawn in
// two halves -- the back arm before the fish, the front one after.
export const FORK = { left: { x: -0.35, y: POUCH.y + 0.25 }, right: { x: 0.35, y: POUCH.y + 0.25 } };
export function slingBack(g, v) {
  stick(g, v, 0, BEACH, 0, POUCH.y - 0.6);
  stick(g, v, 0, POUCH.y - 0.6, FORK.right.x, FORK.right.y);
}
export function slingFront(g, v) {
  stick(g, v, 0, POUCH.y - 0.6, FORK.left.x, FORK.left.y);
}
function stick(g, v, x0, y0, x1, y1) {
  g.strokeStyle = '#8a5a2b';
  g.lineWidth = Math.max(3, v.s * 0.24);
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(v.sx(x0), v.sy(y0));
  g.lineTo(v.sx(x1), v.sy(y1));
  g.stroke();
}
export function band(g, v, from, to) {
  g.strokeStyle = '#7b2d26';
  g.lineWidth = Math.max(2, v.s * 0.1);
  g.beginPath();
  g.moveTo(v.sx(from.x), v.sy(from.y));
  g.lineTo(v.sx(to.x), v.sy(to.y));
  g.stroke();
}
