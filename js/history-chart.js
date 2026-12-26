// The chart in the About box: how the arcade has grown, day by day, stacked
// by game -- or one game, by what it's made of. A week, a month or three
// months across; slide it to go back.
import { GAMES } from './games.js';
import { HISTORY } from './history.js';

// Told apart by colour-blind eyes too, in this order (each next to the ones
// it's stacked on). More than seven can't be, so the rest go in together.
const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2'];
const REST = '#b4b8cc';
const PARTS = ['Its own code and data', 'Its share of shared code', 'Pictures', 'Sounds'];
const SPANS = [[7, 'Week'], [30, '30 days'], [90, '90 days']];
const DAY = 86400000;
const LEFT = 54;
const HIGH = 190;
const FOOT = 24;

export const size = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(n >= 9.95e6 ? 0 : 1)} MB` : n >= 1000 || !n ? `${Math.round(n / 1000)} KB` : `${n} bytes`);
const sum = (a) => a.reduce((x, y) => x + y, 0);
const when = (t, o = { month: 'short', day: 'numeric' }) => new Date(t).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });

// Every day from the first, whether or not anything changed.
export function everyDay(history) {
  const t0 = Date.parse(history[0][0]);
  const out = [];
  history.forEach(([d, games], k) => {
    const until = k + 1 < history.length ? Date.parse(history[k + 1][0]) : Date.parse(d) + DAY;
    for (let t = Date.parse(d); t < until; t += DAY) out[Math.round((t - t0) / DAY)] = { t, games };
  });
  return out;
}

// What's stacked, bottom first: { name, color, at(day): bytes, game? }.
export function layers(days, game) {
  if (game) return PARTS.map((name, k) => ({ name, color: COLORS[k], at: (d) => d.games[game]?.[k] || 0 }));
  const now = days.at(-1).games;
  const ids = Object.keys(now).sort((a, b) => sum(now[b]) - sum(now[a]));
  const name = (id) => GAMES.find((g) => g.id === id)?.title || id;
  const big = ids.slice(0, COLORS.length).map((id, k) => ({ game: id, name: name(id), color: COLORS[k], at: (d) => sum(d.games[id] || []) }));
  const small = ids.slice(COLORS.length).map((id) => ({ game: id, name: name(id), color: REST, small: true, at: (d) => sum(d.games[id] || []) }));
  const known = new Set(ids);
  // (Any since taken away count with the small ones, in their day.)
  const rest = { name: `${small.length} smaller games`, color: REST, small, at: (d) => sum(Object.entries(d.games).filter(([id]) => !known.has(id) || small.some((s) => s.game === id)).map(([, s]) => sum(s))) };
  return small.length ? [...big, rest] : big;
}

export function showHistory(el) {
  const days = everyDay(HISTORY);
  const N = days.length;
  let span = 30;
  let game = '';
  let picked = N - 1;
  let right = N - 1; // the day at the right-hand edge
  let was = 0; // how wide it was when last laid out
  let all = false; // the small ones listed too
  let stack = layers(days, game);
  const titles = GAMES.filter((g) => days.at(-1).games[g.id]).map((g) => [g.id, g.title]).sort((a, b) => a[1].localeCompare(b[1]));

  el.innerHTML = `
    <div class="hist-bar">
      <select aria-label="Which game" id="hist-game"><option value="">All games</option>${titles.map(([id, t]) => `<option value="${id}">${t.replace(/&/g, '&amp;')}</option>`).join('')}</select>
      <div class="hist-spans" role="group" aria-label="How much to show">${SPANS.map(([n, t]) => `<button data-span="${n}" aria-pressed="${n === span}">${t}</button>`).join('')}</div>
    </div>
    <p class="hist-now" role="status"><b></b> <span></span></p>
    <div class="hist-plot"><svg class="hist-axis" aria-hidden="true"></svg>
      <div class="hist-scroll" tabindex="0" role="group" aria-label="Size by day. Left and right arrows pick a day; the list below says how big each part was."><div class="hist-wide"><svg class="hist-area" aria-hidden="true"></svg></div></div></div>
    <ul class="hist-list"></ul>
    <p class="hist-note"></p>`;
  const $ = (q) => el.querySelector(q);
  const scroll = $('.hist-scroll');
  const area = $('.hist-area');
  const axis = $('.hist-axis');

  const wide = () => scroll.clientWidth || 280;
  const across = () => Math.min(span, N) - 1 || 1; // days from edge to edge
  const step = () => wide() / across();
  const from = () => Math.max(0, Math.min(N - 1 - across(), scroll.scrollLeft / step()));

  // Just what's in sight, every time it's slid: as tall as the most of it.
  function draw() {
    const W = wide();
    const px = step();
    const a = from();
    const i0 = Math.max(0, Math.floor(a));
    const i1 = Math.min(N - 1, Math.ceil(a + across()));
    const seen = days.slice(i0, i1 + 1);
    const tops = seen.map(() => 0);
    const cols = stack.map((s) => seen.map((d, k) => [tops[k], (tops[k] += s.at(d))]));
    const most = Math.max(1000, ...tops) * 1.06;
    const x = (i) => (i0 + i - a) * px;
    const y = (v) => 6 + HIGH - (v / most) * HIGH;
    area.setAttribute('width', W);
    area.setAttribute('height', HIGH + FOOT + 6);
    axis.setAttribute('height', HIGH + FOOT + 6);
    const raw = most / 5;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const tick = [1, 2, 5, 10].map((m) => m * mag).find((m) => m >= raw);
    let grid = '';
    let names = '';
    for (let v = 0; v <= most; v += tick) {
      grid += `<line x1="0" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="${v ? '#e7e7ef' : '#c2c4d2'}"/>`;
      names += `<text x="${LEFT - 6}" y="${y(v) + 4}" text-anchor="end">${v ? size(v).replace('.0', '') : '0'}</text>`;
    }
    axis.innerHTML = names;
    const shapes = cols.map((c, k) => {
      const up = c.map(([, t], i) => `${x(i).toFixed(1)},${y(t).toFixed(1)}`);
      const down = c.map(([b], i) => `${x(i).toFixed(1)},${y(b).toFixed(1)}`).reverse();
      return `<path d="M${up.join('L')}L${down.join('L')}Z" fill="${stack[k].color}"/><path d="M${up.join('L')}" fill="none" stroke="#fff" stroke-width="1.5"/>`;
    }).join('');
    // Dates: as many as there's room for, the last day always one of them.
    const every = [1, 2, 7, 14, 21, 28].find((n) => n * px >= 66) || 28;
    let dates = '';
    for (let i = N - 1; i >= i0; i -= every) {
      const X = (i - a) * px;
      if (X > W + 1 || X < 0) continue;
      const anchor = X < 20 ? 'start' : X > W - 20 ? 'end' : 'middle';
      dates += `<text x="${X.toFixed(1)}" y="${HIGH + 22}" text-anchor="${anchor}">${when(days[i].t)}</text>`;
    }
    const X = (picked - a) * px;
    const line = X >= -1 && X <= W + 1 ? `<line x1="${X}" x2="${X}" y1="6" y2="${HIGH + 6}" stroke="#1f2140" stroke-width="1.5"/>` : '';
    area.innerHTML = grid + shapes + dates + line;
  }

  // The day picked, in words and numbers: the key to the colours too.
  function list() {
    const d = days[picked];
    const total = sum(stack.map((s) => s.at(d)));
    $('.hist-now b').textContent = size(total);
    $('.hist-now span').textContent = `${picked === N - 1 ? 'now' : `on ${when(d.t, { month: 'long', day: 'numeric' })}`}${game ? '' : `, in ${Object.keys(d.games).length} games`}`;
    const rows = stack.flatMap((s) => (Array.isArray(s.small) && all ? s.small : [s]));
    const most = Math.max(1, ...rows.map((s) => s.at(d)));
    const ul = $('.hist-list');
    ul.replaceChildren(...rows.map((s) => {
      const li = document.createElement('li');
      const row = document.createElement(game ? 'div' : 'button');
      row.className = 'hist-row';
      const n = s.at(d);
      row.innerHTML = `<i style="background:${s.color}"></i><span></span><b>${n ? size(n) : '–'}</b><em><u style="width:${n ? Math.max(1, (n / most) * 100) : 0}%;background:${s.color}"></u></em>`;
      row.querySelector('span').textContent = s.name + (Array.isArray(s.small) ? ' ›' : '');
      if (!game) {
        row.onclick = () => {
          if (s.game) choose(s.game);
          else {
            all = true;
            list();
          }
        };
      }
      li.append(row);
      return li;
    }));
    $('.hist-note').textContent = game
      ? 'A file that several games use is shared out equally among them.'
      : 'Tap a game to see what it’s made of. Anything several games use is shared out equally among them.';
  }

  function choose(id) {
    game = id;
    $('#hist-game').value = id;
    stack = layers(days, game);
    draw();
    list();
  }

  function pick(i) {
    picked = Math.max(0, Math.min(N - 1, i));
    draw();
    list();
  }

  // (at: the day to keep at the right-hand edge.)
  function setSpan(n, at = N - 1) {
    span = n;
    right = at;
    was = wide();
    el.querySelectorAll('[data-span]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.span) === n)));
    $('.hist-wide').style.width = `${step() * (N - 1)}px`;
    scroll.scrollLeft = (at - across()) * step();
    draw();
  }

  $('#hist-game').onchange = (e) => choose(e.target.value);
  el.querySelectorAll('[data-span]').forEach((b) => {
    b.onclick = () => setSpan(Number(b.dataset.span), Math.min(N - 1, Math.max(picked, Math.min(Number(b.dataset.span), N) - 1)));
  });
  scroll.addEventListener('scroll', () => {
    if (wide() !== was) return; // (being resized: laid out again below)
    right = from() + across();
    draw();
  }, { passive: true });
  const dayAt = (e) => Math.round(from() + (e.clientX - scroll.getBoundingClientRect().left) / step());
  scroll.addEventListener('click', (e) => pick(dayAt(e)));
  scroll.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && !e.buttons && dayAt(e) !== picked) pick(dayAt(e));
  });
  scroll.addEventListener('keydown', (e) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    pick(picked + by);
    if (picked < from()) scroll.scrollLeft = picked * step();
    else if (picked > from() + across()) scroll.scrollLeft = (picked - across()) * step();
  });
  axis.setAttribute('width', LEFT); // (its room, before the rest is measured)
  setSpan(span);
  list();
  // Turned sideways: the same days still in sight.
  new ResizeObserver(() => wide() !== was && setSpan(span, right)).observe(scroll);
}
