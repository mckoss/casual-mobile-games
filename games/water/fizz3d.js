// Professor Fizz in 3D: the same felt-puppet fellow as professor.js draws
// flat -- wavy salt-and-pepper hair swept back, big aviator glasses, a
// thick dark moustache, shirt and dark tie under a white lab coat -- built
// to the same measurements (100 units tall, the bottom of his coat at the
// origin, y up), so he stands where the flat one did.
import * as THREE from '../carnival/lib/three.js';

const SKIN = '#d3a078';
const felt = (color) => new THREE.MeshLambertMaterial({ color });

function ball(mat, x, y, z, sx, sy = sx, sz = sx) {
  const m = new THREE.Mesh(BALL, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}
const BALL = new THREE.SphereGeometry(1, 24, 16);

function box(mat, x, y, z, w, h, d, turn = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.z = turn;
  return m;
}

// The outline of one lens (aviators: wide at the top, rounded below), about
// the eye at (ex, ey); sx is which side (-1 left, 1 right).
function lens(ex, ey, sx) {
  const s = new THREE.Shape();
  s.moveTo(ex - sx - 8, ey + 7);
  s.lineTo(ex + 8.5, ey + 7);
  s.quadraticCurveTo(ex + 10.5, ey - 7, ex + 2, ey - 8);
  s.quadraticCurveTo(ex - 9, ey - 8, ex - 9, ey + 4);
  s.closePath();
  return s;
}

export function buildFizz() {
  const all = new THREE.Group();
  const body = new THREE.Group();
  all.add(body);
  const white = felt('#f7f8fb');
  const edge = felt('#c9cfd8');

  // Lab coat: shoulders, puffed out; a pale shirt and a dark tie.
  const coat = new THREE.Shape();
  coat.moveTo(-38, 0);
  coat.quadraticCurveTo(-40, 30, -22, 38);
  coat.lineTo(22, 38);
  coat.quadraticCurveTo(40, 30, 38, 0);
  coat.closePath();
  const coatGeo = new THREE.ExtrudeGeometry(coat, { depth: 16, bevelEnabled: true, bevelThickness: 5, bevelSize: 3, bevelSegments: 4, curveSegments: 16 });
  coatGeo.translate(0, 0, -8);
  body.add(new THREE.Mesh(coatGeo, white));
  const front = 13;
  const flat = (pts, color, z) => {
    const s = new THREE.Shape();
    pts.forEach(([x, y], k) => (k ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), felt(color));
    m.position.z = z;
    return m;
  };
  body.add(flat([[-11, 38.5], [0, 8], [11, 38.5]], '#dfe6ee', front + 0.3));
  body.add(flat([[-3, 37], [3, 37], [4, 16], [0, 10], [-4, 16]], '#2b2f3a', front + 0.7));
  // (The lapels' edges.)
  for (const sx of [-1, 1]) body.add(box(edge, sx * 7.5, 21, front + 0.6, 1.4, 35, 1, sx * 0.2));
  // Pens in the pocket.
  body.add(box(edge, -22, 19, front + 0.3, 14, 10, 0.8));
  body.add(box(white, -22, 19, front + 0.5, 12.4, 8.4, 0.8));
  [['#e63946', -26], ['#4361ee', -22], ['#2a9d8f', -18]].forEach(([c, x]) => body.add(box(felt(c), x + 1.2, 26, front + 1, 2.5, 9, 2)));

  // Neck, and the head on it (it turns a little to look).
  const skin = felt(SKIN);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 14, 16), felt('#c48a62'));
  neck.position.set(0, 43, 0);
  body.add(neck);
  const head = new THREE.Group();
  head.position.set(0, 48, 0);
  body.add(head);
  const hy = 22; // (the middle of his face, above the neck)
  head.add(ball(skin, 0, hy - 1, 0, 19, 24, 18));
  for (const sx of [-1, 1]) head.add(ball(felt('#c48a62'), sx * 19.5, hy - 3, 0, 4.5, 6.5, 3));

  // Hair: a dark mass behind, tufts over the top, the front swept back.
  const dark = [felt('#4a4a4f'), felt('#6d6d72'), felt('#3a3a3f')];
  const grey = [felt('#9a9a9f'), felt('#5a5a60'), felt('#b8b8bd'), felt('#76767c')];
  head.add(ball(dark[0], 0, hy + 3, -6, 21, 23, 18));
  const tufts = [];
  const tuft = (cols, r0, rad, z) => {
    for (let k = 0; k < 11; k++) {
      const a = Math.PI * (1.1 + (0.8 * k) / 10);
      const r = r0 + (k % 3) * 1.5;
      const m = ball(cols[k % cols.length], Math.cos(a) * r * 0.95, hy + 8 - Math.sin(a) * r * 0.78, z, rad * (0.75 + 0.25 * Math.abs(Math.sin(a))));
      m.userData = { y: m.position.y, k };
      tufts.push(m);
      head.add(m);
    }
  };
  tuft(dark, 21, 10, -7);
  tuft(grey, 18, 8, -1);
  const sweep = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 12, 0, Math.PI * 2, 0, 1.2), felt('#5c5c62'));
  sweep.position.set(0, hy - 1, 0);
  sweep.scale.set(19.9, 24.9, 18.9);
  sweep.rotation.x = -0.58;
  head.add(sweep);
  for (let k = 0; k < 5; k++) {
    // (Silver streaks.)
    const m = ball(felt('#d6d6da'), -12 + k * 6, hy + 21 - Math.abs(k - 2) * 1.6, 5, 0.8, 0.8, 7);
    m.rotation.x = 0.55;
    head.add(m);
  }
  for (const sx of [-1, 1]) head.add(ball(felt('#3e3e44'), sx * 18.6, hy - 1, 4, 3.4, 9, 3.4));

  // Eyes behind big aviator glasses; heavy eyebrows.
  const eyeY = hy + 3;
  const eyes = [];
  const brows = [];
  const pupil = felt('#2a1a12');
  const glass = new THREE.MeshBasicMaterial({ color: '#bed2e6', transparent: true, opacity: 0.2, depthWrite: false });
  const frame = new THREE.MeshPhongMaterial({ color: '#8b7d64', shininess: 80 });
  for (const sx of [-1, 1]) {
    const ex = sx * 9.5;
    const w = ball(new THREE.MeshLambertMaterial({ color: '#ffffff' }), ex, eyeY, 15, 5.5, 5, 2.6);
    const p = ball(pupil, ex, eyeY - 0.3, 17, 2.8, 2.8, 1.4);
    const g = ball(new THREE.MeshBasicMaterial({ color: '#ffffff' }), ex + 0.9, eyeY + 0.8, 18.2, 0.9, 0.9, 0.5);
    head.add(w, p, g);
    eyes.push({ w, p, g, ex });
    const b = ball(felt('#3a3a40'), ex, eyeY + 10, 13.4, 7, 2.4, 2.6);
    b.rotation.z = -sx * 0.12;
    head.add(b);
    brows.push(b);
    const shape = lens(ex, eyeY, sx);
    const l = new THREE.Mesh(new THREE.ShapeGeometry(shape), glass);
    l.position.z = 19.4;
    head.add(l);
    const rim = new THREE.CatmullRomCurve3(shape.getPoints(10).map((q) => new THREE.Vector3(q.x, q.y, 19.4)), true);
    head.add(new THREE.Mesh(new THREE.TubeGeometry(rim, 56, 0.8, 6, true), frame));
    const arm = box(frame, sx * 19.6, eyeY + 5.5, 9.6, 1.2, 1.4, 20);
    head.add(arm);
  }
  head.add(box(frame, 0, eyeY + 6, 19.4, 4, 1.5, 1.5));

  // Nose, the moustache (flecked with grey), and the puppet mouth under it.
  head.add(ball(felt('#b8795a'), 0, hy - 7, 18.4, 4.8, 4.6, 4.4));
  const mo = new THREE.Shape();
  mo.moveTo(-13, hy - 15);
  mo.quadraticCurveTo(-12, hy - 9, -4, hy - 10);
  mo.quadraticCurveTo(0, hy - 11, 4, hy - 10);
  mo.quadraticCurveTo(12, hy - 9, 13, hy - 15);
  mo.quadraticCurveTo(8, hy - 13.5, 0, hy - 14);
  mo.quadraticCurveTo(-8, hy - 13.5, -13, hy - 15);
  const moGeo = new THREE.ExtrudeGeometry(mo, { depth: 2.4, bevelEnabled: true, bevelThickness: 1, bevelSize: 0.9, bevelSegments: 2 });
  const moustache = new THREE.Mesh(moGeo, felt('#26262b'));
  moustache.position.z = 15.4;
  head.add(moustache);
  for (let k = -3; k <= 3; k++) head.add(box(felt('#8c8c92'), k * 3.2, hy - 12, 19, 0.6, 2.6, 0.5, k * -0.08));
  const mouth = ball(felt('#4a1020'), 0, hy - 16, 14.6, 9, 1.2, 2.4);
  const tongue = ball(felt('#d9566a'), 0, hy - 17, 15.6, 5, 1.5, 1.6);
  head.add(mouth, tongue);

  // t: seconds; talk: 0..1, how open his mouth is; look: -1..1, where his
  // eyes point; mood: 'happy' | 'oops' | 'joy'.
  const update = ({ t = 0, talk = 0, look = 0, mood = 'happy' } = {}) => {
    body.position.y = mood === 'joy' ? Math.abs(Math.sin(t * 9)) * 4 : -Math.sin(t * 2) * 0.8;
    head.rotation.y = look * 0.3;
    head.rotation.z = mood === 'joy' ? Math.sin(t * 9) * 0.06 : 0;
    const blink = t % 4.2 < 0.13;
    const wide = mood === 'oops' ? 1.2 : 1;
    for (const e of eyes) {
      e.w.scale.y = blink ? 0.5 : 5;
      e.p.visible = e.g.visible = !blink;
      e.p.position.x = e.ex + look * 2.4;
      e.g.position.x = e.ex + look * 2.4 + 0.9;
      e.p.scale.set(2.8 * wide, 2.8 * wide, 1.4);
    }
    const lift = mood === 'happy' ? 0 : 3.5;
    for (const b of brows) b.position.y = eyeY + 10 + lift;
    const open = Math.max(0, Math.min(1, talk)) * 8 + (mood === 'joy' ? 5 : mood === 'oops' ? 3 : 0);
    mouth.scale.y = 1.2 + open * 0.75;
    mouth.position.y = hy - 16 - open * 0.6;
    tongue.visible = open > 2;
    tongue.scale.y = Math.min(2.6, open * 0.3);
    tongue.position.y = hy - 16.5 - open * 1.0;
    for (const m of tufts) m.position.y = m.userData.y + Math.sin(t * 3 + m.userData.k * 1.9) * 0.7;
  };
  update();
  return { group: all, update };
}
