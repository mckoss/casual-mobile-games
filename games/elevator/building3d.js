// Elevator Operator in 3D: a tower built from its layout (play.js's
// Tower: rowY, rowH, x0, x1, doorX, panelX, shaftX...) -- the building, its
// rooms furnished, the street and the ground -- and, each frame, everything
// that moves put in its place: the people (walking, queueing, at their
// desks, eating, working out), the lifts' cars and their riders, cars in
// the garage, helicopters, the cat.
//
// In the tower's frame (scene.js's still()): units of the models' size, s
// screen pixels to one; x along, y back, z up -- the screen's y down is -z.
import * as THREE from '../carnival/lib/three.js';
import { Kit } from '../benji/models.js';
import { poseVehicle } from '../benji/models.js';
import * as Mo from './models.js';

const M = Mo.M;
const PI = Math.PI;
const DEPTH = 0.72; // how deep the rooms are (a person is 0.45 tall)

// Pixels to a unit, for people of sprite size px (a person, 16 * px tall
// on the screen, is 0.45 units).
export const unit = (px) => (px * 16) / 0.45;

// A stable little hash, for the looks of people at their desks.
const hash = (...n) => n.reduce((h, v) => (Math.imul(h ^ v, 2654435761) >>> 0) % 1000003, 7);

// The floors' finishes: what each kind of floor is floored and walled with.
const FINISH = {
  garage: { floor: () => M.plaster('#8d9096'), wall: () => M.plaster('#a4a7ad') },
  lobby: { floor: () => M.stone('#efe6d6'), wall: () => M.plaster('#e8d9b8') },
  restaurant: { floor: () => M.wood('#8a5a3c'), wall: () => M.plaster('#e9c7b8') },
  office: { floor: () => M.cloth('#7d8aa0'), wall: () => M.plaster('#ece5d6') },
  gym: { floor: () => M.rubber(), wall: () => M.plaster('#cfe7e3') },
  home: { floor: () => M.wood('#c49a6c'), wall: () => M.plaster('#e6def2') },
  roof: { floor: () => M.plaster('#b9b2a4'), wall: () => M.plaster('#b9b2a4') },
};

// The helipad: a dark disc, a yellow ring and an H (a texture).
let padTex = null;
function helipad() {
  if (!padTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    g.fillStyle = '#3b3f48';
    g.beginPath();
    g.arc(64, 64, 63, 0, PI * 2);
    g.fill();
    g.strokeStyle = '#ffd23f';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(64, 64, 52, 0, PI * 2);
    g.stroke();
    g.fillStyle = '#ffd23f';
    g.font = '900 64px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('H', 64, 68);
    padTex = new THREE.CanvasTexture(c);
    padTex.colorSpace = THREE.SRGBColorSpace;
  }
  return new THREE.MeshStandardMaterial({ map: padTex, roughness: 0.8, transparent: true, alphaTest: 0.5 });
}

// The lifts' glass doors: clear, with a sheen.
let glassDoor = null;
const doorGlass = () => (glassDoor ??= new THREE.MeshStandardMaterial({ color: '#c8dcea', transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.4, depthWrite: false }));

// ------------------------------------------------------------------ building

// The tower T's building, its rooms furnished, the street and the ground,
// into the group g. Returns the places for people at their desks, at
// table, working out, at home: for each floor, [{ x, y, z, h, how, opts }].
export function build(T, g) {
  const S = T.S;
  const B = T.B;
  const X = (x) => x / S;
  const floorZ = (f) => -(T.rowY(f) + T.rowH) / S;
  const RH = T.rowH / S;
  const D = DEPTH;
  const slab = 3 / S;
  const wallT = 7 / S;
  const x0 = X(T.x0);
  const x1 = X(T.x1);
  const room1 = X(T.shaftX[0] - T.gap / 2); // where the rooms end (the lifts beyond)
  const k = new Kit();
  const slots = [];
  // (Faced in granite: a rosy one for the flats, a warm grey for offices.)
  const facade = B.type === 'residential' ? Mo.granite('#d7a89a') : Mo.granite('#ddd6ca');
  const bottom = -T.H / S;
  const street = floorZ(B.ground);
  const roofZ = floorZ(B.roof);
  const top = -T.rowY(B.roof) / S;
  // The ground, cut away: earth either side of the building and under it;
  // in the garage rows on the left, the ramp down from the street.
  const earth = M.plaster('#6b5641');
  const tw = X(T.W);
  k.box(earth, x1 + wallT, -0.05, bottom, Math.max(tw, x1 + wallT + 0.01), D + 0.4, street - 0.02);
  const low = floorZ(0);
  k.box(earth, -0.5, -0.05, bottom, tw + 0.5, D + 0.4, low - slab);
  for (const f of B.garage) {
    const z0 = floorZ(f);
    k.box(earth, -0.5, -0.05, z0 + RH * 0.78, x0 - wallT, D + 0.4, z0 + RH);
    k.box(M.matte('#3d3d42'), -0.5, -0.05, z0 - slab, x0, D + 0.4, z0);
    k.box(M.plaster('#4a4a50'), -0.5, D, z0, x0, D + 0.4, z0 + RH * 0.78);
    for (let x = -0.4; x < x0 - 0.05; x += 0.2) k.box(M.matte('#e9d36a'), x, D * 0.4, z0, x + 0.09, D * 0.4 + 0.015, z0 + 0.002);
  }
  // The street: the pavement, a street lamp.
  k.box(M.stone('#a7a7a7'), -0.5, -0.05, street - 0.04, x0, D + 0.4, street);
  k.box(M.matte('#4a4a4f'), -0.5, -0.05, street - 0.08, x0, D + 0.4, street - 0.04);
  const lx = x0 * 0.3;
  k.rod(M.metal('#3b3f4a'), [lx, D * 0.3, street], [lx, D * 0.3, street + RH * 0.95], 0.012);
  k.rod(M.metal('#3b3f4a'), [lx, D * 0.3, street + RH * 0.95], [lx + 0.08, D * 0.3, street + RH * 0.95], 0.01);
  k.box(M.glow('#ffe39a'), lx + 0.05, D * 0.3 - 0.02, street + RH * 0.93, lx + 0.1, D * 0.3 + 0.02, street + RH * 0.95);
  // The building's sides, from the lowest garage to the roof.
  k.box(facade, x0 - wallT, -0.03, low - slab, x0, D + 0.05, street);
  k.box(facade, x0 - wallT, -0.03, street + RH * 0.86, x0, D + 0.05, roofZ);
  k.box(facade, x1, -0.03, low - slab, x1 + wallT, D + 0.05, roofZ);
  // (The lobby's front, glass onto the street.)
  k.box(M.glass(), x0 - wallT * 0.6, 0.1, street, x0 - wallT * 0.4, D - 0.05, street + RH * 0.86);
  // The lifts' shafts: dark, a rail either side, the walls between.
  const core = M.plaster('#4a4e57');
  for (let i = 0; i < T.shaftX.length; i++) {
    const sx = X(T.shaftX[i]);
    const w = X(T.shaftW);
    k.box(core, sx, D - 0.02, low - slab, sx + w, D + 0.03, top + RH * 0.02);
    for (const xx of [sx + 0.02, sx + w - 0.03]) k.box(M.metal('#8a919c'), xx, D - 0.06, low, xx + 0.01, D - 0.02, top);
  }
  for (let i = 0; i <= T.shaftX.length; i++) {
    const a = i === 0 ? room1 : X(T.shaftX[i - 1] + T.shaftW);
    const b = i === T.shaftX.length ? x1 : X(T.shaftX[i]);
    if (b > a) k.box(facade, a, -0.02, low - slab, b, D + 0.05, top);
  }
  // Each floor.
  for (let f = 0; f < B.floors; f++) {
    const kind = B.kinds[f];
    const fin = FINISH[kind] || FINISH.office;
    const z0 = floorZ(f);
    const z1 = z0 + RH;
    slots[f] = [];
    // The floor (its finish on the slab), and the slab's edge.
    k.box(M.plaster('#c9c1b0'), x0, -0.02, z0 - slab, room1, D, z0 - 0.004);
    // (The slab's front edge faced in the granite, a band at every floor.)
    if (f > 0) k.box(facade, x0, -0.035, z0 - slab, room1, -0.015, z0 - 0.004);
    k.box(fin.floor(), x0, 0, z0 - 0.004, room1, D, z0);
    if (f === B.roof) {
      roof(T, k, f, z0, x0, room1, D, RH);
      continue;
    }
    // The back wall; windows in it (but the garage, the lobby).
    k.box(fin.wall(), x0, D, z0, room1, D + 0.03, z1);
    if (kind !== 'garage' && kind !== 'lobby') {
      const from = X(T.doorX + T.spriteW * 1.5);
      for (let x = from + 0.12; x < room1 - 0.25; x += 0.42) {
        k.box(M.matte('#f6f1e6'), x - 0.01, D - 0.008, z0 + RH * 0.42, x + 0.2, D, z0 + RH * 0.84);
        k.box(M.glass(), x, D - 0.01, z0 + RH * 0.44, x + 0.19, D - 0.008, z0 + RH * 0.82);
      }
    }
    // Ceiling lights.
    if (kind !== 'garage') for (let x = x0 + 0.25; x < room1 - 0.1; x += 0.55) Mo.ceilingLight(k, x, D * 0.5, z1 - slab, 0.12);
    else for (let x = x0 + 0.3; x < room1 - 0.1; x += 0.7) Mo.ceilingLight(k, x, D * 0.5, z1 - slab, 0.16);
    // Where people come from: a door in the back wall.
    if (kind !== 'garage') {
      const dx0 = X(T.doorX - 2);
      const dx1 = X(T.doorX + T.spriteW + 2);
      const door = kind === 'lobby' ? M.glass() : kind === 'home' ? M.wood('#5c6b8a') : M.wood('#8a6a44');
      k.box(M.matte('#5b4a2e'), dx0 - 0.012, D - 0.012, z0, dx1 + 0.012, D - 0.002, z0 + RH * 0.88 + 0.012);
      k.box(door, dx0, D - 0.016, z0, dx1, D - 0.01, z0 + RH * 0.88);
      k.ball(M.metal('#c9a227'), dx1 - 0.025, D - 0.02, z0 + RH * 0.45, 0.008, 6);
    }
    // The call buttons' plate, by the lifts (the buttons are drawn over it).
    k.box(M.metal('#c9a54b'), X(T.panelX), D * 0.35, z0 + RH * 0.18, X(T.panelX + T.panelW), D * 0.35 + 0.012, z0 + RH * 0.8);
    furnish(T, k, f, kind, z0, D, RH, slots[f]);
  }
  // The lifts' machine room over the shafts.
  const mx0 = X(T.shaftX[0] - 3);
  k.box(facade, mx0, -0.02, top, x1, D + 0.03, top + RH * 0.5);
  if (T.tall) crown(T, k, top, D);
  g.add(k.build());
  return slots;
}

// The roof: open to the sky; the helipad; a garden (on the flats); a low
// wall round the edge.
function roof(T, k, f, z0, x0, room1, D, RH) {
  const S = T.S;
  const B = T.B;
  k.box(M.plaster('#b8ab92'), x0, D - 0.02, z0, room1, D + 0.03, z0 + RH * 0.18);
  k.box(M.plaster('#b8ab92'), x0, -0.02, z0, x0 + 0.03, D, z0 + RH * 0.38);
  if (B.type === 'residential') {
    k.box(M.leaves('#6aa84f'), x0 + 0.03, 0.02, z0, room1 - 0.02, D - 0.03, z0 + 0.01);
    for (let x = (T.padCX + T.padR * 2 + 10) / S; x < room1 - 0.15; x += 0.42) k.place(Mo.tree(0.42, Math.round(x * 13)), x, D * 0.6, z0, 0, 0.6);
  }
}

// The tall ones: crowned like the Empire State Building -- stepped
// setbacks, piers and dark window strips, the mast, the antenna.
function crown(T, k, top, D) {
  const S = T.S;
  const cx = (T.panelX + T.x1) / 2 / S;
  const bw = ((T.x1 - T.panelX) * 1.25) / S;
  const H = T.crownH / S;
  const stone = Mo.granite('#e2dbcd');
  const pier = Mo.granite('#b8ab92');
  let z = top + (T.rowH * 0.5) / S;
  const yc = D * 0.5;
  const tier = (w, h, n) => {
    const d = Math.min(D * 0.9, w * 0.8);
    k.box(stone, cx - w / 2, yc - d / 2, z, cx + w / 2, yc + d / 2, z + h);
    for (let i = 0; i <= n; i++) {
      const x = cx - w / 2 + (w * i) / Math.max(1, n);
      if (n) k.box(pier, x - 0.008, yc - d / 2 - 0.006, z, x + 0.008, yc - d / 2, z + h);
      if (n && i < n) k.box(M.glass(), x + w / n / 2 - 0.006, yc - d / 2 - 0.004, z + h * 0.15, x + w / n / 2 + 0.006, yc - d / 2, z + h * 0.85);
    }
    k.box(pier, cx - w / 2 - 0.01, yc - d / 2 - 0.01, z + h - 0.012, cx + w / 2 + 0.01, yc + d / 2 + 0.01, z + h);
    z += h;
  };
  tier(bw * 0.78, H * 0.14, 14);
  tier(bw * 0.6, H * 0.13, 10);
  tier(bw * 0.44, H * 0.12, 8);
  tier(bw * 0.3, H * 0.1, 6);
  k.add(stone, new THREE.CylinderGeometry(bw * 0.06, bw * 0.15, H * 0.12, 8).rotateX(PI / 2).translate(cx, yc, z + H * 0.06));
  z += H * 0.12;
  tier(bw * 0.1, H * 0.09, 3);
  tier(bw * 0.075, H * 0.07, 2);
  tier(bw * 0.05, H * 0.05, 0);
  k.rod(M.metal('#8d8d8d'), [cx, yc, z], [cx, yc, z + H * 0.16], 0.006, 0.003);
  T.beacon = { x: cx, y: yc, z: z + H * 0.16 };
}

// A room's furniture, by kind -- and the places for the people in it.
function furnish(T, k, f, kind, z0, D, RH, slots) {
  const S = T.S;
  // (Clear of the door and the head count over the room's left end.)
  const from = (T.doorX + T.spriteW + 8 + Math.max(T.spriteW * 0.7, T.rowH * 0.95)) / S;
  const to = (T.panelX - T.spriteW * 0.8) / S;
  const yb = D * 0.6; // (along the back half: the front's for walking)
  const add = (x, y, h, how, opts = {}) => slots.push({ x, y, z: z0, h, how, opts });
  if (kind === 'office') {
    let n = 0;
    for (let x = from + 0.12; x < to - 0.08; x += 0.36) {
      const d = new Kit();
      Mo.desk(d, 0, 0, 0, hash(f, n));
      k.place(d, x + 0.07, yb, z0, -PI / 2);
      Mo.chair(k, x - 0.07, yb, z0, 1);
      add(x - 0.075, yb, 0, 'type');
      n++;
    }
    Mo.plant(k, from - 0.05, D * 0.85, z0, 1.1);
    Mo.cabinet(k, to - 0.02, D * 0.85, z0);
  } else if (kind === 'restaurant') {
    for (let x = from + 0.16; x < to - 0.1; x += 0.4) {
      Mo.table(k, x, yb, z0);
      Mo.seat(k, x - 0.085, yb, z0, 1);
      Mo.seat(k, x + 0.085, yb, z0, -1);
      add(x - 0.08, yb, 0, 'eat');
      add(x + 0.08, yb, PI, 'eat');
    }
    // (Pendant lamps over the tables.)
    for (let x = from + 0.16; x < to - 0.1; x += 0.4) {
      k.rod(M.metal('#333'), [x, yb, z0 + RH - 0.01], [x, yb, z0 + RH * 0.7], 0.003);
      k.add(M.glow('#ffcf7a'), new THREE.SphereGeometry(0.025, 10, 6, 0, PI * 2, 0, PI / 2).rotateX(PI / 2).translate(x, yb, z0 + RH * 0.68));
    }
    Mo.plant(k, to + 0.02, D * 0.85, z0, 1.2);
  } else if (kind === 'gym') {
    // A mirror along the back wall; the stations in turn.
    k.box(M.chrome(), from - 0.05, D - 0.004, z0 + RH * 0.12, to + 0.05, D - 0.001, z0 + RH * 0.86);
    const stations = ['run', 'curl', 'squat', 'cycle'];
    let i = 0;
    for (let x = from + 0.15; x < to - 0.08; x += 0.36) {
      const how = stations[i++ % stations.length];
      if (how === 'run') {
        Mo.treadmill(k, x, yb, z0);
        add(x - 0.01, yb, 0, 'run', {});
        slots[slots.length - 1].z = z0 + 0.04;
      } else if (how === 'curl') {
        Mo.dumbbellRack(k, x, D * 0.84, z0);
        add(x, yb * 0.85, -PI / 2, 'curl', { weights: true });
      } else if (how === 'squat') {
        for (const dy of [-0.13, 0.13]) k.box(M.metal('#2f3238'), x - 0.006, yb + dy - 0.006, z0, x + 0.006, yb + dy + 0.006, z0 + 0.32);
        k.box(M.rubber(), x - 0.12, yb - 0.17, z0, x + 0.12, yb + 0.17, z0 + 0.008);
        add(x, yb, -PI / 2, 'squat', { barbell: true });
      } else {
        Mo.bike(k, x, yb, z0);
        add(x - 0.035, yb, 0, 'cycle');
        slots[slots.length - 1].z = z0 + 0.02;
      }
    }
  } else if (kind === 'home') {
    let n = 0;
    for (let x = from + 0.2; x < to - 0.15; x += 0.55) {
      const col = ['#6d597a', '#457b9d', '#bc6c25', '#2a9d8f'][hash(f, n) % 4];
      k.box(M.cloth(['#e9c46a', '#a8dadc', '#f4a261'][hash(f, n, 1) % 3]), x - 0.2, yb - 0.15, z0, x + 0.2, yb + 0.1, z0 + 0.003);
      Mo.sofa(k, x, yb + 0.05, z0, col);
      add(x - 0.07, yb + 0.03, -PI / 2, 'sofa');
      add(x + 0.07, yb + 0.03, -PI / 2, 'sofa');
      Mo.lamp(k, x + 0.25, D * 0.8, z0);
      n++;
    }
    Mo.plant(k, from - 0.05, D * 0.85, z0, 1.1);
  } else if (kind === 'lobby') {
    Mo.reception(k, (from + to) / 2, D * 0.72, z0);
    Mo.plant(k, from, D * 0.82, z0, 1.4);
    Mo.plant(k, to, D * 0.82, z0, 1.4);
  } else if (kind === 'garage') {
    for (let x = (T.doorX + T.carW()) / S; x < to; x += (T.carW() + 4) / S) k.box(M.plaster('#9da0a6'), x, D - 0.08, z0, x + 0.05, D, z0 + RH);
  }
  // (Sitting, the seat's under them: at desks and tables, people sit 0.11
  // up -- posePerson lowers them to it.)
  return slots;
}

// ------------------------------------------------------------------ what moves

// Everything that moves, for tower T (number k) in scene sc, at time t.
export function sync(T, k, sc, time) {
  const S = T.S;
  const B = T.B;
  const { sim } = T;
  const D = DEPTH;
  const floorZ = (f) => -(T.rowY(f) + T.rowH) / S;
  const yWalk = D * 0.2;
  // People about: walking in, queueing, stepping into a lift and out.
  for (const v of T.people.values()) {
    if (v.hidden) continue;
    const pressing = v.pressT !== undefined && sim.t - v.pressT < 0.5 && (v.mode === 'wait' || v.mode === 'board') && !v.moving;
    const how = pressing ? 'press' : v.moving ? 'walk' : v.mode === 'wait' ? impatience(sim.t - (v.since ?? sim.t), time, v.id) : 'stand';
    const h = pressing ? 0 : v.moving ? (v.dir > 0 ? 0 : PI) : -PI / 2;
    const cx = v.x + T.spriteW / 2;
    const step = cx > T.shaftX[0] - T.gap ? 2 / S : 0;
    sc.put(k, `p:${v.id}`, String(v.look), () => Mo.person(v.look), (o) => {
      o.position.set(cx / S, yWalk, floorZ(v.floor) + step);
      o.rotation.z = h;
      Mo.posePerson(o, how, time, v.id);
    });
  }
  // People staying a while: at their desks, at table, working out, at home.
  for (let f = 0; f < B.floors; f++) {
    const places = T.slots?.[f];
    if (!places?.length) continue;
    const n = Math.min(sim.occupancy[f] || 0, places.length);
    // (Spread along the room, not all at one end.)
    const order = places.map((_, i) => i).sort((a, b) => hash(f, a) - hash(f, b));
    for (let j = 0; j < n; j++) {
      const i = order[j];
      const s = places[i];
      const look = [hash(f, i, 1) % 16, hash(f, i, 2) % 16, hash(f, i, 3) % 11, hash(f, i, 4) % 18];
      sc.put(k, `o:${f}:${i}`, `${look}${s.how}`, () => Mo.person(look, s.opts), (o) => {
        o.position.set(s.x, s.y, s.z);
        o.rotation.z = s.h;
        Mo.posePerson(o, s.how, time, i + f * 5);
      });
    }
  }
  // The lifts' cars, their riders, their cables.
  const ch = T.rowH - 3;
  for (let i = 0; i < sim.cars.length; i++) {
    const car = sim.cars[i];
    const cy = T.top + (B.floors - 1 - car.pos) * T.rowH;
    const cx = T.shaftX[i] + 4;
    const cw = T.shaftW - 8;
    const base = -(cy + 1 + ch) / S;
    sc.put(k, `cab:${i}`, `${cw}x${ch}`, () => cabin(cw / S, ch / S, D), (o) => {
      o.position.set(cx / S, 0, base);
      const open = car.open * (cw / S - 0.02) * 0.25;
      o.getObjectByName('door-l').position.x = -open;
      o.getObjectByName('door-r').position.x = open;
    });
    const topZ = -T.rowY(B.roof) / S;
    sc.put(k, `cable:${i}`, 'c', () => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1, 6).rotateX(PI / 2).translate(0, 0, 0.5), M.metal('#555a63'));
      return m;
    }, (o) => {
      o.position.set((cx + cw / 2) / S, D * 0.45, base + ch / S);
      o.scale.z = Math.max(0.01, topZ - (base + ch / S));
    });
    car.riders.forEach((p, j) => {
      if (T.people.get(p.id)?.mode === 'board') return;
      const x = T.riderX(i, j) + T.spriteW / 2;
      sc.put(k, `r:${p.id}`, String(p.look), () => Mo.person(p.look), (o) => {
        o.position.set(x / S, D * 0.3, base + 0.012);
        o.rotation.z = -PI / 2;
        Mo.posePerson(o, 'stand', time, p.id);
      });
    });
  }
  // Cars in the garage: driving in, parked, driving out.
  for (const c of T.autos) {
    c.id ??= (T.autoSeq = (T.autoSeq || 0) + 1);
    const len = T.carW() / S;
    sc.put(k, `car:${c.id}`, String(c.colour), () => scaled(Mo.vehicle('car', Mo.CAR_PAINT[c.colour % 4]), len), (o) => {
      o.position.set((c.x + T.carW() / 2) / S, D * 0.48, floorZ(c.floor));
      if (c.state === 'out') o.rotation.z = PI;
      else if (c.state === 'in') o.rotation.z = 0;
    });
  }
  // Helicopters.
  for (const h of T.helis) {
    h.id ??= (T.heliSeq = (T.heliSeq || 0) + 1);
    sc.put(k, `heli:${h.id}`, 'h', () => scaled(Mo.vehicle('heli', '#d62828'), Math.max(0.9, (T.padR * 3.2) / S)), (o) => {
      o.position.set(h.x / S, D * 0.45, -(h.y - 1) / S);
      o.rotation.z = 0;
      const spin = h.state === 'landed' && (h.leaveAt === undefined || h.t < h.landedAt + 0.5) ? 0.3 : 1;
      poseVehicle(o.userData.inner, { t: time * spin, kind: 'heli' });
    });
  }
  // The helipad.
  if (B.roof !== undefined) {
    sc.put(k, 'pad', `${T.padR}`, () => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(1, 40), helipad());
      m.receiveShadow = true;
      return m;
    }, (o) => {
      o.position.set(T.padCX / S, D * 0.45, floorZ(B.roof) + 0.003);
      o.scale.setScalar(Math.min(D * 0.42, (T.padR * 1.4) / S));
    });
  }
  // The cat.
  const cat = T.cat;
  if (cat && cat.state !== 'away') {
    let x;
    let z;
    let how;
    let h;
    let y = D * 0.32;
    if (cat.state === 'ride') {
      const car = sim.cars[cat.lift];
      const cy = T.top + (B.floors - 1 - car.pos) * T.rowH;
      x = T.shaftX[cat.lift] + T.shaftW - 8 - cat.w / 2;
      z = -(cy + 1 + ch) / S + 0.012;
      how = 'curl';
      h = PI;
      y = D * 0.5;
    } else {
      x = cat.x + cat.w / 2;
      z = floorZ(cat.floor);
      how = cat.state === 'sit' ? 'sit' : 'walk';
      h = cat.state === 'sit' ? -PI / 2 - 0.5 * cat.dir : cat.dir > 0 ? 0 : PI;
    }
    sc.put(k, 'cat', cat.coat.k, () => scaled(Mo.cat(cat.coat), 0.17), (o) => {
      o.position.set(x / S, y, z);
      o.rotation.z = h;
      Mo.poseCat(o.userData.inner, how, time);
    });
  }
  // The red light on the antenna (or the machine room), blinking.
  if (Math.sin(time * 3) > 0) {
    const b = T.beacon || { x: (T.x1 - 6) / S, y: D * 0.3, z: -(T.rowY(B.roof) - T.rowH * 0.5) / S };
    sc.put(k, 'beacon', 'b', () => new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), M.glow('#ff2d2d')), (o) => o.position.set(b.x, b.y, b.z + 0.01));
  }
}

// How someone waiting for a lift stands, the longer they're kept (in
// step with the bubbles over them, from play.js: "…" at 20 seconds, "!" at
// 40): arms folded at first; from 10 seconds a look at their watch now and
// then; from 20, shifting from foot to foot between looks; after 40,
// stamping and shaking their fists. (Each in their own time, not all at
// once.)
function impatience(waited, time, id) {
  const cycle = (time + id * 1.37) % 5;
  if (waited > 40) return 'stomp';
  if (waited > 20) return cycle < 1.6 ? 'glance' : 'fidget';
  if (waited > 10) return cycle < 1.8 ? 'glance' : 'wait';
  return 'wait';
}

// A model in a group, scaled to be len long (along x) -- the inner one
// (userData.inner) kept for posing.
function scaled(inner, len) {
  const box = new THREE.Box3().setFromObject(inner);
  const s = len / Math.max(1e-3, box.max.x - box.min.x);
  const g = new THREE.Group();
  inner.scale.setScalar(s);
  inner.position.x = -((box.max.x + box.min.x) / 2) * s;
  inner.position.y = -((box.max.y + box.min.y) / 2) * s;
  inner.position.z = -box.min.z * s;
  g.add(inner);
  g.userData.inner = inner;
  return g;
}

// A lift's car: w wide, h tall, d deep -- a floor, a wood-panelled back
// wall with a handrail, metal sides, a lit ceiling, and two glass doors in
// front (door-l and door-r, sliding apart to open). Its left front corner
// at the origin.
function cabin(w, h, d) {
  const g = new THREE.Group();
  const k = new Kit();
  const depth = d * 0.62;
  const y0 = 0.02;
  k.box(M.metal('#9aa3ad'), 0, y0, -0.012, w, y0 + depth, 0);
  k.box(M.stone('#d8d2c4'), 0.008, y0, 0, w - 0.008, y0 + depth, 0.003);
  k.box(M.wood('#a47148'), 0, y0 + depth - 0.01, 0, w, y0 + depth, h);
  k.rod(M.chrome(), [0.02, y0 + depth - 0.025, h * 0.4], [w - 0.02, y0 + depth - 0.025, h * 0.4], 0.004);
  for (const x of [0, w - 0.008]) k.box(M.metal('#b7bec7'), x, y0, 0, x + 0.008, y0 + depth, h);
  k.box(M.metal('#9aa3ad'), 0, y0, h - 0.012, w, y0 + depth, h);
  k.box(M.glow('#fff3d6'), w * 0.2, y0 + depth * 0.3, h - 0.014, w * 0.8, y0 + depth * 0.7, h - 0.012);
  const shell = k.build();
  g.add(shell);
  for (const [name, x] of [['door-l', 0], ['door-r', w / 2]]) {
    const p = new THREE.Group();
    p.name = name;
    const dk = new Kit();
    dk.box(M.metal('#b7bec7'), x, y0 - 0.006, 0, x + w / 2, y0, 0.01);
    dk.box(M.metal('#b7bec7'), x, y0 - 0.006, h - 0.01, x + w / 2, y0, h);
    for (const xx of [x, x + w / 2 - 0.006]) dk.box(M.metal('#b7bec7'), xx, y0 - 0.006, 0, xx + 0.006, y0, h);
    p.add(dk.build());
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(w / 2 - 0.012, h - 0.02).rotateX(PI / 2).translate(x + w / 4, y0 - 0.003, h / 2), doorGlass());
    p.add(glass);
    g.add(p);
  }
  return g;
}
