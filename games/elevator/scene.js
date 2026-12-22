// Elevator Operator in 3D: the building drawn with three.js -- a cutaway,
// like a doll's house: each floor a room you look into, a little from
// above, its furniture and its people, lit, with shadows; the lifts in
// their shafts; cars in the garage; the helicopter on the roof.
//
// It draws on its own canvases under the game's: the sky and the city
// (2D) at the bottom, the building over it, and on top the game's own
// canvas, clear but for what's drawn over the building (the floor numbers,
// the call buttons, where the lifts are sent, the clock). The camera is
// square on to the screen, in its pixels -- so everything lines up with
// the game's layout -- but looking a little down into the rooms and to the
// left: the further back something is, the higher up and further left
// it's drawn.
import * as THREE from '../carnival/lib/three.js';

// How far up (and left) a thing's drawn, per pixel it is back from the
// front of the building.
export const TILT = { up: 0.24, left: 0.1 };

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
    let r;
    try {
      r = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      // (No WebGL: the game goes on without the building drawn.)
      console.warn('Elevator Operator: no WebGL', e);
      this.off = true;
      for (const k of ['begin', 'put', 'sweep', 'still', 'light', 'render', 'warm']) this[k] = () => null;
      return;
    }
    r.setClearColor(0x000000, 0);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.toneMapping = THREE.NeutralToneMapping;
    r.outputColorSpace = THREE.SRGBColorSpace;
    const scene = (this.scene = new THREE.Scene());
    this.hemi = new THREE.HemisphereLight('#fff4e0', '#6b5a48', 1.2);
    scene.add(this.hemi);
    // The sun, from in front, up and to the left: the shadows fall back and
    // to the right, onto the rooms' floors and back walls.
    const sun = (this.sun = new THREE.DirectionalLight('#ffffff', 2.2));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.6;
    sun.shadow.radius = 2;
    scene.add(sun, sun.target);
    this.camera = new THREE.OrthographicCamera(0, 1, 0, -1, 1, 6000);
    this.camera.position.set(0, 0, 3000);
    this.pool = new Map();
    this.groups = [];
    this.env();
  }

  dispose() {
    if (!this.off) {
      for (const e of this.pool.values()) this.drop(e);
      for (const g of this.groups) this.clear(g);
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
    this.skyCanvas.width = Math.round(W * dpr);
    this.skyCanvas.height = Math.round(H * dpr);
    this.sky.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.off) return;
    this.fit();
    this.aim();
    // The sun's shadows over the whole screen.
    const s = this.sun.shadow.camera;
    const R = Math.max(W, H) * 0.8;
    Object.assign(s, { left: -R, right: R, top: R, bottom: -R, near: 10, far: 8000 });
    s.updateProjectionMatrix();
    this.sun.target.position.set(W / 2, -H / 2, 0);
    this.sun.position.set(W / 2 - 1300, -H / 2 + 1700, 2600);
  }

  // Zoomed in (pinched): z times, the screen's (0, 0) showing the game's
  // (x, y) -- as play.js's view.
  view(z, x, y) {
    this.zoom = { z, x, y };
    if (!this.off && this.W) this.aim();
  }

  // The camera: the screen's pixels (y up, so the screen's y is -y) -- or,
  // zoomed, the part of them in view -- with the tilt: a shear, back (z
  // below 0) up and left.
  aim() {
    const { z = 1, x = 0, y = 0 } = this.zoom || {};
    const cam = this.camera;
    cam.left = x;
    cam.right = x + this.W / z;
    cam.top = -y;
    cam.bottom = -y - this.H / z;
    cam.updateProjectionMatrix();
    // (In the camera's frame, 3000 in front of it: the shear from there, so
    // the front of the building -- z 0 -- stays where it's laid out.)
    const Z = cam.position.z;
    const shear = new THREE.Matrix4().set(1, 0, TILT.left, TILT.left * Z, 0, 1, -TILT.up, -TILT.up * Z, 0, 0, 1, 0, 0, 0, 0, 1);
    cam.projectionMatrix.multiply(shear);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }

  // As finely as the phone keeps up with at 30 frames a second (as Benji's
  // Town): fewer pixels when frames come slow, at the last no shadows.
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
      this.scene.traverse((o) => {
        if (o.material) o.material.needsUpdate = true;
      });
    }
  }

  pace() {
    const now = performance.now();
    const dt = this.at ? Math.min(250, now - this.at) : 16;
    this.at = now;
    const last = (this.last ||= []);
    last.push(dt);
    if (last.length > 30) last.shift();
    this.ms = [...last].sort((a, b) => a - b)[last.length >> 1];
    this.held = (this.held ?? -1000) + dt;
    if (this.held < 500) return;
    const q = this.quality;
    if (this.ms > 36 && q < 5) this.quality = Math.min(5, q + Math.max(1, Math.round(Math.log2(this.ms / 36) * 2)));
    else if (this.ms < 22 && q > 0 && this.held > 4000 && !(this.downs > 2)) this.quality--;
    else return;
    if (this.quality > q) this.downs = (this.downs || 0) + 1;
    last.length = 0;
    this.held = 0;
    this.fit();
  }

  // The sky, for the glass and the chrome and the cars' paint to show.
  env() {
    const s = new THREE.Scene();
    const geo = new THREE.SphereGeometry(10, 32, 16);
    const cols = [];
    const p = geo.attributes.position;
    const top = new THREE.Color('#5a9be0');
    const mid = new THREE.Color('#eef4fa');
    const low = new THREE.Color('#6b6258');
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 10;
      const c = y > 0 ? mid.clone().lerp(top, Math.pow(y, 0.6)) : mid.clone().lerp(low, Math.min(1, -y * 4));
      cols.push(c.r, c.g, c.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    s.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pm.fromScene(s, 0.02).texture;
    pm.dispose();
  }

  // A tower's own frame: placed at (ox, oy) on the screen, s pixels to a
  // unit; in it, x along, y back, z up (as the models are built), the
  // screen's y down being -z. Its still part (the building, the furniture)
  // built by make(group), kept till the next layout.
  still(k, ox, oy, s, make) {
    let g = this.groups[k];
    if (g) this.clear(g);
    else {
      g = this.groups[k] = new THREE.Group();
      g.rotation.x = -Math.PI / 2;
      this.scene.add(g);
      g.userData.still = new THREE.Group();
      g.add(g.userData.still);
    }
    g.position.set(ox, -oy, 0);
    g.scale.setScalar(s);
    make(g.userData.still);
    return g;
  }

  clear(g) {
    const st = g.userData.still;
    for (const c of [...st.children]) {
      st.remove(c);
      c.traverse((o) => o.geometry?.dispose());
    }
    for (const [key, e] of this.pool) if (e.parent === g) this.drop(e, key);
  }

  // ---------------------------------------------------------------- the pool

  // Things that move (people, the lifts' cars, cars, the helicopters, the
  // cat): made once (make()) under key, kept while they're in view, placed
  // and posed each frame (at(obj)); sig: when it changes, made again.
  begin() {
    this.frame = (this.frame || 0) + 1;
  }

  put(k, key, sig, make, at) {
    const g = this.groups[k];
    if (!g) return null;
    key = `${k}|${key}`;
    let e = this.pool.get(key);
    if (e && e.sig !== sig) {
      this.drop(e, key);
      e = null;
    }
    if (!e) {
      const obj = make();
      g.add(obj);
      e = { obj, sig, parent: g };
      this.pool.set(key, e);
    }
    e.seen = this.frame;
    e.obj.visible = true;
    at(e.obj);
    return e.obj;
  }

  drop(e, key) {
    e.parent?.remove(e.obj);
    e.obj.traverse((o) => o.geometry?.dispose());
    if (key) this.pool.delete(key);
  }

  sweep() {
    for (const [key, e] of this.pool) {
      if (e.seen === this.frame) continue;
      e.obj.visible = false;
      // (Gone a while -- a minute -- and let go.)
      if (this.frame - e.seen > 1800) this.drop(e, key);
    }
  }

  // Every shader made now, at the start -- not in the middle of play.
  warm() {
    this.renderer.compile(this.scene, this.camera);
  }

  // The light through the day: sun (0 at night to 1 at noon), warm (its
  // colour, low in the sky), night (0 to 1: the rooms' own lights on).
  light({ sun = 1, warm = 0, night = 0 }) {
    if (this.off) return;
    this.sun.intensity = 0.3 + 2.0 * sun;
    this.sun.color.setRGB(1, 1 - warm * 0.25, 1 - warm * 0.5);
    this.hemi.intensity = 0.9 + 0.5 * night;
    this.hemi.color.set(night > 0.5 ? '#ffe2b0' : '#fff4e0');
    this.renderer.toneMappingExposure = 1 - night * 0.15;
  }

  render() {
    if (this.off) return;
    this.pace();
    this.sweep();
    this.renderer.render(this.scene, this.camera);
  }
}
