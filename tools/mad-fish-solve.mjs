// Plays every Mad Fish level (or the ones named) the greedy way: for
// each fish in turn, tries a spread of angles and pulls (and its trick, at
// a sensible moment), keeps the shot that dunks the most fishermen (then
// breaks the most), and goes on -- to check every level can be won with the
// fish it gives you, and how many it takes. Where things move (boats, lines
// cast out, nets hauled up and down) it tries waiting a moment before the
// shot, too. Slow-ish (a few minutes):
//   node tools/mad-fish-solve.mjs [level ...]
import { level, COUNT, POUCH, VMAX, BAND } from '../games/mad-fish/model.js';
import { Yard } from '../games/mad-fish/world.js';

export function shotOf(angle, p, wait = 0) {
  const a = (angle * Math.PI) / 180;
  return { x: POUCH.x - Math.cos(a) * BAND * p, y: POUCH.y - Math.sin(a) * BAND * p, vx: Math.cos(a) * VMAX * p, vy: Math.sin(a) * VMAX * p, wait };
}
// Does anything on the level move by itself (so when you shoot matters)?
export const timed = (L) => L.boats.length > 0 || L.nets.some((n) => n.hoist) || L.fishermen.some((g) => g.cast || g.route);

// Plays the shots in order (each to a standstill) on a fresh copy of the
// level: { left, broken, popped }.
export function play(L, shots) {
  let popped = 0;
  let broken = 0;
  const y = new Yard(L, { onDunk: () => popped++, onBreak: () => broken++ });
  shots.forEach((s, k) => {
    for (let t = 0; t < (s.wait || 0); t += 1 / 60) y.step(1 / 60);
    const kind = L.fish[k];
    const live = [y.fling(kind, s)];
    const aim = Math.min(...y.things.filter((t) => t.kind === 'man' && t.alive).map((t) => t.body.getPosition().x));
    for (let t = 0; t < 9; t += 1 / 60) {
      y.step(1 / 60);
      const b = live[0];
      if (b.alive && !b.used && kind !== 'bop') {
        const x = b.body.getPosition().x;
        if (kind === 'dive' ? x > aim - 0.6 : x > aim - 4) live.push(...y.power(b));
      }
      if (t > 1.2 && y.still()) break;
    }
    y.fish.forEach((b) => y.drop(b));
  });
  return { left: y.menLeft(), broken, popped };
}

export function solve(L) {
  const shots = [];
  for (let k = 0; k < L.fish.length; k++) {
    let best = null;
    for (const wait of timed(L) ? [0, 1, 2] : [0]) for (let angle = 5; angle <= 75; angle += 5) {
      for (let p = 0.4; p <= 1.001; p += 0.05) {
        const s = shotOf(angle, p, wait);
        const r = play(L, [...shots, s]);
        const v = -r.left * 1000 + r.broken;
        if (!best || v > best.v) best = { v, s, r, angle, p };
      }
    }
    shots.push(best.s);
    if (best.r.left === 0) return { won: true, shots: k + 1, of: L.fish.length };
  }
  return { won: false, shots: L.fish.length, of: L.fish.length };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const which = process.argv.slice(2).map(Number);
  for (let n = 1; n <= COUNT; n++) {
    if (which.length && !which.includes(n)) continue;
    const t0 = Date.now();
    const r = solve(level(n));
    console.log(`level ${n}: ${r.won ? `won with ${r.shots} of ${r.of}` : `NOT WON with ${r.of}`} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  }
}
