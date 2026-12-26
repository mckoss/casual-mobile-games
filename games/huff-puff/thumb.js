// A level's picture, small: for its tile, and for the game's card.
import { MATS, key } from './model.js';
import * as D from './draw.js';

// Draws level L into g, W by H; box: what of it to show ([x0, y0, x1, y1]).
// built: with the blueprint's pieces in.
export function picture(g, W, H, L, { box, built = false, t = 2, wolf = null } = {}) {
  const S = D.sceneOf(L);
  const v = new D.View();
  const [x0, y0, x1, y1] = box || [L.box[0] - 0.2, L.gap ? -L.gap[2] - 0.3 : -0.6, L.box[2] + 0.2, Math.max(L.box[3], 3.4) + (L.pigs.length ? 0.9 : 0.1)];
  v.W = W;
  v.H = H;
  v.s = Math.min(W / (x1 - x0), H / (y1 - y0));
  v.x0 = (x0 + x1) / 2 - W / v.s / 2;
  v.y0 = y0;
  const at = (p) => ({ x: p[0], y: p[1] });
  D.sky(g, v, S, t);
  for (const r of L.rooms) D.room(g, v, r.map(at), S);
  D.ground(g, v, L, S, t);
  L.inside.forEach((p, k) => D.pig(g, v, p[0], p[1] + (p[1] ? 0.08 : 0), { who: k, t, face: k % 2 ? -1 : 1 }));
  const list = [...L.stands, ...(built ? L.plan : [])];
  for (const mat of Object.keys(MATS).reverse()) for (const p of list) if (p.mat === mat) D.piece(g, v, mat, ...p.a, ...p.b, { seed: p.a[0] * 3 + p.a[1] * 5 });
  for (const p of L.anchors) D.joint(g, v, ...p, 'anchor');
  const seen = new Set(L.anchors.map(key));
  for (const p of list.flatMap((q) => [q.a, q.b])) if (!seen.has(key(p))) D.joint(g, v, ...p);
  if (L.tank.length) D.tank(g, v, at(L.tank[0]), at(L.tank[1]), t);
  if (L.sign) D.sign(g, v, L.sign[0][0], L.sign[0][1], L.sign[1][1]);
  for (const p of L.flags) D.flag(g, v, ...p, t);
  L.pigs.forEach((p, k) => D.pig(g, v, p[0], p[1] + 0.08, { who: k, t, balloon: !built, size: 0.9, face: k % 2 ? -1 : 1 }));
  if (L.gap) D.cart(g, v, { x: L.gap[0] - 0.9, y: 0, tilt: 0, who: L.tests.find((q) => q.t === 'cart').who }, 0);
  if (wolf) D.wolf(g, v, wolf.x, 0, { t, breath: 0.95, blow: true, face: wolf.face || 1, size: wolf.size || 1.9 });
  return v;
}
