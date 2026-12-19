// Mad Fish: the fish are mad at the fishermen, and they're knocking down
// their docks and piers -- buildings and all -- to dunk every one of them in
// the sea. A slingshot on the beach; pull back, aim, let go; tap while a
// fish flies for its trick. Levels from a little jetty to the whole harbour.
import { level, stars, par, COUNT, LEVELS, KINDS } from './model.js';
import { ICON, loadProgress, renderLevelSelect, showDialog } from '../../js/lib/campaign.js';

const NOTE = '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="17.5" cy="16" r="2.6"/></svg>';
const MAN = '<svg viewBox="0 0 24 24"><circle cx="12" cy="14" r="8" fill="#ffc300"/><circle cx="12" cy="12" r="4.6" fill="#f1c27d"/><path d="M4 9.5c2-5 14-5 16 0z" fill="#ffd60a"/></svg>';

// The level each kind of fish first comes in (its card shows then).
const FIRST = {};
LEVELS.forEach((d, i) => d.fish.forEach((k) => (FIRST[k] ??= i + 1)));

export function mount(root, ctx, sub) {
  const progress = loadProgress(ctx);
  let play = null;
  let cleanup = [];
  let shown = 0;

  function teardown() {
    shown += 1;
    play?.destroy();
    play = null;
    cleanup.forEach((fn) => fn());
    cleanup = [];
    ctx.stopMusic?.();
  }

  function showLevels() {
    teardown();
    renderLevelSelect(root, ctx, {
      id: 'mad-fish',
      title: 'Mad Fish',
      intro: 'The fish are mad at the fishermen! Pull the slingshot back, aim, and let go to fling a fish at the docks -- knock every fisherman into the sea. Tap while a fish is flying for its trick.',
      outro: 'From a little jetty to the whole harbour. Wood floats, stone sinks, glass breaks easily -- and every fish you don’t need is a bonus.',
      progress,
      count: COUNT,
      note: (n) => LEVELS[n - 1]?.name,
    });
  }

  async function showPlay(n) {
    teardown();
    const me = shown;
    const L = level(n);
    root.innerHTML = `
      <div class="screen play-screen mf-screen">
        <header class="bar">
          <button class="icon-btn" data-act="levels" aria-label="Levels">${ICON.back}</button>
          <h2>${n}. ${L.name}</h2>
          <button class="icon-btn mf-music" data-act="music" aria-label="Music" aria-pressed="true">${NOTE}</button>
          <button class="icon-btn" data-act="restart" aria-label="Start again">${ICON.restart}</button>
        </header>
        <div class="stage"><canvas class="board mf-board"></canvas>
          <div class="mf-hud">
            <div class="mf-score"><b>0</b><small>points</small></div>
            <div class="mf-men">${L.fishermen.map(() => `<i>${MAN}</i>`).join('')}</div>
          </div>
          <div class="mf-tip" hidden></div>
        </div>
        <div class="dialog" hidden></div>
      </div>`;
    ctx.track('level_start', { level: n });
    const scoreEl = root.querySelector('.mf-score b');
    const men = [...root.querySelectorAll('.mf-men i')];
    const tip = root.querySelector('.mf-tip');
    const seen = ctx.load('seen', {});
    let tipFor = null;
    const showTip = (html) => {
      tip.innerHTML = html;
      tip.hidden = false;
    };
    const { Play } = await import('./play.js');
    if (me !== shown) return;
    play = new Play(root.querySelector('canvas'), L, {
      sfx: ctx.sfx,
      haptic: ctx.haptic,
      onLoad: (kind) => {
        // A fish you've not had before: what its trick is.
        if (kind !== 'bop' && !seen[kind]) {
          tipFor = kind;
          showTip(`<b style="color:${KINDS[kind].ink || KINDS[kind].colors[0]}">New fish: ${KINDS[kind].name}!</b> ${KINDS[kind].about}`);
        } else if (n === 1 && play?.yard.fish.length === 0) {
          showTip('Pull back on the slingshot, aim, and <b>let go</b>!');
        }
      },
      onShot: () => {
        if (!tipFor) tip.hidden = true;
      },
      onTrick: (kind) => {
        if (tipFor === kind) {
          seen[kind] = true;
          ctx.save('seen', seen);
          tipFor = null;
          tip.hidden = true;
        }
      },
      onScore: (score) => {
        scoreEl.textContent = String(score);
        scoreEl.classList.remove('bump');
        void scoreEl.offsetWidth; // (restart the bump)
        scoreEl.classList.add('bump');
      },
      onDunk: (left) => men.forEach((m, k) => m.classList.toggle('in', k >= left)),
      onEnd: (res) => ended(n, L, res),
    });
    tip.onclick = () => (tip.hidden = true);
    // Handle for the end-to-end tests (test/e2e.test.mjs).
    window.__madfish = play;

    // A sea-shanty hornpipe (on unless you've turned it off).
    const musicBtn = root.querySelector('[data-act=music]');
    let musicOn = ctx.load('music', true);
    const music = () => {
      musicBtn.classList.toggle('off', !musicOn);
      musicBtn.setAttribute('aria-pressed', String(musicOn));
      if (musicOn && play && !play.paused) ctx.startMusic?.('hornpipe', 0.3);
      else ctx.stopMusic?.();
    };
    musicBtn.onclick = () => {
      musicOn = !musicOn;
      ctx.save('music', musicOn);
      ctx.sfx('tap');
      music();
    };
    music();
    const vis = () => {
      if (!play) return;
      play.paused = document.visibilityState === 'hidden';
      play.last = performance.now();
      music();
    };
    document.addEventListener('visibilitychange', vis);
    const resize = () => play?.resize();
    window.addEventListener('resize', resize);
    cleanup.push(() => {
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('resize', resize);
    });
    root.querySelector('[data-act=levels]').onclick = () => ctx.back('#/mad-fish');
    root.querySelector('[data-act=restart]').onclick = () => {
      ctx.sfx('tap');
      showPlay(n);
    };
  }

  function ended(n, L, res) {
    const dlg = root.querySelector('.dialog');
    if (!dlg) return;
    if (!res.won) {
      ctx.track('level_fail', { level: n, left: res.left });
      showDialog(dlg, ctx, {
        title: 'Out of fish!',
        text: `${res.left} fisherm${res.left === 1 ? 'an' : 'en'} still dry. Have another go!`,
        buttons: [
          { label: 'Levels', act: 'levels', run: () => ctx.back('#/mad-fish') },
          { label: 'Try again', act: 'retry', primary: true, run: () => showPlay(n) },
        ],
      });
      return;
    }
    const got = stars(L, res.score);
    progress.complete(n, got);
    ctx.track('level_complete', { level: n, stars: got, score: res.score });
    const p = par(L);
    const more = got < 3 ? ` ${got < 2 ? p.two : p.three} for the next star.` : '';
    const last = n >= COUNT;
    showDialog(dlg, ctx, {
      title: got === 3 ? 'Soaked, the lot of them!' : got === 2 ? 'Splendid splashing!' : 'Everyone’s in!',
      stars: got,
      text: `<b class="mf-final">${res.score}</b> points${res.spare ? ` (${res.spare} fish to spare)` : ''}.${more}${last ? ' That’s the whole harbour. The fish are happy at last!' : ''}`,
      buttons: [
        { label: 'Play again', act: 'replay', run: () => showPlay(n) },
        last
          ? { label: 'Levels', act: 'levels', primary: true, run: () => ctx.back('#/mad-fish') }
          : { label: 'Next level', act: 'next', primary: true, run: () => ctx.navigate(`#/mad-fish/${n + 1}`, { replace: true }) },
      ],
    });
  }

  function route(s) {
    const n = parseInt(s, 10);
    if (n >= 1 && n <= Math.min(COUNT, progress.data.unlocked)) showPlay(n);
    else showLevels();
  }

  route(sub);
  return { route, destroy: teardown };
}
