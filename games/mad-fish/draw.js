// Mad Fish: drawing (Canvas 2D). The sky and the sea, the beach with its
// palm and the driftwood slingshot, the pilings and docks and everything
// built on them, the fishermen (in raincoats and sou'westers; the captain in
// his cap), and the mad fish themselves -- round, tropical, cross.
import { KINDS, FISHERMEN, SHORE, WATER, SEABED, BEACH, POUCH, ROD, HANG, rockShape, turned } from './model.js';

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
  const x0 = Math.max(0, v.sx(SHORE - 1));
  g.fillRect(x0, top, v.W - x0, v.H - top);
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

// A rock out of the sea: a grey-brown crag, lit from the left, with
// ledges across it, weed at the waterline and a tuft of grass on top.
export function rock(g, v, r, time = 0) {
  if (r.tower) return lighthouseRock(g, v, r, time);
  const pts = rockShape(r);
  const path = () => {
    g.beginPath();
    pts.forEach(([x, y], k) => (k ? g.lineTo(v.sx(x), v.sy(y)) : g.moveTo(v.sx(x), v.sy(y))));
    g.closePath();
  };
  path();
  const gr = g.createLinearGradient(v.sx(r.x - r.foot), 0, v.sx(r.x + r.foot), 0);
  gr.addColorStop(0, '#9a8f84');
  gr.addColorStop(0.45, '#7d7268');
  gr.addColorStop(1, '#564d46');
  g.fillStyle = gr;
  g.fill();
  g.save();
  path();
  g.clip();
  // Ledges, sloping a little.
  g.strokeStyle = 'rgba(40, 32, 28, 0.35)';
  g.lineWidth = Math.max(1, v.s * 0.06);
  for (let y = WATER + 0.9, k = 0; y < r.top - 0.4; y += 1.15, k++) {
    g.beginPath();
    g.moveTo(v.sx(r.x - r.foot), v.sy(y + (k % 2 ? 0.25 : -0.1)));
    g.lineTo(v.sx(r.x + r.foot), v.sy(y + (k % 2 ? -0.15 : 0.3)));
    g.stroke();
  }
  // The lit face.
  g.fillStyle = 'rgba(255, 255, 255, 0.12)';
  g.beginPath();
  g.moveTo(v.sx(pts[5][0]), v.sy(pts[5][1]));
  g.lineTo(v.sx(pts[4][0]), v.sy(pts[4][1]));
  g.lineTo(v.sx(r.x - r.w * 0.05), v.sy(WATER));
  g.lineTo(v.sx(r.x - r.foot), v.sy(WATER));
  g.closePath();
  g.fill();
  // Weed at the waterline.
  g.fillStyle = '#3f7d3a';
  g.fillRect(v.sx(r.x - r.foot), v.sy(WATER + 0.2), r.foot * 2 * v.s, v.s * 0.7);
  g.restore();
  // Grass on top.
  g.fillStyle = '#5a9e3c';
  g.beginPath();
  g.moveTo(v.sx(pts[5][0] + 0.05), v.sy(pts[5][1]));
  g.lineTo(v.sx(pts[4][0]), v.sy(pts[4][1] + 0.12));
  g.lineTo(v.sx(pts[3][0]), v.sy(pts[3][1] + 0.12));
  g.lineTo(v.sx(pts[2][0] - 0.05), v.sy(pts[2][1]));
  g.lineTo(v.sx(pts[3][0]), v.sy(pts[3][1] - 0.18));
  g.lineTo(v.sx(pts[4][0]), v.sy(pts[4][1] - 0.2));
  g.closePath();
  g.fill();
}

// The lighthouse on its rock: a rocky foot out of the sea, the tower
// (white, two red bands, tapering), a gallery with its rail, the lamp room
// (glass, the lamp alight) and a red cap -- and its beam going round: wide
// as it swings towards you, a sliver edge-on, out one side then the other.
function lighthouseRock(g, v, r, time) {
  const X = (x) => v.sx(x);
  const Y = (y) => v.sy(y);
  const s = v.s;
  const base = WATER + 1.3; // (the top of the rocks)
  const lamp = r.top - 1.7; // (the gallery floor)
  const half = (y) => r.foot + (r.w / 2 - r.foot) * ((y - SEABED) / (r.top - 0.9 - SEABED)); // its half-width at y
  // The beam, behind it all.
  const turn = time * 0.9;
  const side = Math.sin(turn) >= 0 ? 1 : -1;
  const open = Math.abs(Math.cos(turn));
  const ly = lamp + 0.55;
  const reach = 14;
  const spread = 0.12 + open * 1.4;
  const beam = g.createLinearGradient(X(r.x), 0, X(r.x + side * reach), 0);
  beam.addColorStop(0, `rgba(255, 244, 170, ${0.55 + open * 0.3})`);
  beam.addColorStop(1, 'rgba(255, 244, 170, 0)');
  g.fillStyle = beam;
  g.beginPath();
  g.moveTo(X(r.x), Y(ly + 0.2));
  g.lineTo(X(r.x + side * reach), Y(ly + spread));
  g.lineTo(X(r.x + side * reach), Y(ly - spread));
  g.lineTo(X(r.x), Y(ly - 0.2));
  g.closePath();
  g.fill();
  // The rocks it stands on.
  g.fillStyle = '#6f655d';
  g.beginPath();
  g.moveTo(X(r.x - r.foot - 0.5), Y(SEABED));
  g.lineTo(X(r.x + r.foot + 0.5), Y(SEABED));
  g.lineTo(X(r.x + r.foot + 0.2), Y(WATER + 0.5));
  g.lineTo(X(r.x + r.foot - 0.3), Y(base));
  g.lineTo(X(r.x + 0.2), Y(base + 0.25));
  g.lineTo(X(r.x - r.foot + 0.2), Y(base - 0.1));
  g.lineTo(X(r.x - r.foot - 0.3), Y(WATER + 0.6));
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.beginPath();
  g.moveTo(X(r.x - r.foot - 0.3), Y(WATER + 0.6));
  g.lineTo(X(r.x - r.foot + 0.2), Y(base - 0.1));
  g.lineTo(X(r.x - 0.3), Y(base + 0.15));
  g.lineTo(X(r.x - 0.6), Y(WATER));
  g.closePath();
  g.fill();
  g.fillStyle = '#3f7d3a';
  g.fillRect(X(r.x - r.foot - 0.4), Y(WATER + 0.2), (r.foot * 2 + 0.8) * s, s * 0.6);
  // The tower: white, tapering, shaded on the right; two red bands.
  const tw = (y) => half(y) * 0.78;
  const tower = (y0, y1) => {
    g.beginPath();
    g.moveTo(X(r.x - tw(y0)), Y(y0));
    g.lineTo(X(r.x + tw(y0)), Y(y0));
    g.lineTo(X(r.x + tw(y1)), Y(y1));
    g.lineTo(X(r.x - tw(y1)), Y(y1));
    g.closePath();
  };
  tower(base, lamp);
  const wall = g.createLinearGradient(X(r.x - tw(base)), 0, X(r.x + tw(base)), 0);
  wall.addColorStop(0, '#ffffff');
  wall.addColorStop(0.6, '#eef2f5');
  wall.addColorStop(1, '#b9c3cc');
  g.fillStyle = wall;
  g.fill();
  const h = lamp - base;
  for (const [a, b] of [[0.22, 0.38], [0.6, 0.76]]) {
    tower(base + h * a, base + h * b);
    const red = g.createLinearGradient(X(r.x - tw(base)), 0, X(r.x + tw(base)), 0);
    red.addColorStop(0, '#e63946');
    red.addColorStop(1, '#9d1c27');
    g.fillStyle = red;
    g.fill();
  }
  // A door, and a window or two.
  g.fillStyle = '#5b3a1e';
  g.fillRect(X(r.x - 0.22), Y(base + 0.85), 0.44 * s, 0.85 * s);
  g.fillStyle = '#2b3a4a';
  for (const y of [base + h * 0.47, base + h * 0.86]) g.fillRect(X(r.x - 0.1), Y(y + 0.3), 0.2 * s, 0.3 * s);
  // The gallery, with its rail.
  g.fillStyle = '#2b2d42';
  g.fillRect(X(r.x - tw(lamp) - 0.35), Y(lamp), (tw(lamp) * 2 + 0.7) * s, 0.16 * s);
  g.strokeStyle = '#2b2d42';
  g.lineWidth = Math.max(1, s * 0.05);
  g.beginPath();
  g.moveTo(X(r.x - tw(lamp) - 0.32), Y(lamp + 0.45));
  g.lineTo(X(r.x + tw(lamp) + 0.32), Y(lamp + 0.45));
  for (let k = 0; k <= 6; k++) {
    const x = r.x - tw(lamp) - 0.32 + ((tw(lamp) * 2 + 0.64) * k) / 6;
    g.moveTo(X(x), Y(lamp));
    g.lineTo(X(x), Y(lamp + 0.45));
  }
  g.stroke();
  // The lamp room: glass, the lamp alight inside.
  const lw = 0.5;
  const glow = 0.75 + 0.25 * open;
  g.fillStyle = `rgba(255, 236, 140, ${glow})`;
  g.fillRect(X(r.x - lw), Y(lamp + 1.05), lw * 2 * s, 0.9 * s);
  g.fillStyle = `rgba(255, 255, 230, ${0.6 + 0.4 * open})`;
  g.beginPath();
  g.arc(X(r.x), Y(ly), s * (0.16 + 0.08 * open), 0, TAU);
  g.fill();
  g.strokeStyle = '#2b2d42';
  g.lineWidth = Math.max(1, s * 0.04);
  g.strokeRect(X(r.x - lw), Y(lamp + 1.05), lw * 2 * s, 0.9 * s);
  g.beginPath();
  g.moveTo(X(r.x), Y(lamp + 0.15));
  g.lineTo(X(r.x), Y(lamp + 1.05));
  g.stroke();
  // The red cap, and the vane.
  g.fillStyle = '#c1121f';
  g.beginPath();
  g.moveTo(X(r.x - lw - 0.2), Y(lamp + 1.05));
  g.lineTo(X(r.x + lw + 0.2), Y(lamp + 1.05));
  g.lineTo(X(r.x), Y(r.top - 0.1));
  g.closePath();
  g.fill();
  g.fillStyle = '#2b2d42';
  g.beginPath();
  g.arc(X(r.x), Y(r.top - 0.05), Math.max(1.5, s * 0.07), 0, TAU);
  g.fill();
}

// The harbour as it stands: pilings, rocks, cranes, the docks and the
// fishermen, ropes, nets and lines cast (the game, and the level tiles).
export function scene(g, v, L, yard, t) {
  for (const p of L.pilings) piling(g, v, p);
  for (const r of L.rocks || []) rock(g, v, r, t);
  for (const c of L.cranes) crane(g, v, c);
  for (const w of L.wheels || []) bigWheel(g, v, w, yard.time);
  // The docks and the fishermen.
  for (const th of yard.things) {
    if (!th.alive) continue;
    const pos = th.body.getPosition();
    const a = th.body.getAngle();
    if (th.kind === 'piece') piece(g, v, th, pos, a);
    else fisherman(g, v, th, pos, a, t);
  }
  // Ropes off the cranes, nets, and the lines cast out.
  for (const th of yard.things) {
    if (th.rope && th.alive) {
      const c = th.rope.c;
      const hook = { x: c.x + c.dir * c.arm, y: c.base + c.h };
      // (A boat's in a sling: a rope to each end of it.)
      if (th.piece.slung) for (const e of [-0.42, 0.42]) rope(g, v, hook, th.body.getWorldPoint({ x: th.piece.w * e, y: th.piece.h / 2 }));
      else rope(g, v, hook, th.body.getWorldPoint({ x: 0, y: th.piece.h / 2 }));
    }
    if (th.piece?.basket && th.alive) basket(g, v, th, yard.boats[th.boat].d.wheel ? null : L.cranes[yard.boats[th.boat].d.lift]);
  }
  for (const N of yard.nets) {
    const stand = [N.a, N.b].find((q) => q.alive && Math.abs(q.body.getAngle()) < 0.35);
    net(g, v, yard.netBox(N), { up: N.up, torn: N.torn && N.stands !== false, hoist: !!N.n.hoist, time: t, heap: stand && { x: stand.body.getPosition().x, y: stand.body.getPosition().y - stand.piece.h / 2 } });
  }
  for (const th of yard.things) if (th.alive && th.line) castLine(g, v, th.line, t);
}

// --------------------------------------------------------- the docks

const WOOD = '#c98b55';
const HULLS = ['#e63946', '#2a9d8f', '#457b9d', '#f4a261'];

// A harbour crane: a yellow lattice tower on its pier, the jib, the cab and
// a counterweight.
export function crane(g, v, c) {
  const s = v.s;
  const top = c.base + c.h;
  const x0 = v.sx(c.x - 0.25);
  const x1 = v.sx(c.x + 0.25);
  const yb = v.sy(SEABED);
  const yt = v.sy(top);
  // (The pier it stands on, into the seabed.)
  g.fillStyle = '#6b4226';
  g.fillRect(v.sx(c.x - 0.35), v.sy(c.base - 0.2), 0.7 * s, yb - v.sy(c.base - 0.2));
  g.strokeStyle = '#f4a300';
  g.lineWidth = Math.max(1.5, s * 0.07);
  g.beginPath();
  g.moveTo(x0, v.sy(c.base - 0.2));
  g.lineTo(x0, yt);
  g.moveTo(x1, v.sy(c.base - 0.2));
  g.lineTo(x1, yt);
  // Criss-cross.
  const n = Math.max(2, Math.round((top - c.base) / 0.5));
  for (let k = 0; k < n; k++) {
    const ya = v.sy(c.base - 0.2 + ((top - c.base + 0.2) * k) / n);
    const yb2 = v.sy(c.base - 0.2 + ((top - c.base + 0.2) * (k + 1)) / n);
    g.moveTo(k % 2 ? x0 : x1, ya);
    g.lineTo(k % 2 ? x1 : x0, yb2);
  }
  g.stroke();
  // The jib, and a bit the other way with the counterweight.
  const tip = c.x + c.dir * c.arm;
  const back = c.both ? c.x - c.dir * c.arm : c.x - c.dir * 1.1;
  const jy0 = v.sy(top);
  const jy1 = v.sy(top + 0.3);
  g.fillStyle = '#f4a300';
  g.fillRect(Math.min(v.sx(tip), v.sx(back)), jy1, Math.abs(v.sx(tip) - v.sx(back)), jy0 - jy1);
  g.strokeStyle = '#b87700';
  g.lineWidth = Math.max(1, s * 0.035);
  g.beginPath();
  for (let x = Math.min(back, tip); x < Math.max(back, tip) - 0.01; x += 0.4) {
    g.moveTo(v.sx(x), jy0);
    g.lineTo(v.sx(x + 0.2), jy1);
    g.lineTo(v.sx(x + 0.4), jy0);
  }
  g.stroke();
  if (c.both) {
    // (A lift's counterweight sits on top, over the tower.)
    g.fillStyle = '#5c677d';
    g.fillRect(v.sx(c.x - 0.35), jy1 - 0.45 * s, 0.7 * s, 0.45 * s);
  } else {
    g.fillStyle = '#5c677d';
    g.fillRect(v.sx(c.x - c.dir * 1.1) - 0.3 * s, jy1 - 0.1 * s, 0.6 * s, 0.6 * s);
  }
  // The cab.
  g.fillStyle = '#e63946';
  g.fillRect(v.sx(c.x - 0.4), v.sy(top - 0.05), 0.8 * s, 0.75 * s);
  g.fillStyle = '#bde0fe';
  g.fillRect(v.sx(c.x - 0.25), v.sy(top - 0.18), 0.5 * s, 0.35 * s);
  if (c.operator) {
    // The driver at the window: cap, face, a hand on the lever.
    const hx = v.sx(c.x + 0.02);
    const hy = v.sy(top - 0.42);
    g.fillStyle = '#1d3557';
    g.fillRect(hx - 0.15 * s, v.sy(top - 0.52), 0.3 * s, 0.2 * s);
    g.fillStyle = '#f1c27d';
    g.beginPath();
    g.arc(hx, hy, 0.11 * s, 0, TAU);
    g.fill();
    g.fillStyle = '#f4a300';
    g.beginPath();
    g.arc(hx, hy - 0.05 * s, 0.11 * s, Math.PI, TAU);
    g.fill();
    g.fillRect(hx - 0.02 * s, hy - 0.08 * s, 0.17 * s, 0.04 * s);
    g.fillStyle = '#222';
    g.fillRect(hx + 0.03 * s, hy - 0.01 * s, 0.025 * s, 0.03 * s);
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.lineWidth = Math.max(1, s * 0.02);
    g.strokeRect(v.sx(c.x - 0.25), v.sy(top - 0.18), 0.5 * s, 0.35 * s);
    return;
  }
  // The pulley at the tip.
  g.fillStyle = '#333';
  g.beginPath();
  g.arc(v.sx(tip), v.sy(top), 0.12 * s, 0, TAU);
  g.fill();
}

// A crane's rope, from the jib's tip to what hangs off it.
export function rope(g, v, from, to) {
  g.strokeStyle = '#4a3b2a';
  g.lineWidth = Math.max(1, v.s * 0.04);
  g.beginPath();
  g.moveTo(v.sx(from.x), v.sy(from.y));
  g.lineTo(v.sx(to.x), v.sy(to.y));
  g.stroke();
}

// Nets hung up to dry between two posts (`box`: where they hang, and the
// tops of the posts). Down -- a post knocked over -- they're a heap on the
// deck at the foot of `heap`; `torn`, rags hanging off each post; hoisted,
// on pulleys at the posts' tops.
export function net(g, v, box, { up, time, heap, torn, hoist }) {
  const s = v.s;
  const { x0, x1, y0, y1, top } = box;
  if (!up && !torn) {
    if (!heap) return;
    g.fillStyle = 'rgba(46,74,82,0.85)';
    g.beginPath();
    g.ellipse(v.sx(heap.x), v.sy(heap.y + 0.12), 0.7 * s, 0.18 * s, 0, 0, TAU);
    g.fill();
    return;
  }
  if (hoist) {
    // The hauling ropes up the posts, and their pulleys.
    g.strokeStyle = '#d8c9a3';
    g.lineWidth = Math.max(1, s * 0.03);
    g.beginPath();
    for (const x of [x0 - 0.15, x1 + 0.15]) {
      g.moveTo(v.sx(x), v.sy(top + 0.15));
      g.lineTo(v.sx(x), v.sy(y1 + 0.08));
    }
    g.stroke();
    for (const x of [x0 - 0.15, x1 + 0.15]) {
      g.fillStyle = '#5b4636';
      g.beginPath();
      g.arc(v.sx(x), v.sy(top + 0.15), 0.13 * s, 0, TAU);
      g.fill();
      g.fillStyle = '#b08968';
      g.beginPath();
      g.arc(v.sx(x), v.sy(top + 0.15), 0.05 * s, 0, TAU);
      g.fill();
    }
  }
  if (torn) {
    // What's left: a ragged flap off each post.
    const w = x1 - x0;
    g.save();
    g.beginPath();
    g.moveTo(v.sx(x0 - 0.2), v.sy(y1 + 0.2));
    g.lineTo(v.sx(x0 + w * 0.32), v.sy(y1 + 0.2));
    g.lineTo(v.sx(x0 + w * 0.22), v.sy(y1 - 0.4));
    g.lineTo(v.sx(x0 + w * 0.3), v.sy(y1 - 0.8));
    g.lineTo(v.sx(x0 + w * 0.12), v.sy(y0 + 0.3));
    g.lineTo(v.sx(x0 - 0.2), v.sy(y0 + 0.1));
    g.closePath();
    g.moveTo(v.sx(x1 + 0.2), v.sy(y1 + 0.2));
    g.lineTo(v.sx(x1 - w * 0.2), v.sy(y1 + 0.2));
    g.lineTo(v.sx(x1 - w * 0.12), v.sy(y1 - 0.5));
    g.lineTo(v.sx(x1 - w * 0.18), v.sy(y1 - 1));
    g.lineTo(v.sx(x1 + 0.2), v.sy(y0 + 0.5));
    g.closePath();
    g.clip();
    mesh(g, v, box, time);
    g.restore();
    return;
  }
  mesh(g, v, box, time);
}

function mesh(g, v, box, time) {
  const s = v.s;
  const { x0, x1, y0, y1 } = box;
  const sway = Math.sin(time * 1.3) * 0.05;
  const sag = Math.min(0.25, (y1 - y0) / 3);
  const bottom = (x) => y0 + sag * Math.sin(((x - x0) / (x1 - x0)) * Math.PI) + sway;
  // The mesh, the rope across the top, with cork floats.
  g.strokeStyle = 'rgba(46,74,82,0.85)';
  g.lineWidth = Math.max(1, s * 0.025);
  g.beginPath();
  const step = 0.22;
  for (let x = x0 - 0.15; x <= x1 + 0.15 + 1e-6; x += step) {
    g.moveTo(v.sx(x), v.sy(y1 + 0.08));
    g.lineTo(v.sx(x + sway), v.sy(bottom(Math.min(x1, Math.max(x0, x)))));
  }
  for (let y = y1; y > y0 - 0.25; y -= step) {
    let started = false;
    for (let x = x0 - 0.15; x <= x1 + 0.16; x += 0.1) {
      if (y < bottom(Math.min(x1, Math.max(x0, x)))) {
        started = false;
        continue;
      }
      if (!started) g.moveTo(v.sx(x), v.sy(y));
      else g.lineTo(v.sx(x), v.sy(y));
      started = true;
    }
  }
  g.stroke();
  g.strokeStyle = '#4a3b2a';
  g.lineWidth = Math.max(1.5, s * 0.05);
  g.beginPath();
  g.moveTo(v.sx(x0 - 0.15), v.sy(y1 + 0.08));
  g.lineTo(v.sx(x1 + 0.15), v.sy(y1 + 0.08));
  g.stroke();
  g.fillStyle = '#f4a261';
  for (let x = x0 + 0.2; x < x1; x += 0.6) {
    g.beginPath();
    g.ellipse(v.sx(x), v.sy(y1 + 0.08), 0.1 * s, 0.07 * s, 0, 0, TAU);
    g.fill();
  }
}

// A caster's line (in the world): out from his rod's tip to the hook and
// float, flying out, in the water, or coming back in.
export function castLine(g, v, line, time) {
  if (!line || line.stage === 'wind') return;
  const { tip, hook } = line;
  const s = v.s;
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineWidth = Math.max(1, s * 0.02);
  g.beginPath();
  g.moveTo(v.sx(tip.x), v.sy(tip.y));
  const mx = (tip.x + hook.x) / 2;
  const my = (tip.y + hook.y) / 2 - (line.stage === 'out' ? 0.3 : 0.1);
  let hy = hook.y;
  if (line.stage === 'out') hy += Math.sin(time * 2 + tip.x) * 0.03;
  g.quadraticCurveTo(v.sx(mx), v.sy(my), v.sx(hook.x), v.sy(hy));
  g.stroke();
  // (Flying out: a whoosh of a line behind it.)
  if (line.stage === 'fly') {
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = Math.max(2, s * 0.08);
    g.beginPath();
    g.moveTo(v.sx(tip.x), v.sy(tip.y));
    g.lineTo(v.sx(hook.x), v.sy(hy));
    g.stroke();
  }
  const r = 0.08 * s;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.arc(v.sx(hook.x), v.sy(hy), r, 0, Math.PI);
  g.fill();
  g.fillStyle = '#e63946';
  g.beginPath();
  g.arc(v.sx(hook.x), v.sy(hy), r, Math.PI, 0);
  g.fill();
}
// The big wheel, behind everything: its frame up from the dock to the
// hub, the rim (two rings), spokes out to where each basket hangs, bulbs
// round the rim.
export function bigWheel(g, v, w, time) {
  const s = v.s;
  const cx = v.sx(w.x);
  const cy = v.sy(w.y);
  const a0 = turned(time, w.period);
  g.strokeStyle = '#8d99ae';
  g.lineCap = 'round';
  g.lineWidth = Math.max(2, s * 0.16);
  g.beginPath();
  for (const e of [-1, 1]) {
    g.moveTo(cx, cy);
    g.lineTo(v.sx(w.x + e * w.r * 0.55), v.sy(w.base));
  }
  g.stroke();
  g.strokeStyle = '#d62828';
  g.lineWidth = Math.max(1.5, s * 0.09);
  for (const k of [1, 0.82]) {
    g.beginPath();
    g.arc(cx, cy, w.r * k * s, 0, TAU);
    g.stroke();
  }
  g.strokeStyle = '#adb5bd';
  g.lineWidth = Math.max(1, s * 0.05);
  g.beginPath();
  for (let k = 0; k < w.cars * 2; k++) {
    const a = a0 + (k / (w.cars * 2)) * TAU;
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.sin(a) * w.r * s, cy - Math.cos(a) * w.r * s);
  }
  g.stroke();
  for (let k = 0; k < w.cars * 4; k++) {
    const a = a0 + (k / (w.cars * 4)) * TAU;
    g.fillStyle = (k + Math.floor(time * 3)) % 2 ? '#ffd60a' : '#fffaf0';
    g.beginPath();
    g.arc(cx + Math.sin(a) * w.r * s, cy - Math.cos(a) * w.r * s, Math.max(1.5, s * 0.07), 0, TAU);
    g.fill();
  }
  g.fillStyle = '#ffd60a';
  g.beginPath();
  g.arc(cx, cy, s * 0.3, 0, TAU);
  g.fill();
  g.lineCap = 'butt';
}
// A piece of a dock (or a building): where its body is now.
// A lift's basket, in front of whoever rides it: the trolley running on
// the jib over it, two ropes down to its rim, and its wicker sides. (Its
// inside, behind them, is drawn with the pieces.)
export function basket(g, v, t, c) {
  const s = v.s;
  const p = t.piece;
  const pos = t.body.getPosition();
  if (c) {
    const top = c.base + c.h;
    g.fillStyle = '#5c677d';
    g.fillRect(v.sx(pos.x - 0.3), v.sy(top + 0.02), 0.6 * s, 0.22 * s);
    for (const e of [-1, 1]) rope(g, v, { x: pos.x + e * 0.15, y: top }, { x: pos.x + e * (p.w / 2 - 0.08), y: pos.y + p.h / 2 });
  } else {
    // (On the big wheel: two arms down from the rim, and a little canopy.)
    const hang = { x: pos.x, y: pos.y + HANG };
    g.strokeStyle = '#5c677d';
    g.lineWidth = Math.max(1.5, s * 0.07);
    g.beginPath();
    for (const e of [-1, 1]) {
      g.moveTo(v.sx(hang.x), v.sy(hang.y));
      g.lineTo(v.sx(pos.x + e * (p.w / 2 - 0.06)), v.sy(pos.y + p.h / 2));
    }
    g.stroke();
  }
  g.save();
  g.translate(v.sx(pos.x), v.sy(pos.y));
  const w = p.w * s;
  const h = p.h * s;
  g.fillStyle = c ? '#c8963e' : ['#e63946', '#ffb703', '#2a9d8f', '#4cc9f0', '#f72585', '#80ed99'][(p.car || 0) % 6];
  g.fillRect(-w / 2, -h / 2 + h * 0.35, w, h * 0.65);
  g.strokeStyle = '#8a5a2b';
  g.lineWidth = Math.max(1, s * 0.03);
  g.beginPath();
  for (let k = 1; k < 3; k++) {
    const y = -h / 2 + h * 0.35 + (h * 0.65 * k) / 3;
    g.moveTo(-w / 2, y);
    g.lineTo(w / 2, y);
  }
  for (let x = -w / 2 + 0.2 * s; x < w / 2; x += 0.2 * s) {
    g.moveTo(x, -h / 2 + h * 0.35);
    g.lineTo(x, h / 2);
  }
  g.stroke();
  g.fillStyle = '#8a5a2b';
  g.fillRect(-w / 2 - s * 0.04, -h / 2 + h * 0.3, w + s * 0.08, s * 0.08);
  g.restore();
}

export function piece(g, v, t, pos, angle) {
  const p = t.piece;
  const s = v.s;
  if (p.shape === 'basket') {
    // (A lift's basket from behind: its back wall and floor, and its
    // corner posts up to the rim. The front's drawn over the riders.)
    g.save();
    g.translate(v.sx(pos.x), v.sy(pos.y));
    g.rotate(-angle);
    const w = p.w * s;
    const h = p.h * s;
    g.fillStyle = '#7a5230';
    g.fillRect(-w / 2, -h / 2, w, h);
    g.fillStyle = '#8a5a2b';
    g.fillRect(-w / 2, -h / 2, s * 0.1, h);
    g.fillRect(w / 2 - s * 0.1, -h / 2, s * 0.1, h);
    g.fillRect(-w / 2 - s * 0.04, -h / 2, w + s * 0.08, s * 0.08);
    g.restore();
    return;
  }
  g.save();
  g.translate(v.sx(pos.x), v.sy(pos.y));
  g.rotate(-angle);
  const w = p.w * s;
  const h = p.h * s;
  const worn = 1 - Math.max(0, t.hp) / t.max;
  if (p.shape === 'hull') {
    // A boat: painted hull, a white stripe, the gunwale along the top.
    const c = HULLS[(p.boat || 0) % HULLS.length];
    const hull = () => {
      g.beginPath();
      g.moveTo(-w / 2, -h / 2);
      g.lineTo(w / 2, -h / 2);
      g.lineTo(w / 2 - 0.35 * s, h / 2);
      g.lineTo(-w / 2 + 0.55 * s, h / 2);
      g.closePath();
    };
    hull();
    g.fillStyle = c;
    g.fill();
    g.save();
    hull();
    g.clip();
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.fillRect(-w / 2, -h / 2 + h * 0.3, w, h * 0.13);
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(-w / 2, h * 0.18, w, h);
    g.restore();
    g.fillStyle = '#8a5a2b';
    g.fillRect(-w / 2 - s * 0.04, -h / 2 - s * 0.04, w + s * 0.08, s * 0.14);
    // (Portholes.)
    g.fillStyle = '#e9f5ff';
    g.strokeStyle = '#ffd166';
    g.lineWidth = Math.max(1, s * 0.03);
    for (let k = -1; k <= 1; k += 2) {
      g.beginPath();
      g.arc(k * w * 0.22, -h * 0.02, s * 0.09, 0, TAU);
      g.fill();
      g.stroke();
    }
  } else if (p.shape === 'ladder') {
    // A ladder: two rails, rungs every foot.
    g.strokeStyle = '#8a5a2b';
    g.lineCap = 'round';
    g.lineWidth = Math.max(1.5, s * 0.07);
    g.beginPath();
    for (const x of [-w * 0.38, w * 0.38]) {
      g.moveTo(x, -h / 2 - s * 0.1);
      g.lineTo(x, h / 2);
    }
    g.stroke();
    g.lineWidth = Math.max(1, s * 0.05);
    g.beginPath();
    for (let y = h / 2 - s * 0.2; y > -h / 2; y -= s * 0.3) {
      g.moveTo(-w * 0.38, y);
      g.lineTo(w * 0.38, y);
    }
    g.stroke();
  } else if (p.shape === 'ball' && t.mat === 'stone') {
    // A boulder: grey, speckled, a crack or two (so you see it roll).
    g.fillStyle = '#8d99ae';
    g.beginPath();
    g.arc(0, 0, w / 2, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.beginPath();
    g.arc(-w * 0.14, -w * 0.16, w * 0.2, 0, TAU);
    g.fill();
    g.fillStyle = '#6c757d';
    for (const [x, y, r] of [[0.2, 0.1, 0.07], [-0.22, 0.2, 0.05], [0.05, -0.3, 0.04], [0.28, -0.18, 0.035], [-0.3, -0.05, 0.03]]) {
      g.beginPath();
      g.arc(x * w, y * w, r * w, 0, TAU);
      g.fill();
    }
    g.strokeStyle = '#4a4e69';
    g.lineWidth = Math.max(1, s * 0.05);
    g.beginPath();
    g.arc(0, 0, w / 2, 0, TAU);
    g.stroke();
    g.beginPath();
    g.moveTo(-w * 0.05, w * 0.48);
    g.lineTo(-w * 0.1, w * 0.25);
    g.lineTo(w * 0.04, w * 0.12);
    g.stroke();
  } else if (p.shape === 'ball') {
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
    g.fillStyle = t.mat === 'stone' ? '#5c677d' : t.mat === 'iron' ? '#3d4450' : t.mat === 'glass' ? 'rgba(190,235,255,0.6)' : '#d1495b';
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
  } else if (p.boom) {
    // A crate of fireworks: red, a gold star on it, rockets poking out of
    // the top.
    for (const [k, c] of [[-0.25, '#ffd60a'], [0.05, '#4cc9f0'], [0.3, '#f72585']]) {
      g.fillStyle = '#8a5a2b';
      g.fillRect(k * w - s * 0.015, -h / 2 - s * 0.32, s * 0.03, s * 0.34);
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(k * w - s * 0.07, -h / 2 - s * 0.2);
      g.lineTo(k * w + s * 0.07, -h / 2 - s * 0.2);
      g.lineTo(k * w + s * 0.07, -h / 2 - s * 0.42);
      g.lineTo(k * w, -h / 2 - s * 0.54);
      g.lineTo(k * w - s * 0.07, -h / 2 - s * 0.42);
      g.fill();
    }
    g.fillStyle = '#d62828';
    g.fillRect(-w / 2, -h / 2, w, h);
    g.strokeStyle = '#7f1010';
    g.lineWidth = Math.max(1, s * 0.05);
    g.strokeRect(-w / 2, -h / 2, w, h);
    g.fillStyle = '#ffd60a';
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = (i % 2 ? 0.14 : 0.32) * w;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.fill();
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
    } else if (t.mat === 'ice') {
      // Ice: pale blue, see-through, a white glint and frosty edges.
      g.fillStyle = 'rgba(205,240,255,0.88)';
      g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = 'rgba(150,210,240,0.5)';
      g.fillRect(-w / 2, h * 0.15, w, h * 0.35);
      g.strokeStyle = 'rgba(255,255,255,0.95)';
      g.lineWidth = Math.max(1, s * 0.05);
      g.beginPath();
      g.moveTo(-w * 0.3, -h * 0.28);
      g.lineTo(-w * 0.05, -h * 0.28);
      g.moveTo(-w * 0.3, -h * 0.12);
      g.lineTo(-w * 0.18, -h * 0.12);
      g.stroke();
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
    } else if (t.mat === 'iron') {
      // Iron: dark plate, a sheen down it, rivets along its edges.
      g.fillStyle = '#4a5260';
      g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle = 'rgba(255,255,255,0.14)';
      if (w >= h) g.fillRect(-w / 2, -h / 2, w, h * 0.3);
      else g.fillRect(-w / 2, -h / 2, w * 0.3, h);
      g.fillStyle = '#20252d';
      const long = Math.max(w, h);
      const n = Math.max(2, Math.round(long / (s * 0.45)));
      for (let k = 0; k < n; k++) {
        const u = -long / 2 + ((k + 0.5) * long) / n;
        g.beginPath();
        if (w >= h) g.arc(u, 0, Math.max(1, s * 0.05), 0, TAU);
        else g.arc(0, u, Math.max(1, s * 0.05), 0, TAU);
        g.fill();
      }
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
    g.strokeStyle = t.mat === 'glass' ? '#8fd3ef' : t.mat === 'ice' ? '#7cc6ea' : 'rgba(40,25,10,0.55)';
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

const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const BEARD = [null, '#6b4226', '#b5651d', '#9e9e9e', null, '#3e2723'];

function rrect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// A fisherman: a little person in boots, a raincoat and a big sou'wester
// (the captain in navy, with a white beard and a white cap), drawn upright
// in his body's frame, facing `t.face`, doing what he's doing (`t.act`):
// fishing off the end of the dock (rod, line and float), walking up and
// down, drinking tea, reading the paper, napping, sweeping, looking out
// through a spyglass. When a fish comes he panics (arms up, "!"); once
// he's been knocked, he's alarmed -- or, hurt enough, dizzy.
export function fisherman(g, v, t, pos, angle, time = 0) {
  const k = FISHERMEN[t.size];
  const s = v.s;
  const H = k.h * s;
  const W = k.w * s;
  const cap = t.size === 'captain';
  const seed = Math.abs(Math.round((t.man?.x ?? pos.x) * 7 + (t.man?.y ?? pos.y) * 3));
  const skin = SKIN[seed % SKIN.length];
  const beard = cap ? '#f4f4f4' : BEARD[(seed >> 1) % BEARD.length];
  const dizzy = t.hp < t.max * 0.55;
  const upright = Math.abs(angle) < 0.3;
  const act = !t.stunned && !t.panic && upright ? t.act : null;
  const alarm = t.panic || (t.stunned && !dizzy);
  const face = t.face || -1;
  const top = -H / 2;
  const Y = (f) => top + f * H;
  const coat = cap ? '#1d3557' : '#ffc300';
  const coatDark = cap ? '#0f1c33' : '#d99a00';
  const lw = Math.max(1, s * 0.025);
  g.save();
  g.translate(v.sx(pos.x), v.sy(pos.y));
  g.rotate(-angle);
  g.scale(face, 1);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // (Text and letters the right way round, whichever way he faces.)
  const unflip = (x, y, fn) => {
    g.save();
    g.translate(x, y);
    g.scale(face, 1);
    fn();
    g.restore();
  };

  // Where his hands are, for what he's doing.
  const climb = t.climbing && !t.stunned;
  const stride = t.moving && !climb ? Math.sin(t.walk * 9) : 0;
  const reach = climb ? Math.sin(t.walk * 8) : 0;
  const wig = Math.sin(time * 22 + seed) * H * 0.03;
  const sip = act === 'tea' && (time * 0.35 + seed * 0.13) % 1 > 0.72;
  const swish = Math.sin(time * 4 + seed) * W * 0.25;
  let front = [W * 0.36, Y(0.62)];
  let back = [-W * 0.36, Y(0.62)];
  if (climb) {
    // Up (or down) a ladder, hand over hand.
    front = [W * 0.2, Y(0.08 + 0.1 * reach)];
    back = [-W * 0.12, Y(0.08 - 0.1 * reach)];
  } else if (t.panic) {
    front = [W * 0.55, Y(0.06) + wig];
    back = [-W * 0.5, Y(0.08) - wig];
  } else if (alarm) {
    front = [W * 0.62, Y(0.44)];
    back = [-W * 0.6, Y(0.46)];
  } else if (t.moving) {
    front = [W * 0.28 + stride * W * 0.22, Y(0.62)];
    back = [-W * 0.28 - stride * W * 0.22, Y(0.62)];
  } else if (act === 'fish' || act === 'cast') {
    front = [W * 0.5, Y(0.5)];
    back = [W * 0.18, Y(0.58)];
    if (act === 'cast' && t.line?.stage === 'wind') {
      // (Winding up: arms back over his shoulder.)
      front = [-W * 0.05, Y(0.2)];
      back = [-W * 0.2, Y(0.26)];
    }
  } else if (act === 'tea') {
    front = sip ? [W * 0.42, Y(0.27)] : [W * 0.36, Y(0.5)];
  } else if (act === 'read') {
    front = [W * 0.62, Y(0.42)];
    back = [W * 0.12, Y(0.46)];
  } else if (act === 'sweep') {
    front = [W * 0.3 + swish * 0.3, Y(0.6)];
    back = [W * 0.08 + swish * 0.15, Y(0.42)];
  } else if (act === 'spyglass') {
    front = [W * 0.48, Y(0.22)];
    back = [W * 0.3, Y(0.3)];
  }
  const shoulder = (d) => [d * W * 0.22, Y(0.37)];
  const arm = ([hx, hy], d) => {
    const [sx, sy] = shoulder(d);
    g.strokeStyle = d > 0 ? coat : coatDark;
    g.lineWidth = W * 0.2;
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(hx, hy);
    g.stroke();
    g.fillStyle = skin;
    g.beginPath();
    g.arc(hx, hy, W * 0.09, 0, TAU);
    g.fill();
  };

  // Behind him: the far arm. Then legs and boots (striding if walking).
  arm(back, -1);
  for (const d of [-1, 1]) {
    const sw = stride * d * W * 0.18;
    const lift = climb ? Math.max(0, reach * d) * H * 0.12 : 0;
    g.fillStyle = cap ? '#14213d' : '#2b4c7e';
    g.fillRect(d * W * 0.15 - W * 0.11 + sw, Y(0.74), W * 0.22, Y(0.93) - Y(0.74) - lift);
    g.fillStyle = cap ? '#111111' : '#2f3e46';
    rrect(g, d * W * 0.15 - W * 0.12 + sw, Y(0.9) - lift, W * 0.32, H * 0.1, H * 0.035);
    g.fill();
  }
  // The coat.
  g.fillStyle = coat;
  g.beginPath();
  g.moveTo(-W * 0.3, Y(0.33));
  g.quadraticCurveTo(0, Y(0.27), W * 0.3, Y(0.33));
  g.quadraticCurveTo(W * 0.42, Y(0.36), W * 0.44, Y(0.5));
  g.lineTo(W * 0.5, Y(0.79));
  g.lineTo(-W * 0.5, Y(0.79));
  g.lineTo(-W * 0.44, Y(0.5));
  g.quadraticCurveTo(-W * 0.42, Y(0.36), -W * 0.3, Y(0.33));
  g.fill();
  g.strokeStyle = coatDark;
  g.lineWidth = lw;
  g.stroke();
  if (cap) {
    // Two rows of brass buttons, a white collar.
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(-W * 0.08, Y(0.31));
    g.lineTo(W * 0.14, Y(0.31));
    g.lineTo(W * 0.04, Y(0.4));
    g.fill();
    g.fillStyle = '#ffd60a';
    for (const bx of [-W * 0.04, W * 0.18]) for (const by of [0.46, 0.57, 0.68]) {
      g.beginPath();
      g.arc(bx, Y(by), W * 0.04, 0, TAU);
      g.fill();
    }
  } else {
    // Toggles down the front, a pocket.
    g.strokeStyle = coatDark;
    g.beginPath();
    g.moveTo(W * 0.1, Y(0.34));
    g.lineTo(W * 0.12, Y(0.79));
    g.stroke();
    g.fillStyle = '#6b4226';
    for (const by of [0.45, 0.56, 0.67]) g.fillRect(W * 0.13, Y(by), W * 0.12, H * 0.025);
    g.strokeStyle = coatDark;
    g.strokeRect(-W * 0.36, Y(0.58), W * 0.22, H * 0.1);
  }

  // The head.
  const r = H * 0.165;
  const hx = W * 0.04;
  const nod = act === 'nap' ? Math.sin(time * 1.2 + seed) * 0.08 + 0.12 : 0;
  const hy = Y(0.2) + nod * r;
  g.fillStyle = skin;
  g.beginPath();
  g.arc(hx, hy, r, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(hx - r * 0.62, hy + r * 0.05, r * 0.2, 0, TAU);
  g.fill();
  g.fillStyle = 'rgba(224, 122, 95, 0.35)';
  g.beginPath();
  g.arc(hx + r * 0.25, hy + r * 0.3, r * 0.2, 0, TAU);
  g.fill();
  // Eyes: open, closed (napping, or squinting down the spyglass), wide
  // (alarmed), or spinning (dizzy).
  const ink = '#1b1b2f';
  for (const [ex, ey, near] of [[hx + r * 0.12, hy - r * 0.12, false], [hx + r * 0.58, hy - r * 0.14, true]]) {
    if (dizzy) {
      g.strokeStyle = ink;
      g.lineWidth = Math.max(1, r * 0.1);
      g.beginPath();
      for (let j = 0; j < 14; j++) {
        const a = j * 0.9 + time * 8;
        const rr = (j / 14) * r * 0.2;
        g.lineTo(ex + Math.cos(a) * rr, ey + Math.sin(a) * rr);
      }
      g.stroke();
    } else if (act === 'nap' || (act === 'spyglass' && !near) || (sip && !near)) {
      g.strokeStyle = ink;
      g.lineWidth = Math.max(1, r * 0.1);
      g.beginPath();
      g.arc(ex, ey, r * 0.13, 0.2, Math.PI - 0.2);
      g.stroke();
    } else {
      const big = alarm ? 1.35 : 1;
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.ellipse(ex, ey, r * 0.17 * big, r * 0.21 * big, 0, 0, TAU);
      g.fill();
      g.fillStyle = ink;
      g.beginPath();
      g.arc(ex + r * 0.05, ey + (act === 'read' ? r * 0.06 : 0), r * 0.1, 0, TAU);
      g.fill();
    }
  }
  // Brows: bushy for the captain; up when he's alarmed.
  g.strokeStyle = cap ? '#e8e8e8' : beard || '#5d4037';
  g.lineWidth = Math.max(1, r * (cap ? 0.16 : 0.1));
  for (const ex of [hx + r * 0.12, hx + r * 0.58]) {
    const by = hy - r * (alarm ? 0.5 : 0.38);
    g.beginPath();
    g.moveTo(ex - r * 0.14, by + (alarm ? r * 0.06 : 0));
    g.lineTo(ex + r * 0.14, by);
    g.stroke();
  }
  // Beard (if he has one), nose, mouth.
  if (beard) {
    g.fillStyle = beard;
    g.beginPath();
    g.moveTo(hx - r * 0.45, hy + r * 0.05);
    g.quadraticCurveTo(hx - r * 0.35, hy + r * (cap ? 1.45 : 1.1), hx + r * 0.35, hy + r * (cap ? 1.3 : 1.0));
    g.quadraticCurveTo(hx + r * 0.95, hy + r * 0.8, hx + r * 0.92, hy + r * 0.2);
    g.quadraticCurveTo(hx + r * 0.4, hy + r * 0.45, hx - r * 0.45, hy + r * 0.05);
    g.fill();
  }
  g.fillStyle = '#e8967a';
  g.beginPath();
  g.arc(hx + r * 0.85, hy + r * 0.12, r * 0.2, 0, TAU);
  g.fill();
  if (!sip) {
    g.fillStyle = '#6d2e2e';
    g.strokeStyle = '#6d2e2e';
    g.lineWidth = Math.max(1, r * 0.08);
    g.beginPath();
    if (alarm) {
      g.ellipse(hx + r * 0.55, hy + r * 0.5, r * 0.13, r * 0.18, 0, 0, TAU);
      g.fill();
    } else if (act === 'nap') {
      g.arc(hx + r * 0.55, hy + r * 0.5, r * 0.07, 0, TAU);
      g.fill();
    } else {
      g.arc(hx + r * 0.5, hy + r * 0.35, r * 0.2, 0.4, Math.PI - 0.6);
      g.stroke();
    }
  }

  // The hat: a big yellow sou'wester -- wide brim, longer at the back --
  // or the captain's white cap with its black peak and badge.
  if (cap) {
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(hx - r * 0.95, hy - r * 0.5);
    g.lineTo(hx - r * 1.25, hy - r * 1.12);
    g.quadraticCurveTo(hx, hy - r * 1.5, hx + r * 1.32, hy - r * 1.08);
    g.lineTo(hx + r * 0.97, hy - r * 0.5);
    g.closePath();
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.2)';
    g.lineWidth = lw;
    g.stroke();
    g.fillStyle = '#1b1b2f';
    g.fillRect(hx - r * 0.97, hy - r * 0.74, r * 1.94, r * 0.26);
    g.beginPath();
    g.ellipse(hx + r * 1.0, hy - r * 0.5, r * 0.68, r * 0.14, -0.1, 0, TAU);
    g.fill();
    g.fillStyle = '#ffd60a';
    g.beginPath();
    g.arc(hx + r * 0.25, hy - r * 0.6, r * 0.13, 0, TAU);
    g.fill();
  } else {
    g.fillStyle = '#ffd60a';
    // The back flap, down over his neck.
    g.beginPath();
    g.moveTo(hx - r * 0.75, hy - r * 0.62);
    g.quadraticCurveTo(hx - r * 1.7, hy - r * 0.4, hx - r * 1.9, hy + r * 0.45);
    g.quadraticCurveTo(hx - r * 1.2, hy + r * 0.25, hx - r * 0.6, hy - r * 0.02);
    g.closePath();
    g.fill();
    // The crown.
    g.beginPath();
    g.ellipse(hx - r * 0.05, hy - r * 0.55, r * 1.1, r * 1.0, 0, Math.PI, 0);
    g.fill();
    // The brim, wide, tipped up a little at the front.
    g.beginPath();
    g.ellipse(hx - r * 0.05, hy - r * 0.52, r * 2.0, r * 0.32, -0.1, 0, TAU);
    g.fill();
    g.strokeStyle = '#d4a800';
    g.lineWidth = lw;
    g.stroke();
    g.beginPath();
    g.ellipse(hx - r * 0.05, hy - r * 0.55, r * 1.1, r * 1.0, 0, Math.PI, 0);
    g.stroke();
  }

  // What he's holding.
  if (act === 'cast') {
    // His rod: forward, the line out from its tip (drawn with the world);
    // or, winding up, back over his shoulder.
    const [ax, ay] = back;
    const k = t.line?.stage === 'wind' ? Math.min(1, t.line.k * 1.6) : 0;
    const fwd = [W * 0.5 + ROD.x * s, Y(0.5) - ROD.y * s];
    const bk = [-W * 0.3 - 0.9 * s, Y(0.5) - 1.55 * s];
    const tip = [fwd[0] + (bk[0] - fwd[0]) * k, fwd[1] + (bk[1] - fwd[1]) * k];
    g.strokeStyle = '#7b4a1e';
    g.lineWidth = Math.max(1.5, s * 0.045);
    g.beginPath();
    g.moveTo(ax - W * 0.1, ay + H * 0.04);
    g.lineTo(tip[0], tip[1]);
    g.stroke();
    // (A reel on it.)
    g.fillStyle = '#5c677d';
    g.beginPath();
    g.arc(ax + (tip[0] - ax) * 0.12, ay + (tip[1] - ay) * 0.12, Math.max(1.5, s * 0.07), 0, TAU);
    g.fill();
    if (k > 0) {
      g.strokeStyle = 'rgba(255,255,255,0.85)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(tip[0], tip[1]);
      g.lineTo(tip[0] - 0.05 * s, tip[1] + 0.4 * s);
      g.stroke();
    }
  } else if (act === 'fish') {
    const [ax, ay] = back;
    const tip = [W * 0.5 + 1.5 * s, Y(0.5) - 1.05 * s];
    g.strokeStyle = '#7b4a1e';
    g.lineWidth = Math.max(1.5, s * 0.045);
    g.beginPath();
    g.moveTo(ax - W * 0.1, ay + H * 0.04);
    g.lineTo(tip[0], tip[1]);
    g.stroke();
    // The line down to his float on the water -- which bobs, and now and
    // then dips (a bite!).
    const wl = v.sy(WATER) - v.sy(pos.y);
    let bob = Math.sin(time * 2 + seed) * s * 0.03;
    if ((time + seed) % 6 < 0.7) bob += s * 0.09;
    const fy = wl + bob;
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(tip[0], tip[1]);
    g.quadraticCurveTo(tip[0] + s * 0.05, (tip[1] + fy) / 2, tip[0], fy - s * 0.07);
    g.stroke();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(tip[0], fy, s * 0.07, 0, Math.PI);
    g.fill();
    g.fillStyle = '#e63946';
    g.beginPath();
    g.arc(tip[0], fy, s * 0.07, Math.PI, 0);
    g.fill();
  } else if (act === 'sweep') {
    const foot = [W * 0.65 + swish, Y(1)];
    g.strokeStyle = '#a1662f';
    g.lineWidth = Math.max(1.5, s * 0.04);
    g.beginPath();
    g.moveTo(-W * 0.05 + swish * 0.1, Y(0.32));
    g.lineTo(foot[0], foot[1] - H * 0.08);
    g.stroke();
    g.fillStyle = '#e9c46a';
    g.beginPath();
    g.moveTo(foot[0] - W * 0.12, foot[1] - H * 0.1);
    g.lineTo(foot[0] + W * 0.12, foot[1] - H * 0.06);
    g.lineTo(foot[0] + W * 0.22, foot[1]);
    g.lineTo(foot[0] - W * 0.22, foot[1]);
    g.closePath();
    g.fill();
  } else if (act === 'spyglass') {
    const ey = hy - r * 0.14;
    const sway = Math.sin(time * 0.7 + seed) * s * 0.04;
    g.fillStyle = '#c9a227';
    g.strokeStyle = '#7a5c12';
    g.lineWidth = lw;
    const segs = [[hx + r * 0.45, r * 0.13, 0.2], [hx + r * 0.45 + 0.2 * s, r * 0.16, 0.2], [hx + r * 0.45 + 0.4 * s, r * 0.2, 0.18]];
    for (const [x0, rr, len] of segs) {
      g.beginPath();
      g.rect(x0, ey - rr + sway * ((x0 - hx) / s), len * s, rr * 2);
      g.fill();
      g.stroke();
    }
  } else if (act === 'tea') {
    const [mx, my] = front;
    g.fillStyle = '#ffffff';
    g.fillRect(mx - W * 0.06, my - H * 0.1, W * 0.2, H * 0.11);
    g.fillStyle = '#457b9d';
    g.fillRect(mx - W * 0.06, my - H * 0.07, W * 0.2, H * 0.025);
    if (!sip) {
      // Steam.
      g.strokeStyle = 'rgba(255,255,255,0.8)';
      g.lineWidth = Math.max(1, s * 0.02);
      for (let j = 0; j < 2; j++) {
        const ph = (time * 0.8 + j * 0.5) % 1;
        const sx0 = mx + W * (0.0 + j * 0.08);
        g.beginPath();
        g.moveTo(sx0, my - H * 0.12 - ph * H * 0.15);
        g.quadraticCurveTo(sx0 + W * 0.08, my - H * 0.17 - ph * H * 0.15, sx0, my - H * 0.22 - ph * H * 0.15);
        g.stroke();
      }
    }
  }

  // The near arm, over all that.
  arm(front, 1);
  if (act === 'read') {
    // The paper, held up (and lowered now and then for a look round).
    const peek = (time * 0.25 + seed * 0.21) % 1 > 0.8 ? H * 0.07 : 0;
    const px = W * 0.08;
    const py = Y(0.3) + peek;
    const pw = W * 0.72;
    const ph = H * 0.32;
    g.fillStyle = '#f5f1e6';
    g.fillRect(px, py, pw, ph);
    g.strokeStyle = 'rgba(0,0,0,0.25)';
    g.lineWidth = 1;
    g.strokeRect(px, py, pw, ph);
    g.beginPath();
    g.moveTo(px + pw / 2, py);
    g.lineTo(px + pw / 2, py + ph);
    g.stroke();
    g.fillStyle = 'rgba(40,40,40,0.55)';
    g.fillRect(px + pw * 0.08, py + ph * 0.1, pw * 0.34, ph * 0.12);
    for (let j = 0; j < 4; j++) {
      g.fillRect(px + pw * 0.08, py + ph * (0.32 + j * 0.15), pw * 0.34, Math.max(1, ph * 0.04));
      g.fillRect(px + pw * 0.58, py + ph * (0.12 + j * 0.18), pw * 0.34, Math.max(1, ph * 0.04));
    }
    g.fillStyle = skin;
    for (const [qx, qy] of [[px + pw, py + ph * 0.4], [px, py + ph * 0.45]]) {
      g.beginPath();
      g.arc(qx, qy, W * 0.09, 0, TAU);
      g.fill();
    }
  }

  // Napping: zeds drifting up. Panicking: "!". Dizzy: stars round his head.
  if (act === 'nap') {
    g.strokeStyle = '#ffffff';
    g.lineWidth = Math.max(1.5, s * 0.03);
    for (let j = 0; j < 3; j++) {
      const ph = (time * 0.4 + j / 3) % 1;
      const zs = r * (0.35 + ph * 0.4);
      unflip(face * (hx + r * (0.6 + ph * 1.2)), hy - r * (1.2 + ph * 2.2), () => {
        g.globalAlpha = 1 - ph;
        g.beginPath();
        g.moveTo(-zs / 2, -zs / 2);
        g.lineTo(zs / 2, -zs / 2);
        g.lineTo(-zs / 2, zs / 2);
        g.lineTo(zs / 2, zs / 2);
        g.stroke();
        g.globalAlpha = 1;
      });
    }
  }
  if (t.panic) {
    unflip(face * hx, hy - r * 2.1 + Math.sin(time * 14) * r * 0.1, () => {
      g.fillStyle = '#e63946';
      g.beginPath();
      g.moveTo(-r * 0.16, -r * 0.6);
      g.lineTo(r * 0.16, -r * 0.6);
      g.lineTo(r * 0.07, r * 0.15);
      g.lineTo(-r * 0.07, r * 0.15);
      g.fill();
      g.beginPath();
      g.arc(0, r * 0.38, r * 0.12, 0, TAU);
      g.fill();
    });
    // Sweat.
    g.fillStyle = '#9ad1ff';
    g.beginPath();
    g.arc(hx - r * 0.9, hy - r * 0.1 + ((time * 2) % 1) * r * 0.6, r * 0.12, 0, TAU);
    g.fill();
  }
  if (dizzy && !t.panic) {
    g.fillStyle = '#ffd60a';
    for (let j = 0; j < 3; j++) {
      const a = time * 4 + (j * TAU) / 3;
      const sx0 = hx + Math.cos(a) * r * 1.3;
      const sy0 = hy - r * 1.1 + Math.sin(a) * r * 0.35;
      g.beginPath();
      for (let q = 0; q < 10; q++) {
        const aa = -Math.PI / 2 + (q * Math.PI) / 5;
        const rr = (q % 2 ? 0.07 : 0.17) * r * 1.4;
        g.lineTo(sx0 + Math.cos(aa) * rr, sy0 + Math.sin(aa) * rr);
      }
      g.fill();
    }
  }
  g.restore();
}

// A fisherman who's gone in: his head (and hat) bobbing in the waves, an
// arm waving -- swimming for the shore.
export function swimmer(g, v, size, x, y, time, age) {
  const k = FISHERMEN[size];
  const r = k.h * 0.2 * v.s;
  const cap = size === 'captain';
  const cx = v.sx(x);
  const cy = v.sy(y);
  g.save();
  g.lineCap = 'round';
  // The waving arm.
  const wave = Math.sin(age * 10) * r * 0.5;
  g.strokeStyle = cap ? '#1d3557' : '#ffc300';
  g.lineWidth = r * 0.45;
  g.beginPath();
  g.moveTo(cx + r * 0.8, cy + r * 0.6);
  g.lineTo(cx + r * 1.4 + wave, cy - r * 1.2);
  g.stroke();
  g.fillStyle = '#f1c27d';
  g.beginPath();
  g.arc(cx + r * 1.4 + wave, cy - r * 1.2, r * 0.28, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(cx, cy, r, 0, TAU);
  g.fill();
  g.fillStyle = '#1b1b2f';
  for (const d of [-0.3, 0.3]) {
    g.beginPath();
    g.arc(cx + d * r, cy - r * 0.1, r * 0.12, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#6d2e2e';
  g.beginPath();
  g.ellipse(cx, cy + r * 0.45, r * 0.15, r * 0.2, 0, 0, TAU);
  g.fill();
  if (cap) {
    g.fillStyle = '#ffffff';
    g.fillRect(cx - r * 1.0, cy - r * 1.2, r * 2.0, r * 0.55);
    g.fillStyle = '#1b1b2f';
    g.fillRect(cx - r * 1.0, cy - r * 0.75, r * 2.0, r * 0.2);
  } else {
    g.fillStyle = '#ffd60a';
    g.beginPath();
    g.ellipse(cx, cy - r * 0.45, r * 1.02, r * 0.92, 0, Math.PI, 0);
    g.fill();
    g.beginPath();
    g.ellipse(cx, cy - r * 0.42, r * 1.8, r * 0.3, Math.sin(age * 5) * 0.15, 0, TAU);
    g.fill();
  }
  g.restore();
}

// A fish, `r` metres round, at (x, y), facing `dir` (radians; 0 = right).
// `puffed` for a pufferfish blown up; `mood` 'mad' (brows down) or 'wee'.
export function fish(g, v, kind, x, y, r, dir = 0, time = 0, { puffed = false, flip = false, mood = 'mad' } = {}) {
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
  // (In the story, before they got mad: happy, or worried.)
  if (mood !== 'happy') {
    g.beginPath();
    if (mood === 'worried') {
      g.moveTo(R * 0.15, -R * 0.45);
      g.lineTo(R * 0.68, -R * 0.66);
    } else {
      g.moveTo(R * 0.15, -R * 0.62);
      g.lineTo(R * 0.72, -R * 0.4);
    }
    g.stroke();
  }
  g.lineWidth = Math.max(1, R * 0.08);
  g.beginPath();
  if (mood === 'happy') {
    g.moveTo(R * 0.6, R * 0.25);
    g.quadraticCurveTo(R * 0.8, R * 0.48, R * 0.95, R * 0.22);
  } else if (mood === 'worried') {
    g.arc(R * 0.8, R * 0.33, R * 0.08, 0, TAU);
  } else {
    g.moveTo(R * 0.62, R * 0.32);
    g.quadraticCurveTo(R * 0.82, R * 0.22, R * 0.93, R * 0.36);
  }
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
