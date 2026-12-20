// Card illustration for the arcade hub: the booth as it is in the game --
// the curtains, the figures on their conveyors, the buddies at the
// slingshot -- from a picture of it (card.webp: the game itself, round 4,
// from a little further back), so the hub never loads the 3D engine.
const CARD = new URL('./card.webp', import.meta.url).href;

export function paint(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(rect.width * dpr);
  canvas.height = Math.round(rect.height * dpr);
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  // (Till it's here: the night behind the booth.)
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#10194d');
  bg.addColorStop(1, '#3a1c71');
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  const img = new Image();
  img.onload = () => {
    // Filling the card, the middle of the booth in the middle of it.
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * s;
    const ih = img.naturalHeight * s;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
  };
  img.src = CARD;
}
