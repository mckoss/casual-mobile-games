// Elevator Operator in 3D: the models -- people (the look from sprites.js:
// skin, hair, shirt or dress, trousers), the building's cat, the rooms'
// furniture (desks, tables, the gym's machines, a sofa), the lifts' cars
// and the building itself.
//
// Built in Benji's Town's frame and scale (models.js there: its materials,
// its car and helicopter): x along, y back (into the building, away from
// you), z up; a person about 0.45 tall, facing along x.
import * as THREE from '../carnival/lib/three.js';
import { Kit, M, vehicle, tree } from '../benji/models.js';
import { lookOf } from './sprites.js';

export { M, vehicle, tree };

const PI = Math.PI;

// ------------------------------------------------------------------ granite

// The building's facing: dressed granite in big blocks, laid in courses --
// each block its own shade, flecked all over with dark mica, pale quartz
// and pink feldspar, a faint vein here and there, the joints between
// recessed (a bump map from the same picture, so they catch the light).
let graniteTex = null;
function graniteMaps() {
  if (graniteTex) return graniteTex;
  const n = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  let s = 20231;
  const u = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  const grey = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
  g.fillStyle = grey(120);
  g.fillRect(0, 0, n, n);
  const rows = 6;
  const bh = n / rows;
  const joint = 6;
  for (let r = 0; r < rows; r++) {
    const per = 2;
    const off = r % 2 ? n / 4 : 0;
    for (let k = -1; k <= per; k++) {
      const x = k * (n / per) + off;
      const y = r * bh;
      const v = 196 + u() * 34;
      const grad = g.createLinearGradient(x, y, x + n / per, y + bh);
      grad.addColorStop(0, grey(v + 6));
      grad.addColorStop(1, grey(v - 8));
      g.fillStyle = grad;
      g.fillRect(x + joint / 2, y + joint / 2, n / per - joint, bh - joint);
      // (A bevel: light along the top edge, shadow along the bottom.)
      g.fillStyle = grey(250, 0.35);
      g.fillRect(x + joint / 2, y + joint / 2, n / per - joint, 3);
      g.fillStyle = grey(40, 0.25);
      g.fillRect(x + joint / 2, y + bh - joint / 2 - 4, n / per - joint, 4);
    }
  }
  // The grain: thousands of flecks.
  for (let i = 0; i < 60000; i++) {
    const t = u();
    const x = u() * n;
    const y = u() * n;
    if (y % bh < joint || y % bh > bh - joint) continue;
    const r = 0.6 + u() * 1.8;
    g.fillStyle = t < 0.45 ? `rgba(30,30,34,${0.25 + u() * 0.45})` : t < 0.8 ? `rgba(255,255,255,${0.2 + u() * 0.4})` : `rgba(205,140,120,${0.25 + u() * 0.35})`;
    g.fillRect(x, y, r, r);
  }
  // Veins: a few faint wandering lines.
  g.lineWidth = 1.2;
  for (let i = 0; i < 14; i++) {
    let x = u() * n;
    let y = u() * n;
    g.strokeStyle = grey(u() < 0.5 ? 255 : 60, 0.12 + u() * 0.1);
    g.beginPath();
    g.moveTo(x, y);
    for (let j = 0; j < 12; j++) {
      x += 20 + u() * 30;
      y += (u() - 0.5) * 40;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const bump = new THREE.CanvasTexture(c);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  bump.anisotropy = 8;
  return (graniteTex = { map, bump });
}

// Granite in a colour (a warm grey by default): honed, faintly glossy.
const granites = new Map();
export function granite(c = '#d9d2c5') {
  if (!granites.has(c)) {
    const { map, bump } = graniteMaps();
    const m = new THREE.MeshStandardMaterial({ color: c, map, bumpMap: bump, bumpScale: 1.4, roughness: 0.55, metalness: 0.05 });
    m.userData.tile = 0.9; // (one picture -- six courses -- to 0.9 units)
    granites.set(c, m);
  }
  return granites.get(c);
}

// ------------------------------------------------------------------ people

// A person, from their look ([a, b, c, d], as in sprites.js): their skin,
// hair (longer for a woman), shirt (or dress) and trousers. Jointed: hips
// and knees, shoulders and elbows (each a named group), for walking,
// sitting at a desk, eating, lifting weights.
export function person(look, opts = {}) {
  const L = lookOf(look);
  const g = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'body';
  g.add(body);
  const shirt = M.cloth(L.c);
  const pants = M.cloth(L.dress ? L.s : L.p);
  const skin = M.skin(L.s);
  const hair = M.cloth(L.h);
  const k = new Kit();
  // Torso (narrower at the shoulders for a woman), hips, neck, head.
  const sw = L.woman ? 0.78 : 0.9;
  k.add(shirt, new THREE.CapsuleGeometry(0.045, 0.1, 4, 12).rotateX(PI / 2).scale(0.82, 1.3 * sw / 0.9, 1).translate(0, 0, 0.26));
  if (L.dress) {
    // A dress: flared from the waist to the knee.
    k.add(shirt, new THREE.CylinderGeometry(0.05, 0.085, 0.14, 14, 1, true).rotateX(PI / 2).translate(0, 0, 0.15));
    k.add(shirt, new THREE.CircleGeometry(0.085, 14).translate(0, 0, 0.08));
  } else k.add(M.cloth(L.p), new THREE.CapsuleGeometry(0.042, 0.02, 4, 10).rotateX(PI / 2).scale(0.85, 1.25, 1).translate(0, 0, 0.17));
  k.rod(skin, [0, 0, 0.32], [0, 0, 0.355], 0.017);
  k.ball(skin, 0, 0, 0.39, 0.056, 16, 1.12);
  // (Ears, eyes, a nose, a mouth.)
  for (const y of [-0.056, 0.056]) k.ball(skin, -0.004, y, 0.39, 0.013, 6);
  for (const y of [-0.021, 0.021]) {
    k.ball(M.matte('#ffffff'), 0.047, y, 0.398, 0.009, 6);
    k.ball(M.matte('#1b1b1b'), 0.054, y, 0.398, 0.005, 6);
  }
  k.ball(skin, 0.058, 0, 0.384, 0.009, 6);
  k.box(M.matte('#a4504a'), 0.05, -0.012, 0.364, 0.054, 0.012, 0.368);
  // Hair: a cap over the top and back; a woman's falls to the shoulders.
  k.add(hair, new THREE.SphereGeometry(0.06, 16, 10, 0, PI * 2, 0, PI * 0.52).rotateX(PI / 2).rotateY(-0.42).translate(-0.004, 0, 0.398));
  if (L.woman) k.add(hair, new THREE.CapsuleGeometry(0.05, 0.07, 4, 10).rotateX(PI / 2).scale(0.75, 1.15, 1).translate(-0.03, 0, 0.36));
  body.add(k.build());
  // Limbs: a thigh with its shin under it (the knee), an upper arm with the
  // forearm (the elbow) -- each hung from its joint.
  const joint = (parent, name, x, y, z) => {
    const p = new THREE.Group();
    p.name = name;
    p.position.set(x, y, z);
    parent.add(p);
    return p;
  };
  const seg = (parent, len, r, m, end) => {
    const lk = new Kit();
    lk.add(m, new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 3, 8).rotateX(PI / 2).translate(0, 0, -len / 2));
    end?.(lk, len);
    parent.add(lk.build());
  };
  const shoe = M.matte(L.woman ? '#4a2c2a' : '#1f1f22');
  for (const [s, y] of [['l', -0.025], ['r', 0.025]]) {
    const hip = joint(body, `leg-${s}`, 0, y, 0.17);
    seg(hip, 0.085, 0.022, L.dress ? skin : pants);
    const knee = joint(hip, `shin-${s}`, 0, 0, -0.085);
    seg(knee, 0.085, 0.019, L.dress ? skin : pants, (lk, len) => lk.rbox(shoe, -0.018, -0.018, -len - 0.012, 0.045, 0.018, -len + 0.01, 0.008));
  }
  for (const [s, y] of [['l', -0.062 * sw / 0.9], ['r', 0.062 * sw / 0.9]]) {
    const sh = joint(body, `arm-${s}`, 0, y, 0.31);
    seg(sh, 0.07, 0.017, shirt);
    const el = joint(sh, `fore-${s}`, 0, 0, -0.07);
    seg(el, 0.065, 0.015, skin, (lk, len) => {
      lk.ball(skin, 0, 0, -len, 0.017, 8);
      // (A watch on the left wrist -- for looking at, waiting for a lift.)
      if (s === 'l') {
        lk.add(M.matte('#2b2b2b'), new THREE.CylinderGeometry(0.0165, 0.0165, 0.012, 10).rotateX(PI / 2).translate(0, 0, -len * 0.78));
        lk.add(M.plastic('#e9ecef'), new THREE.CylinderGeometry(0.008, 0.008, 0.004, 10).translate(0, -0.016, -len * 0.78));
      }
    });
    // (Something in the hand: a dumbbell.)
    if (opts.weights) {
      const w = new Kit();
      w.rod(M.metal('#6c757d'), [0, -0.03, -0.07], [0, 0.03, -0.07], 0.006);
      for (const yy of [-0.03, 0.03]) w.rod(M.rubber(), [0, yy, -0.07], [0, yy + Math.sign(yy) * 0.014, -0.07], 0.018);
      el.add(w.build());
    }
  }
  if (opts.barbell) {
    // A barbell across the shoulders (for squats), plates either end.
    const b = new Kit();
    b.rod(M.chrome(), [-0.02, -0.17, 0.33], [-0.02, 0.17, 0.33], 0.006);
    for (const yy of [-0.15, 0.15]) b.rod(M.rubber(), [-0.02, yy, 0.33], [-0.02, yy + Math.sign(yy) * 0.02, 0.33], 0.045);
    body.add(b.build());
  }
  return g;
}

// A person posed: how is one of walk, stand, press (the button), wait
// (arms folded, a foot tapping) -- and, kept waiting, glance (at their
// watch), fidget (shifting from foot to foot), stomp (stamping, fists
// shaken in the air) -- sit, type, eat, curl (dumbbells), squat
// (the barbell), run (the treadmill), cycle, wave; t the time.
export function posePerson(g, how, t, seed = 0) {
  const o = {};
  g.traverse((n) => {
    if (n.name) o[n.name] = n;
  });
  const body = o.body;
  const set = (name, ry, rx = 0) => {
    if (o[name]) {
      o[name].rotation.y = ry;
      o[name].rotation.x = rx;
    }
  };
  body.position.set(0, 0, 0);
  body.rotation.set(0, 0, 0);
  for (const n of ['leg-l', 'leg-r', 'shin-l', 'shin-r', 'arm-l', 'arm-r', 'fore-l', 'fore-r']) set(n, 0);
  const ph = t + seed * 1.7;
  const sitting = how === 'sit' || how === 'type' || how === 'eat' || how === 'cycle' || how === 'sofa';
  if (sitting) {
    // Hips at the seat (0.11 up): thighs out level, shins down.
    body.position.z = -0.06;
    set('leg-l', -PI / 2);
    set('leg-r', -PI / 2);
    set('shin-l', PI / 2);
    set('shin-r', PI / 2);
    set('arm-l', -0.15);
    set('arm-r', -0.15);
    set('fore-l', -0.5);
    set('fore-r', -0.5);
  }
  if (how === 'walk' || how === 'run') {
    const sp = how === 'run' ? 16 : 10;
    const sw = Math.sin(ph * sp) * (how === 'run' ? 0.75 : 0.5);
    set('leg-l', sw);
    set('leg-r', -sw);
    set('shin-l', Math.max(0, -Math.sin(ph * sp + 1)) * (how === 'run' ? 1.1 : 0.6));
    set('shin-r', Math.max(0, Math.sin(ph * sp + 1)) * (how === 'run' ? 1.1 : 0.6));
    set('arm-l', -sw * 0.8);
    set('arm-r', sw * 0.8);
    if (how === 'run') {
      set('fore-l', -1.4);
      set('fore-r', -1.4);
      body.position.z = Math.abs(Math.sin(ph * sp)) * 0.012;
    } else body.position.z = Math.abs(Math.sin(ph * sp)) * 0.006;
  } else if (how === 'press') {
    set('arm-r', -1.25);
    set('fore-r', -0.2);
  } else if (how === 'wait') {
    // Arms folded; now and then, a foot tapping.
    set('arm-l', -0.35, 0.2);
    set('arm-r', -0.35, -0.2);
    set('fore-l', -1.6, 0.6);
    set('fore-r', -1.6, -0.6);
    if (seed % 3 === 0) set('shin-r', Math.max(0, Math.sin(ph * 9)) * 0.25);
  } else if (how === 'glance') {
    // A look at the watch: the left wrist up in front, the head bent to it;
    // the other hand on the hip.
    body.rotation.y = 0.12;
    set('arm-l', -0.55, 0.35);
    set('fore-l', -1.75, 0.5);
    set('arm-r', 0.15, -0.45);
    set('fore-r', -1.1);
  } else if (how === 'fidget') {
    // Shifting from one foot to the other, hands on hips.
    const w = Math.sin(ph * 1.7);
    body.rotation.x = w * 0.07;
    body.position.y = w * 0.008;
    set('leg-l', -Math.max(0, -w) * 0.15);
    set('leg-r', -Math.max(0, w) * 0.15);
    set('shin-l', Math.max(0, -w) * 0.35);
    set('shin-r', Math.max(0, w) * 0.35);
    set('arm-l', 0.15, 0.45);
    set('arm-r', 0.15, -0.45);
    set('fore-l', -1.1);
    set('fore-r', -1.1);
  } else if (how === 'stomp') {
    // Stamping, a foot at a time, hard; a fist shaken over their head (now
    // one arm, now the other), the other hand on the hip.
    const c = ph * 1.4;
    const u = c % 1;
    const lift = u < 0.5 ? Math.sin((u / 0.5) * PI) : 0;
    const leg = Math.floor(c) % 2 ? 'l' : 'r';
    set(`leg-${leg}`, -0.95 * lift);
    set(`shin-${leg}`, 1.5 * lift);
    body.position.z = u > 0.5 && u < 0.62 ? -0.008 : 0;
    body.rotation.x = (leg === 'l' ? 1 : -1) * lift * 0.05;
    const shake = Math.sin(ph * 17);
    const [up, hip, side] = Math.floor(ph / 2.5) % 2 ? ['l', 'r', 1] : ['r', 'l', -1];
    set(`arm-${up}`, -2.45, side * 0.3);
    set(`fore-${up}`, -1.0 + shake * 0.55);
    set(`arm-${hip}`, 0.15, -side * 0.45);
    set(`fore-${hip}`, -1.1);
  } else if (how === 'type') {
    set('arm-l', -0.55);
    set('arm-r', -0.55);
    set('fore-l', -0.95 + Math.sin(ph * 14) * 0.05);
    set('fore-r', -0.95 + Math.sin(ph * 13 + 1) * 0.05);
  } else if (how === 'eat') {
    // A forkful now and then, up to the mouth.
    const u = Math.max(0, Math.sin(ph * 2.2)) ** 2;
    set('arm-r', -0.5 - u * 0.4);
    set('fore-r', -0.8 - u * 1.3);
    set('arm-l', -0.45);
    set('fore-l', -0.9);
  } else if (how === 'curl') {
    // Dumbbell curls, one arm and then the other.
    const a = (Math.sin(ph * 2.6) + 1) / 2;
    const b = (Math.sin(ph * 2.6 + PI) + 1) / 2;
    set('arm-l', -0.1);
    set('arm-r', -0.1);
    set('fore-l', -0.2 - a * 2.1);
    set('fore-r', -0.2 - b * 2.1);
  } else if (how === 'squat') {
    // Down and up, the barbell across the shoulders.
    const u = (1 - Math.cos(ph * 1.9)) / 2;
    body.position.z = -0.075 * u;
    body.position.x = -0.02 * u;
    set('leg-l', -1.1 * u);
    set('leg-r', -1.1 * u);
    set('shin-l', 1.9 * u);
    set('shin-r', 1.9 * u);
    body.rotation.y = 0.25 * u;
    set('arm-l', -0.6, -0.5);
    set('arm-r', -0.6, 0.5);
    set('fore-l', -2.2);
    set('fore-r', -2.2);
  } else if (how === 'cycle') {
    const a = ph * 7;
    set('leg-l', -PI / 2 + 0.35 + Math.sin(a) * 0.35);
    set('leg-r', -PI / 2 + 0.35 + Math.sin(a + PI) * 0.35);
    set('shin-l', PI / 2 - 0.2 + Math.cos(a) * 0.4);
    set('shin-r', PI / 2 - 0.2 + Math.cos(a + PI) * 0.4);
    set('arm-l', -0.9);
    set('arm-r', -0.9);
    set('fore-l', -0.4);
    set('fore-r', -0.4);
    body.position.z = 0.02;
  } else if (how === 'sofa') {
    set('arm-l', -0.2, -0.1);
    set('arm-r', -0.2, 0.1);
  } else if (how === 'wave') {
    set('arm-r', -2.6, 0.2);
    set('fore-r', -0.3 + Math.sin(ph * 8) * 0.4);
  }
}

// ------------------------------------------------------------------ the cat

// The building's cat: a coat (k) and its shading (d), green eyes; a long
// curling tail; four legs that walk, and fold up when it sits.
export function cat(coat) {
  const g = new THREE.Group();
  const fur = M.cloth(coat.k);
  const dark = M.cloth(coat.d);
  const body = new THREE.Group();
  body.name = 'body';
  g.add(body);
  const k = new Kit();
  // Body: long, deep at the chest; a lighter belly line.
  k.add(fur, new THREE.SphereGeometry(0.05, 16, 12).scale(1.75, 0.95, 0.9).translate(0, 0, 0.085));
  k.add(dark, new THREE.SphereGeometry(0.048, 14, 10).scale(1.6, 0.92, 0.55).translate(-0.004, 0, 0.11));
  // Head: round, cheeks, a muzzle; pointed ears, pink inside; green eyes.
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0.085, 0, 0.13);
  const hk = new Kit();
  hk.add(fur, new THREE.SphereGeometry(0.036, 16, 12).scale(1.05, 1.1, 0.95));
  hk.add(fur, new THREE.SphereGeometry(0.018, 10, 8).scale(1.2, 1.4, 0.8).translate(0.026, 0, -0.012));
  hk.ball(M.matte('#f4a7b9'), 0.045, 0, -0.006, 0.005, 6);
  for (const y of [-0.019, 0.019]) {
    hk.add(fur, new THREE.ConeGeometry(0.014, 0.03, 4).rotateX(PI / 2).rotateZ(PI / 4).translate(-0.004, y * 1.2, 0.033));
    hk.add(M.matte('#e8a0a8'), new THREE.ConeGeometry(0.008, 0.02, 4).rotateX(PI / 2).rotateZ(PI / 4).translate(0.0, y * 1.2, 0.031));
    hk.ball(M.plastic('#b5d33d'), 0.031, y * 0.75, 0.008, 0.0075, 8);
    hk.ball(M.matte('#111111'), 0.037, y * 0.75, 0.008, 0.0035, 6);
  }
  // (Whiskers.)
  for (const y of [-1, 1]) for (const dz of [-0.002, 0.003]) hk.rod(M.matte('#f1f1f1'), [0.04, y * 0.012, -0.01 + dz], [0.05, y * 0.045, -0.006 + dz * 3], 0.0008, 0.0008, 3);
  head.add(hk.build());
  body.add(head);
  body.add(k.build());
  // Tail: a curve, up and over at the tip.
  const tail = new THREE.Group();
  tail.name = 'tail';
  tail.position.set(-0.08, 0, 0.1);
  const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(-0.04, 0, 0.03), new THREE.Vector3(-0.06, 0, 0.08), new THREE.Vector3(-0.045, 0, 0.12)]);
  const tk = new Kit();
  tk.add(fur, new THREE.TubeGeometry(curve, 16, 0.009, 8, false));
  tk.ball(dark, -0.045, 0, 0.12, 0.009, 8);
  tail.add(tk.build());
  body.add(tail);
  // Legs: from the shoulders and hips.
  for (const [name, x, y] of [['fl', 0.055, -0.024], ['fr', 0.055, 0.024], ['bl', -0.055, -0.026], ['br', -0.055, 0.026]]) {
    const p = new THREE.Group();
    p.name = `leg-${name}`;
    p.position.set(x, y, 0.075);
    const lk = new Kit();
    lk.add(fur, new THREE.CapsuleGeometry(0.011, 0.055, 3, 8).rotateX(PI / 2).translate(0, 0, -0.04));
    lk.ball(dark, 0.004, 0, -0.072, 0.012, 8, 0.6);
    p.add(lk.build());
    body.add(p);
  }
  return g;
}

// The cat posed: walk, sit (and wash a paw now and then), or curled up.
export function poseCat(g, how, t) {
  const o = {};
  g.traverse((n) => {
    if (n.name) o[n.name] = n;
  });
  const body = o.body;
  body.position.set(0, 0, 0);
  body.rotation.set(0, 0, 0);
  o.head.rotation.set(0, 0, 0);
  o.tail.rotation.set(0, 0, 0);
  for (const n of ['fl', 'fr', 'bl', 'br']) o[`leg-${n}`].rotation.set(0, 0, 0);
  if (how === 'walk') {
    const a = Math.sin(t * 9) * 0.5;
    o['leg-fl'].rotation.y = a;
    o['leg-br'].rotation.y = a;
    o['leg-fr'].rotation.y = -a;
    o['leg-bl'].rotation.y = -a;
    o.tail.rotation.x = Math.sin(t * 3) * 0.3;
    o.head.rotation.z = Math.sin(t * 2) * 0.08;
  } else if (how === 'sit') {
    // Haunches down, front legs straight, the tail round the feet.
    body.rotation.y = -0.6;
    body.position.set(0.01, 0, 0.012);
    o['leg-fl'].rotation.y = 0.6;
    o['leg-fr'].rotation.y = 0.6;
    o['leg-bl'].rotation.y = -0.9;
    o['leg-br'].rotation.y = -0.9;
    o.head.rotation.y = 0.55;
    o.tail.rotation.y = 1.2;
    o.tail.rotation.x = 0.8;
    // (Washing: a paw up to the face, the head bobbing.)
    const wash = Math.sin(t * 0.7) > 0.4;
    if (wash) {
      o['leg-fr'].rotation.y = -0.6 + Math.sin(t * 8) * 0.2;
      o.head.rotation.x = -0.25 + Math.sin(t * 8) * 0.12;
    } else o.head.rotation.z = Math.sin(t * 0.9) * 0.5;
  } else if (how === 'curl') {
    body.position.z = -0.035;
    for (const n of ['fl', 'fr']) o[`leg-${n}`].rotation.y = -1.5;
    for (const n of ['bl', 'br']) o[`leg-${n}`].rotation.y = 1.4;
    o.head.rotation.y = 0.3;
    o.head.rotation.z = 0.5;
    o.tail.rotation.y = 1.4;
    o.tail.rotation.x = 1.4;
  }
}

// ------------------------------------------------------------------ furniture

// Each built into kit k at (x, y) on the floor at z (y: how far back).

export function desk(k, x, y, z, seed) {
  const top = M.wood('#9c6b45');
  k.box(top, x - 0.11, y - 0.06, z + 0.13, x + 0.11, y + 0.06, z + 0.14);
  for (const dx of [-0.1, 0.1]) k.box(M.metal('#4a4e57'), x + dx - 0.006, y - 0.05, z, x + dx + 0.006, y + 0.05, z + 0.13);
  // A screen (glowing), its stand, a keyboard; a mug.
  k.box(M.matte('#1d1f24'), x - 0.05, y + 0.03, z + 0.165, x + 0.05, y + 0.04, z + 0.235);
  k.box(M.glow(['#7fb4ff', '#9ee6c8', '#f2d27a'][seed % 3]), x - 0.045, y + 0.029, z + 0.17, x + 0.045, y + 0.03, z + 0.23);
  k.box(M.metal('#4a4e57'), x - 0.006, y + 0.032, z + 0.14, x + 0.006, y + 0.038, z + 0.165);
  k.box(M.plastic('#2b2d33'), x - 0.04, y - 0.025, z + 0.14, x + 0.04, y - 0.005, z + 0.146);
  k.rod(M.plastic(['#e63946', '#f1faee', '#457b9d'][seed % 3]), [x + 0.08, y - 0.02, z + 0.14], [x + 0.08, y - 0.02, z + 0.165], 0.009);
}

export function chair(k, x, y, z, face = -1) {
  const m = M.plastic('#2b2d33');
  k.box(m, x - 0.035, y - 0.035, z + 0.1, x + 0.035, y + 0.035, z + 0.112);
  k.box(m, x - 0.035, y - face * 0.03, z + 0.11, x + 0.035, y - face * 0.04, z + 0.2);
  k.rod(M.metal(), [x, y, z + 0.02], [x, y, z + 0.1], 0.006);
  for (let a = 0; a < 5; a++) k.rod(M.metal(), [x, y, z + 0.02], [x + Math.cos(a * 1.26) * 0.035, y + Math.sin(a * 1.26) * 0.035, z + 0.008], 0.004);
}

export function cabinet(k, x, y, z) {
  k.box(M.metal('#8d939c'), x - 0.04, y - 0.04, z, x + 0.04, y + 0.04, z + 0.22);
  for (const h of [0.05, 0.12, 0.19]) k.box(M.chrome(), x - 0.012, y - 0.042, z + h, x + 0.012, y - 0.04, z + h + 0.006);
}

export function plant(k, x, y, z, big = 1) {
  k.add(M.matte('#c4693d'), new THREE.CylinderGeometry(0.03 * big, 0.022 * big, 0.06 * big, 12).rotateX(PI / 2).translate(x, y, z + 0.03 * big));
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3;
    k.ball(M.leaves('#3a7d44'), x + Math.cos(a) * 0.02 * big, y + Math.sin(a) * 0.02 * big, z + (0.09 + (i % 3) * 0.03) * big, 0.035 * big, 8);
  }
}

// A restaurant table for two, laid: cloth, plates, glasses; its chairs.
export function table(k, x, y, z) {
  k.add(M.cloth('#f8f4ea'), new THREE.CylinderGeometry(0.075, 0.08, 0.06, 18).rotateX(PI / 2).translate(x, y, z + 0.115));
  k.rod(M.metal('#3b3b3b'), [x, y, z], [x, y, z + 0.09], 0.008);
  for (const dx of [-0.035, 0.035]) {
    k.add(M.plastic('#ffffff'), new THREE.CylinderGeometry(0.022, 0.018, 0.005, 14).rotateX(PI / 2).translate(x + dx, y, z + 0.148));
    k.ball(M.plastic(['#e76f51', '#90be6d'][dx > 0 ? 1 : 0]), x + dx, y, z + 0.152, 0.01, 6, 0.5);
    k.rod(M.glass(), [x + dx * 0.4, y + 0.035, z + 0.146], [x + dx * 0.4, y + 0.035, z + 0.172], 0.005);
  }
  k.ball(M.glow('#ffd28a'), x, y + 0.02, z + 0.16, 0.008, 6);
}

export function seat(k, x, y, z, face) {
  const m = M.wood('#6f4e37');
  k.box(M.cloth('#8c2f39'), x - 0.03, y - 0.03, z + 0.1, x + 0.03, y + 0.03, z + 0.115);
  k.box(m, x - face * 0.03 - 0.005, y - 0.03, z + 0.115, x - face * 0.03 + 0.005, y + 0.03, z + 0.22);
  for (const [dx, dy] of [[-0.025, -0.025], [0.025, -0.025], [-0.025, 0.025], [0.025, 0.025]]) k.box(m, x + dx - 0.004, y + dy - 0.004, z, x + dx + 0.004, y + dy + 0.004, z + 0.1);
}

// The gym's kit: a rack of dumbbells, a treadmill, an exercise bike, a
// weight bench, a mirror.
export function dumbbellRack(k, x, y, z) {
  k.box(M.metal('#2f3238'), x - 0.1, y - 0.03, z + 0.06, x + 0.1, y + 0.03, z + 0.07);
  k.box(M.metal('#2f3238'), x - 0.1, y - 0.03, z + 0.12, x + 0.1, y + 0.03, z + 0.13);
  for (const dx of [-0.095, 0.095]) k.box(M.metal('#2f3238'), x + dx - 0.006, y - 0.02, z, x + dx + 0.006, y + 0.02, z + 0.13);
  for (const h of [0.07, 0.13]) for (let i = 0; i < 4; i++) {
    const xx = x - 0.07 + i * 0.047;
    k.rod(M.chrome(), [xx - 0.016, y, z + h + 0.015], [xx + 0.016, y, z + h + 0.015], 0.004);
    for (const s of [-1, 1]) k.rod(M.rubber(), [xx + s * 0.016, y, z + h + 0.015], [xx + s * 0.024, y, z + h + 0.015], 0.012 + (i % 2) * 0.003);
  }
}

export function treadmill(k, x, y, z) {
  k.box(M.rubber(), x - 0.13, y - 0.045, z, x + 0.13, y + 0.045, z + 0.035);
  k.box(M.matte('#3a3d44'), x - 0.12, y - 0.035, z + 0.035, x + 0.12, y + 0.035, z + 0.04);
  for (const s of [-0.04, 0.04]) k.rod(M.metal('#c9ced6'), [x + 0.12, y + s, z + 0.03], [x + 0.13, y + s, z + 0.27], 0.007);
  k.box(M.matte('#2b2d33'), x + 0.1, y - 0.05, z + 0.25, x + 0.15, y + 0.05, z + 0.29);
  k.box(M.glow('#58e07f'), x + 0.1, y - 0.03, z + 0.272, x + 0.101, y + 0.03, z + 0.285);
}

export function bike(k, x, y, z) {
  k.box(M.metal('#2f3238'), x - 0.08, y - 0.03, z, x + 0.08, y + 0.03, z + 0.012);
  k.rod(M.metal('#d62828'), [x - 0.03, y, z + 0.01], [x - 0.01, y, z + 0.11], 0.012);
  k.rod(M.metal('#d62828'), [x + 0.05, y, z + 0.01], [x + 0.04, y, z + 0.17], 0.012);
  k.box(M.rubber(), x - 0.04, y - 0.025, z + 0.11, x + 0.01, y + 0.025, z + 0.125);
  k.rod(M.rubber(), [x + 0.04, y - 0.04, z + 0.17], [x + 0.04, y + 0.04, z + 0.17], 0.008);
  k.add(M.metal('#3a3d44'), new THREE.CylinderGeometry(0.04, 0.04, 0.02, 18).translate(x + 0.02, y, z + 0.06));
}

export function bench(k, x, y, z) {
  k.rbox(M.cloth('#1c1c1e'), x - 0.1, y - 0.03, z + 0.07, x + 0.1, y + 0.03, z + 0.09, 0.008);
  for (const dx of [-0.08, 0.08]) k.box(M.metal('#2f3238'), x + dx - 0.008, y - 0.025, z, x + dx + 0.008, y + 0.025, z + 0.07);
  // (Its rack, the barbell on it.)
  for (const dy of [-0.06, 0.06]) k.box(M.metal('#2f3238'), x + 0.08, y + dy - 0.006, z, x + 0.092, y + dy + 0.006, z + 0.2);
  k.rod(M.chrome(), [x + 0.086, y - 0.17, z + 0.2], [x + 0.086, y + 0.17, z + 0.2], 0.006);
  for (const s of [-1, 1]) k.rod(M.rubber(), [x + 0.086, y + s * 0.13, z + 0.2], [x + 0.086, y + s * 0.15, z + 0.2], 0.05);
}

// A sofa (for the flats): seat, back, arms, cushions; a low table and a TV.
export function sofa(k, x, y, z, colour) {
  const c = M.cloth(colour);
  k.rbox(c, x - 0.16, y - 0.05, z, x + 0.16, y + 0.06, z + 0.1, 0.015);
  k.rbox(c, x - 0.16, y + 0.04, z + 0.08, x + 0.16, y + 0.08, z + 0.22, 0.015);
  for (const dx of [-0.16, 0.16]) k.rbox(c, x + dx - 0.025, y - 0.05, z, x + dx + 0.025, y + 0.08, z + 0.15, 0.012);
  for (const dx of [-0.07, 0.07]) k.rbox(M.cloth('#f1e3c8'), x + dx - 0.05, y + 0.02, z + 0.1, x + dx + 0.05, y + 0.04, z + 0.18, 0.01);
}

export function tv(k, x, y, z) {
  k.box(M.wood('#5a3e2b'), x - 0.12, y - 0.03, z, x + 0.12, y + 0.03, z + 0.08);
  k.box(M.matte('#111111'), x - 0.1, y - 0.005, z + 0.09, x + 0.1, y + 0.005, z + 0.21);
  k.box(M.glow('#6fa8dc'), x - 0.094, y - 0.0055, z + 0.096, x + 0.094, y - 0.005, z + 0.204);
  k.box(M.metal('#333'), x - 0.01, y - 0.01, z + 0.08, x + 0.01, y + 0.01, z + 0.09);
}

export function lamp(k, x, y, z) {
  k.rod(M.metal('#333'), [x, y, z], [x, y, z + 0.26], 0.004);
  k.add(M.matte('#333'), new THREE.CylinderGeometry(0.03, 0.03, 0.006, 12).rotateX(PI / 2).translate(x, y, z + 0.003));
  k.add(M.glow('#ffe3a8'), new THREE.CylinderGeometry(0.03, 0.045, 0.05, 14, 1, true).rotateX(PI / 2).translate(x, y, z + 0.27));
}

export function reception(k, x, y, z) {
  k.rbox(M.wood('#7a4b2a'), x - 0.16, y - 0.05, z, x + 0.16, y + 0.05, z + 0.15, 0.01);
  k.box(M.stone('#f4efe6'), x - 0.17, y - 0.06, z + 0.15, x + 0.17, y + 0.06, z + 0.165);
  k.box(M.metal('#c9a227'), x - 0.14, y - 0.052, z + 0.06, x + 0.14, y - 0.05, z + 0.07);
}

// A ceiling light: a glowing panel (lit by day, brighter at night).
export function ceilingLight(k, x, y, z, w = 0.1) {
  k.box(M.matte('#d9d9d0'), x - w / 2 - 0.004, y - 0.03, z - 0.008, x + w / 2 + 0.004, y + 0.03, z);
  k.box(M.glow('#fff3d6'), x - w / 2, y - 0.025, z - 0.009, x + w / 2, y + 0.025, z - 0.008);
}

// A parked car, of Benji's Town, in one of four colours.
export const CAR_PAINT = ['#c1121f', '#1d3557', '#ffb703', '#2a9d8f'];
