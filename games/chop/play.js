// The Chopping Game in play: the block of ice, the surprise inside it, and
// the chopping. Tap the ice to chop it -- each tap one chop (holding a
// finger down doesn't keep chopping: you chop, every time):
// cracks spread from each chop, a chunk chopped through shatters and its
// pieces tumble away, and with the last of the ice over the surprise gone,
// out it comes (the rest of the block falling away).
import { W, H, SIZE, chop, free, left, centroid, needs, inside } from './model.js';
import { emoji, emojiURL, preload } from '../benji/emoji.js';

// How near a chunk a tap still chops it, in block units (a little finger
// just missing a small piece).
const REACH = 0.06;

// Which chunks the surprise's picture is actually under (not just the square
// it's drawn in): its picture drawn small, and each chunk with any of it
// showing (not see-through) underneath. null till the picture's loaded.
function pictureCovers(ch) {
  if (typeof document === 'undefined') return null;
  const img = new Image();
  img.src = emojiURL(ch);
  return new Promise((done) => {
    img.onload = () => {
      try {
        const n = 90; // (pixels across the block)
        const m = Math.round((n * H) / W);
        const c = document.createElement('canvas');
        c.width = n;
        c.height = m;
        const g = c.getContext('2d');
        const s = SIZE * n;
        g.drawImage(img, (n - s) / 2, (m - s) / 2, s, s);
        const px = g.getImageData(0, 0, n, m).data;
        const solid = [];
        for (let y = 0; y < m; y++) {
          for (let x = 0; x < n; x++) if (px[(y * n + x) * 4 + 3] > 60) solid.push([((x + 0.5) / n) * W, ((y + 0.5) / m) * H]);
        }
        done(solid.length ? (pts) => solid.some(([x, y]) => inside(pts, x, y)) : null);
      } catch {
        done(null);
      }
    };
    img.onerror = () => done(null);
  });
}

// Ice, thicker for each chop it takes: lighter to deeper blue.
const ICE = ['', 'rgba(222,244,255,0.93)', 'rgba(176,220,250,0.95)', 'rgba(132,190,240,0.97)'];

export class Play {
  constructor(canvas, lv, hooks, found = []) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.lv = lv;
    this.hooks = hooks;
    this.found = found;
    this.t = 0;
    this.cracks = lv.chunks.map(() => []);
    this.shards = [];
    this.sparks = [];
    this.swings = [];
    this.glass = []; // (the celebration: bits of ice, glittering down)
    this.flakes = Array.from({ length: 40 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.37) % 1, s: 0.5 + ((i * 0.29) % 1), v: 0.02 + ((i * 0.13) % 1) * 0.04 }));
    this.freedAt = null;
    // The chunks over the surprise: the square it's in, to begin with; then,
    // once its picture's loaded, just the ones over the picture itself.
    needs(lv);
    preload([lv.surprise.emoji]);
    pictureCovers(lv.surprise.emoji)?.then((covers) => {
      if (!covers || this.lv !== lv || this.freedAt !== null) return;
      needs(lv, covers);
      this.fitted = true; // (for the tests)
      if (free(lv)) this.release();
    });
    this.resize();
    this.bind();
    let last = performance.now();
    const loop = (now) => {
      this.update(Math.min(0.05, (now - last) / 1000));
      last = now;
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.unbind?.();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    // (Twice the pixels at most: three times over, on a phone, it can't
    // keep up with a shower of ice.)
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.W = Math.max(1, rect.width);
    this.H = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.W * this.dpr);
    this.canvas.height = Math.round(this.H * this.dpr);
    // The block: as big as fits, below the row of surprises found so far.
    const top = 64;
    this.s = Math.min((this.W * 0.86) / W, ((this.H - top - 30) * 0.92) / H);
    this.ox = (this.W - W * this.s) / 2;
    this.oy = top + (this.H - top - H * this.s) / 2;
    this.bg = null; // (the sky's gradient: made again, at the new size)
  }

  toScreen([x, y]) {
    return [this.ox + x * this.s, this.oy + y * this.s];
  }

  // Where a point on the page is in the block.
  toBlock(px, py) {
    return [(px - this.ox) / this.s, (py - this.oy) / this.s];
  }

  // A chop at (px, py) on the page: the chunk there cracks, or breaks.
  chopAt(px, py) {
    if (this.freedAt !== null) return false;
    const [x, y] = this.toBlock(px, py);
    const r = chop(this.lv, x, y, REACH);
    this.swings.push({ x: px, y: py, t: 0 });
    if (!r) {
      this.hooks.sfx?.('tap');
      return false;
    }
    const c = this.lv.chunks[r.i];
    if (r.broke) {
      this.shatter(r.i, x, y);
      this.hooks.haptic?.(25);
      if (free(this.lv)) this.release();
      else this.hooks.sfx?.('icebreak');
    } else {
      // Cracks, out from the chop.
      for (let k = 0; k < 3; k++) {
        const a = Math.random() * Math.PI * 2;
        const pts = [[x, y]];
        let [cx, cy] = [x, y];
        for (let step = 0; step < 4; step++) {
          cx += Math.cos(a + (Math.random() - 0.5) * 0.9) * 0.045;
          cy += Math.sin(a + (Math.random() - 0.5) * 0.9) * 0.045;
          pts.push([cx, cy]);
        }
        this.cracks[r.i].push(pts);
      }
      this.hooks.sfx?.('chop');
      this.hooks.haptic?.(10);
    }
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 120;
      this.sparks.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, t: 0 });
    }
    return true;
  }

  // The last of the ice over the surprise gone: free! The rest of the
  // block falls away, the whole thing going like glass breaking, and
  // glittering bits of it shower down.
  release() {
    if (this.freedAt !== null) return;
    this.freedAt = this.t;
    const [cx, cy] = [W / 2, H / 2];
    this.lv.chunks.forEach((c) => {
      if (c.hp <= 0) return;
      c.hp = 0;
      // (Each chunk left, in one piece, tipping away from the middle.)
      const [mx, my] = centroid(c.pts);
      const [dx, dy] = [mx - cx, my - cy];
      const d = Math.hypot(dx, dy) || 1;
      this.shards.push({ tri: c.pts.map(([px, py]) => [px - mx, py - my]), x: mx, y: my, vx: (dx / d) * 0.4, vy: (dy / d) * 0.2 - 0.3, spin: (Math.random() - 0.5) * 4, a: 0, t: 0, fill: ICE[c.max] });
    });
    this.celebrate();
    this.hooks.sfx?.('glassfall');
    this.hooks.onFree?.(this.lv.surprise);
  }

  // A chunk chopped through: into pieces (from its middle out), each flung
  // off and falling.
  shatter(i, x, y) {
    const c = this.lv.chunks[i];
    const [mx, my] = centroid(c.pts);
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const tris = [];
    c.pts.forEach((a, k) => {
      const b = c.pts[(k + 1) % c.pts.length];
      const m = [mx, my];
      // (Each slice of it in two.)
      const ab = mid(a, b);
      tris.push([m, a, ab], [m, ab, b]);
    });
    tris.forEach((tri) => {
      const [tx, ty] = [(tri[0][0] + tri[1][0] + tri[2][0]) / 3, (tri[0][1] + tri[1][1] + tri[2][1]) / 3];
      const dx = tx - x;
      const dy = ty - y;
      const d = Math.hypot(dx, dy) || 1;
      this.shards.push({ tri: tri.map(([px, py]) => [px - tx, py - ty]), x: tx, y: ty, vx: (dx / d) * (0.3 + Math.random() * 0.4), vy: (dy / d) * 0.3 - 0.4 - Math.random() * 0.3, spin: (Math.random() - 0.5) * 8, a: 0, t: 0, fill: ICE[c.max] });
    });
  }

  // The celebration: bits of ice like broken glass -- a burst of them out of
  // the block, then a shower from the top of the screen -- tumbling as they
  // fall, and glinting as they turn to the light. (In page coordinates.)
  celebrate() {
    const bit = (x, y, vx, vy, delay) => {
      const r = 5 + Math.random() * 7;
      const n = 3 + Math.floor(Math.random() * 3);
      const pts = Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2 + (Math.random() - 0.5) * 1.2;
        const d = r * (0.6 + Math.random() * 0.6);
        return [Math.cos(a) * d, Math.sin(a) * d];
      });
      this.glass.push({ x, y, vx, vy, pts, a: Math.random() * 6, spin: (Math.random() - 0.5) * 9, flip: Math.random() * 6, flipV: 4 + Math.random() * 8, t: -delay, tint: Math.random() });
    };
    const [cx, cy] = [this.ox + (W * this.s) / 2, this.oy + (H * this.s) / 2];
    // (Not too many: each one's drawn every frame, and a phone has to keep
    // up -- bigger bits, fewer of them.)
    for (let k = 0; k < 30; k++) {
      const a = Math.random() * Math.PI * 2;
      const v = 120 + Math.random() * 320;
      bit(cx + (Math.random() - 0.5) * W * this.s, cy + (Math.random() - 0.5) * H * this.s, Math.cos(a) * v, Math.sin(a) * v - 220, 0);
    }
    for (let k = 0; k < 40; k++) {
      bit(Math.random() * this.W, -20 - Math.random() * 60, (Math.random() - 0.5) * 40, 60 + Math.random() * 120, Math.random() * 1.8);
    }
  }

  bind() {
    const c = this.canvas;
    const at = (e) => {
      const r = c.getBoundingClientRect();
      return [e.clientX - r.left, e.clientY - r.top];
    };
    const down = (e) => {
      e.preventDefault();
      const [px, py] = at(e);
      this.chopAt(px, py);
    };
    c.addEventListener('pointerdown', down);
    this.unbind = () => c.removeEventListener('pointerdown', down);
  }

  update(dt) {
    this.t += dt;
    for (const p of this.shards) {
      p.t += dt;
      p.vy += 1.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.a += p.spin * dt;
    }
    this.shards = this.shards.filter((p) => p.t < 1.4);
    for (const p of this.sparks) {
      p.t += dt;
      p.vy += 400 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.sparks = this.sparks.filter((p) => p.t < 0.6);
    for (const p of this.glass) {
      p.t += dt;
      if (p.t < 0) continue;
      p.vy += 520 * dt;
      p.vx *= 1 - 0.6 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.a += p.spin * dt;
      p.flip += p.flipV * dt;
    }
    this.glass = this.glass.filter((p) => p.t < 3.5 && p.y < this.H + 30);
    for (const w of this.swings) w.t += dt;
    this.swings = this.swings.filter((w) => w.t < 0.3);
    for (const f of this.flakes) {
      f.y += f.v * dt;
      f.x += Math.sin(this.t + f.s * 9) * 0.004 * dt;
      if (f.y > 1) f.y -= 1;
    }
  }

  path(pts, dx = 0, dy = 0) {
    const g = this.g;
    g.beginPath();
    pts.forEach((p, i) => {
      const [x, y] = this.toScreen([p[0] + dx, p[1] + dy]);
      if (i) g.lineTo(x, y);
      else g.moveTo(x, y);
    });
    g.closePath();
  }

  draw() {
    const { g, W: cw, H: ch } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (!this.bg) {
      this.bg = g.createLinearGradient(0, 0, 0, ch);
      this.bg.addColorStop(0, '#0b3a5b');
      this.bg.addColorStop(1, '#1e6f9f');
    }
    g.fillStyle = this.bg;
    g.fillRect(0, 0, cw, ch);
    // Snow, drifting down (all in one go).
    g.fillStyle = 'rgba(255,255,255,0.6)';
    g.beginPath();
    for (const f of this.flakes) {
      const r = 1.2 + f.s * 1.8;
      g.moveTo(f.x * cw + r, f.y * ch);
      g.arc(f.x * cw, f.y * ch, r, 0, Math.PI * 2);
    }
    g.fill();
    // The surprises found so far, along the top.
    g.font = '26px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const shown = this.found.slice(-Math.floor((cw - 20) / 34));
    shown.forEach((e, i) => emoji(g, e, 27 + i * 34, 32));
    // The surprise, frozen in the middle -- and, freed, jumping for joy.
    const [sx, sy] = this.toScreen([W / 2, H / 2]);
    // (Big: most of the block -- the font size that draws its picture
    // SIZE of the block across.)
    const size = (W * this.s * SIZE) / 1.12;
    let scale = 1;
    let lift = 0;
    if (this.freedAt !== null) {
      const u = this.t - this.freedAt;
      scale = 1 + 0.1 * Math.min(1, u * 3) + Math.sin(u * 10) * 0.05 * Math.max(0, 1 - u / 3);
      lift = Math.abs(Math.sin(u * 5)) * size * 0.18 * Math.max(0.3, 1 - u / 4);
    }
    g.font = `${Math.round(size * scale)}px system-ui, sans-serif`;
    emoji(g, this.lv.surprise.emoji, sx, sy - lift);
    // The ice still left.
    this.lv.chunks.forEach((c, i) => {
      if (c.hp <= 0) return;
      this.path(c.pts);
      g.fillStyle = ICE[c.max];
      g.fill();
      // (Chopped, and still standing: a little clearer.)
      if (c.hp < c.max) {
        g.fillStyle = 'rgba(255,255,255,0.12)';
        g.fill();
      }
      g.lineJoin = 'round';
      g.strokeStyle = 'rgba(255,255,255,0.95)';
      g.lineWidth = 2;
      g.stroke();
      // A glint, near the top left of the chunk.
      const [mx, my] = centroid(c.pts);
      const [gx, gy] = this.toScreen([mx - 0.03, my - 0.03]);
      g.strokeStyle = 'rgba(255,255,255,0.55)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(gx - 8, gy + 4);
      g.lineTo(gx + 2, gy - 6);
      g.stroke();
      // Its cracks.
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 1.5;
      g.save();
      this.path(c.pts);
      g.clip();
      for (const crack of this.cracks[i]) {
        g.beginPath();
        crack.forEach((p, k) => {
          const [x, y] = this.toScreen(p);
          if (k) g.lineTo(x, y);
          else g.moveTo(x, y);
        });
        g.stroke();
      }
      g.restore();
    });
    // Pieces flying off.
    for (const p of this.shards) {
      const [x, y] = this.toScreen([p.x, p.y]);
      g.save();
      g.globalAlpha = Math.max(0, 1 - p.t / 1.4);
      g.translate(x, y);
      g.rotate(p.a);
      g.beginPath();
      p.tri.forEach(([px, py], k) => (k ? g.lineTo(px * this.s, py * this.s) : g.moveTo(px * this.s, py * this.s)));
      g.closePath();
      g.fillStyle = p.fill;
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.9)';
      g.lineWidth = 1.5;
      g.stroke();
      g.restore();
    }
    // Sparkles at each chop, and the ice pick swinging down.
    g.fillStyle = '#fff';
    for (const p of this.sparks) {
      g.globalAlpha = 1 - p.t / 0.6;
      g.fillRect(p.x - 2.5, p.y - 2.5, 5, 5);
    }
    g.globalAlpha = 1;
    for (const w of this.swings) {
      g.save();
      g.translate(w.x + 18, w.y - 18);
      g.rotate(-0.9 + Math.min(1, w.t / 0.12) * 1.2);
      g.font = '44px system-ui, sans-serif';
      emoji(g, '⛏️', 0, 0);
      g.restore();
    }
    // Free: its name, and the bits of ice showering down.
    if (this.freedAt !== null) {
      const u = this.t - this.freedAt;
      g.globalAlpha = Math.min(1, u * 2);
      g.fillStyle = '#ffffff';
      g.font = '900 34px system-ui, sans-serif';
      g.fillText(`${this.lv.surprise.name}!`, cw / 2, this.oy + H * this.s + 4);
      g.globalAlpha = 1;
    }
    for (const p of this.glass) {
      if (p.t < 0) continue;
      // (Tumbling: squashed as it turns edge on, and bright as it faces
      // the light. Its turn and tumble set straight onto the canvas -- no
      // save and restore for each.)
      const turn = Math.cos(p.flip);
      const shine = Math.max(0, turn) ** 6;
      const [ca, sa] = [Math.cos(p.a), Math.sin(p.a)];
      const k = (0.25 + 0.75 * Math.abs(turn)) * this.dpr;
      g.setTransform(ca * this.dpr, sa * this.dpr, -sa * k, ca * k, p.x * this.dpr, p.y * this.dpr);
      g.globalAlpha = Math.min(1, 3.5 - p.t);
      g.beginPath();
      p.pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fillStyle = `rgba(${200 + 40 * p.tint + 15 * shine}, ${235 + 20 * shine}, 255, ${0.45 + 0.5 * shine})`;
      g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.95)';
      g.lineWidth = 1.2;
      g.stroke();
      g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      if (shine > 0.6) {
        // A glint off it.
        g.globalAlpha = (shine - 0.6) * 2.5;
        g.strokeStyle = '#fff';
        g.lineWidth = 1.5;
        g.beginPath();
        g.moveTo(p.x - 6, p.y);
        g.lineTo(p.x + 6, p.y);
        g.moveTo(p.x, p.y - 6);
        g.lineTo(p.x, p.y + 6);
        g.stroke();
      }
      g.globalAlpha = 1;
    }
  }

  // (For the tests: how much ice is left.)
  left() {
    return left(this.lv);
  }

  // (For the tests: where on the page chunk i is, or null if it's gone.)
  screenOf(i) {
    const c = this.lv.chunks[i];
    if (!c || c.hp <= 0) return null;
    // (Its middle: the chunks are all convex, so that's in it.)
    return this.toScreen(centroid(c.pts));
  }
}
