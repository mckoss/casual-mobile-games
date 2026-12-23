// Carnival Shoot-Out, in play: the shooting-gallery booth in 3D (three.js),
// its rows of figures riding their conveyors, and the ball buddies -- who
// run along the counter, hop into the slingshot, and fly (cannon-es, a
// physics engine: they bounce, the figures they hit tumble off).
import * as THREE from './lib/three.js';
import * as CANNON from './lib/cannon.js';
import {
  G, BUDDIES, BALL_R, POUCH, SPAN, CURTAIN, BACK, COMBO, MIN_PULL, MAX_PULL,
  figureX, figureVX, launch, arc, shown, boardUp, windowX, travelled,
} from './model.js';
import { buddy, pose, figure, figureBox, isSide, mat, BUDDY_COLORS } from './figures.js';

const STEP = 1 / 120; // physics steps, s
const CAM = new THREE.Vector3(0, 2.0, 1.0);
const LOOK = new THREE.Vector3(0, 1.7, -8);
const COUNTER = 0.55; // the counter's top
const MIN_FOV = 66; // (up and down: less, and the buddies at the slingshot are cut off)
const FORK_Z = -0.9;
const TIPS = [new THREE.Vector3(-0.21, 1.26, FORK_Z), new THREE.Vector3(0.21, 1.26, FORK_Z)];
// Where the buddies wait their turn on the counter (the next one first),
// and where each runs to before hopping up into the pouch.
const QUEUE_Z = -1.75;
const spot = (k) => new THREE.Vector3(-0.36 - k * 0.34, COUNTER + BALL_R + 0.04, QUEUE_Z);
const FOOT = new THREE.Vector3(0, COUNTER + BALL_R + 0.04, -1.3);

// Canvas textures, drawn once.
function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
  }
  return t;
}

export class Play {
  constructor(canvas, rd, hooks = {}) {
    this.canvas = canvas;
    this.rd = rd;
    this.hooks = hooks;
    this.t = 0; // the conveyors' clock
    this.clock = 0; // everything else's
    this.score = 0;
    this.hits = 0;
    this.shots = 0;
    this.freeze = false; // (tests: the conveyors stand still)
    this.over = false;
    this.paused = false;

    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer = r;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#2a1446');
    this.scene.fog = new THREE.Fog('#2a1446', 14, 30);
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 60);
    this.camera.position.copy(CAM);
    this.camera.lookAt(LOOK);

    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, -G, 0) });
    this.world.allowSleep = true;
    this.mBall = new CANNON.Material('ball');
    this.mFig = new CANNON.Material('figure');
    this.mWood = new CANNON.Material('wood');
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.mBall, this.mWood, { friction: 0.35, restitution: 0.5 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.mBall, this.mFig, { friction: 0.2, restitution: 0.35 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.mFig, this.mWood, { friction: 0.5, restitution: 0.25 }));
    this.world.addContactMaterial(new CANNON.ContactMaterial(this.mBall, this.mBall, { friction: 0.2, restitution: 0.6 }));

    this.lights();
    this.booth();
    this.slingshot();
    this.makeFigures();
    this.makeHurdles();
    this.makeBuddies();
    this.effects();

    this.pull = null; // { id, x0, y0, dx, dy } while a finger's on the slingshot
    this.queued = []; // figures knocked this step (changed after it)
    this.bind();
    this.resize();
    this.last = performance.now();
    this.acc = 0;
    this.frame = this.frame.bind(this);
    this.raf = requestAnimationFrame(this.frame);
    this.nextBuddy(0.5);
  }

  // ------------------------------------------------------------- the scene

  lights() {
    this.scene.add(new THREE.HemisphereLight('#fff1d6', '#4a2c5a', 1.6));
    const sun = new THREE.DirectionalLight('#ffffff', 1.9);
    sun.position.set(2.5, 7, 5);
    this.scene.add(sun);
    const warm = new THREE.PointLight('#ffb347', 6, 9, 1.4);
    warm.position.set(0, 3.4, -3.2);
    this.scene.add(warm);
  }

  // A static box: in the scene (if a material is given) and in the physics.
  box(w, h, d, x, y, z, material, phys = true) {
    if (material) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      m.position.set(x, y, z);
      this.scene.add(m);
    }
    if (phys) {
      const b = new CANNON.Body({ mass: 0, material: this.mWood, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)) });
      b.position.set(x, y, z);
      this.world.addBody(b);
    }
  }

  booth() {
    const wood = canvasTex(256, 256, (g, w, h) => {
      g.fillStyle = '#8b5a2b';
      g.fillRect(0, 0, w, h);
      for (let k = 0; k < 40; k++) {
        g.strokeStyle = `rgba(60,30,10,${0.1 + (k % 4) * 0.05})`;
        g.lineWidth = 1 + (k % 3);
        g.beginPath();
        const y = (k / 40) * h;
        g.moveTo(0, y);
        g.bezierCurveTo(w / 3, y + 6, (2 * w) / 3, y - 6, w, y);
        g.stroke();
      }
      g.fillStyle = 'rgba(40,20,5,0.5)';
      for (let k = 0; k < 4; k++) g.fillRect(0, (k * h) / 4, w, 3);
    }, [2, 2]);
    const woodMat = new THREE.MeshLambertMaterial({ map: wood });
    // The floor of the gallery, and the counter you lean on.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 16), new THREE.MeshLambertMaterial({ color: '#3d2346' }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -6);
    this.scene.add(floor);
    const ground = new CANNON.Body({ mass: 0, material: this.mWood, shape: new CANNON.Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(ground);
    this.box(3.2, 0.1, 1.9, 0, COUNTER - 0.05, -1.15, woodMat);
    this.box(3.2, COUNTER - 0.1, 0.1, 0, (COUNTER - 0.1) / 2, -2.05, new THREE.MeshLambertMaterial({ color: '#c1121f' }));

    // The back wall: midnight blue, painted with stars and moons.
    const night = canvasTex(1024, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#10194d');
      gr.addColorStop(1, '#3a1c71');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      const rnd = (k) => ((Math.sin(k * 91.7) * 43758.5) % 1 + 1) % 1;
      for (let k = 0; k < 70; k++) {
        const x = rnd(k) * w;
        const y = rnd(k + 100) * h;
        const s = 3 + rnd(k + 200) * 9;
        g.fillStyle = k % 5 ? '#ffe66d' : '#ffffff';
        g.beginPath();
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const rr = i % 2 ? s * 0.45 : s;
          g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
        }
        g.fill();
      }
      g.fillStyle = '#fff3b0';
      g.beginPath();
      g.arc(w * 0.78, h * 0.25, 46, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#1b2160';
      g.beginPath();
      g.arc(w * 0.8, h * 0.22, 40, 0, Math.PI * 2);
      g.fill();
    });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(8, 7), new THREE.MeshLambertMaterial({ map: night }));
    wall.position.set(0, 3.5, BACK);
    this.scene.add(wall);
    this.box(8, 7, 0.2, 0, 3.5, BACK - 0.1, null);

    // Side curtains: deep red, in folds -- the conveyors come and go
    // behind them.
    const curtain = canvasTex(256, 64, (g, w, h) => {
      for (let x = 0; x < w; x++) {
        const s = 0.55 + 0.45 * Math.cos((x / w) * Math.PI * 2 * 4);
        g.fillStyle = `rgb(${Math.round(120 + 90 * s)},${Math.round(10 + 20 * s)},${Math.round(25 + 25 * s)})`;
        g.fillRect(x, 0, 1, h);
      }
    }, [3, 1]);
    const cMat = new THREE.MeshLambertMaterial({ map: curtain, side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const c = new THREE.Mesh(new THREE.PlaneGeometry(-BACK - 2.6, 7), cMat);
      c.rotation.y = (s * Math.PI) / 2;
      c.position.set(s * CURTAIN, 3.5, (BACK - 3) / 2 - 0.3);
      this.scene.add(c);
      this.box(0.1, 7, -BACK, s * (CURTAIN + 0.05), 3.5, BACK / 2 - 1.5, null);
    }

    // The front of the booth: striped posts, and a striped valance with
    // scallops along the bottom and light bulbs all round.
    const stripes = canvasTex(256, 32, (g, w, h) => {
      for (let k = 0; k < 8; k++) {
        g.fillStyle = k % 2 ? '#fffaf0' : '#e63946';
        g.fillRect((k * w) / 8, 0, w / 8, h);
      }
    }, [5, 1]);
    const valance = new THREE.Mesh(new THREE.BoxGeometry(7, 0.9, 0.12), [mat('#c1121f'), mat('#c1121f'), mat('#c1121f'), mat('#c1121f'), new THREE.MeshLambertMaterial({ map: stripes }), mat('#c1121f')]);
    valance.position.set(0, 4.3, -3);
    this.scene.add(valance);
    const scallop = new THREE.CircleGeometry(0.2, 16, Math.PI, Math.PI);
    for (let k = 0; k < 17; k++) {
      const m = new THREE.Mesh(scallop, mat(k % 2 ? '#fffaf0' : '#e63946'));
      m.position.set(-3.2 + k * 0.4, 3.85, -2.93);
      this.scene.add(m);
    }
    const post = canvasTex(32, 256, (g, w, h) => {
      for (let k = 0; k < 10; k++) {
        g.fillStyle = k % 2 ? '#ffd60a' : '#e63946';
        g.fillRect(0, (k * h) / 10, w, h / 10);
      }
    });
    const postMat = new THREE.MeshLambertMaterial({ map: post });
    for (const s of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 4.8, 16), postMat);
      p.position.set(s * (CURTAIN + 0.1), 2.4, -3);
      this.scene.add(p);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), mat('#ffd60a', { shiny: true }));
      ball.position.set(s * (CURTAIN + 0.1), 4.9, -3);
      this.scene.add(ball);
    }
    // Bulbs: along the bottom of the valance and up the posts; they chase.
    const spots = [];
    for (let k = 0; k <= 20; k++) spots.push([-3 + k * 0.3, 3.7, -2.88]);
    for (const s of [-1, 1]) for (let k = 0; k < 12; k++) spots.push([s * (CURTAIN - 0.08), 0.5 + k * 0.29, -2.88]);
    for (let k = 0; k <= 22; k++) spots.push([-3.3 + k * 0.3, 4.8, -2.93]);
    this.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial(), spots.length);
    const m4 = new THREE.Matrix4();
    spots.forEach(([x, y, z], i) => {
      m4.makeTranslation(x, y, z);
      this.bulbs.setMatrixAt(i, m4);
      this.bulbs.setColorAt(i, new THREE.Color('#fff3c4'));
    });
    this.scene.add(this.bulbs);
    this.cheerUntil = 0;

    // The conveyors: a shelf for each row with a belt along its top, and a
    // painted panel down to the floor in front.
    const belt = canvasTex(128, 32, (g, w, h) => {
      g.fillStyle = '#343a40';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#6c757d';
      for (let k = 0; k < 4; k++) g.fillRect((k * w) / 4, 0, w / 10, h);
    });
    const panels = ['#e63946', '#ffb703', '#2a9d8f', '#7b2cbf'];
    this.belts = [];
    for (const row of this.rd.rows) {
      const len = 2 * SPAN + 0.6;
      const t = belt.clone();
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(len / 0.6, 1);
      t.needsUpdate = true;
      const top = new THREE.Mesh(new THREE.BoxGeometry(len, 0.12, 0.5), [mat('#495057'), mat('#495057'), new THREE.MeshLambertMaterial({ map: t }), mat('#495057'), mat('#adb5bd', { shiny: true }), mat('#495057')]);
      top.position.set(0, row.y - 0.06, row.z);
      this.scene.add(top);
      this.belts.push({ row, tex: t, len });
      this.box(len, 0.12, 0.5, 0, row.y - 0.06, row.z, null);
      const color = panels[row.row % panels.length];
      const pane = canvasTex(256, 64, (g, w, h) => {
        g.fillStyle = color;
        g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,255,255,0.28)';
        for (let k = 0; k < 4; k++) {
          const cx = ((k + 0.5) * w) / 4;
          g.beginPath();
          g.moveTo(cx, 8);
          g.lineTo(cx + 22, h / 2);
          g.lineTo(cx, h - 8);
          g.lineTo(cx - 22, h / 2);
          g.fill();
        }
        g.fillStyle = '#ffd60a';
        g.fillRect(0, 0, w, 5);
      }, [3, 1]);
      const ph = row.y - 0.12;
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(2 * CURTAIN, ph), new THREE.MeshLambertMaterial({ map: pane }));
      panel.position.set(0, ph / 2, row.z + 0.26);
      this.scene.add(panel);
      this.box(2 * CURTAIN, ph, 0.04, 0, ph / 2, row.z + 0.24, null);
    }
  }

  slingshot() {
    const wood = mat('#7f4f24', { shiny: true });
    const g = new THREE.Group();
    const cyl = (a, b, r) => {
      const d = b.clone().sub(a);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.1, d.length(), 10), wood);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      g.add(m);
    };
    const base = new THREE.Vector3(0, COUNTER, FORK_Z);
    const crotch = new THREE.Vector3(0, 0.98, FORK_Z);
    cyl(base, crotch, 0.04);
    for (const tip of TIPS) cyl(crotch, tip, 0.032);
    this.scene.add(g);
    // The bands (stretched between the fork and the pouch) and the pouch.
    const band = new THREE.CylinderGeometry(0.014, 0.014, 1, 6);
    band.translate(0, 0.5, 0);
    this.bands = TIPS.map(() => {
      const m = new THREE.Mesh(band, mat('#9d0208'));
      this.scene.add(m);
      return m;
    });
    this.pouch = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.1), mat('#5c3a21'));
    this.scene.add(this.pouch);
    this.pouchAt = new THREE.Vector3(POUCH.x, POUCH.y, POUCH.z);
    this.placeBands();
  }

  placeBands() {
    const p = this.pouchAt;
    this.pouch.position.set(p.x, p.y - 0.09, p.z);
    TIPS.forEach((tip, k) => {
      const end = new THREE.Vector3(p.x + (k ? 0.1 : -0.1), p.y - 0.08, p.z);
      const d = end.clone().sub(tip);
      const b = this.bands[k];
      b.position.copy(tip);
      b.scale.set(1, d.length(), 1);
      b.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    });
  }

  makeFigures() {
    this.figs = [];
    for (const row of this.rd.rows) {
      for (const f of row.figures) {
        const mesh = figure(f.kind, f.value);
        if (isSide(f.kind)) mesh.userData.fig.rotation.y = row.dir > 0 ? 0 : Math.PI;
        mesh.scale.setScalar(row.scale);
        this.scene.add(mesh);
        const { half, cy } = figureBox(f.kind, row.scale);
        const body = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: this.mFig, shape: new CANNON.Box(new CANNON.Vec3(...half)) });
        body.allowSleep = false;
        const fig = { row, f, mesh, body, cy, up: true, downAt: 0 };
        body.userData = { fig };
        this.world.addBody(body);
        this.figs.push(fig);
        this.placeFig(fig, this.t);
      }
    }
  }

  // What's in the way, from round 5: the pop-up boards and the screen with
  // its sliding window. Moved by the conveyors' clock, like the figures
  // (and, like them, by setting their velocity: a buddy bounces off).
  makeHurdles() {
    this.hurdles = [];
    const body = (w, h, d) => {
      const b = new CANNON.Body({ mass: 0, type: CANNON.Body.KINEMATIC, material: this.mWood, shape: new CANNON.Box(new CANNON.Vec3(w / 2, h / 2, d / 2)) });
      b.allowSleep = false;
      this.world.addBody(b);
      return b;
    };
    if (this.rd.boards.length) {
      const face = canvasTex(256, 192, (g, w, h) => {
        g.fillStyle = '#fffaf0';
        g.fillRect(0, 0, w, h);
        g.fillStyle = '#e63946';
        for (let k = -6; k < 12; k += 2) {
          g.beginPath();
          g.moveTo(k * 32, h);
          g.lineTo(k * 32 + 32, h);
          g.lineTo(k * 32 + 32 + h, 0);
          g.lineTo(k * 32 + h, 0);
          g.fill();
        }
        g.strokeStyle = '#ffd60a';
        g.lineWidth = 14;
        g.strokeRect(7, 7, w - 14, h - 14);
      });
      const faceMat = new THREE.MeshLambertMaterial({ map: face });
      const edge = mat('#8b5a2b');
      for (const b of this.rd.boards) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, 0.06), [edge, edge, edge, edge, faceMat, edge]);
        this.scene.add(mesh);
        this.hurdles.push({ kind: 'board', b, mesh, body: body(b.w, b.h, 0.06) });
      }
    }
    const s = this.rd.screen;
    if (s) {
      const h = s.y1 - s.y0;
      const w = 2 * CURTAIN + s.reach;
      const paint = canvasTex(512, 256, (g, cw, ch) => {
        const gr = g.createLinearGradient(0, 0, 0, ch);
        gr.addColorStop(0, '#5a189a');
        gr.addColorStop(1, '#240046');
        g.fillStyle = gr;
        g.fillRect(0, 0, cw, ch);
        g.fillStyle = 'rgba(255,214,10,0.8)';
        for (let k = 0; k < 18; k++) {
          const x = ((k * 97) % 17) / 17 * cw;
          const y = ((k * 53) % 11) / 11 * ch;
          g.beginPath();
          g.arc(x, y, 3 + (k % 3) * 2, 0, Math.PI * 2);
          g.fill();
        }
      }, [2, 1]);
      const paintMat = new THREE.MeshLambertMaterial({ map: paint });
      const trim = mat('#ffd60a', { shiny: true });
      for (const side of [-1, 1]) {
        const g = new THREE.Group();
        const panel = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), paintMat);
        g.add(panel);
        // (A gold edge round the window.)
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.14), trim);
        post.position.x = -side * (w / 2);
        g.add(post);
        this.scene.add(g);
        this.hurdles.push({ kind: 'screen', side, w, mesh: g, body: body(w, h, 0.08) });
      }
    }
    this.placeHurdles(this.t, true);
  }

  placeHurdles(t, jump) {
    for (const hd of this.hurdles) {
      let x;
      let y;
      let z;
      if (hd.kind === 'board') {
        const { b } = hd;
        x = b.x;
        y = b.y - b.h / 2 + boardUp(b, t) * b.h;
        z = b.z;
      } else {
        const s = this.rd.screen;
        x = windowX(s, t) + hd.side * (s.gap / 2 + hd.w / 2);
        y = (s.y0 + s.y1) / 2;
        z = s.z;
      }
      const body = hd.body;
      if (jump) {
        body.position.set(x, y, z);
        body.velocity.set(0, 0, 0);
      } else body.velocity.set((x - body.position.x) / STEP, (y - body.position.y) / STEP, 0);
    }
    if (jump) this.showHurdles();
  }

  showHurdles() {
    for (const hd of this.hurdles) hd.mesh.position.set(hd.body.position.x, hd.body.position.y, hd.body.position.z);
  }

  // A figure standing on its conveyor at time t.
  placeFig(fig, t) {
    const x = figureX(fig.row, fig.f, t);
    fig.body.position.set(x, fig.row.y + fig.cy, fig.row.z);
    fig.body.quaternion.set(0, 0, 0, 1);
    fig.body.velocity.set(0, 0, 0);
    fig.body.angularVelocity.set(0, 0, 0);
  }

  makeBuddies() {
    this.buddies = [];
    for (let k = 0; k < BUDDIES; k++) {
      const mesh = buddy(BUDDY_COLORS[k % BUDDY_COLORS.length]);
      const b = { k, mesh, state: 'queue', at: spot(k), from: null, t0: 0, hits: 0, body: null, phase: k * 1.7 };
      mesh.position.copy(b.at);
      mesh.visible = k < 4;
      this.scene.add(mesh);
      this.buddies.push(b);
    }
    this.loaded = null; // the buddy in the pouch
  }

  effects() {
    // Confetti: a pool of bits, flung out at a hit.
    const N = 480;
    const geo = new THREE.BufferGeometry();
    this.cPos = new Float32Array(N * 3).fill(-50);
    this.cVel = new Float32Array(N * 3);
    this.cLife = new Float32Array(N);
    const col = new Float32Array(N * 3);
    const palette = ['#ff4d6d', '#ffd60a', '#4cc9f0', '#80ed99', '#b388ff', '#ffffff', '#ff9e00'].map((c) => new THREE.Color(c));
    for (let i = 0; i < N; i++) palette[i % palette.length].toArray(col, i * 3);
    geo.setAttribute('position', new THREE.BufferAttribute(this.cPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.confetti = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.09, vertexColors: true }));
    this.confetti.frustumCulled = false;
    this.scene.add(this.confetti);
    this.cNext = 0;
    // The arc: dots along the way the buddy will go (not to the end).
    this.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9 }), 60);
    this.dots.count = 0;
    this.dots.frustumCulled = false;
    this.scene.add(this.dots);
    // Points floating up from a hit.
    this.popups = [];
    this.popTex = new Map();
  }

  // -------------------------------------------------------------- the play

  bind() {
    const c = this.canvas;
    this.onDown = (e) => {
      if (this.pull || !this.loaded || this.loaded.state !== 'pouch' || this.paused || this.over) return;
      e.preventDefault();
      c.setPointerCapture?.(e.pointerId);
      this.pull = { id: e.pointerId, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0 };
      this.hooks.sfx?.('stick');
    };
    this.onMove = (e) => {
      if (!this.pull || e.pointerId !== this.pull.id) return;
      const h = c.clientHeight || 1;
      let dx = (e.clientX - this.pull.x0) / h;
      let dy = (e.clientY - this.pull.y0) / h;
      const len = Math.hypot(dx, dy);
      if (len > MAX_PULL) {
        dx *= MAX_PULL / len;
        dy *= MAX_PULL / len;
      }
      this.pull.dx = dx;
      this.pull.dy = dy;
    };
    this.onUp = (e) => {
      if (!this.pull || e.pointerId !== this.pull.id) return;
      const { dx, dy } = this.pull;
      this.pull = null;
      if (!this.shoot(dx, dy)) this.hooks.sfx?.('tap'); // (too little: back it goes)
    };
    c.addEventListener('pointerdown', this.onDown);
    c.addEventListener('pointermove', this.onMove);
    c.addEventListener('pointerup', this.onUp);
    c.addEventListener('pointercancel', this.onUp);
  }

  // Let go of the slingshot pulled back (dx, dy) -- fractions of the
  // screen's height. False if that's not a shot.
  shoot(dx, dy) {
    const b = this.loaded;
    if (!b || b.state !== 'pouch' || this.over) return false;
    const v = launch(dx, dy);
    if (!v) return false;
    this.loaded = null;
    this.pull = null;
    this.shots += 1;
    b.state = 'fly';
    b.t0 = this.clock;
    const body = new CANNON.Body({ mass: 0.4, material: this.mBall, shape: new CANNON.Sphere(BALL_R), linearDamping: 0.02, angularDamping: 0.25 });
    body.position.set(POUCH.x, POUCH.y, POUCH.z);
    body.velocity.set(v.x, v.y, v.z);
    body.angularVelocity.set(-4 - 4 * v.power, (Math.random() - 0.5) * 3, 0);
    body.allowSleep = true;
    body.sleepSpeedLimit = 0.25;
    body.userData = { buddy: b };
    body.addEventListener('collide', (e) => this.collide(b, e));
    this.world.addBody(body);
    b.body = body;
    this.snap = 1; // the bands spring back
    this.hooks.sfx?.('twang');
    this.hooks.sfx?.('whoosh');
    this.hooks.haptic?.(20);
    this.hooks.onShot?.(BUDDIES - this.shots);
    this.nextBuddy(0.55);
    return true;
  }

  collide(b, e) {
    const fig = e.body.userData?.fig;
    if (fig && fig.up) {
      fig.up = false; // (only once)
      this.queued.push({ fig, b });
    } else if (!fig && !e.body.userData?.buddy) {
      const speed = b.body.velocity.length();
      if (speed > 2 && this.clock - (b.bumped || 0) > 0.15) {
        b.bumped = this.clock;
        this.hooks.sfx?.('bump');
      }
    }
  }

  // A figure hit: off it goes, tumbling, and the points.
  knock({ fig, b }) {
    const body = fig.body;
    const v = b.body.velocity;
    body.type = CANNON.Body.DYNAMIC;
    body.mass = 0.5;
    body.updateMassProperties();
    body.velocity.set(figureVX(fig.row, fig.f, this.t) + v.x * 0.4, 1.6 + Math.random() * 1.2, Math.min(-1.2, v.z * 0.35));
    body.angularVelocity.set(-6 - Math.random() * 6, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
    body.wakeUp();
    fig.downAt = this.clock;
    const combo = b.hits > 0;
    b.hits += 1;
    const gained = fig.f.value + (combo ? COMBO : 0);
    this.score += gained;
    this.hits += 1;
    const at = fig.mesh.position.clone();
    at.y += fig.cy + 0.3;
    this.burst(at, fig.f.kind === 'gold' ? 150 : 70);
    this.popup(at, `+${gained}`, combo || fig.f.kind === 'gold');
    this.cheerUntil = this.clock + 1.6;
    this.hooks.sfx?.('pop');
    this.hooks.sfx?.(combo || fig.f.kind === 'gold' ? 'checkpoint' : 'ding');
    this.hooks.haptic?.(35);
    this.hooks.onHit?.({ score: this.score, gained, combo, kind: fig.f.kind, value: fig.f.value });
  }

  // The next buddy runs up to the slingshot (after a moment).
  nextBuddy(delay) {
    const b = this.buddies.find((x) => x.state === 'queue');
    if (!b) return;
    b.state = 'wait';
    b.t0 = this.clock + delay;
  }

  burst(at, n) {
    const N = this.cLife.length;
    for (let k = 0; k < n; k++) {
      const i = this.cNext;
      this.cNext = (this.cNext + 1) % N;
      this.cPos[i * 3] = at.x;
      this.cPos[i * 3 + 1] = at.y;
      this.cPos[i * 3 + 2] = at.z;
      const a = Math.random() * Math.PI * 2;
      const s = 1.2 + Math.random() * 2.8;
      this.cVel[i * 3] = Math.cos(a) * s;
      this.cVel[i * 3 + 1] = 2 + Math.random() * 3.5;
      this.cVel[i * 3 + 2] = Math.sin(a) * s * 0.6 + 0.8;
      this.cLife[i] = 1.1 + Math.random() * 0.6;
    }
  }

  popup(at, text, big) {
    const key = `${text}|${big}`;
    if (!this.popTex.has(key)) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 128;
      const g = c.getContext('2d');
      g.font = `900 ${big ? 88 : 76}px system-ui, sans-serif`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 14;
      g.strokeStyle = '#3a0ca3';
      g.strokeText(text, 128, 64);
      g.fillStyle = big ? '#ffd60a' : '#ffffff';
      g.fillText(text, 128, 64);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      this.popTex.set(key, t);
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.popTex.get(key), transparent: true, depthTest: false }));
    s.position.copy(at);
    const k = big ? 1.4 : 1.1;
    s.scale.set(k, k / 2, 1);
    s.renderOrder = 10;
    this.scene.add(s);
    this.popups.push({ s, t0: this.clock });
  }

  // ------------------------------------------------------------ each frame

  frame(now) {
    this.raf = requestAnimationFrame(this.frame);
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (!this.paused) this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  update(dt) {
    this.clock += dt;
    // The physics, in fixed steps; the figures still on their conveyors
    // carried along (moved by setting their velocity, so a hit feels it).
    this.acc += dt;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      if (!this.freeze) this.t += STEP;
      for (const fig of this.figs) {
        if (!fig.up) continue;
        const x = figureX(fig.row, fig.f, this.t);
        const b = fig.body;
        let vx = (x - b.position.x) / STEP;
        if (Math.abs(vx) > 20) {
          b.position.x = x; // (round the back: jump)
          vx = 0;
        }
        b.velocity.set(vx, 0, 0);
      }
      this.placeHurdles(this.t, false);
      this.world.step(STEP);
      while (this.queued.length) this.knock(this.queued.shift());
    }
    // The figures: on the conveyor; or down, tumbling -- and gone for the
    // rest of the round. (They used to come back round, so there was always
    // another golden star coming: now what's on the shelves at the start is
    // all there is.)
    for (const fig of this.figs) {
      const { mesh, body } = fig;
      if (fig.gone) continue;
      if (!fig.up && this.clock - fig.downAt > 2.6) {
        fig.gone = true;
        this.world.removeBody(body);
        mesh.visible = false;
        continue;
      }
      mesh.position.set(body.position.x, body.position.y - fig.cy, body.position.z);
      mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
      // (Down: in its last moments, shrinking away to nothing.)
      const left = fig.up ? 1 : Math.min(1, (2.6 - (this.clock - fig.downAt)) / 0.4);
      mesh.scale.setScalar(fig.row.scale * Math.max(0.01, left));
      mesh.visible = (fig.up ? Math.abs(body.position.x) < CURTAIN + 0.6 : true) && body.position.y > -1;
      if (mesh.userData.flame) mesh.userData.flame.scale.y = 0.8 + Math.random() * 0.5;
    }
    this.showHurdles();
    this.belts.forEach(({ row, tex }) => {
      const off = row.mode === 'loop' ? travelled(row, this.t) : figureX(row, { at: 0 }, this.t);
      tex.offset.x = -off / 0.6;
    });
    this.updateBuddies(dt);
    this.updateSling(dt);
    this.updateEffects(dt);
  }

  updateBuddies() {
    const T = this.clock;
    let queueK = 0;
    for (const b of this.buddies) {
      const m = b.mesh;
      if (b.state === 'queue' || b.state === 'wait') {
        // Waiting in line (shuffling up as the line moves on), bouncing.
        const target = spot(queueK++);
        if (b.state === 'wait' && T >= b.t0) {
          b.state = 'run';
          b.from = m.position.clone();
          b.t0 = T;
          queueK -= 1;
        } else {
          b.at.lerp(target, 0.08);
          const lift = pose(m, b.at.distanceTo(target) > 0.02 ? 'run' : 'idle', T + b.phase);
          m.position.set(b.at.x, b.at.y + lift, b.at.z);
          m.rotation.set(0, b.at.distanceTo(target) > 0.02 ? Math.PI / 2 : 0, 0);
          m.visible = queueK <= 4;
          continue;
        }
      }
      if (b.state === 'run') {
        // Along the counter to the slingshot (turned the way it's going) ...
        const s = Math.min(1, (T - b.t0) / 0.55);
        m.position.lerpVectors(b.from, FOOT, s);
        const lift = pose(m, 'run', T);
        m.position.y += lift;
        const d = FOOT.clone().sub(b.from);
        b.turn = Math.atan2(d.x, d.z);
        m.rotation.set(0, b.turn, 0);
        if (s >= 1) {
          b.state = 'hop';
          b.t0 = T;
          this.hooks.sfx?.('drop');
        }
      } else if (b.state === 'hop') {
        // ... and up it hops, into the pouch, turning round to face you.
        const s = Math.min(1, (T - b.t0) / 0.45);
        const to = this.pouchAt;
        m.position.set(FOOT.x + (to.x - FOOT.x) * s, FOOT.y + (to.y - FOOT.y) * s + Math.sin(s * Math.PI) * 0.35, FOOT.z + (to.z - FOOT.z) * s);
        m.rotation.set(0, b.turn * (1 - s), 0);
        pose(m, 'hop', T);
        if (s >= 1) {
          b.state = 'pouch';
          this.loaded = b;
          this.hooks.onReady?.();
        }
      } else if (b.state === 'pouch') {
        m.position.copy(this.pouchAt);
        m.rotation.set(0, 0, 0);
        pose(m, 'pouch', T);
        // (Looking where you're aiming, a little.)
        if (this.pull) m.rotation.set(-this.pull.dy * 0.8, this.pull.dx * 1.2, 0);
      } else if (b.state === 'fly') {
        const p = b.body.position;
        m.position.set(p.x, p.y, p.z);
        m.quaternion.set(b.body.quaternion.x, b.body.quaternion.y, b.body.quaternion.z, b.body.quaternion.w);
        pose(m, 'fly', T);
        // Done once it's stopped (or gone): a poof, and gone.
        const still = b.body.sleepState === CANNON.Body.SLEEPING || b.body.velocity.length() < 0.15;
        if ((still && T - b.t0 > 1) || T - b.t0 > 5 || p.y < -2) {
          b.state = 'poof';
          b.t0 = T;
          this.world.removeBody(b.body);
          this.burst(m.position, 12);
        }
      } else if (b.state === 'poof') {
        const s = Math.max(0, 1 - (T - b.t0) / 0.25);
        m.scale.setScalar(s);
        if (!s) {
          b.state = 'gone';
          m.visible = false;
        }
      }
    }
    // The round's over once every buddy's flown and come down -- or every
    // figure's knocked down (and no buddy's still in the air).
    const cleared = this.figs.every((f) => f.gone) && !this.buddies.some((b) => b.state === 'fly' || b.state === 'poof');
    if (!this.over && (cleared || this.buddies.every((b) => b.state === 'gone'))) {
      this.cleared = cleared;
      this.over = true;
      this.hooks.onEnd?.({ score: this.score, hits: this.hits, shots: this.shots, cleared, figures: this.figs.length });
    }
  }

  updateSling(dt) {
    // The pouch: pulled back (toward you and down) by your finger, or
    // springing back to the fork.
    const rest = new THREE.Vector3(POUCH.x, POUCH.y, POUCH.z);
    if (this.pull && this.loaded) {
      const { dx, dy } = this.pull;
      const want = rest.clone().add(new THREE.Vector3(dx * 0.9, -Math.max(0, dy) * 0.6, Math.max(0, dy) * 0.95));
      this.pouchAt.lerp(want, 0.5);
    } else {
      this.pouchAt.lerp(rest, Math.min(1, dt * 25));
    }
    this.placeBands();
    // The arc while you aim: dots along the way, but not all the way.
    const v = this.pull && launch(this.pull.dx, this.pull.dy);
    if (!v) {
      this.dots.count = 0;
      return;
    }
    const pts = shown(arc(v));
    const m4 = new THREE.Matrix4();
    const n = Math.min(60, pts.length);
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const s = 1 - (0.5 * i) / n;
      m4.makeScale(s, s, s).setPosition(p.x, p.y, p.z);
      this.dots.setMatrixAt(i, m4);
    }
    this.dots.count = n;
    this.dots.instanceMatrix.needsUpdate = true;
  }

  updateEffects(dt) {
    // Confetti: thrown up, fluttering down.
    const N = this.cLife.length;
    for (let i = 0; i < N; i++) {
      if (this.cLife[i] <= 0) continue;
      this.cLife[i] -= dt;
      if (this.cLife[i] <= 0) {
        this.cPos[i * 3 + 1] = -50;
        continue;
      }
      this.cVel[i * 3 + 1] -= 6 * dt;
      this.cVel[i * 3] *= 1 - dt * 1.5;
      this.cVel[i * 3 + 2] *= 1 - dt * 1.5;
      this.cPos[i * 3] += this.cVel[i * 3] * dt;
      this.cPos[i * 3 + 1] += Math.max(-1.6, this.cVel[i * 3 + 1]) * dt;
      this.cPos[i * 3 + 2] += this.cVel[i * 3 + 2] * dt;
    }
    this.confetti.geometry.attributes.position.needsUpdate = true;
    // Points, floating up and fading.
    this.popups = this.popups.filter((p) => {
      const a = this.clock - p.t0;
      p.s.position.y += dt * 0.9;
      p.s.material.opacity = Math.max(0, 1 - Math.max(0, a - 0.7) / 0.5);
      if (a > 1.2) {
        this.scene.remove(p.s);
        p.s.material.dispose();
        return false;
      }
      return true;
    });
    // The bulbs chase round (faster after a hit).
    const fast = this.clock < this.cheerUntil;
    const step = Math.floor(this.clock * (fast ? 14 : 4));
    const on = new THREE.Color(fast ? '#fff36b' : '#fff3c4');
    const off = new THREE.Color('#7a5c3a');
    const c = new THREE.Color();
    for (let i = 0; i < this.bulbs.count; i++) {
      this.bulbs.setColorAt(i, (i + step) % 3 === 0 ? on : c.copy(off).lerp(on, fast ? 0.4 : 0.15));
    }
    this.bulbs.instanceColor.needsUpdate = true;
  }

  resize() {
    const el = this.canvas.parentElement || this.canvas;
    const w = el.clientWidth || 360;
    const h = el.clientHeight || 640;
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    // Wide enough to see the middle rows across (most of the way to the
    // curtains), and always tall enough for the slingshot and the buddies
    // at it, whole, up to the top of the booth (an iPad, a phone on its
    // side: the booth with room either side of it).
    const across = 2 * Math.atan(Math.tan((21 * Math.PI) / 180) / aspect) * (180 / Math.PI);
    this.camera.fov = Math.max(MIN_FOV, Math.min(84, across));
    this.camera.updateProjectionMatrix();
  }

  // Where a point in the scene is on the screen, in CSS pixels (tests).
  screenOf(p) {
    const v = new THREE.Vector3(p.x, p.y, p.z).project(this.camera);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
  }

  // The pull that would send a buddy at a figure where it stands now
  // (with the conveyors held still) -- for the tests, and a hint.
  aimAt(fig) {
    const p = { x: fig.body.position.x, y: fig.body.position.y, z: fig.body.position.z };
    const yaw = Math.atan2(p.x - POUCH.x, POUCH.z - p.z);
    const a = yaw / 0.9;
    const dist = Math.hypot(p.x - POUCH.x, p.z - POUCH.z);
    const heightAt = (len) => {
      const v = launch(-len * Math.sin(a), len * Math.cos(a));
      if (!v) return -Infinity;
      const t = dist / Math.hypot(v.x, v.z);
      return POUCH.y + v.y * t - (G * t * t) / 2;
    };
    let lo = MIN_PULL + 0.001;
    let hi = MAX_PULL;
    for (let k = 0; k < 40; k++) {
      const mid = (lo + hi) / 2;
      if (heightAt(mid) < p.y) lo = mid;
      else hi = mid;
    }
    return { dx: -lo * Math.sin(a), dy: lo * Math.cos(a) };
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onDown);
    c.removeEventListener('pointermove', this.onMove);
    c.removeEventListener('pointerup', this.onUp);
    c.removeEventListener('pointercancel', this.onUp);
    // (The shapes and materials are kept, for the next round; the GPU's
    // copies go with the renderer.)
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
