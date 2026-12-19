// Card illustration for the arcade hub: a butterfly half coloured in -- the
// left in colour, the right still a grey coloring-book page -- with a row
// of its colours under it.
import { emojiURL } from '../benji/emoji.js';

const COLORS = ['#ff8f00', '#3a3a3a', '#f4f4f4', '#ffca28', '#e65100'];

export function paint(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const cw = rect.width;
  const ch = rect.height;
  const s = ch * 0.72;
  const x = cw / 2 - s / 2;
  const y = ch * 0.05;
  const back = () => {
    const bg = g.createLinearGradient(0, 0, cw, ch);
    bg.addColorStop(0, '#ffd6e8');
    bg.addColorStop(1, '#c8e7ff');
    g.fillStyle = bg;
    g.fillRect(0, 0, cw, ch);
    g.fillStyle = '#fff';
    g.beginPath();
    g.roundRect?.(x - 8, y - 4, s + 16, s + 8, 12);
    g.fill();
    COLORS.forEach((c, k) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(cw / 2 + (k - 2) * ch * 0.13, ch * 0.89, ch * 0.05, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.stroke();
    });
  };
  back();
  const img = new Image();
  img.onload = () => {
    // (Not if the card's gone, or has no size: left the hub already.)
    const n = Math.round(s * dpr);
    if (!canvas.isConnected || n < 1) return;
    try {
      const c = document.createElement('canvas');
      c.width = c.height = n;
      const cg = c.getContext('2d');
      cg.drawImage(img, 0, 0, n, n);
      const d = cg.getImageData(0, 0, n, n);
      for (let i = 0; i < n * n; i++) {
        if (i % n < n * 0.5) continue;
        const j = i * 4;
        const l = 0.299 * d.data[j] + 0.587 * d.data[j + 1] + 0.114 * d.data[j + 2];
        d.data[j] = d.data[j + 1] = d.data[j + 2] = 255 - (255 - l) * 0.5;
      }
      cg.putImageData(d, 0, 0);
      back();
      g.drawImage(c, x, y, s, s);
    } catch {
      // (The card as it is, then: the paper and the colours.)
    }
  };
  img.src = emojiURL('🦋');
  return rect;
}
