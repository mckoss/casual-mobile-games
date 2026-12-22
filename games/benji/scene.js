// Benji's Town in 3D: the town drawn with three.js -- lit by the sun (or
// the moon), with shadows; the cars' paint and the windows showing the sky;
// the streets textured; at night the windows lit, pools of light under the
// street lamps, the cars' headlights on the road.
//
// It draws on its own canvases under the game's: the sky (2D: the sun, the
// moon, the stars) at the bottom, the town over it, and on top the game's
// own canvas, clear but for what's drawn over the town (the signs, the
// buttons, the tray). Its cameras match view.js's exactly, so they all line
// up.
//
// Everything in the town is put in a group mirrored north to south: in it,
// x is east, y south, z up -- the game's own frame -- and a model facing h
// is turned h about z.
import * as THREE from '../carnival/lib/three.js';
import { Eye } from './view.js';
import * as Mo from './models.js';

const COS30 = Math.cos(Math.PI / 6);
const glowTex = (() => {
  let t = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    t = new THREE.CanvasTexture(c);
    return t;
  };
})();
// A headlight's beam on the road: bright near the lamp, spreading and
// fading out ahead (along u, from the lamp at u = 0).
const beamTex = (() => {
  let t = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 128;
    const g = c.getContext('2d');
    const img = g.createImageData(64, 128);
    for (let j = 0; j < 128; j++) {
      const d = j / 127; // (0 at the lamp)
      const along = Math.min(1, d / 0.08) / (1 + (d / 0.45) ** 2);
      const w = 0.12 + 0.88 * d;
      for (let i = 0; i < 64; i++) {
        const s = (i - 31.5) / 32 / w;
        const a = along * Math.exp(-(s * s) / (2 * 0.3 * 0.3));
        img.data.set([255, 255, 255, Math.round(255 * Math.min(1, a))], (j * 64 + i) * 4);
      }
    }
    g.putImageData(img, 0, 0);
    t = new THREE.CanvasTexture(c);
    return t;
  };
})();
// Grit, to roughen the ground (the street, the sidewalks, the grass).
function noiseCanvas(n, seed, lo, hi) {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d');
  const img = g.createImageData(n, n);
  let s = seed;
  for (let i = 0; i < n * n; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const v = lo + ((s / 2 ** 32) * (hi - lo));
    img.data.set([v, v, v, 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}

export class Scene3D {
  // Under the game's canvas, board.
  constructor(board) {
    const stage = board.parentElement;
    const layer = () => {
      const c = document.createElement('canvas');
      c.className = 'board';
      c.style.pointerEvents = 'none';
      stage.insertBefore(c, board);
      return c;
    };
    this.skyCanvas = layer();
    this.sky = this.skyCanvas.getContext('2d');
    this.canvas = layer();
    // (No WebGL here: the game goes on without the town drawn -- everything
    // here does nothing, but the sky.)
    let r;
    try {
      r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      console.warn('Benji’s Town: no WebGL', e);
      this.off = true;
      for (const k of ['ground', 'scenery', 'begin', 'put', 'sweep', 'setGlows', 'setArrows', 'light', 'render']) this[k] = () => null;
      this.thumb = () => document.createElement('canvas');
      return;
    }
    r.setClearColor(0x000000, 0);
    // (The GPU's memory lost -- the tab put away, on a phone short of it --
    // and given back: the ground painted again, its canvases long gone.)
    this.canvas.addEventListener('webglcontextrestored', () => {
      if (this.groundArgs) this.ground(...this.groundArgs);
    });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NeutralToneMapping;
    r.toneMappingExposure = 1;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.autoClear = false;

    const scene = (this.scene = new THREE.Scene());
    this.root = new THREE.Group();
    this.root.scale.y = -1;
    scene.add(this.root);
    this.hemi = new THREE.HemisphereLight('#cfe8ff', '#4a6b3a', 1);
    scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight('#ffffff', 2.5));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    sun.shadow.radius = 3;
    scene.add(sun, sun.target);
    // Your headlights (on, at night, from the driver's seat).
    const spot = (this.spot = new THREE.SpotLight('#fff4d6', 0, 0, 0.42, 0.55, 1.4));
    scene.add(spot, spot.target);
    // (Fog always there, for the distance from the driver's seat; from above,
    // too far off to show. Lights and fog are never added or taken away:
    // that would make every shader again -- a hitch.)
    scene.fog = new THREE.Fog('#cfe8ff', 500, 600);

    this.ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 400);
    this.persp = new THREE.PerspectiveCamera();
    this.pool = new Map();
    this.frame = 0;
    this.env();
    this.sea();
    this.glows();
    this.arrowMesh();
  }

  dispose() {
    if (!this.off) {
      for (const e of this.pool.values()) this.drop(e);
      this.renderer.dispose();
      this.renderer.forceContextLoss?.();
    }
    this.canvas.remove();
    this.skyCanvas.remove();
  }

  resize(W, H, dpr) {
    this.W = W;
    this.H = H;
    this.dpr = dpr;
    this.fit();
    this.skyCanvas.width = Math.round(W * dpr);
    this.skyCanvas.height = Math.round(H * dpr);
    this.sky.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // How finely it's drawn: as finely as the phone keeps up with at 30
  // frames a second (plenty, for this game). It starts at one and a half
  // pixels to a pixel; each step down fewer pixels (and, at the bottom, no
  // shadows, no sky in the paint); with time to spare, a step up to the
  // screen's own pixels, up to two to a pixel.
  fit() {
    if (this.off || !this.W) return;
    const q = (this.quality ??= 1);
    const ratio = [Math.min(2, this.dpr), Math.min(1.5, this.dpr), Math.min(1, this.dpr), 0.75, 0.5, 0.5][q];
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(this.W, this.H, false);
    const low = q >= 5;
    if (this.renderer.shadowMap.enabled === low) {
      this.renderer.shadowMap.enabled = !low;
      this.sun.castShadow = !low;
      this.scene.environment = low ? null : this.envMap;
      this.scene.traverse((o) => {
        if (o.material) o.material.needsUpdate = true;
      });
    }
  }

  // (The time between frames, kept as it goes: a step down after a second
  // short of 30 a second -- under about 28 -- and up after a few seconds
  // with plenty to spare, over 45 a second. Not up again after a few steps
  // down: it would only go back and forth.)
  pace() {
    const now = performance.now();
    const dt = this.at ? Math.min(250, now - this.at) : 16;
    this.at = now;
    // (The middle of the last 30: one slow frame now and then -- a hiccup --
    // changes nothing.)
    const last = (this.last ||= []);
    last.push(dt);
    if (last.length > 30) last.shift();
    this.ms = [...last].sort((a, b) => a - b)[last.length >> 1];
    // (Not the first second: making everything, at the start, is slow.
    // Then every half a second -- and far too slow, down as many steps as
    // it'll take, at once.)
    this.held = (this.held ?? -1000) + dt;
    if (this.held < 500) return;
    const q = this.quality;
    if (this.ms > 36 && q < 5) this.quality = Math.min(5, q + Math.max(1, Math.round(Math.log2(this.ms / 36) * 2)));
    else if (this.ms < 22 && q > 0 && this.held > 4000 && !(this.downs > 2)) this.quality--;
    else return;
    if (this.quality > q) this.downs = (this.downs || 0) + 1;
    last.length = 0; // (a fresh start at the new step)
    this.held = 0;
    this.fit();
  }

  // The sky, for the paint and the glass to show: blue over, pale at the
  // horizon, the ground green-grey below (blurred, as three.js likes it).
  env() {
    const s = new THREE.Scene();
    const geo = new THREE.SphereGeometry(10, 32, 16);
    const cols = [];
    const p = geo.attributes.position;
    const top = new THREE.Color('#5a9be0');
    const mid = new THREE.Color('#e8f1fa');
    const low = new THREE.Color('#5d6b55');
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 10;
      const c = y > 0 ? mid.clone().lerp(top, Math.pow(y, 0.6)) : mid.clone().lerp(low, Math.min(1, -y * 4));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const sunDisc = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 13, 11) }));
    sunDisc.position.set(4, 6, 5);
    s.add(sunDisc);
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.envMap = this.scene.environment = pm.fromScene(s, 0.02).texture;
    pm.dispose();
  }

  // The sea all round, glossy, rippling.
  sea() {
    const bump = new THREE.CanvasTexture(noiseCanvas(128, 9, 90, 165));
    bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
    bump.repeat.set(60, 60);
    this.seaBump = bump;
    const m = new THREE.MeshStandardMaterial({ color: '#2f86c4', roughness: 0.12, metalness: 0.15, bumpMap: bump, bumpScale: 0.6 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), m);
    sea.position.set(8.5, 8.5, -0.15);
    sea.receiveShadow = true;
    this.root.add(sea);
  }

  // The ground of the town, drawn once (by draw, flat, from above, on a
  // canvas: the yards, the sidewalks and streets, the lines) and laid on
  // the town's slab of earth -- and the island and the airport the same way.
  // Each: [x0, y0, x1, y1] in tiles, at height z; draw(g, plan) draws it,
  // plan the mapping from the town to the canvas.
  ground(parts, makePlan) {
    if (this.grounds) for (const m of this.grounds) {
      this.root.remove(m);
      m.geometry.dispose();
      if (m.userData.own) {
        m.material.map.dispose();
        m.material.dispose();
      }
    }
    this.grounds = [];
    this.groundArgs = [parts, makePlan]; // (to paint it again, if the GPU's lost it)
    const grit = new THREE.CanvasTexture(noiseCanvas(256, 3, 60, 200));
    grit.wrapS = grit.wrapT = THREE.RepeatWrapping;
    // (As sharp as the phone takes -- the road across a crossing, seen from
    // the driver's seat, is almost edge on: fine detail and the most
    // anisotropic filtering it has keep it crisp.)
    // (Twice as fine where there's memory to spare -- browsers that say they
    // have plenty; not Safari, which doesn't say, and empties canvases when
    // short.)
    const most = Math.min((navigator.deviceMemory || 0) >= 8 ? 4096 : 2048, this.renderer.capabilities.maxTextureSize);
    const aniso = this.renderer.capabilities.getMaxAnisotropy();
    for (const { box: [x0, y0, x1, y1], z, px: want, draw, slab } of parts) {
      const px = Math.min(want, most);
      const w = x1 - x0;
      const h = y1 - y0;
      const ppt = px / Math.max(w, h);
      const c = document.createElement('canvas');
      c.width = Math.round(w * ppt);
      c.height = Math.round(h * ppt);
      const g = c.getContext('2d');
      draw(g, makePlan(x0, y0, ppt));
      // (Grit all over, faint.)
      g.globalCompositeOperation = 'source-atop';
      g.globalAlpha = 0.09;
      const n = noiseCanvas(256, 7 + this.grounds.length, 0, 255);
      for (let y = 0; y < c.height; y += 256) for (let x = 0; x < c.width; x += 256) g.drawImage(n, x, y);
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.flipY = false;
      // Once it's on the GPU, the canvas let go: a phone (an iPad's Safari
      // above all) has only so much room for canvases, and when it runs out
      // it empties them -- the ground gone, bare earth everywhere. (If the
      // GPU loses it, it's painted again: see the constructor.)
      t.onUpdate = () => {
        c.width = c.height = 1;
      };
      t.anisotropy = aniso;
      const b = grit.clone();
      b.repeat.set(w * 3, h * 3);
      b.anisotropy = aniso;
      b.needsUpdate = true;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, bumpMap: b, bumpScale: 0.7, roughness: 0.92, transparent: false, alphaTest: 0.5 }));
      // (The canvas's top row, v = 0, is the north edge: y0.)
      m.userData.own = true;
      m.position.set(x0 + w / 2, y0 + h / 2, z);
      m.receiveShadow = true;
      this.root.add(m);
      this.grounds.push(m);
      if (slab) {
        // The slab of earth under the town, its sides showing.
        const soil = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.45), Mo.M.plaster('#8a5a36'));
        soil.position.set(x0 + w / 2, y0 + h / 2, z - 0.226);
        soil.receiveShadow = true;
        this.root.add(soil);
        this.grounds.push(soil);
      }
    }
  }

  // The scenery that never moves (trees, palms, the island's buildings, the
  // quays): built once by make (a group), and kept.
  scenery(make) {
    if (this.still) {
      this.root.remove(this.still);
      this.still.traverse((o) => o.geometry?.dispose());
    }
    this.still = make();
    this.root.add(this.still);
  }

  // Every shader made now, while everything's being set up -- not the
  // first time each thing comes into view, a hitch in the middle of play.
  warm() {
    if (this.off) return;
    for (const o of [...this.pool.values()].map((e) => e.obj)) o.visible = true;
    this.renderer.compile(this.scene, this.ortho);
  }

  // --------------------------------------------------------------- the pool

  // Each frame: begin, then put each thing that's to show (made the first
  // time, or again when its sig changes; placed at (x, y, z) facing h; pose
  // sets its moving parts), then render. Anything not put is hidden (and
  // after a while let go).
  begin() {
    this.frame++;
  }

  put(key, sig, make, x, y, z = 0, h = 0, alpha = 1, pose = null) {
    let e = this.pool.get(key);
    if (e && e.sig !== sig) {
      this.drop(e);
      e = null;
    }
    if (!e) {
      const obj = make();
      if (!obj) return null;
      e = { obj, sig, state: {}, alpha: 1 };
      obj.traverse((o) => {
        if (o.isMesh) o.userData.mat0 = o.material;
      });
      this.root.add(obj);
      this.pool.set(key, e);
    }
    e.frame = this.frame;
    const o = e.obj;
    o.visible = true;
    o.position.set(x, y, z);
    o.rotation.z = h;
    const a = Math.round(alpha * 10) / 10;
    if (a !== e.alpha) {
      e.alpha = a;
      o.traverse((m) => {
        if (m.isMesh) m.material = a < 1 ? fade(m.userData.mat0, a) : m.userData.mat0;
      });
    }
    pose?.(o, e.state);
    return o;
  }

  drop(e) {
    this.root.remove(e.obj);
    e.obj.traverse((o) => {
      if (o.isMesh) o.geometry.dispose();
    });
  }

  sweep() {
    for (const [key, e] of this.pool) {
      if (e.frame === this.frame) continue;
      e.obj.visible = false;
      // (Gone a good while -- a minute or so -- let go of it.)
      if (this.frame - e.frame > 3600) {
        this.drop(e);
        this.pool.delete(key);
      }
    }
  }

  // --------------------------------------------------------------- night

  // The light pools under the street lamps, and the cars' headlights on the
  // road: soft glows laid on the ground, added to what's there.
  glows() {
    const make = (tex, n) => {
      const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, color: '#ffffff' }), n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
      m.count = 0;
      m.frustumCulled = false;
      m.renderOrder = 2;
      this.root.add(m);
      return m;
    };
    this.pools = make(glowTex, 160);
    this.beams = make(beamTex, 120);
  }

  // pools: [{ x, y, r, a }], beams: [{ x, y, h, len, w, a }] (a: how bright).
  setGlows(pools, beams) {
    const M4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const Z = new THREE.Vector3(0, 0, 1);
    const col = new THREE.Color();
    const fill = (mesh, list, place) => {
      const n = Math.min(list.length, mesh.instanceMatrix.count);
      for (let i = 0; i < n; i++) {
        const o = list[i];
        place(o);
        mesh.setMatrixAt(i, M4);
        col.setRGB(o.a, o.a * 0.93, o.a * 0.78);
        mesh.setColorAt(i, col);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    };
    fill(this.pools, pools, (o) => M4.compose(new THREE.Vector3(o.x, o.y, 0.012), q.identity(), new THREE.Vector3(o.r * 2, o.r * 2, 1)));
    fill(this.beams, beams, (o) => {
      // (The plane's v runs along the beam: from the lamp out ahead.)
      q.setFromAxisAngle(Z, o.h - Math.PI / 2);
      const [fx, fy] = [Math.cos(o.h), Math.sin(o.h)];
      M4.compose(new THREE.Vector3(o.x + (fx * o.len) / 2, o.y + (fy * o.len) / 2, 0.014), q, new THREE.Vector3(o.w, -o.len, 1));
    });
  }

  // --------------------------------------------------------------- arrows

  // The way to go, in little yellow arrows on the ground.
  arrowMesh() {
    const s = new THREE.Shape();
    const pts = [[-0.11, 0.024], [0.01, 0.024], [0.01, 0.068], [0.11, 0], [0.01, -0.068], [0.01, -0.024], [-0.11, -0.024]];
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    const m = new THREE.InstancedMesh(new THREE.ShapeGeometry(s), new THREE.MeshBasicMaterial({ color: '#ffd166', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, depthWrite: false }), 800);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    m.frustumCulled = false;
    m.renderOrder = 3;
    this.root.add(m);
    this.arrows = m;
  }

  setArrows(list) {
    const M4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const Z = new THREE.Vector3(0, 0, 1);
    const one = new THREE.Vector3(1, 1, 1);
    const n = Math.min(list.length, 800);
    for (let i = 0; i < n; i++) {
      const { x, y, a } = list[i];
      M4.compose(new THREE.Vector3(x, y, 0.016), q.setFromAxisAngle(Z, a), one);
      this.arrows.setMatrixAt(i, M4);
    }
    this.arrows.count = n;
    this.arrows.instanceMatrix.needsUpdate = true;
  }

  // --------------------------------------------------------------- render

  // Lit for the time of day: bright, warm (from clock.js's light), the sun
  // (or moon) u of the way across the sky; skyTop, skyLow its colours.
  // Night: 0 by day to 1 at night, for the lamps.
  light({ bright, warm, sun, u, skyTop, skyLow, night }) {
    const el = Math.sin(Math.PI * u) * 1.05 + 0.12;
    const az = Math.PI * (1 - u); // (east at sunrise, west at sunset)
    // (From the south a little, in the town's frame: y is south.)
    this.light3 = new THREE.Vector3(Math.cos(az) * Math.cos(el), -0.55 * Math.cos(el), Math.sin(el)).normalize();
    const day = new THREE.Color('#fff6e8');
    const gold = new THREE.Color('#ffb070');
    const moon = new THREE.Color('#9fb6ff');
    if (sun) {
      this.sun.color.copy(day).lerp(gold, Math.min(1, warm * 1.2));
      this.sun.intensity = 0.25 + 2.6 * bright;
    } else {
      this.sun.color.copy(moon);
      this.sun.intensity = 0.35;
    }
    this.hemi.color.set(skyTop).lerp(new THREE.Color('#ffffff'), 0.35);
    this.hemi.groundColor.set('#4a5d3a').multiplyScalar(0.4 + 0.6 * bright);
    this.hemi.intensity = 0.35 + 1.0 * bright;
    this.scene.environmentIntensity = 0.12 + 0.88 * bright;
    this.skyLow = skyLow;
    Mo.nightLights(night);
  }

  // Draws the town (over the top h pixels): from above (view.js's View) or
  // the driver's seat (its Eye); with your headlights (if on: where they
  // are, the way they point).
  render(view, h, { t = 0, headlights = null, dark = 0 } = {}) {
    this.pace();
    const { W, H, renderer, scene } = this;
    this.sweep();
    this.seaBump.offset.set((t * 0.01) % 1, (t * 0.006) % 1);
    let cam;
    const sunAt = new THREE.Vector3();
    let half;
    if (view instanceof Eye) {
      cam = this.persp;
      const { fx, fy, cp, sp, F, ox, oy } = view;
      cam.position.set(view.x, -view.y, view.z);
      cam.up.set(-fx * sp, fy * sp, cp);
      cam.lookAt(view.x + fx * cp, -view.y - fy * cp, view.z + sp);
      const n = 0.03;
      cam.near = n;
      cam.far = 90;
      cam.projectionMatrix.makePerspective((-ox / F) * n, ((W - ox) / F) * n, (oy / F) * n, ((oy - H) / F) * n, n, 90);
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      scene.fog.color.set(this.skyLow || '#cfe8ff');
      Object.assign(scene.fog, { near: 9, far: 26 });
      sunAt.set(view.x + fx * 4, -(view.y + fy * 4), 0);
      half = 7;
    } else {
      cam = this.ortho;
      const { c, s, k, ox, oy } = view;
      const target = new THREE.Vector3(view.x, -view.y, 0);
      const back = new THREE.Vector3(s * COS30, -c * COS30, 0.5);
      cam.position.copy(target).addScaledVector(back, 80);
      cam.up.set(-0.5 * s, 0.5 * c, COS30);
      cam.lookAt(target);
      Object.assign(cam, { left: -ox / k, right: (W - ox) / k, top: oy / k, bottom: (oy - H) / k, near: 0.1, far: 400 });
      cam.updateProjectionMatrix();
      Object.assign(scene.fog, { near: 500, far: 600 });
      half = Math.min(14, Math.max(4, (Math.max(W, h * 2) / k) * 0.62));
      sunAt.set(view.x, -view.y, 0);
    }
    // The sun's shadows: over what's in view (no more, to keep them sharp).
    const sun = this.sun;
    sun.target.position.copy(sunAt);
    const l = this.light3 || new THREE.Vector3(0.3, -0.3, 0.9).normalize();
    sun.position.copy(sunAt).addScaledVector(l, 30);
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 70 });
    sun.shadow.camera.updateProjectionMatrix();
    // Your headlights.
    if (headlights && dark > 0.02) {
      const { x, y, z, h: a } = headlights;
      this.spot.intensity = 9 * dark;
      this.spot.position.set(x, -y, z);
      this.spot.target.position.set(x + Math.cos(a) * 4, -(y + Math.sin(a) * 4), 0);
    } else {
      this.spot.intensity = 0;
    }
    renderer.setScissorTest(false);
    renderer.clear();
    renderer.setScissorTest(true);
    renderer.setScissor(0, H - h, W, h);
    renderer.render(scene, cam);
    renderer.setScissorTest(false);
  }

  // A picture of a model (a helper, for its button): size pixels square,
  // seen from above at an angle, the way it looks in the town -- made once.
  thumb(key, make, size, span) {
    this.thumbs ||= new Map();
    const id = `${key}@${size}`;
    if (this.thumbs.has(id)) return this.thumbs.get(id);
    const px = Math.round(size);
    const rt = new THREE.WebGLRenderTarget(px, px, { samples: 4 });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Scene();
    s.environment = this.scene.environment;
    s.add(new THREE.HemisphereLight('#ffffff', '#6b7f5a', 1.4));
    const d = new THREE.DirectionalLight('#ffffff', 2.4);
    d.position.set(2, 3, 5);
    s.add(d);
    const root = new THREE.Group();
    root.scale.y = -1;
    s.add(root);
    const obj = make();
    root.add(obj);
    const a = Math.PI / 4;
    const [c, sn] = [Math.cos(a), Math.sin(a)];
    const cam = new THREE.OrthographicCamera(-span, span, span, -span, 0.1, 50);
    const target = new THREE.Vector3(0, 0, 0.18);
    cam.position.copy(target).addScaledVector(new THREE.Vector3(sn * COS30, -c * COS30, 0.5), 10);
    cam.up.set(-0.5 * sn, 0.5 * c, COS30);
    cam.lookAt(target);
    const r = this.renderer;
    const prev = r.getRenderTarget();
    r.setRenderTarget(rt);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(s, cam);
    const buf = new Uint8Array(px * px * 4);
    r.readRenderTargetPixels(rt, 0, 0, px, px, buf);
    r.setRenderTarget(prev);
    const out = document.createElement('canvas');
    out.width = out.height = px;
    const img = new ImageData(px, px);
    // (Bottom row first, from the GPU: turned the right way up.)
    for (let y = 0; y < px; y++) img.data.set(buf.subarray((px - 1 - y) * px * 4, (px - y) * px * 4), y * px * 4);
    out.getContext('2d').putImageData(img, 0, 0);
    rt.dispose();
    obj.traverse((o) => o.geometry?.dispose());
    this.thumbs.set(id, out);
    return out;
  }
}

// A see-through copy of a material (for a building in front of a helper,
// or a tree in front of the dog).
const fades = new Map();
function fade(m, a) {
  const key = `${m.uuid}:${a}`;
  if (!fades.has(key)) {
    const f = m.clone();
    f.transparent = true;
    f.opacity = a;
    f.depthWrite = false;
    fades.set(key, f);
  }
  return fades.get(key);
}
