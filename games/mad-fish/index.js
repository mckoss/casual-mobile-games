// Mad Fish: the fish are mad at the fishermen, and they're knocking down
// their docks and piers -- buildings and all -- to dunk every one of them in
// the sea. A slingshot on the beach; pull back, aim, let go; tap while a
// fish flies for its trick. Levels from a little jetty to the whole harbour.
import { level, stars, par, COUNT, LEVELS, KINDS, WATER } from './model.js';
import { FULL_BUTTON, fullscreenButton, exitFullscreen, canFullscreen, onFullscreenChange } from '../../js/lib/fullscreen.js';
import { lockOrientation, unlockOrientation, currentOrientation } from '../../js/lib/orientation.js';
import { ICON, loadProgress, renderLevelSelect, showDialog } from '../../js/lib/campaign.js';

const NOTE = '<svg viewBox="0 0 24 24"><path d="M9 18V5l11-2v13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><circle cx="6.5" cy="18" r="2.6"/><circle cx="17.5" cy="16" r="2.6"/></svg>';
const MAN = '<svg viewBox="0 0 24 24"><path d="M6 24c0-6 2.5-8.5 6-8.5s6 2.5 6 8.5z" fill="#ffc300"/><circle cx="12" cy="11.5" r="4.6" fill="#f1c27d"/><circle cx="10.4" cy="11.2" r=".8" fill="#1b1b2f"/><circle cx="13.6" cy="11.2" r=".8" fill="#1b1b2f"/><path d="M7.2 9.5a4.8 4.8 0 0 1 9.6 0z" fill="#ffd60a"/><ellipse cx="12" cy="9.4" rx="8.4" ry="1.7" fill="#ffd60a" stroke="#d4a800" stroke-width=".6"/></svg>';
const CAPTAIN = '<svg viewBox="0 0 24 24"><path d="M5 24c0-6 3-8.5 7-8.5s7 2.5 7 8.5z" fill="#1d3557"/><circle cx="12" cy="12" r="4.8" fill="#f1c27d"/><path d="M7.4 13.2c.4 4 2.4 5 4.6 5s4.2-1 4.6-5c-1.6 1.2-7.6 1.2-9.2 0z" fill="#f4f4f4"/><circle cx="10.4" cy="11.4" r=".8" fill="#1b1b2f"/><circle cx="13.6" cy="11.4" r=".8" fill="#1b1b2f"/><path d="M6.6 5.4c3.4-1.6 7.4-1.6 10.8 0l-1 3.4H7.6z" fill="#fff" stroke="#9aa" stroke-width=".4"/><rect x="7.4" y="8" width="9.2" height="1.6" fill="#1b1b2f"/><circle cx="12" cy="6.6" r=".9" fill="#ffd60a"/></svg>';

// The level each kind of fish first comes in (its card shows then).
// What the fishermen cry out, knocked or going in, and what the fish (the
// children) say -- cheering, helping (tools/mad-fish-voice.py). The one
// "Yay!" is Benji's Town's.
const sound = (name) => new URL(`./sounds/${name}.mp3`, import.meta.url).href;
const CRIES = { oof: sound('oof'), oy: sound('oy') };
const VOICES = {
  ...Object.fromEntries(['wrong-way', 'stronger', ...['bop', 'zip', 'school', 'puff', 'dive'].flatMap((k) => [`cheer-${k}-1`, `cheer-${k}-2`])].map((n) => [n, sound(n)])),
  yay: new URL('../benji/sounds/yay.mp3', import.meta.url).href,
};
const FIRST = {};
// (A phone: played sideways. A tablet's big enough either way.)
const isPhone = () => Math.min(screen.width, screen.height) < 600;
const SKIP_AFTER = 3;
// The level tiles' pictures, once drawn (n -> a data URL).
const THUMBS = new Map();

// A level's picture: built and settled as in the game, drawn by the game's
// own hand -- sky, sea, the docks and fishermen -- cut to just where they
// are (and any rock out in front).
function thumbnail(L, Yard, D) {
  const yard = new Yard(L, {});
  const W = 240;
  const H = 150;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d');
  const x0 = Math.min(L.start, ...(L.rocks || []).map((r) => r.x - r.foot * 0.6)) - 0.4;
  const x1 = L.end - 0.6;
  const y0 = WATER - 0.9;
  const y1 = L.top + 0.5;
  const s = Math.min(W / (x1 - x0), H / (y1 - y0));
  const v = new D.View();
  Object.assign(v, { W, H, s, x0: (x0 + x1) / 2 - W / s / 2, y0 });
  D.sky(g, v, 0);
  D.seaBack(g, v);
  D.scene(g, v, L, yard, 0);
  D.seaFront(g, v, 0);
  return c.toDataURL('image/webp', 0.8);
} // (failed goes at a level before it offers to skip it)
LEVELS.forEach((d, i) => d.fish.forEach((k) => (FIRST[k] ??= i + 1)));

export function mount(root, ctx, sub) {
  // (The hornpipe, made ready ahead -- recorded, to loop.)
  if (ctx.load('music', true)) ctx.prepareMusic?.('hornpipe');
  const progress = loadProgress(ctx);
  for (const url of [...Object.values(CRIES), ...Object.values(VOICES)]) ctx.loadClip?.(url); // (ahead, so none is late)
  let play = null;
  let cleanup = [];
  let shown = 0;
  let unwatch = null;

  function teardown() {
    shown += 1;
    play?.destroy();
    play = null;
    cleanup.forEach((fn) => fn());
    cleanup = [];
    ctx.stopMusic?.();
  }

  // The story (why the fish are mad): the first time, before the levels;
  // after that, from its button on the level list.
  async function showStory() {
    teardown();
    const me = shown;
    const { showStory: tell } = await import('./story.js');
    if (me !== shown) return;
    ctx.track('story_open', {});
    const stop = tell(root, ctx, () => {
      ctx.save('story', true);
      showLevels();
    }, { back: ICON.back });
    cleanup.push(stop);
  }

  // A picture of each level on its tile -- the docks and the fishermen, as
  // they stand at the start -- so you can find the one you're after. Drawn
  // a few at a time after the grid's up (each is built and settled, as in
  // the game), and kept for next time. Not the locked ones: a surprise.
  function pictures() {
    root.querySelector('.levels-screen')?.classList.add('mf-levels');
    const tiles = [...root.querySelectorAll('.lvl:not(.locked)')];
    for (const b of tiles) {
      const img = document.createElement('img');
      img.className = 'mf-thumb';
      img.alt = '';
      const url = THUMBS.get(Number(b.dataset.n));
      if (url) img.src = url;
      b.prepend(img);
    }
    const me = shown;
    const todo = tiles.filter((b) => !THUMBS.has(Number(b.dataset.n)));
    if (!todo.length) return;
    Promise.all([import('./world.js'), import('./draw.js')]).then(([{ Yard }, D]) => {
      const next = () => {
        if (me !== shown || !todo.length) return;
        const b = todo.shift();
        const n = Number(b.dataset.n);
        THUMBS.set(n, thumbnail(level(n), Yard, D));
        const img = b.querySelector('.mf-thumb');
        if (img) img.src = THUMBS.get(n);
        setTimeout(next, 0);
      };
      next();
    });
  }

  function showLevels() {
    if (!ctx.load('story', false)) return showStory();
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
    pictures();
    const intro = root.querySelector('.levels-intro');
    intro?.insertAdjacentHTML('afterend', '<p class="mf-story-link"><button class="btn" data-act="story">📖 Why are the fish mad?</button></p>');
    const btn = root.querySelector('[data-act=story]');
    if (btn) btn.onclick = () => {
      ctx.sfx('tap');
      showStory();
    };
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
          ${FULL_BUTTON}
          <button class="icon-btn mf-music" data-act="music" aria-label="Music" aria-pressed="true">${NOTE}</button>
          <button class="icon-btn" data-act="restart" aria-label="Start again">${ICON.restart}</button>
        </header>
        <div class="stage"><canvas class="board mf-board"></canvas>
          <div class="mf-hud">
            <button type="button" class="mf-score" aria-label="Score"><b>0</b><small>points</small></button>
            <div class="mf-men">${L.fishermen.map((m) => `<i>${m.size === 'captain' ? CAPTAIN : MAN}</i>`).join('')}</div>
          </div>
          <div class="mf-tip" hidden></div>
          <button type="button" class="mf-turn" hidden><b>Turn your phone sideways</b><span></span></button>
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
      cry: (name) => ctx.playClip?.(CRIES[name], 1),
      voice: (name) => ctx.playClip?.(VOICES[name], 1),
      onLoad: (kind) => {
        // A fish you've not had before: what its trick is.
        if (kind !== 'bop' && !seen[kind]) {
          tipFor = kind;
          showTip(`<b style="color:${KINDS[kind].ink || KINDS[kind].colors[0]}">New fish: ${KINDS[kind].name}!</b> ${KINDS[kind].about}`);
        } else if (n === 1 && play?.yard.fish.length === 0) {
          showTip('Pull back on the slingshot, aim, and <b>let go</b>!');
        } else if (L.tip && play?.yard.fish.length === 0) {
          // (Something new on this level: what to watch out for.)
          showTip(L.tip);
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
      onDunk: (left, t) => men[L.fishermen.indexOf(t.man)]?.classList.add('in'),
      onEnd: (res) => ended(n, L, res),
    });
    tip.onclick = () => (tip.hidden = true);
    // (A poke at the score: the fish does a backflip, or the next hops in.)
    root.querySelector('.mf-score').onclick = () => play?.poke();
    // Handle for the end-to-end tests (test/e2e.test.mjs).
    window.__madfish = play;

    // A sea-shanty hornpipe (on unless you've turned it off).
    // (The whole screen, where the browser can: no phone buttons at the
    // edges to hit by mistake.)
    unwatch?.();
    unwatch = fullscreenButton(root.querySelector('[data-act=full]'), () => ctx.sfx('tap'));
    // On a phone, sideways -- and kept sideways where the phone lets us
    // (the installed app, or the whole screen in the browser): a phone
    // locked by hand locks upright. Where it can't be kept, a word to turn
    // it (tap it away).
    if (isPhone()) {
      const turn = root.querySelector('.mf-turn');
      turn.querySelector('span').textContent = canFullscreen() ? 'Then tap full screen up top to keep it that way.' : 'The harbour needs the width.';
      let away = false;
      turn.onclick = () => {
        away = true;
        turn.hidden = true;
      };
      const sideways = async () => {
        // (Locked, it takes a moment to turn: then, whatever it said, go by
        // which way up it is.)
        if (await lockOrientation('landscape')) await new Promise((r) => setTimeout(r, 700));
        if (me !== shown) return;
        turn.hidden = away || currentOrientation() === 'landscape';
      };
      sideways();
      const onTurn = () => sideways();
      window.addEventListener('resize', onTurn);
      const stop = onFullscreenChange(onTurn);
      cleanup.push(() => {
        window.removeEventListener('resize', onTurn);
        stop();
      });
    }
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
    const fails = ctx.load('fails', {});
    if (!res.won) {
      ctx.track('level_fail', { level: n, left: res.left });
      fails[n] = (fails[n] || 0) + 1;
      ctx.save('fails', fails);
      // Stuck? After a few goes, the next level can be had anyway (no
      // stars for this one): better on to something new than in tears.
      const skip = fails[n] >= SKIP_AFTER && n < COUNT;
      showDialog(dlg, ctx, {
        title: 'Out of fish!',
        text: `${res.left} fisherm${res.left === 1 ? 'an' : 'en'} still dry. Have another go${skip ? ' -- or skip this one for now and come back to it later' : ''}!`,
        buttons: [
          { label: 'Levels', act: 'levels', run: () => ctx.back('#/mad-fish') },
          ...(skip ? [{ label: 'Skip level', act: 'skip', run: () => skipped(n) }] : []),
          { label: 'Try again', act: 'retry', primary: true, run: () => showPlay(n) },
        ],
      });
      return;
    }
    if (fails[n]) {
      delete fails[n];
      ctx.save('fails', fails);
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

  // On to the next level without winning this one: it's unlocked, and this
  // one stays there to come back to (no stars yet).
  function skipped(n) {
    ctx.track('level_skip', { level: n });
    progress.data.unlocked = Math.max(progress.data.unlocked, n + 1);
    ctx.save('progress', progress.data);
    ctx.navigate(`#/mad-fish/${n + 1}`, { replace: true });
  }

  function route(s) {
    const n = parseInt(s, 10);
    if (n >= 1 && n <= Math.min(COUNT, progress.data.unlocked)) showPlay(n);
    else showLevels();
  }

  route(sub);
  return {
    route,
    destroy: () => {
      teardown();
      unwatch?.();
      unlockOrientation();
      exitFullscreen(); // (it was the game's whole screen, not the arcade's)
    },
  };
}
