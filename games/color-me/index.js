// Color Me: the Chopping Game's hundred pictures to colour in. A page of
// them all to pick from (the ones you've done as you coloured them, the
// rest grey); then the picture as a coloring-book page, the real thing in
// colour small in the corner to go by, and a box of crayons under it. Pick
// one and scribble: it goes on inside the lines. Every part coloured in,
// it's done: a cheer, its name, and the button for the next one.
import { PICTURES, ERASER, pack } from './model.js';
import { loadPage, savePage, dropPage } from './store.js';
import { printPictures, tidy as tidyPrint } from './print.js';
import { Play } from './play.js';
import { emojiURL } from '../benji/emoji.js';
import { ICON } from '../../js/lib/campaign.js';
import { FULL_BUTTON, fullscreenButton, exitFullscreen } from '../../js/lib/fullscreen.js';

// The cheer: Benji's Town's "yay" (as in the Chopping Game).
const YAY = new URL('../benji/sounds/yay.mp3', import.meta.url).href;
const UNDO = '<svg viewBox="0 0 24 24"><path d="M9 7L4 12l5 5M4.5 12H15a5 5 0 0 1 0 10h-2" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 -3)"/></svg>';
// (Lines round the parts: a bean-shaped part with a bold line round it --
// or, hidden, just a dashed one.)
const LINES = '<svg viewBox="0 0 24 24"><path d="M8.5 3.5C4.6 3.5 3 7.2 3.5 11.2 4 15.8 5.3 20.5 10.5 20.5c5 0 10.2-1.8 10-6.3-.2-3.6-4.2-3.1-5.7-5.6C13.4 6.2 12.4 3.5 8.5 3.5z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round"/></svg>';
const NOLINES = '<svg viewBox="0 0 24 24"><path d="M8.5 3.5C4.6 3.5 3 7.2 3.5 11.2 4 15.8 5.3 20.5 10.5 20.5c5 0 10.2-1.8 10-6.3-.2-3.6-4.2-3.1-5.7-5.6C13.4 6.2 12.4 3.5 8.5 3.5z" fill="currentColor" fill-opacity=".22" stroke="currentColor" stroke-width="1.6" stroke-dasharray="2.2 2" stroke-linecap="round"/></svg>';
const ERASE = '<svg viewBox="0 0 24 24"><g transform="rotate(-35 12 12)"><rect x="4" y="8" width="16" height="8" rx="2" fill="#f48fb1"/><rect x="4" y="8" width="6" height="8" rx="2" fill="#fff"/><rect x="4" y="8" width="16" height="8" rx="2" fill="none" stroke="#7a4b5a" stroke-width="1.4"/></g></svg>';
const ZOOMOUT = '<svg viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M7.5 10.5h6M15.5 15.5l5 5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
// (The crayon box, or the magic crayon: a wand with a sparkle.)
const BOX = '<svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 0 0 0 18c1.4 0 2-1 2-2s-.8-1.5-.8-2.4c0-1 .8-1.6 1.8-1.6h2A4 4 0 0 0 21 11c0-4.4-4-8-9-8z" fill="currentColor"/><circle cx="7.5" cy="11" r="1.6" fill="#e53935"/><circle cx="10" cy="7" r="1.6" fill="#fdd835"/><circle cx="14.5" cy="7" r="1.6" fill="#43a047"/><circle cx="17" cy="10.5" r="1.6" fill="#1e88e5"/></svg>';
const MAGIC = '<svg viewBox="0 0 24 24"><path d="M4 20L15 9" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><path d="M17 2l1.2 2.8L21 6l-2.8 1.2L17 10l-1.2-2.8L13 6l2.8-1.2z" fill="#ffd23f"/><circle cx="20" cy="13" r="1.3" fill="#ffd23f"/><circle cx="10.5" cy="4.5" r="1.1" fill="#ffd23f"/></svg>';
// (Start again: a page with a curly arrow round.)
const AGAIN = '<svg viewBox="0 0 24 24"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M18.6 2.8v4.6H14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
// (Baby mode: a baby's face -- rosy cheeks, a curl of hair.)
const BABY = '<svg viewBox="0 0 24 24"><circle cx="12" cy="13" r="9" fill="#ffd9b3" stroke="currentColor" stroke-width="1.6"/><path d="M12.6 4.2c-1.8-.6-2.9 1.3-1.4 2.2" fill="none" stroke="#8d5524" stroke-width="1.6" stroke-linecap="round"/><circle cx="9" cy="12" r="1.15" fill="#333"/><circle cx="15" cy="12" r="1.15" fill="#333"/><circle cx="7.2" cy="15" r="1.5" fill="#ff9aa2"/><circle cx="16.8" cy="15" r="1.5" fill="#ff9aa2"/><path d="M9.7 16.1q2.3 2 4.6 0" fill="none" stroke="#333" stroke-width="1.3" stroke-linecap="round"/></svg>';
// The three ways to colour, for the menu.
const MODES = [
  { id: 'box', icon: BOX, name: 'Crayons', more: 'pick a colour' },
  { id: 'magic', icon: MAGIC, name: 'Magic crayon', more: 'the right colours by itself' },
  { id: 'baby', icon: BABY, name: 'Baby', more: 'tap to fill a part' },
];
const PRINTER = '<svg viewBox="0 0 24 24"><path d="M7 9V3.5h10V9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><rect x="3" y="9" width="18" height="8" rx="2.2" fill="currentColor"/><rect x="7" y="14" width="10" height="7" rx="1" fill="#fff" stroke="currentColor" stroke-width="2"/><circle cx="17.5" cy="12" r="1.1" fill="#ff70a6"/></svg>';
const CLOSE = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>';
const NEXT = '<svg viewBox="0 0 24 24"><path d="M8 4l9 8-9 8z" fill="currentColor"/></svg>';

export function mount(root, ctx, sub) {
  let play = null;
  // (The picture's colouring not saved yet: saved now -- on leaving it.)
  let flush = null;
  let timers = [];
  const later = (ms, fn) => timers.push(setTimeout(fn, ms));
  // The pictures coloured in so far (their emoji).
  let done = new Set(ctx.load('done', []));

  const say = (text) => {
    if (!ctx.getSetting('sound') || !window.speechSynthesis) return;
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.9;
      u.pitch = 1.2;
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    } catch {
      // (No voice: just the picture, then.)
    }
  };

  function teardown() {
    flush?.();
    flush = null;
    timers.forEach(clearTimeout);
    timers = [];
    play?.destroy();
    play = null;
  }

  // The whole screen (where the browser can), and back: so little fingers
  // at the edges don't find the phone's own buttons and leave.
  let unwatch = null;
  function fullButton() {
    unwatch?.();
    unwatch = fullscreenButton(root.querySelector('[data-act=full]'), () => ctx.sfx('tap'));
  }

  function showGallery() {
    teardown();
    root.innerHTML = `
      <div class="screen cm-screen">
        <header class="bar cm-bar-pick">
          <button class="icon-btn" data-act="home" aria-label="Home">${ICON.back}</button>
          <h2>Color Me</h2>
          <span class="pill">${done.size} / ${PICTURES.length}</span>
          ${FULL_BUTTON}
          <button class="icon-btn" data-act="print" aria-label="Print pictures">${PRINTER}</button>
        </header>
        <header class="bar cm-bar-print">
          <button class="icon-btn" data-act="cancel" aria-label="Don't print">${CLOSE}</button>
          <h2>Pick to print</h2>
          <button class="btn primary cm-go" data-act="go" disabled>Print</button>
        </header>
        <div class="dialog" hidden></div>
        <div class="cm-gallery">
          ${PICTURES.map((p, k) => {
            // (Done, or started on: as you coloured it.)
            const art = ctx.load(`art:${p.emoji}`, null);
            return `<button class="cm-tile${done.has(p.emoji) ? ' done' : ''}${art ? ' started' : ''}" data-k="${k + 1}" aria-label="${p.name.replace(/^(A|An|Some) /, '')}">
            <img src="${art || emojiURL(p.emoji)}" alt="" loading="lazy" decoding="async"><span class="cm-tick"></span></button>`;
          }).join('')}
        </div>
      </div>`;
    root.querySelector('[data-act=home]').onclick = () => ctx.back('#/');
    fullButton();
    // Printing: the printer button, then a tick on each picture tapped, then
    // Print -- outlines to colour in, or (any of them coloured) the question
    // which.
    const screen = root.querySelector('.cm-screen');
    const go = root.querySelector('[data-act=go]');
    const dialog = root.querySelector('.dialog');
    const picked = new Set();
    const choosing = (on) => {
      screen.classList.toggle('choosing', on);
      if (on) return;
      picked.clear();
      for (const t of root.querySelectorAll('.cm-tile.picked')) t.classList.remove('picked');
      count();
    };
    const count = () => {
      go.disabled = picked.size === 0;
      go.textContent = picked.size ? `Print ${picked.size}` : 'Print';
    };
    root.querySelector('[data-act=print]').onclick = () => {
      ctx.sfx('tap');
      choosing(true);
    };
    root.querySelector('[data-act=cancel]').onclick = () => {
      ctx.sfx('tap');
      choosing(false);
    };
    const print = async (coloured) => {
      dialog.hidden = true;
      const pics = [...picked].sort((a, b) => a - b).map((k) => PICTURES[k - 1]);
      go.disabled = true;
      go.textContent = 'Getting ready…';
      try {
        await printPictures(pics, { coloured, lines: ctx.load('lines', true) });
        ctx.track('print', { pictures: pics.length, coloured });
      } finally {
        if (root.contains(go)) choosing(false);
      }
    };
    go.onclick = () => {
      ctx.sfx('tap');
      const any = [...picked].some((k) => ctx.load(`art:${PICTURES[k - 1].emoji}`, null));
      if (!any) return print(false);
      dialog.innerHTML = `<div class="dialog-card"><h3>Print</h3><p>Some of these have been coloured.</p>
        <div class="dialog-btns cm-ask"><button class="btn" data-print="outlines">Outlines<br><small>to colour in</small></button>
        <button class="btn primary" data-print="coloured">As coloured</button></div></div>`;
      dialog.hidden = false;
      dialog.querySelector('[data-print=outlines]').onclick = () => print(false);
      dialog.querySelector('[data-print=coloured]').onclick = () => print(true);
    };
    dialog.onclick = (e) => {
      if (e.target === dialog) dialog.hidden = true;
    };
    for (const b of root.querySelectorAll('.cm-tile')) {
      b.onclick = () => {
        ctx.sfx('tap');
        if (screen.classList.contains('choosing')) {
          const k = Number(b.dataset.k);
          if (picked.has(k)) picked.delete(k);
          else picked.add(k);
          b.classList.toggle('picked', picked.has(k));
          return count();
        }
        ctx.navigate(`#/color-me/${b.dataset.k}`);
      };
    }
    // Back where you were: the last picture you coloured in view.
    const last = ctx.load('last', 0);
    if (last) root.querySelector(`.cm-tile[data-k="${last}"]`)?.scrollIntoView({ block: 'center' });
  }

  function showPicture(n) {
    teardown();
    const pic = PICTURES[n - 1];
    ctx.save('last', n);
    ctx.loadClip?.(YAY);
    root.innerHTML = `
      <div class="screen cm-screen">
        <header class="bar cm-bar-draw">
          <button class="icon-btn" data-act="back" aria-label="All the pictures">${ICON.back}</button>
          <h2>Color Me</h2>
          ${FULL_BUTTON}
          <button class="icon-btn" data-act="mode" aria-label="How to colour" aria-haspopup="menu"></button>
          <button class="icon-btn" data-act="lines" aria-label="Outlines round the parts" aria-pressed="true"></button>
          <button class="icon-btn" data-act="clear" aria-label="Start again">${AGAIN}</button>
          <button class="icon-btn" data-act="undo" aria-label="Undo" disabled>${UNDO}</button>
        </header>
        <div class="cm-modes" role="menu" hidden>${MODES.map((m) => `<button role="menuitemradio" data-mode="${m.id}"><span class="cm-mode-icon">${m.icon}</span><span><b>${m.name}</b><small>${m.more}</small></span></button>`).join('')}</div>
        <div class="cm-body">
        <div class="stage"><canvas class="board"></canvas>
          <button class="cm-ref" data-act="peek" aria-label="Hold to see the picture's own colours"><img src="${emojiURL(pic.emoji)}" alt="" draggable="false"></button>
          <button class="cm-zoomout" data-act="zoomout" aria-label="Zoom out" hidden>${ZOOMOUT}</button>
          <button class="ch-next" data-act="next" aria-label="Next picture" hidden>${NEXT}</button>
        </div>
        <div class="cm-swatches" role="radiogroup" aria-label="Colours"></div>
        </div>
      </div>`;
    ctx.track('level_start', { level: n });
    const bar = root.querySelector('.cm-swatches');
    const undoBtn = root.querySelector('[data-act=undo]');
    const linesBtn = root.querySelector('[data-act=lines]');
    const zoomBtn = root.querySelector('[data-act=zoomout]');
    let lines = ctx.load('lines', true);
    const showLines = () => {
      linesBtn.innerHTML = lines ? LINES : NOLINES;
      linesBtn.setAttribute('aria-pressed', String(lines));
    };
    showLines();
    fullButton();
    // How to colour: the box of crayons, the magic crayon (no box: each
    // part its own colour) or baby mode (a tap fills a part). The button
    // shows the one you've got; tapped, the menu of all three.
    const modeBtn = root.querySelector('[data-act=mode]');
    const menu = root.querySelector('.cm-modes');
    let mode = ctx.load('mode', ctx.load('auto', false) ? 'magic' : 'box');
    if (!MODES.some((m) => m.id === mode)) mode = 'box';
    const showMode = () => {
      const m = MODES.find((q) => q.id === mode);
      modeBtn.innerHTML = m.icon;
      modeBtn.setAttribute('aria-label', `How to colour: ${m.name}`);
      for (const b of menu.querySelectorAll('[data-mode]')) b.setAttribute('aria-checked', String(b.dataset.mode === mode));
      bar.hidden = mode !== 'box';
    };
    const next = root.querySelector('[data-act=next]');
    let swatches = [];
    const pick = (k) => {
      play.pick(k);
      for (const s of swatches) {
        s.el.classList.toggle('on', s.k === k);
        s.el.setAttribute('aria-checked', String(s.k === k));
      }
    };
    // Keep the picture as it's been coloured, every bit of it, to come back
    // to (a moment after each scribble, or on leaving); and small, for the
    // page of them all. Rubbed all out (start again): nothing kept.
    const save = () => {
      flush = null;
      const P = play?.P;
      if (!P) return;
      if (P.paint.some((k) => k >= 0)) {
        savePage(pic.emoji, pack(P));
        const art = play.thumbnail();
        if (art) ctx.save(`art:${pic.emoji}`, art);
      } else {
        dropPage(pic.emoji);
        ctx.save(`art:${pic.emoji}`, null);
      }
    };
    let saving = null;
    const keep = () => {
      clearTimeout(saving);
      flush = () => {
        clearTimeout(saving);
        save();
      };
      saving = setTimeout(flush, 400);
    };
    showMode();
    play = new Play(root.querySelector('canvas'), pic, {
      lines,
      auto: mode === 'magic',
      baby: mode === 'baby',
      saved: loadPage(pic.emoji),
      onReady: (P) => {
        // The picture's own colours, big; a few others, smaller, after a
        // gap; and the eraser.
        swatches = [...P.crayons.map((c, k) => ({ k, c })), { k: ERASER }];
        const button = (s) => (s.k === ERASER
          ? `<button class="cm-swatch eraser" role="radio" data-k="${s.k}" aria-label="Eraser">${ERASE}</button>`
          : `<button class="cm-swatch${s.c.own ? '' : ' extra'}" role="radio" data-k="${s.k}" style="--c:${s.c.hex}" aria-label="Crayon ${s.k + 1}"></button>`);
        bar.innerHTML = `<span class="cm-own">${swatches.filter((s) => s.c?.own).map(button).join('')}</span>
          <span class="cm-more">${swatches.filter((s) => !s.c?.own).map(button).join('')}</span>`;
        for (const s of swatches) {
          s.el = bar.querySelector(`[data-k="${s.k}"]`);
          s.el.onclick = () => {
            ctx.sfx('tap');
            pick(s.k);
          };
        }
        pick(0);
        // (Done before: the button for the next one's there.)
        if (P.done) next.hidden = false;
      },
      onFill: () => {
        ctx.sfx('pop');
        ctx.haptic?.(10);
      },
      onStroke: () => keep(),
      onUndos: (m) => {
        undoBtn.disabled = m === 0;
      },
      onZoom: (z) => {
        zoomBtn.hidden = z <= 1.01;
      },
      onDone: () => {
        ctx.track('level_complete', { level: n, stars: 3 });
        done.add(pic.emoji);
        ctx.save('done', [...done]);
        keep();
        const name = () => say(`${pic.name}!`);
        if (!ctx.getSetting('sound') || !ctx.loadClip) later(350, name);
        else {
          const me = play;
          ctx.loadClip(YAY).then((clip) => {
            if (play !== me) return;
            if (!clip) return later(350, name);
            later(200, () => ctx.playClip(YAY, 1));
            later(200 + clip.duration * 1000 + 150, name);
          });
        }
        later(900, () => {
          next.hidden = false;
        });
      },
    });
    // Handle for the end-to-end tests (test/e2e.test.mjs).
    window.__colorme = play;
    root.querySelector('[data-act=back]').onclick = () => ctx.back('#/color-me');
    undoBtn.onclick = () => {
      if (play.undo()) {
        ctx.sfx('tap');
        keep();
      }
    };
    // Hold the picture in the corner: its colours on the page; let go: yours.
    const peekBtn = root.querySelector('[data-act=peek]');
    const peek = (on) => (e) => {
      e.preventDefault();
      if (!play?.P || play.peeking === on) return;
      if (on) {
        try {
          peekBtn.setPointerCapture(e.pointerId);
        } catch {}
      }
      play.peek(on);
      peekBtn.classList.toggle('on', on);
    };
    peekBtn.addEventListener('pointerdown', peek(true));
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) peekBtn.addEventListener(t, peek(false));
    peekBtn.addEventListener('contextmenu', (e) => e.preventDefault());
    // Start again: rubbed all out (one undo brings it back).
    root.querySelector('[data-act=clear]').onclick = () => {
      if (!play?.P || play.P.paint.every((k) => k < 0)) return;
      ctx.sfx('tap');
      play.clear();
      keep();
      zoomBtn.hidden = true;
      next.hidden = true;
      play.view(1);
    };
    modeBtn.onclick = () => {
      ctx.sfx('tap');
      menu.hidden = !menu.hidden;
    };
    for (const b of menu.querySelectorAll('[data-mode]')) {
      b.onclick = () => {
        ctx.sfx('tap');
        mode = b.dataset.mode;
        ctx.save('mode', mode);
        play.auto = mode === 'magic';
        play.baby = mode === 'baby';
        menu.hidden = true;
        showMode();
        // (Back to the box: the crayon last used, picked.)
        if (mode === 'box' && swatches.length) pick(play.k);
      };
    }
    // (A tap anywhere else puts the menu away.)
    root.querySelector('.cm-screen').addEventListener('pointerdown', (e) => {
      if (!menu.hidden && !menu.contains(e.target) && !modeBtn.contains(e.target)) menu.hidden = true;
    }, true);
    linesBtn.onclick = () => {
      ctx.sfx('tap');
      lines = !lines;
      ctx.save('lines', lines);
      showLines();
      play.setLines(lines);
    };
    zoomBtn.onclick = () => {
      ctx.sfx('tap');
      play.view(1);
    };
    next.onclick = () => {
      ctx.sfx('tap');
      // The next one not done yet (or just the next).
      let m = n;
      for (let k = 1; k <= PICTURES.length; k++) {
        const j = ((n - 1 + k) % PICTURES.length) + 1;
        if (!done.has(PICTURES[j - 1].emoji)) {
          m = j;
          break;
        }
      }
      if (m === n) m = (n % PICTURES.length) + 1;
      ctx.navigate(`#/color-me/${m}`, { replace: true });
    };
  }

  function route(s) {
    const n = parseInt(s, 10);
    if (n >= 1 && n <= PICTURES.length) showPicture(n);
    else showGallery();
  }

  // (The app put away: what's not saved yet, saved now.)
  const hide = () => document.visibilityState === 'hidden' && flush?.();
  document.addEventListener('visibilitychange', hide);
  route(sub);
  return {
    route,
    destroy: () => {
      teardown();
      tidyPrint();
      unwatch?.();
      exitFullscreen(); // (it was Color Me's whole screen, not the arcade's)
      document.removeEventListener('visibilitychange', hide);
    },
  };
}
