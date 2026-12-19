// Card illustration for the arcade hub (2D, so the hub never loads the 3D
// engine): the striped booth, two rows of figures on their shelves, and a
// ball buddy in the slingshot, ready to go.
export function paint(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const w = rect.width;
  const h = rect.height;
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#10194d');
  bg.addColorStop(1, '#3a1c71');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#ffe66d';
  for (let k = 0; k < 18; k++) {
    g.beginPath();
    g.arc(((k * 0.618) % 1) * w, h * 0.18 + ((k * 0.37) % 1) * h * 0.3, 1 + (k % 3) * 0.6, 0, Math.PI * 2);
    g.fill();
  }
  // Shelves, back to front, and their figures.
  const shelf = (y, color, figs, s) => {
    g.fillStyle = color;
    g.fillRect(0, y, w, h - y);
    g.fillStyle = '#ffd60a';
    g.fillRect(0, y, w, 3);
    g.fillStyle = '#343a40';
    g.fillRect(0, y - 5, w, 5);
    figs.forEach(([x, kind]) => figure(g, x * w, y - 5, s, kind));
  };
  const s = h / 140;
  shelf(h * 0.46, '#2a9d8f', [[0.12, 'duck'], [0.42, 'star'], [0.72, 'ghost']], s * 0.8);
  shelf(h * 0.72, '#e63946', [[0.25, 'rocket'], [0.58, 'duck'], [0.9, 'star']], s);
  // The valance: red and white stripes, scalloped.
  const n = 10;
  for (let k = 0; k < n; k++) {
    g.fillStyle = k % 2 ? '#fffaf0' : '#e63946';
    g.fillRect((k * w) / n, 0, w / n + 1, h * 0.1);
    g.beginPath();
    g.arc(((k + 0.5) * w) / n, h * 0.1, w / n / 2, 0, Math.PI);
    g.fill();
  }
  g.fillStyle = '#fff3c4';
  for (let k = 0; k < 14; k++) {
    g.beginPath();
    g.arc(((k + 0.5) * w) / 14, h * 0.02 + 2, 2, 0, Math.PI * 2);
    g.fill();
  }
  // The slingshot, and a buddy in it.
  const cx = w * 0.5;
  const by = h * 0.98;
  g.strokeStyle = '#7f4f24';
  g.lineCap = 'round';
  g.lineWidth = 7 * s;
  g.beginPath();
  g.moveTo(cx, by + 10);
  g.lineTo(cx, by - 26 * s);
  g.lineTo(cx - 28 * s, by - 52 * s);
  g.moveTo(cx, by - 26 * s);
  g.lineTo(cx + 28 * s, by - 52 * s);
  g.stroke();
  const r = 12 * s;
  const bx = cx;
  const byy = by - 44 * s;
  g.strokeStyle = '#9d0208';
  g.lineWidth = 3 * s;
  g.beginPath();
  g.moveTo(cx - 28 * s, by - 52 * s);
  g.lineTo(bx - r * 0.8, byy + r * 0.6);
  g.moveTo(cx + 28 * s, by - 52 * s);
  g.lineTo(bx + r * 0.8, byy + r * 0.6);
  g.stroke();
  ball(g, bx, byy, r);
}

function ball(g, x, y, r) {
  const gr = g.createRadialGradient(x - r * 0.4, y - r * 0.4, r * 0.1, x, y, r);
  gr.addColorStop(0, '#ff8fa3');
  gr.addColorStop(1, '#e5383b');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  for (const s of [-1, 1]) {
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(x + s * r * 0.36, y - r * 0.22, r * 0.27, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1b1b2f';
    g.beginPath();
    g.arc(x + s * r * 0.36, y - r * 0.18, r * 0.13, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(x + s * r * 1.2, y - r * 0.5, r * 0.28, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#5a1e1e';
  g.lineWidth = r * 0.1;
  g.beginPath();
  g.arc(x, y + r * 0.15, r * 0.35, 0.2, Math.PI - 0.2);
  g.stroke();
}

function figure(g, x, y, s, kind) {
  g.fillStyle = '#6c757d';
  g.fillRect(x - 1.5 * s, y - 10 * s, 3 * s, 10 * s);
  const top = y - 10 * s;
  if (kind === 'duck') {
    g.fillStyle = '#ffd60a';
    g.beginPath();
    g.ellipse(x - 2 * s, top - 9 * s, 14 * s, 9 * s, 0, 0, Math.PI * 2);
    g.fill();
    g.beginPath();
    g.arc(x + 8 * s, top - 20 * s, 7 * s, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ff7b00';
    g.beginPath();
    g.moveTo(x + 14 * s, top - 22 * s);
    g.lineTo(x + 22 * s, top - 19 * s);
    g.lineTo(x + 14 * s, top - 17 * s);
    g.fill();
    g.fillStyle = '#1b1b2f';
    g.beginPath();
    g.arc(x + 10 * s, top - 22 * s, 1.6 * s, 0, Math.PI * 2);
    g.fill();
  } else if (kind === 'star') {
    g.fillStyle = '#ff9e00';
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const rr = (k % 2 ? 6 : 15) * s;
      g.lineTo(x + Math.cos(a) * rr, top - 15 * s + Math.sin(a) * rr);
    }
    g.fill();
    g.fillStyle = '#1b1b2f';
    for (const d of [-1, 1]) {
      g.beginPath();
      g.arc(x + d * 3 * s, top - 16 * s, 1.5 * s, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'ghost') {
    g.fillStyle = '#f4f1ff';
    g.beginPath();
    g.arc(x, top - 18 * s, 10 * s, Math.PI, 0);
    g.lineTo(x + 10 * s, top);
    for (let k = 0; k < 4; k++) g.arc(x + (7.5 - k * 5) * s, top, 2.5 * s, 0, Math.PI);
    g.closePath();
    g.fill();
    g.fillStyle = '#1b1b2f';
    for (const d of [-1, 1]) {
      g.beginPath();
      g.ellipse(x + d * 3.5 * s, top - 18 * s, 1.6 * s, 2.6 * s, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    g.fillStyle = '#ef233c';
    g.fillRect(x - 6 * s, top - 22 * s, 12 * s, 20 * s);
    g.fillStyle = '#edf2f4';
    g.beginPath();
    g.moveTo(x - 6 * s, top - 22 * s);
    g.lineTo(x, top - 33 * s);
    g.lineTo(x + 6 * s, top - 22 * s);
    g.fill();
    g.fillStyle = '#4cc9f0';
    g.beginPath();
    g.arc(x, top - 14 * s, 3 * s, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2b2d42';
    g.fillRect(x - 10 * s, top - 6 * s, 4 * s, 6 * s);
    g.fillRect(x + 6 * s, top - 6 * s, 4 * s, 6 * s);
  }
}
