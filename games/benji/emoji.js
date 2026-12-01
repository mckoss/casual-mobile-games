// Benji's Town: emoji, drawn from pictures that come with the game (Google's
// Noto Emoji, in emoji/ -- fetched by tools/benji-emoji.py) rather than the
// device's emoji font: some browsers (a car's, say) have none, and every
// picture in the town came out blank.

const cache = new Map();

// The picture for an emoji: emoji/1f5d1.svg for 🗑️ (no variation selector).
export const emojiURL = (ch) => new URL(`./emoji/${[...ch].filter((c) => c !== '️').map((c) => c.codePointAt(0).toString(16)).join('-')}.svg`, import.meta.url).href;

function picture(ch) {
  let img = cache.get(ch);
  if (!img && typeof Image !== 'undefined') {
    img = new Image();
    img.src = emojiURL(ch);
    cache.set(ch, img);
  }
  return img;
}

// Each picture drawn once at a size, kept as a bitmap: drawing the SVG
// itself, every frame, has the browser work it out from scratch each time
// -- dozens a frame, it was a third of the town's drawing. (Sizes in steps
// of about 6%, so a picture growing or shrinking doesn't make hundreds; and
// no more than so many kept.)
const bitmaps = new Map();
const STEP = Math.log(1.06);
function bitmap(img, ch, px) {
  const q = Math.round(Math.log(Math.max(4, px)) / STEP);
  const key = `${ch}@${q}`;
  let b = bitmaps.get(key);
  if (!b) {
    const n = Math.min(1024, Math.ceil(Math.exp(q * STEP)));
    b = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
    b.getContext('2d').drawImage(img, 0, 0, n, n);
    if (bitmaps.size > 400) bitmaps.clear();
    bitmaps.set(key, b);
  }
  return b;
}

// Draw an emoji centred at (x, y), the size of the current font -- as
// g.fillText(ch, x, y) would with the text centred, middle. (Till its
// picture has loaded, or if there isn't one, the font's own.)
export function emoji(g, ch, x, y) {
  const img = picture(ch);
  if (!img?.complete || !img.naturalWidth) {
    g.fillText(ch, x, y);
    return;
  }
  const s = parseFloat(/([\d.]+)px/.exec(g.font)?.[1] || 16) * 1.12;
  // (At the size it'll be on the screen, in pixels.)
  const m = g.getTransform?.();
  const scale = m ? Math.hypot(m.a, m.b) : 1;
  g.drawImage(bitmap(img, ch, s * scale), x - s / 2, y - s / 2, s, s);
}

// Load these now, so they're there when first drawn.
export function preload(list) {
  for (const ch of list) picture(ch);
}
