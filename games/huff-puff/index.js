// Huff & Puff: the three little pigs are engineers. Build
// houses the wolf can't blow down, bridges that hold a cart, and towers that
// stand up to the wind, out of straw, sticks, bricks and rope -- each good at
// one thing and bad at another -- and see which piece gives first.
import { level, freePlay, adrift, stars, COUNT, CHAPTERS, LEVELS, MATS, costOf } from './model.js';
import { Play } from './play.js';
import { swatch } from './draw.js';
import { picture } from './thumb.js';
import { Voice } from './voice.js';
import { ICON, STAR, loadProgress, renderLevelSelect, showDialog } from '../../js/lib/campaign.js';

const STUCK = 3; // failed goes before it offers the blueprint

const RUB = '<svg viewBox="0 0 24 24"><path d="M4 15.5L13.5 6a2 2 0 0 1 2.8 0l3.2 3.2a2 2 0 0 1 0 2.8L12 19.5H7.5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M9 10.5l6 6M5 21h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>';
const COIN = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#ffc93c"/><circle cx="12" cy="12" r="7" fill="none" stroke="#d99a12" stroke-width="2"/></svg>';
const SPEAKER = '<svg viewBox="0 0 24 24"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const GO = { puff: 'Let him blow!', cart: 'Send the cart!', snow: 'Let it snow!', stomp: 'Let him stomp!' };
const INTRO = 'The three little pigs have learned some engineering. Build it, test it, see what breaks, and build it better.';
const CHEERS = ['It stands!', 'Solid as a brick!', 'Not by the hair on our chinny-chin-chins!', 'Built to last!'];
const coins = (n) => `${n} coin${n === 1 ? '' : 's'}`;
const bold = (t) => t.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

const NO = {
  short: () => 'That’s too short.',
  long: (mat) => `${MATS[mat].name} only reaches ${Math.floor(MATS[mat].max)} meters.`,
  outside: () => 'You can’t build out there.',
  buried: () => 'That’s inside the ground.',
  solid: () => 'You can only join on at the round joints.',
  taken: () => 'There’s a piece there already.',
  coins: () => 'Not enough coins. Rub something out first.',
  pigs: () => 'A pig still has nothing to stand on! Build up to her balloon.',
};

// What went wrong, in words.
function reason(L, res, pieces) {
  if (!res.first && L.free && adrift(L, pieces).length) return 'Some of it wasn’t **joined to the ground**, so there was nothing to hold it up.';
  const m = res.first;
  if (!m) {
    if (res.why === 'cart') return 'Nothing broke, but the road **sagged** too far. Hold it up in more places.';
    return 'Nothing broke: it **folded**. Joints turn like hinges, so four sides can fold flat. Three can’t!';
  }
  const what = { straw: 'some straw', stick: 'a stick', brick: 'some bricks', rope: 'a rope', road: 'the road', wall: 'a wall', beam: 'a beam', roof: 'the roof' }[m.mat];
  const What = what[0].toUpperCase() + what.slice(1);
  if (m.mat === 'road') return 'The **road** snapped first. It needs holding up nearer the break.';
  if (m.how === 'pulled') {
    return `${What} got **pulled apart** first. ${m.mat === 'brick' ? 'Bricks hate being pulled: use something else there.' : m.mat === 'straw' ? 'Try something stronger there.' : 'Give it a helper, so they share the pull.'}`;
  }
  if (m.how === 'bent') return `${What} was squeezed till it **bent** and broke. Long pieces bend easily: use shorter ones, or join it to something in the middle.`;
  return `${What} got **squashed** first. ${L.mats.includes('brick') && m.mat !== 'brick' ? 'Bricks are the best at being squeezed.' : 'Share the weight between more pieces.'}`;
}

export function mount(root, ctx, sub) {
  const progress = loadProgress(ctx);
  let play = null;
  let cleanup = [];

  // The characters speak whenever the sound's on; the words are read out unless that's been turned off (on the list of levels). The
  // speaker buttons read whether it has or not.
  const voice = new Voice({ on: () => ctx.getSetting('sound'), loadClip: ctx.loadClip, playClip: ctx.playClip });
  const reading = () => ctx.load('read', true);
  const read = (text, o) => reading() && voice.say(text, o);
  const aloud = (text) => {
    if (!ctx.getSetting('sound')) ctx.toast('The sound is off. You can turn it on from the home screen.');
    else if (!voice.can()) ctx.toast('This browser can’t read out loud.');
    voice.say(text, { cut: true });
  };
  const away = () => document.hidden && voice.quiet();
  document.addEventListener('visibilitychange', away);

  function teardown() {
    voice.quiet();
    play?.destroy();
    play = null;
    cleanup.forEach((fn) => fn());
    cleanup = [];
  }

  function showLevels() {
    teardown();
    renderLevelSelect(root, ctx, {
      id: 'huff-puff',
      title: 'Huff & Puff',
      intro: INTRO,
      outro: 'Spend fewer coins for more stars.',
      progress,
      count: COUNT,
      note: (n) => LEVELS[n - 1].name,
    });
    root.querySelector('.levels-screen').classList.add('hp-levels');
    if (voice.can()) {
      const b = document.createElement('button');
      b.className = 'btn hp-read';
      const label = () => {
        b.innerHTML = `${SPEAKER}Read to me: <b>${reading() ? 'on' : 'off'}</b>`;
        b.setAttribute('aria-pressed', String(reading()));
      };
      label();
      b.onclick = () => {
        ctx.sfx('tap');
        ctx.save('read', !reading());
        label();
        if (reading()) aloud(INTRO);
        else voice.quiet();
      };
      root.querySelector('.levels-intro').after(b);
    }
    // (Who's who, the first time.)
    if (progress.data.unlocked === 1) read(INTRO);
    // Free play, always there, whatever's been done: with what you've built.
    const free = document.createElement('button');
    free.className = 'hp-free';
    free.dataset.act = 'free';
    free.innerHTML = '<canvas width="224" height="148"></canvas><span><b>Free play</b><small>Build whatever you like!</small></span>';
    free.onclick = () => {
      ctx.sfx('tap');
      ctx.navigate('#/huff-puff/free');
    };
    const F = freePlay();
    const mine = keptFor(F);
    const fg = free.querySelector('canvas').getContext('2d');
    fg.scale(2, 2);
    picture(fg, 112, 74, mine.length ? { ...F, plan: mine } : F, { built: true, box: mine.length ? undefined : [-0.2, -0.6, 8.2, 4.8] });
    root.querySelector('.levels-scroll').before(free);
    const tiles = [...root.querySelectorAll('.lvl')];
    // The next one to do is the one lit up.
    const next = Math.min(COUNT, [...Array(COUNT).keys()].findIndex((k) => !progress.data.stars[k + 1]) + 1 || COUNT);
    tiles.forEach((b) => b.classList.toggle('current', Number(b.dataset.n) === next));
    for (const c of CHAPTERS) {
      const h = document.createElement('div');
      h.className = 'hp-chapter';
      h.innerHTML = `<h3>${c.name}</h3><span>${c.about}</span>`;
      root.querySelector(`.lvl[data-n="${c.from}"]`)?.before(h);
    }
    // A picture of each, a few at a time.
    const todo = tiles.filter((b) => !b.disabled);
    let live = true;
    const some = () => {
      if (!live) return;
      for (const b of todo.splice(0, 4)) {
        const c = document.createElement('canvas');
        c.className = 'hp-thumb';
        c.width = 224;
        c.height = 148;
        const g = c.getContext('2d');
        g.scale(2, 2);
        const n = Number(b.dataset.n);
        picture(g, 112, 74, level(n), { built: Boolean(progress.data.stars[n]) });
        b.prepend(c);
      }
      if (todo.length) setTimeout(some, 0);
      else if (next > 1) root.querySelector('.lvl.current')?.scrollIntoView({ block: 'center' });
    };
    some();
    root.querySelector('.levels-scroll').scrollTop = 0;
    cleanup.push(() => (live = false));
  }

  // What was built there last time, if it still goes.
  const keptFor = (L) => (ctx.load('builds', {})[L.n] || []).filter(([m]) => L.mats.includes(m)).map(([mat, a, b]) => ({ mat, a, b }));

  function showPlay(n) {
    teardown();
    const L = n === 'free' ? freePlay() : level(n);
    const { free } = L;
    ctx.track('level_start', { level: n });
    root.innerHTML = `
      <div class="screen play-screen hp-screen">
        <header class="bar">
          <button class="icon-btn" data-act="levels" aria-label="Levels">${ICON.back}</button>
          <h2>${free ? '' : `${n}. `}${L.name}</h2>
          ${free ? '' : `<button class="icon-btn" data-act="hint" aria-label="Hint">${ICON.hint}</button>`}
          <button class="icon-btn" data-act="restart" aria-label="Clear and start again">${ICON.restart}</button>
        </header>
        <div class="hp-body">
          <div class="stage"><canvas class="board"></canvas>
            ${free ? '' : `<div class="hp-coins" role="status"><span class="hp-coin">${COIN}</span><b data-left></b><span class="hp-goal" data-goal></span></div>`}
            <button class="hp-say" data-act="say" aria-label="Read it to me">${SPEAKER}</button>
            <div class="hp-tip" hidden></div>
            <div class="hp-note" role="status" hidden></div>
          </div>
          <footer class="hp-tools">
            <div class="hp-build">
              <div class="hp-mats">
                ${L.mats.map((m) => `<button class="hp-mat" data-mat="${m}" aria-pressed="false"><canvas></canvas><b>${MATS[m].name}</b>${free ? '' : `<small aria-label="${coins(costOf(m, 1))} per meter"><span class="hp-price">${COIN.repeat(costOf(m, 1))}</span> per meter</small>`}</button>`).join('')}
                <button class="hp-mat hp-side" data-act="rub" aria-pressed="false">${RUB}<b>Rub out</b></button>
                <button class="hp-mat hp-side" data-act="undo">${ICON.undo}<b>Undo</b></button>
              </div>
              <button class="btn ${free ? '' : 'primary'} hp-go" data-act="go">${free ? 'Call the wolf!' : GO[L.tests[0].t]}</button>
            </div>
            <div class="hp-testing" hidden>
              <div class="hp-meter"><span>Hardest-working piece</span><i><em></em></i></div>
              <button class="btn" data-act="stop">Back to building</button>
            </div>
          </footer>
        </div>
        <div class="dialog" hidden></div>
      </div>`;
    const $ = (q) => root.querySelector(q);
    const tip = $('.hp-tip');
    const note = $('.hp-note');
    const dlg = $('.dialog');
    let noteTimer = 0;
    const say = (text) => {
      read(text, { cut: true });
      note.innerHTML = bold(text);
      note.hidden = false;
      clearTimeout(noteTimer);
      noteTimer = setTimeout(() => (note.hidden = true), 2600);
    };
    cleanup.push(() => clearTimeout(noteTimer));
    // (more: only to look at, like a button. The speaker shows it again.)
    let tipNow = null;
    const showTip = (text, more = '') => {
      tipNow = text;
      tip.innerHTML = bold(text) + more;
      tip.hidden = false;
    };
    const paint = () => {
      if (free) $('[data-act=go]').disabled = !play.pieces.length;
      else {
        const spent = play.spent();
        const now = stars(L, spent);
        $('[data-left]').textContent = `${spent} of ${L.coins}`;
        const line = now === 3 ? L.stars[0] : now === 2 ? L.stars[1] : L.coins;
        $('[data-goal]').innerHTML = `${[1, 2, 3].map((k) => `<i class="${k <= now ? 'on' : ''}">${STAR}</i>`).join('')}<small>up to ${line}</small>`;
      }
      root.querySelectorAll('[data-mat]').forEach((b) => {
        const on = !play.erasing && b.dataset.mat === play.mat;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
      });
      const rub = $('[data-act=rub]');
      rub.classList.toggle('on', play.erasing);
      rub.setAttribute('aria-pressed', String(play.erasing));
      rub.disabled = !play.pieces.length;
      if (rub.disabled && play.erasing) {
        play.erase(false);
        paint();
      }
      $('[data-act=undo]').disabled = !play.past.length;
    };
    const saveBuild = () => {
      const all = ctx.load('builds', {});
      all[n] = play.pieces.map((p) => [p.mat, p.a, p.b]);
      ctx.save('builds', all);
    };
    play = new Play($('canvas.board'), L, {
      sfx: ctx.sfx,
      haptic: ctx.haptic,
      onChange: () => {
        paint();
        saveBuild();
      },
      onRefuse: (no, mat) => say(NO[no](mat)),
      onAct: (name, o) => voice.act(name, o),
      onPhase: (phase) => {
        $('.hp-build').hidden = phase !== 'build';
        $('.hp-testing').hidden = phase === 'build';
        root.querySelector('.hp-screen').classList.toggle('testing', phase !== 'build');
        if (phase !== 'build') tip.hidden = true;
        $('.hp-say').hidden = phase !== 'build';
        play?.resize();
        paint();
      },
      onStrain: (u) => {
        const bar = $('.hp-meter em');
        if (bar) {
          bar.style.width = `${Math.round(u * 100)}%`;
          bar.style.background = u > 0.8 ? '#e22626' : u > 0.5 ? '#facc28' : '#40be5a';
        }
      },
      onEnd: (res) => {
        const me = play;
        const id = setTimeout(() => me === play && ended(n, L, res), res.won ? 1500 : 200);
        cleanup.push(() => clearTimeout(id));
      },
    }, { pieces: keptFor(L) });
    voice.prepare();
    // Handle for the tests.
    window.__huffPuff = play;
    root.querySelectorAll('.hp-mat canvas').forEach((c) => swatch(c, c.parentElement.dataset.mat));
    paint();
    showTip(L.tip);
    read(`${L.name}. ${L.tip}`, { cut: true });
    $('[data-act=say]').onclick = () => {
      if (play.state === 'build' && tip.hidden) showTip(tipNow);
      aloud(tipNow);
    };
    // (Out of the way as soon as you start.)
    $('canvas.board').addEventListener('pointerdown', () => (tip.hidden = true));
    tip.onclick = (e) => {
      if (!e.target.closest('button')) tip.hidden = true;
    };
    root.querySelectorAll('[data-mat]').forEach((b) => {
      b.onclick = () => {
        play.pick(b.dataset.mat);
        ctx.sfx('tap');
        say(`**${MATS[b.dataset.mat].name}**: ${MATS[b.dataset.mat].about}.${free ? '' : ` ${coins(costOf(b.dataset.mat, 1))} per meter.`}`);
        paint();
      };
    });
    $('[data-act=rub]').onclick = () => {
      play.erase(!play.erasing);
      ctx.sfx('tap');
      if (play.erasing) say('Tap a piece to rub it out.');
      paint();
    };
    $('[data-act=undo]').onclick = () => {
      if (play.undo()) ctx.sfx('tap');
      paint();
    };
    $('[data-act=go]').onclick = () => {
      dlg.hidden = true;
      if (!play.test()) return;
      voice.quiet();
      ctx.sfx('whoosh');
    };
    $('[data-act=stop]').onclick = () => {
      ctx.sfx('tap');
      play.back();
    };
    $('[data-act=levels]').onclick = () => ctx.back('#/huff-puff');
    $('[data-act=restart]').onclick = () => {
      ctx.sfx('tap');
      dlg.hidden = true;
      play.back();
      play.clear();
      paint();
      showTip(L.tip);
      read(L.tip, { cut: true });
    };
    const hint = () => {
      showTip(L.hint, `<button class="btn" data-act="plan">${play.plan ? 'Hide the blueprint' : 'Show me a blueprint'}</button>`);
      read(L.hint, { cut: true });
      tip.querySelector('[data-act=plan]').onclick = () => {
        ctx.sfx('tap');
        blueprint(!play.plan);
      };
    };
    if (!free) {
      $('[data-act=hint]').onclick = () => {
        ctx.sfx('tap');
        play.back();
        hint();
      };
    }
    const blueprint = (on) => {
      play.plan = on;
      if (on) {
        showTip('Build along the dotted lines. It’s one way to do it, and there are others!');
        read(tipNow, { cut: true });
      } else tip.hidden = true;
    };
    play.blueprint = blueprint;

    const vis = () => {
      if (!play) return;
      play.paused = document.visibilityState === 'hidden';
      play.lastT = performance.now();
    };
    document.addEventListener('visibilitychange', vis);
    const resize = () => play?.resize();
    window.addEventListener('resize', resize);
    // (The tools come and go, and the canvas with them.)
    const seen = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    seen?.observe($('.stage'));
    cleanup.push(() => {
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('resize', resize);
      seen?.disconnect();
    });
  }

  function ended(n, L, res) {
    const dlg = root.querySelector('.dialog');
    if (!dlg || !play) return;
    const fails = ctx.load('fails', {});
    const again = () => {
      voice.quiet();
      dlg.hidden = true;
      play.back();
    };
    // The card, and what's on it read out (after whatever the wolf's saying),
    // with a button to hear it again.
    const card = (o, words) => {
      showDialog(dlg, ctx, o);
      read(words);
      const b = document.createElement('button');
      b.className = 'hp-say';
      b.setAttribute('aria-label', 'Read it to me');
      b.innerHTML = SPEAKER;
      b.onclick = () => aloud(words);
      dlg.querySelector('.dialog-card').append(b);
    };
    // (Free play: nothing to win or lose, just what happened.)
    if (L.free) {
      const words = !res.won ? reason(L, res, play.pieces) : res.fell ? 'He huffed and he puffed, and **most** of it is still standing!' : 'He huffed and he puffed, and it’s **still standing**!';
      ctx.sfx(res.won ? 'win' : 'lose');
      const title = res.won ? 'It stands!' : 'Down it came!';
      card({ title, text: bold(words), buttons: [{ label: 'Keep building', act: 'fix', primary: true, run: again }] }, `${title} ${words}`);
      return;
    }
    if (!res.won) {
      fails[n] = (fails[n] || 0) + 1;
      ctx.save('fails', fails);
      ctx.track('level_fail', { level: n });
      ctx.sfx('lose');
      const stuck = fails[n] >= STUCK;
      const text = `${bold(reason(L, res))}${res.first ? '<br><small>The red ✕ shows where.</small>' : ''}`;
      card({
        title: 'Down it came!',
        text,
        buttons: [
          ...(stuck ? [{ label: 'Show me how', act: 'plan', run: () => {
            again();
            play.blueprint(true);
          } }] : [{ label: 'Levels', act: 'levels', run: () => ctx.back('#/huff-puff') }]),
          { label: 'Fix it', act: 'fix', primary: true, run: again },
        ],
      }, `Down it came! ${text}`);
      return;
    }
    delete fails[n];
    ctx.save('fails', fails);
    const got = stars(L, res.spent);
    progress.complete(n, got);
    ctx.track('level_complete', { level: n, stars: got, spent: res.spent });
    ctx.sfx('win');
    ctx.haptic(40);
    const more = got < 3 ? ` Spend ${got < 2 ? L.stars[1] : L.stars[0]} or less for ${got < 2 ? 'two' : 'three'} stars.` : '';
    const last = n >= COUNT;
    const title = last ? 'Supper for four!' : CHEERS[(n - 1) % CHEERS.length];
    const spent = `You spent <b>${res.spent}</b> coin${res.spent === 1 ? '' : 's'}.${more}`;
    card({
      title,
      stars: got,
      text: `${spent}<span class="hp-fact">${bold(L.fact)}</span>`,
      buttons: [
        { label: got < 3 ? 'Use fewer' : 'Build on', act: 'replay', run: again },
        last
          ? { label: 'Levels', act: 'levels', primary: true, run: () => ctx.back('#/huff-puff') }
          : { label: 'Next level', act: 'next', primary: true, run: () => ctx.navigate(`#/huff-puff/${n + 1}`, { replace: true }) },
      ],
    }, `${title} ${['One star', 'Two stars', 'Three stars'][got - 1]}! ${spent} ${L.fact}`);
  }

  function route(s) {
    if (s === 'free') return void showPlay('free');
    const n = parseInt(s, 10);
    if (n >= 1 && n <= Math.min(COUNT, progress.data.unlocked)) showPlay(n);
    else showLevels();
  }

  route(sub);
  return {
    route,
    destroy() {
      teardown();
      voice.destroy();
      document.removeEventListener('visibilitychange', away);
    },
  };
}
