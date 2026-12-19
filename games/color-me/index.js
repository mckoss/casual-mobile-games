// Color Me: the Chopping Game's hundred pictures to colour in. A page of
// them all to pick from (the ones done in colour, the rest still grey);
// then the picture, a swatch for each of its colours under it, and a swipe
// of the colour picked fills it in wherever it belongs. Every part coloured
// in, it's done: a cheer, its name, and the button for the next one.
import { PICTURES } from './model.js';
import { Play } from './play.js';
import { emojiURL } from '../benji/emoji.js';
import { ICON } from '../../js/lib/campaign.js';

// The cheer: Benji's Town's "yay" (as in the Chopping Game).
const YAY = new URL('../benji/sounds/yay.mp3', import.meta.url).href;
const NEXT = '<svg viewBox="0 0 24 24"><path d="M8 4l9 8-9 8z" fill="currentColor"/></svg>';
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function mount(root, ctx, sub) {
  let play = null;
  let onResize = null;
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
    timers.forEach(clearTimeout);
    timers = [];
    play?.destroy();
    play = null;
    if (onResize) window.removeEventListener('resize', onResize);
    onResize = null;
  }

  function showGallery() {
    teardown();
    root.innerHTML = `
      <div class="screen cm-screen">
        <header class="bar">
          <button class="icon-btn" data-act="home" aria-label="Home">${ICON.back}</button>
          <h2>Color Me</h2>
          <span class="pill">${done.size} / ${PICTURES.length}</span>
        </header>
        <div class="cm-gallery">
          ${PICTURES.map((p, k) => `<button class="cm-tile${done.has(p.emoji) ? ' done' : ''}" data-k="${k + 1}" aria-label="${p.name.replace(/^(A|An|Some) /, '')}">
            <img src="${emojiURL(p.emoji)}" alt="" loading="lazy" decoding="async"></button>`).join('')}
        </div>
      </div>`;
    root.querySelector('[data-act=home]').onclick = () => ctx.back('#/');
    for (const b of root.querySelectorAll('.cm-tile')) {
      b.onclick = () => {
        ctx.sfx('tap');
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
        <header class="bar">
          <button class="icon-btn" data-act="back" aria-label="All the pictures">${ICON.back}</button>
          <h2>Color Me</h2>
          <span class="pill">${n} / ${PICTURES.length}</span>
        </header>
        <div class="stage"><canvas class="board"></canvas>
          <button class="ch-next" data-act="next" aria-label="Next picture" hidden>${NEXT}</button>
        </div>
        <div class="cm-swatches" role="radiogroup" aria-label="Colours"></div>
      </div>`;
    ctx.track('level_start', { level: n });
    const bar = root.querySelector('.cm-swatches');
    const next = root.querySelector('[data-act=next]');
    let swatches = [];
    const pick = (k) => {
      play.pick(k);
      for (const s of swatches) {
        s.el.classList.toggle('on', s.k === k);
        s.el.setAttribute('aria-checked', String(s.k === k));
      }
    };
    let hinted = 0;
    play = new Play(root.querySelector('canvas'), pic, {
      onReady: (P) => {
        // A swatch for each of its colours with something to colour.
        swatches = P.colors.map((c, k) => ({ k, c })).filter((s) => P.left[s.k] > 0);
        bar.innerHTML = swatches.map((s) => `<button class="cm-swatch" role="radio" data-k="${s.k}" style="--c:${s.c.hex}" aria-label="Colour ${s.k + 1}">${CHECK}</button>`).join('');
        for (const s of swatches) {
          s.el = bar.querySelector(`[data-k="${s.k}"]`);
          s.el.onclick = () => {
            ctx.sfx('tap');
            pick(s.k);
          };
        }
        // Start on the colour there's most of.
        const most = swatches.reduce((b, s) => (P.left[s.k] > P.left[b.k] ? s : b), swatches[0]);
        if (most) pick(most.k);
      },
      onFill: () => {
        ctx.sfx('pop');
        ctx.haptic?.(10);
      },
      onFinish: (k) => {
        const s = swatches.find((q) => q.k === k);
        s?.el.classList.add('done');
        if (play.P.done) return;
        ctx.sfx('star');
        // On to a colour that's still got something to colour.
        if (play.k === k) {
          const rest = swatches.find((q) => play.P.left[q.k] > 0);
          if (rest) pick(rest.k);
        }
      },
      // Swiping where that colour isn't: the swatch for what's there
      // wiggles (now and then -- not every move).
      onWrong: (k) => {
        if (play.t - hinted < 1.2) return;
        hinted = play.t;
        const el = swatches.find((q) => q.k === k)?.el;
        if (!el) return;
        el.classList.remove('hint');
        void el.offsetWidth;
        el.classList.add('hint');
      },
      onDone: () => {
        ctx.track('level_complete', { level: n, stars: 3 });
        done.add(pic.emoji);
        ctx.save('done', [...done]);
        bar.classList.add('finished');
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
    onResize = () => play?.resize();
    window.addEventListener('resize', onResize);
    root.querySelector('[data-act=back]').onclick = () => ctx.back('#/color-me');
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

  route(sub);
  return { route, destroy: teardown };
}
