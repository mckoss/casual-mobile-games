// Card illustration for the arcade hub: a corner of Benji's Town as it is
// in the game -- the firehouse and the fire engine, the post office and the
// mail van, houses, cars, a crosswalk -- from a picture of it (card.webp:
// the game itself, in the morning sun), so the hub never loads the 3D
// engine.
const CARD = new URL('./card.webp', import.meta.url).href;

export function paint(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  // (Till it's here: the grass.)
  g.fillStyle = '#8fd16a';
  g.fillRect(0, 0, w, h);
  const img = new Image();
  img.onload = () => {
    // Filling the card, its middle in the middle.
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * s;
    const ih = img.naturalHeight * s;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
  };
  img.src = CARD;
  return rect;
}
