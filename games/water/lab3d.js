// Water Lab in 3D: the bench, the glassware (each a real solid of
// revolution, turned from the same profile shapes.js measures by), the
// water in it and Professor Fizz. play.js still runs the game and lays it
// out, in screen pixels; this draws what it lays out. The scene is in the
// same pixels (x across, y up from the top of the canvas, so y = -screen y,
// z toward you), seen from in front and above with the lens shifted, not
// the camera tilted: whatever stands on the plane z = 0 -- the middle of
// every glass -- is on the screen exactly where the flat game had it, so
// touches, labels and the speech bubble (still drawn flat, over this) all
// agree with it.
import * as THREE from '../carnival/lib/three.js';
import { buildFizz } from './fizz3d.js';

const HEAD = 1.08; // glass above the top mark (as play.js)
const SLOPE = 0.42; // how steeply the bench is looked down on
const SLICES = 64;
const INSIDE = 0.95; // the water, inside the glass
const GOLD = '#ffd23f';
const GREEN = '#3dff7a';

const GLASS_VERT = `
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
// Glass: all but clear face on, brighter toward its edges, with a glint.
const GLASS_FRAG = `
uniform vec3 uTint;
uniform float uBoost;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 n = normalize(vN);
  vec3 v = normalize(vV);
  float facing = abs(dot(n, v));
  float rim = pow(1.0 - facing, 2.2);
  vec3 l = normalize(vec3(-0.55, 0.65, 0.5));
  float glint = pow(max(dot(reflect(-l, n * sign(dot(n, v))), v), 0.0), 36.0);
  float a = 0.05 + rim * (0.5 + uBoost) + glint * 0.75 + uBoost * 0.08;
  gl_FragColor = vec4(mix(uTint, vec3(1.0), glint * 0.8 + rim * 0.25), min(a, 0.95));
}`;

export class Lab3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.localClippingEnabled = true;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#16303f');
    this.camera = new THREE.PerspectiveCamera();
    this.scene.add(new THREE.HemisphereLight('#ffffff', '#5d6b78', 1.5));
    const sun = new THREE.DirectionalLight('#ffffff', 1.6);
    sun.position.set(-0.5, 0.9, 1);
    this.scene.add(sun);
    this.room = new THREE.Group();
    this.scene.add(this.room);
    this.fizz = buildFizz();
    this.scene.add(this.fizz.group);
    this.texts = new Map();
    this.glasses = [];
    this.stream = null;
  }

  // ------------------------------------------------------------- layout

  // Build it as play has it laid out (again whenever that changes).
  layout(play) {
    const { W, H, dpr } = play;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(W, H, false);
    // The camera: straight on to the plane z = 0, from above the middle,
    // its lens shifted down so that plane fills the canvas.
    const D = Math.max(W, H) * 2;
    const cx = W / 2;
    const cy = D * SLOPE - play.bench; // (so the bench is seen from as far above on any screen)
    const near = D * 0.25;
    const k = near / D;
    this.camera.position.set(cx, cy, D);
    this.camera.updateMatrixWorld(true);
    this.camera.projectionMatrix.makePerspective((0 - cx) * k, (W - cx) * k, (0 - cy) * k, (-H - cy) * k, near, D * 4);
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();

    clear(this.room);
    this.stream = null;
    const maxR = Math.max(...play.slots.map((s) => s.w / 2));
    this.eye = { y: cy, D };
    this.maxR = maxR;
    // (The bench comes far enough forward for the glasses' labels.)
    const front = maxR + 60 / ((cy + play.bench) / D);
    const back = Math.max(90, maxR + 30);
    const benchY = -play.bench;
    this.benchAt = play.bench;
    // The wall: tiles.
    const tiles = this.tiles();
    tiles.repeat.set((W * 6) / 68, (H * 4) / 68);
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(W * 6, H * 4), new THREE.MeshLambertMaterial({ map: tiles }));
    wall.position.set(cx, benchY + H * 2 - 34 * 3, -back);
    this.room.add(wall);
    // The bench: a pale top, a cupboard under it.
    const top = new THREE.Mesh(new THREE.BoxGeometry(W * 6, 14, back + front), new THREE.MeshLambertMaterial({ color: '#dfe4e8' }));
    top.position.set(cx, benchY - 7, (front - back) / 2);
    const under = new THREE.Mesh(new THREE.BoxGeometry(W * 6, H * 2, back + front - 16), new THREE.MeshLambertMaterial({ color: '#66737c' }));
    under.position.set(cx, benchY - 14 - H, (front - back) / 2 - 8);
    this.room.add(top, under);

    // Professor Fizz, at his hatch in the wall.
    const f = play.fizzAt();
    const s = f.size / 100;
    this.fizz.group.position.set(f.x, -f.y, 0);
    this.fizz.group.scale.setScalar(s);
    const wood = new THREE.MeshLambertMaterial({ color: '#b98a5a' });
    const sill = new THREE.Mesh(new THREE.BoxGeometry(f.size * 0.9, 8, 56 * s + 20), wood);
    sill.position.set(f.x, -f.y - 4, 0);
    const hatch = new THREE.Mesh(new THREE.PlaneGeometry(f.size * 0.84, f.size * 1.02), new THREE.MeshBasicMaterial({ color: '#0b1c26' }));
    hatch.position.set(f.x, -f.y + f.size * 0.51, -30 * s - 6);
    this.room.add(sill, hatch);
    for (const [dx, dy, w, h] of [[-0.43, 0.51, 0.04, 1.06], [0.43, 0.51, 0.04, 1.06], [0, 1.04, 0.9, 0.04]]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(f.size * w, f.size * h, 10), wood);
      post.position.set(f.x + f.size * dx, -f.y + f.size * dy, -30 * s - 2);
      this.room.add(post);
    }

    this.glasses = play.vessels.map((v, i) => this.glass(play, v, i));
    this.goalKey = null;
  }

  // One piece of glassware, the water in it, its marks and its shadow.
  glass(play, v, i) {
    const s = play.slots[i];
    const W = s.w;
    const H = s.h;
    const cap = play.level.caps[i];
    const radius = (t) => (v.width(Math.min(1, Math.max(0, t))) * W) / 2;
    const group = new THREE.Group();
    this.room.add(group);
    // The glass: its profile, turned.
    const pts = [new THREE.Vector2(0, -H / 2)];
    const N = 44;
    for (let k = 0; k <= N; k++) pts.push(new THREE.Vector2(radius(k / N), (k / N) * H - H / 2));
    pts.push(new THREE.Vector2(radius(1), (HEAD - 0.5) * H));
    const tint = { value: new THREE.Color('#dff3ff') };
    const boost = { value: 0 };
    const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 56), new THREE.ShaderMaterial({
      uniforms: { uTint: tint, uBoost: boost }, vertexShader: GLASS_VERT, fragmentShader: GLASS_FRAG,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    shell.renderOrder = 3;
    const lip = new THREE.Mesh(new THREE.TorusGeometry(radius(1), Math.max(1.1, W * 0.012), 8, 56), new THREE.MeshBasicMaterial({ color: '#f2fbff', transparent: true, opacity: 0.85 }));
    lip.rotation.x = Math.PI / 2;
    lip.position.y = (HEAD - 0.5) * H;
    lip.renderOrder = 4;
    group.add(shell, lip);

    // The water: the whole inside of the glass, cut off level (wherever the
    // glass is tipped to) by a clipping plane at the water's surface. Seen
    // from above, the inside of its far wall, flatly lit, is the surface.
    const inner = [new THREE.Vector2(0, -H / 2 + 1.5)];
    for (let k = 0; k <= N; k++) inner.push(new THREE.Vector2(Math.max(0.5, radius(k / N) * INSIDE - 0.6), Math.max(-H / 2 + 1.5, (k / N) * H - H / 2)));
    inner.push(new THREE.Vector2(radius(1) * INSIDE - 0.6, (HEAD - 0.5) * H), new THREE.Vector2(0, (HEAD - 0.5) * H));
    const plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    const geo = new THREE.LatheGeometry(inner, 48);
    const water = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ color: '#2f8ee6', emissive: '#0a2a55', shininess: 50, clippingPlanes: [plane] }));
    const surface = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#8fd6fb', side: THREE.BackSide, clippingPlanes: [plane] }));
    water.renderOrder = 1;
    surface.renderOrder = 1;
    group.add(water, surface);

    // Graduations, etched round the front of the glass: an arc at every
    // whole unit, where that volume really reaches; numbers where they fit
    // (always the top one).
    const font = Math.round(Math.max(11, Math.min(15, W * 0.16)));
    const room = font * 1.15;
    const topY = v.level(cap) * H;
    const labelled = new Set([cap]);
    let last = -Infinity;
    for (let u = 1; u < cap; u++) {
      const y = v.level(u) * H;
      if (y - last >= room && topY - y >= room) {
        labelled.add(u);
        last = y;
      }
    }
    const ink = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const END = 1.2; // (where the arcs end: a little right of the front)
    for (let u = 1; u <= cap; u++) {
      const lvl = v.level(u);
      const r = radius(lvl) + 0.5;
      const major = labelled.has(u) || u % 5 === 0;
      const len = Math.min(major ? 16 : 9, r * 0.9);
      const arc = len / r;
      const g = new THREE.TorusGeometry(r, 0.9, 5, 10, arc);
      g.rotateX(Math.PI / 2);
      g.rotateY(-(END - arc));
      const tick = new THREE.Mesh(g, ink);
      tick.position.y = lvl * H - H / 2;
      tick.renderOrder = 5;
      group.add(tick);
      if (labelled.has(u)) {
        const label = this.text(String(u), font);
        const x = Math.max(-r * 0.75, r * Math.cos(END) - 3 - label.w / 2);
        label.mesh.position.set(x, lvl * H - H / 2, Math.sqrt(Math.max(0, r * r - x * x)) + 0.8);
        label.mesh.renderOrder = 6;
        group.add(label.mesh);
      }
    }

    const shadow = new THREE.Mesh(new THREE.CircleGeometry(Math.max(radius(0), radius(0.3) * 0.8) * 1.25, 32), new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.22, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(s.x, -play.bench + 0.4, 0);
    this.room.add(shadow);

    // For the water's level in the tipped glass: its radius up its axis.
    const rs = new Float64Array(SLICES);
    for (let k = 0; k < SLICES; k++) rs[k] = Math.max(0.5, radius(((k + 0.5) / SLICES) * HEAD) * INSIDE - 0.6);
    return { group, W, H, v, radius, plane, water, surface, tint, boost, shadow, rs, goal: null };
  }

  // The gold line: a ring at the amount wanted in this glass, and a flag.
  goalRing(G, amount) {
    if (G.goal) {
      G.group.remove(...G.goal.parts);
      G.goal.parts.forEach(dispose);
      G.goal = null;
    }
    if (amount == null) return;
    const lvl = G.v.level(amount);
    const r = G.radius(lvl) + 1.2;
    const mat = new THREE.MeshBasicMaterial({ color: GOLD });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 1.4, 6, 56), mat);
    ring.rotation.x = Math.PI / 2;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(26, 20), new THREE.MeshBasicMaterial({ map: this.pill(), color: GOLD, transparent: true }));
    const label = this.text(amount ? String(amount) : 'Ø', 12, '#1f2140', false);
    const x = r < 22 ? 0 : -r * 0.5;
    const z = Math.sqrt(Math.max(0, r * r - x * x)) + 1;
    const y = lvl * G.H - G.H / 2;
    ring.position.y = y;
    flag.position.set(x, y, z + 3);
    label.mesh.position.set(x, y, z + 3.4);
    ring.renderOrder = 5;
    flag.renderOrder = 6;
    label.mesh.renderOrder = 7;
    G.goal = { amount, mats: [mat, flag.material], parts: [ring, flag, label.mesh] };
    G.group.add(ring, flag, label.mesh);
  }

  // How far down the screen something on the bench is for being z nearer
  // than the middle of the glasses: the front of a glass's foot, so the
  // labels (drawn flat) can go below it.
  drop(z = this.maxR) {
    return (z * (this.eye.y + this.benchAt)) / (this.eye.D - z);
  }

  // ------------------------------------------------------------- drawing

  frame(play, time) {
    const goal = play.level.goal;
    for (let i = 0; i < this.glasses.length; i++) {
      const G = this.glasses[i];
      const pose = play.pose(i);
      const turn = -pose.angle;
      const gy = -(pose.y - G.H / 2);
      G.group.position.set(pose.x, gy, 0);
      G.group.rotation.z = turn;
      const glow = play.won && play.isGoalVessel(i);
      const lit = play.selected === i || play.held?.over === i;
      G.boost.value = glow ? 0.5 : lit ? 0.4 : 0;
      G.tint.value.set(glow ? GOLD : '#dff3ff');
      G.shadow.position.x = pose.x;
      G.shadow.material.opacity = 0.22 * (1 - 0.6 * (pose.lift || 0));
      // The water, level.
      const vol = play.shown(i);
      const wet = vol > 0.001;
      G.water.visible = G.surface.visible = wet;
      if (wet) {
        const lvl = G.v.level(vol);
        G.plane.constant = Math.abs(turn) < 1e-3 ? gy - G.H / 2 + lvl * G.H : this.levelIn(G, gy, turn, lvl);
      }
      // Its gold line.
      const m = goal.kind === 'split' ? goal.marks.find(([j]) => j === i) : play.target === i ? [i, goal.amount] : null;
      const want = m ? m[1] : null;
      if ((G.goal ? G.goal.amount : null) !== want) this.goalRing(G, want);
      if (G.goal) {
        const met = Math.round(vol) === want;
        for (const mat of G.goal.mats) mat.color.set(met ? GREEN : GOLD);
      }
    }
    this.pour(play, time);
    this.fizz.update(play.fizzNow(time));
    this.renderer.render(this.scene, this.camera);
  }

  // How high (in the scene) the water stands in a glass tipped by `turn`
  // about its middle, at (.., gy): the same volume as stands at `lvl` in
  // it upright. The glass is a stack of discs along its axis; a level
  // plane cuts a segment off each.
  levelIn(G, gy, turn, lvl) {
    const { rs, H } = G;
    const dt = (HEAD / SLICES) * H;
    let want = 0;
    for (let k = 0; k < SLICES; k++) {
      const share = Math.max(0, Math.min(1, (lvl * H - k * dt) / dt));
      want += Math.PI * rs[k] * rs[k] * dt * share;
    }
    const cos = Math.cos(turn);
    const sin = Math.max(1e-4, Math.abs(Math.sin(turn)));
    const below = (c) => {
      let vol = 0;
      for (let k = 0; k < SLICES; k++) {
        const r = rs[k];
        const d = (c - (gy + ((k + 0.5) * dt - H / 2) * cos)) / sin;
        if (d <= -r) continue;
        vol += (d >= r ? Math.PI * r * r : r * r * (Math.PI - Math.acos(d / r)) + d * Math.sqrt(r * r - d * d)) * dt;
      }
      return vol;
    };
    let lo = gy - HEAD * H - G.W;
    let hi = gy + HEAD * H + G.W;
    for (let k = 0; k < 28; k++) {
      const mid = (lo + hi) / 2;
      if (below(mid) < want) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  // The pour: a stream from the lip of the tipped glass into the other,
  // and rings on the water where it lands.
  pour(play, time) {
    if (this.stream) {
      this.room.remove(...this.stream);
      this.stream.forEach(dispose);
      this.stream = null;
    }
    const a = play.anim;
    if (!a || a.phase !== 'pour') return;
    const s = play.slots[a.i];
    const t = play.slots[a.j];
    const pose = a.pose;
    const ca = Math.cos(pose.angle);
    const sa = Math.sin(pose.angle);
    const lx = (a.dir * play.vessels[a.i].width(1) * s.w) / 2;
    const ly = -s.h * (HEAD - 0.5);
    const x0 = pose.x + lx * ca - ly * sa;
    const y0 = pose.y - s.h / 2 + lx * sa + ly * ca;
    const surface = t.y - play.vessels[a.j].level(play.shown(a.j)) * t.h;
    const x1 = t.x + (x0 - t.x) * 0.15;
    const flow = Math.sin(Math.PI * Math.min(1, a.p * 1.15));
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(x0, -y0, 0), new THREE.Vector3(x0 + a.dir * 6, -(y0 + surface) / 2, 0), new THREE.Vector3(x1, -surface + 1, 0));
    const jet = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 1.5 + 2.5 * flow, 8), new THREE.MeshPhongMaterial({ color: '#58b6f5', emissive: '#12406e', shininess: 80 }));
    jet.renderOrder = 2;
    this.stream = [jet];
    for (let k = 0; k < 2; k++) {
      const r = Math.max(0.5, ((time * 3 + k * 0.5) % 1) * t.w * 0.25);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.8, 4, 24), new THREE.MeshBasicMaterial({ color: '#e3f6ff', transparent: true, opacity: 0.8 }));
      ring.rotation.x = Math.PI / 2;
      ring.position.set(x1, -surface + 0.6, 0);
      ring.renderOrder = 2;
      this.stream.push(ring);
    }
    this.room.add(...this.stream);
  }

  // ------------------------------------------------------------- textures

  // A number, as a little flat label (white, edged dark so it reads over
  // water and glass alike -- or plain, in the given ink).
  text(str, font, ink = '#ffffff', edged = true) {
    const key = `${str}|${font}|${ink}`;
    let t = this.texts.get(key);
    if (!t) {
      const c = document.createElement('canvas');
      const g = c.getContext('2d');
      const face = `${edged ? 800 : 900} ${font * 3}px system-ui, -apple-system, 'Segoe UI', sans-serif`;
      g.font = face;
      const w = Math.ceil(g.measureText(str).width) + 12;
      c.width = w;
      c.height = Math.ceil(font * 3 * 1.3);
      g.font = face;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      if (edged) {
        g.strokeStyle = 'rgba(10,25,40,0.8)';
        g.lineWidth = 9;
        g.strokeText(str, w / 2, c.height / 2);
      }
      g.fillStyle = ink;
      g.fillText(str, w / 2, c.height / 2);
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      t = { map, w: w / 3, h: c.height / 3 };
      this.texts.set(key, t);
    }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(t.w, t.h), new THREE.MeshBasicMaterial({ map: t.map, transparent: true, depthWrite: false }));
    mesh.userData.shared = true; // (the texture's kept, for the next one)
    return { mesh, w: t.w };
  }

  // The flag's shape: a rounded card (white: its material colours it).
  pill() {
    if (!this.pillMap) {
      const c = document.createElement('canvas');
      c.width = 78;
      c.height = 60;
      const g = c.getContext('2d');
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.roundRect(0, 0, 78, 60, 15);
      g.fill();
      this.pillMap = new THREE.CanvasTexture(c);
    }
    return this.pillMap;
  }

  tiles() {
    if (!this.tileMap) {
      const c = document.createElement('canvas');
      c.width = c.height = 136;
      const g = c.getContext('2d');
      g.fillStyle = '#1f4558';
      g.fillRect(0, 0, 136, 136);
      g.strokeStyle = '#2b5a70';
      g.lineWidth = 3;
      g.strokeRect(0, 0, 68, 68);
      g.strokeRect(68, 0, 68, 68);
      g.strokeRect(0, 68, 68, 68);
      g.strokeRect(68, 68, 68, 68);
      this.tileMap = new THREE.CanvasTexture(c);
      this.tileMap.colorSpace = THREE.SRGBColorSpace;
      this.tileMap.wrapS = this.tileMap.wrapT = THREE.RepeatWrapping;
    }
    return this.tileMap;
  }

  destroy() {
    clear(this.room);
    clear(this.fizz.group);
    for (const t of this.texts.values()) t.map.dispose();
    this.pillMap?.dispose();
    this.tileMap?.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}

function dispose(o) {
  o.traverse?.((m) => {
    m.geometry?.dispose();
    for (const mat of [].concat(m.material || [])) {
      if (!m.userData.shared && mat.map && !mat.map.isCanvasTexture) mat.map.dispose();
      mat.dispose();
    }
  });
}

function clear(group) {
  for (const o of [...group.children]) {
    group.remove(o);
    dispose(o);
  }
}
