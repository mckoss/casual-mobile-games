// Card illustration for the arcade hub: the wolf blowing at the pigs' house,
// drawn by the game's own hand.
import { level } from './model.js';
import { picture } from './thumb.js';

export function paint(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  if (!canvas.width || !canvas.height) return rect;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const v = picture(g, rect.width, rect.height, level(1), { box: [-0.4, -0.5, 6.4, 3.7], built: true, wolf: { x: 0.9, size: 2.1 } });
  // His breath.
  g.strokeStyle = 'rgba(255,255,255,0.9)';
  g.lineCap = 'round';
  g.lineWidth = Math.max(2, v.s * 0.06);
  for (const [x, y, len] of [[1.9, 1.75, 0.8], [2.1, 1.5, 0.7], [1.85, 1.25, 0.85], [2.2, 2, 0.5]]) {
    g.beginPath();
    g.moveTo(v.sx(x), v.sy(y));
    g.lineTo(v.sx(x + len), v.sy(y));
    g.stroke();
  }
  return rect;
}
