// Card illustration for the arcade hub: the beach and the slingshot, a mad
// clownfish in it, and out over the water a dock with a bait shack on it
// and fishermen -- drawn with the game's own drawing (no physics engine).
import { level, FISHERMEN, MATS } from './model.js';
import * as D from './draw.js';

export function paint(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const v = new D.View();
  v.W = rect.width;
  v.H = rect.height;
  // From just behind the slingshot to the far end of the dock.
  const L = level(5);
  v.s = v.H / 8;
  v.x0 = -1.6;
  v.y0 = -1.5;
  // (Squeeze the docks in closer to the beach, for a card.)
  const shift = Math.max(0, L.start - (v.x0 + (v.W / v.s) * 0.45));
  D.sky(g, v, 3);
  D.seaBack(g, v);
  for (const p of L.pilings) D.piling(g, v, { ...p, x: p.x - shift });
  for (const p of L.pieces) {
    D.piece(g, v, { piece: p, mat: p.mat, hp: MATS[p.mat].hp, max: MATS[p.mat].hp }, { x: p.x - shift, y: p.y }, 0);
  }
  for (const m of L.fishermen) {
    const hp = FISHERMEN[m.size].hp;
    D.fisherman(g, v, { size: m.size, hp, max: hp, act: m.act, face: m.face, man: m }, { x: m.x - shift, y: m.y }, 0, 2);
  }
  D.beach(g, v, 0);
  D.slingBack(g, v);
  const at = { x: -0.7, y: 2.2 };
  D.band(g, v, D.FORK.right, at);
  D.fish(g, v, 'bop', at.x, at.y, 0.45, 0.35, 0);
  D.band(g, v, D.FORK.left, at);
  D.slingFront(g, v);
  D.fish(g, v, 'school', 3.6, 4.6, 0.32, -0.2, 1);
  D.seaFront(g, v, 0);
  D.ground(g, v);
  return rect;
}
