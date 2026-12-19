// Carnival Shoot-Out: a slingshot shooting gallery in 3D. Rows of figures
// ride their conveyors across the booth -- this way, that way, some rocking
// back and forth -- and ten ball buddies a round take their turn in the
// slingshot: pull it down, aim, let go. Points for every figure knocked
// down; stars for the round. With a calliope playing.
import { round, stars, par, BUDDIES } from './model.js';
import { BUDDY_COLORS } from './figures.js';
import { ICON, loadProgress, renderLevelSelect, showDialog } from '../../js/lib/campaign.js';

const YAY = new URL('../benji/sounds/yay.mp3', import.meta.url).href;
const NOTE = '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="17.5" cy="16" r="2.6"/></svg>';

export function mount(root, ctx, sub) {
  const progress = loadProgress(ctx);
  let play = null;
  let cleanup = [];
  let shown = 0; // (which screen is up: a round starting late is dropped)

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
      id: 'carnival',
      title: 'Carnival Shoot-Out',
      intro: 'Step right up! Pull the slingshot down, aim, and let go to send a ball buddy flying at the figures riding by. The further back the row, the more it’s worth.',
      outro: 'Ten buddies a round. Knock down two with one buddy for a bonus, and watch for the golden star!',
      progress,
    });
  }

  async function showPlay(n) {
    teardown();
    const me = shown;
    const rd = round(n);
    root.innerHTML = `
      <div class="screen play-screen cv-screen">
        <header class="bar">
          <button class="icon-btn" data-act="levels" aria-label="Rounds">${ICON.back}</button>
          <h2>Round ${n}</h2>
          <button class="icon-btn cv-music" data-act="music" aria-label="Music" aria-pressed="true">${NOTE}</button>
          <button class="icon-btn" data-act="restart" aria-label="Start again">${ICON.restart}</button>
        </header>
        <div class="stage"><canvas class="board cv-board"></canvas>
          <div class="cv-hud">
            <div class="cv-score"><b>0</b><small>points</small></div>
            <div class="cv-left">${Array.from({ length: BUDDIES }, (_, k) => `<i style="--c:${BUDDY_COLORS[k % BUDDY_COLORS.length]}"></i>`).join('')}</div>
          </div>
          <div class="cv-hint" hidden>Pull the slingshot <b>down</b>, aim, and let go!</div>
        </div>
        <div class="dialog" hidden></div>
      </div>`;
    ctx.track('level_start', { level: n });
    ctx.loadClip?.(YAY);
    const scoreEl = root.querySelector('.cv-score b');
    const hint = root.querySelector('.cv-hint');
    const dots = [...root.querySelectorAll('.cv-left i')];
    let Play;
    try {
      ({ Play } = await import('./play.js'));
      if (me !== shown) return;
      play = new Play(root.querySelector('canvas'), rd, {
        sfx: ctx.sfx,
        haptic: ctx.haptic,
        onReady: () => {
          if (n === 1 && play.shots === 0) hint.hidden = false;
        },
        onShot: (left) => {
          hint.hidden = true;
          dots.forEach((d, k) => d.classList.toggle('used', k < BUDDIES - left));
        },
        onHit: ({ score }) => {
          scoreEl.textContent = String(score);
          scoreEl.classList.remove('bump');
          void scoreEl.offsetWidth; // (restart the bump)
          scoreEl.classList.add('bump');
        },
        onEnd: (res) => ended(n, rd, res),
      });
    } catch {
      root.querySelector('.stage').innerHTML = '<p class="cv-nogl">This game needs 3D graphics (WebGL), which this browser can’t show right now.</p>';
      return;
    }
    // Handle for the end-to-end tests (test/e2e.test.mjs).
    window.__carnival = play;

    // The calliope (on unless you've turned it off).
    const musicBtn = root.querySelector('[data-act=music]');
    let musicOn = ctx.load('music', true);
    const music = () => {
      musicBtn.classList.toggle('off', !musicOn);
      musicBtn.setAttribute('aria-pressed', String(musicOn));
      if (musicOn && play && !play.paused) ctx.startMusic?.('calliope', 0.32);
      else ctx.stopMusic?.();
    };
    musicBtn.onclick = () => {
      musicOn = !musicOn;
      ctx.save('music', musicOn);
      ctx.sfx('tap');
      music();
    };
    music();

    // Away from the app: everything holds still (and quiet) till you're back.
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
    root.querySelector('[data-act=levels]').onclick = () => ctx.back('#/carnival');
    root.querySelector('[data-act=restart]').onclick = () => {
      ctx.sfx('tap');
      showPlay(n);
    };
  }

  function ended(n, rd, res) {
    const got = stars(rd, res.score);
    progress.complete(n, got);
    ctx.track('level_complete', { level: n, stars: got, score: res.score });
    if (got === 3) ctx.playClip?.(YAY, 1);
    const p = par(rd);
    const next = got < 3 ? ` ${got < 2 ? p.two : p.three} points for the next star.` : '';
    showDialog(root.querySelector('.dialog'), ctx, {
      title: got === 3 ? 'Fantastic shooting!' : got === 2 ? 'Great round!' : 'Round over!',
      stars: got,
      text: `<b class="cv-final">${res.score}</b> points -- ${res.hits} figure${res.hits === 1 ? '' : 's'} knocked down with ${res.shots} buddies.${next}`,
      buttons: [
        { label: 'Play again', act: 'replay', run: () => showPlay(n) },
        { label: 'Next round', act: 'next', primary: true, run: () => ctx.navigate(`#/carnival/${n + 1}`, { replace: true }) },
      ],
    });
  }

  function route(s) {
    const n = parseInt(s, 10);
    if (n >= 1 && n <= progress.data.unlocked) showPlay(n);
    else showLevels();
  }

  route(sub);
  return { route, destroy: teardown };
}
