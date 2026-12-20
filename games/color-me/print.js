// Color Me's printing: the pictures picked, on sheets of US Letter -- as
// outlines, to colour in with real crayons, or as they've been coloured
// here -- each with its name under it. Drawn afresh at the size it's
// printed (an outline isn't blown up from the screen), into a part of the
// page only a printer sees, then the browser's print.
import { page, render, unpack, sheets } from './model.js';
import { pixels } from './play.js';
import { loadPage } from './store.js';

export const nameOf = (pic) => pic.name.replace(/^(A|An|Some) /, '').replace(/^./, (c) => c.toUpperCase());

// One picture, drawn: its outlines -- or its colouring, at the size it was
// coloured (there isn't one: its outlines). A blob URL.
async function drawing(pic, coloured, n, lines) {
  const rec = coloured ? await loadPage(pic.emoji) : null;
  const size = rec?.n || n;
  const P = page(await pixels(pic.emoji, size), size);
  const mine = !!rec && unpack(P, rec);
  P.lines = mine ? lines : true;
  const img = new ImageData(size, size);
  render(P, img.data);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  c.getContext('2d').putImageData(img, 0, 0);
  const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
  return URL.createObjectURL(blob);
}

// (Kept till the next print, or leaving the game: an iPad's print sheet can
// still be reading it after print() returns.)
let last = null;
export function tidy() {
  if (!last) return;
  for (const u of last.urls) URL.revokeObjectURL(u);
  last.el.remove();
  last = null;
}

export async function printPictures(pics, { coloured = false, lines = true } = {}) {
  tidy();
  const layout = sheets(pics.length);
  // (Sharp at the size it prints: bigger the fewer to a sheet.)
  const n = pics.length === 1 ? 1400 : pics.length === 2 ? 1100 : 800;
  const urls = [];
  for (const pic of pics) urls.push(await drawing(pic, coloured, n, lines));
  const el = document.createElement('div');
  el.className = 'cm-print';
  el.innerHTML = layout.map((s) => `<section class="cm-sheet" style="--cols:${s.cols};--rows:${s.rows}">${pics.slice(s.from, s.from + s.count).map((pic, k) => `<figure><img src="${urls[s.from + k]}" alt=""><figcaption>${nameOf(pic)}</figcaption></figure>`).join('')}</section>`).join('');
  document.body.append(el);
  last = { el, urls };
  await Promise.all([...el.querySelectorAll('img')].map((i) => i.decode().catch(() => {})));
  window.print();
}
