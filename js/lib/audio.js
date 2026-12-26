// Synthesised sound effects (Web Audio), so the app ships no audio files and
// works offline. The context is created on the first user gesture, as mobile
// browsers require.
import { getSetting } from './settings.js';

let ac = null;
let master = null;
let noise = null;

export function unlockAudio() {
  // (iPhone: Web Audio counts as "ambient" sound unless told otherwise --
  // silenced by the ring/silent switch, so a game looked like it had no
  // sound at all. Play it as media, as the games are meant to be heard:
  // the spoken lines for little ones most of all.)
  try {
    if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback';
  } catch {
    // (Not allowed here: as it was.)
  }
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ac = new AC();
    master = ac.createGain();
    master.gain.value = 0.6;
    master.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  // Not running -- not started yet, or (iPhone) "interrupted" after the
  // phone was locked or the app put away: on again. And a moment of silence
  // started right here in the tap, which is what iOS waits for before it
  // lets any sound out.
  if (ac.state !== 'running') {
    try {
      ac.resume()?.catch?.(() => {});
      const src = ac.createBufferSource();
      src.buffer = ac.createBuffer(1, 1, ac.sampleRate);
      src.connect(ac.destination);
      src.start(0);
    } catch {
      // (Next tap, then.)
    }
  }
}

// Back to the app (the phone unlocked, say): the sound on again, if it's
// allowed without a tap -- else the next tap does it.
export function wakeAudio() {
  if (ac && ac.state !== 'running') ac.resume()?.catch?.(() => {});
}

function tone(type, f0, f1, dur, vol, at = 0, filter = 0) {
  const t = ac.currentTime + at;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let node = o;
  if (filter) {
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = filter;
    o.connect(f);
    node = f;
  }
  node.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

// A sad trombone: wah, wah, wah, waaah -- four notes sliding down, each one
// a brassy buzz (two detuned saws) through a filter that opens and shuts
// like a plunger mute, the last one long, with a wobble.
function trombone(vol = 0.16) {
  const notes = [[293.7, 0.42], [277.2, 0.42], [261.6, 0.42], [246.9, 1.25]];
  let t = ac.currentTime + 0.05;
  notes.forEach(([f, dur], k) => {
    const last = k === notes.length - 1;
    const out = ac.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.exponentialRampToValueAtTime(vol, t + 0.05);
    out.gain.setValueAtTime(vol, t + dur * 0.7);
    out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const mute = ac.createBiquadFilter();
    mute.type = 'lowpass';
    mute.Q.value = 6;
    // (Wah: shut, open, shut again.)
    mute.frequency.setValueAtTime(350, t);
    mute.frequency.exponentialRampToValueAtTime(1500, t + Math.min(0.18, dur * 0.4));
    mute.frequency.exponentialRampToValueAtTime(last ? 500 : 420, t + dur);
    mute.connect(out);
    out.connect(master);
    for (const detune of [-7, 7]) {
      const o = ac.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = detune;
      // (Each note slides in from a little above, and the last sags.)
      o.frequency.setValueAtTime(f * 1.04, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.07);
      if (last) o.frequency.exponentialRampToValueAtTime(f * 0.97, t + dur);
      if (last) {
        const lfo = ac.createOscillator();
        const depth = ac.createGain();
        lfo.frequency.value = 5.5;
        depth.gain.setValueAtTime(0, t);
        depth.gain.linearRampToValueAtTime(f * 0.03, t + 0.4);
        lfo.connect(depth);
        depth.connect(o.frequency);
        lfo.start(t);
        lfo.stop(t + dur + 0.05);
      }
      o.connect(mute);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
    t += dur + 0.06;
  });
}

// A burst of noise through a band-pass filter: a knock, a crack.
function knock(vol, dur, freq, q, at = 0) {
  const t = ac.currentTime + at;
  const src = ac.createBufferSource();
  src.buffer = noise;
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = q;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  // (Somewhere along the two seconds of noise, so no two sound the same.)
  src.start(t, Math.random() * 1.5);
  src.stop(t + dur);
}

function thump(vol, dur, cutoff, at = 0) {
  const t = ac.currentTime + at;
  const src = ac.createBufferSource();
  src.buffer = noise;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = cutoff;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t);
  src.stop(t + dur);
}

// A struck thing ringing: a sine at f, there at once (no fade in -- it's
// hit) and dying away over dur. (tone()'s 15 ms rise is too soft for that.)
function ping(f, dur, vol, at = 0, f1 = f) {
  const t = ac.currentTime + at;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = 'sine';
  o.frequency.setValueAtTime(f, t);
  if (f1 !== f) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.001);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// A tick of noise a few milliseconds long, high-passed: a sharp edge
// striking, a splinter breaking off.
function tick(vol, dur, freq, at = 0) {
  const t = ac.currentTime + at;
  const src = ac.createBufferSource();
  src.buffer = noise;
  const f = ac.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t, Math.random() * 1.5);
  src.stop(t + dur + 0.01);
}

// An axe biting into ice, in layers: the steel edge striking (a hard tick),
// the weight of the axe behind it (a short, falling thunk), the block
// ringing (a few inharmonic partials, as a struck solid has -- bright and
// brief, ice being stiff and brittle), and the ice crazing (splinters
// ticking off just after). Pitch and timing vary a little, so no two chops
// sound quite the same. big: the chunk breaking off, not just cracking.
function iceChop(big) {
  // (As loud as the other sounds: the hammer's hits, a win.)
  const v = 0.4 * (0.85 + Math.random() * 0.3);
  const f = (big ? 1150 : 1450) * (0.9 + Math.random() * 0.2);
  tick(0.55 * v, 0.008, 2500);
  ping(240 * (0.9 + Math.random() * 0.2), big ? 0.12 : 0.08, 0.5 * v, 0, 95);
  knock(0.4 * v, 0.05, 520, 1.4);
  [[1, 0.16, 0.16], [2.31, 0.1, 0.1], [4.2, 0.065, 0.07], [6.7, 0.045, 0.05]].forEach(([k, dur, vol]) => {
    ping(f * k, dur * (big ? 1.4 : 1), vol * v, 0.001);
  });
  const splinters = big ? 9 : 4;
  for (let k = 0; k < splinters; k++) {
    const at = 0.008 + Math.random() * (big ? 0.11 : 0.06);
    knock((0.5 - k * 0.035) * v, 0.004 + Math.random() * 0.005, 3000 + Math.random() * 3500, 1.3, at);
  }
}

// A car horn, as a real one sounds: two notes together a major third or so
// apart (a horn pair, high and low), each a buzzing diaphragm -- rich in
// harmonics, so a sawtooth and a square together -- pushed a little into
// distortion, its brassy middle brought up and the fizz above taken off.
// It's on at once and holds steady while it sounds (no fading away, like a
// bell), then stops. pitch: the two notes (Hz); dur: how long it sounds.
const HORNS = {
  car: { pitch: [415, 520], dur: 0.42, vol: 0.075 },
  truck: { pitch: [262, 330], dur: 0.5, vol: 0.085 },
};
HORNS.mail = HORNS.car;
HORNS.police = HORNS.car;
HORNS.garbage = HORNS.truck;
HORNS.mixer = HORNS.truck;
HORNS.fire = HORNS.truck;
function horn({ pitch, dur, vol }, at = 0) {
  const t = ac.currentTime + at;
  const shape = ac.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(2.2 * x);
  }
  shape.curve = curve;
  const body = ac.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = 1500;
  body.Q.value = 1.2;
  body.gain.value = 7;
  const top = ac.createBiquadFilter();
  top.type = 'lowpass';
  top.frequency.value = 3800;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.setValueAtTime(vol, t + dur - 0.04);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  shape.connect(body);
  body.connect(top);
  top.connect(g);
  g.connect(master);
  for (const f of pitch) {
    for (const [type, level] of [['sawtooth', 0.55], ['square', 0.3]]) {
      const o = ac.createOscillator();
      const lv = ac.createGain();
      o.type = type;
      // (A horn takes a moment to come up to pitch.)
      o.frequency.setValueAtTime(f * 0.94, t);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.03);
      o.detune.value = (Math.random() - 0.5) * 8;
      lv.gain.value = level;
      o.connect(lv);
      lv.connect(shape);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
  }
}

// A siren, as a real one sounds: one tone, never stopping, sliding up and
// down -- wee-ooo -- buzzy (a sawtooth and a square, a little distorted,
// the top taken off). The fire engine's wails, slow and deep, up and down
// once a cycle; the police car's goes wee-woo, wee-woo, twice as quick and
// higher. n cycles of 0.84 s; vol: how loud (1 the full siren).
const SIRENS = { fire: { lo: 620, hi: 1250, per: 1 }, police: { lo: 760, hi: 1480, per: 2 }, ambulance: { lo: 680, hi: 1380, per: 3 } };
function siren(kind, n = 1, vol = 1) {
  const spec = SIRENS[kind] || SIRENS.fire;
  const t = ac.currentTime;
  const dur = n * 0.84;
  const shape = ac.createWaveShaper();
  const curve = new Float32Array(512);
  for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(1.8 * ((i / (curve.length - 1)) * 2 - 1));
  shape.curve = curve;
  const top = ac.createBiquadFilter();
  top.type = 'lowpass';
  top.frequency.value = 3200;
  // (And no low rumble: the two buzzes beating together, distorted.)
  const low = ac.createBiquadFilter();
  low.type = 'highpass';
  low.frequency.value = 380;
  const g = ac.createGain();
  const peak = 0.09 * vol;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + 0.03);
  g.gain.setValueAtTime(peak, t + dur - 0.03);
  g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.01);
  shape.connect(low);
  low.connect(top);
  top.connect(g);
  g.connect(master);
  for (const [type, level, ratio] of [['sawtooth', 0.5, 1], ['square', 0.25, 1]]) {
    const o = ac.createOscillator();
    const lv = ac.createGain();
    o.type = type;
    lv.gain.value = level;
    // (Up, then down, each half of a cycle: a smooth swell, not a jump.)
    const half = 0.84 / spec.per / 2;
    o.frequency.setValueAtTime(spec.lo * ratio, t);
    for (let k = 0; k < n * spec.per; k++) {
      const at = t + k * half * 2;
      o.frequency.setValueAtTime(spec.lo * ratio, at);
      o.frequency.exponentialRampToValueAtTime(spec.hi * ratio, at + half);
      o.frequency.exponentialRampToValueAtTime(spec.lo * ratio, at + half * 2);
    }
    o.connect(lv);
    lv.connect(shape);
    o.start(t);
    o.stop(t + dur + 0.05);
  }
}

const SFX = {
  // Something going in the water: a little "ploop" for a small thing, a
  // proper splash (the slap, then the spray falling back) for a big one;
  // a heavy thing goes in with a deep "kerplunk".
  plop: ({ size = 0.6, heavy = false } = {}) => {
    const k = Math.max(0.25, Math.min(1.6, size));
    thump(0.5 * k, 0.25 + 0.5 * k, 900 + 600 * k);
    knock(0.22 * k, 0.12 + 0.2 * k, 3200, 0.8, 0.02);
    thump(0.18 * k, 0.5 * k, 5000, 0.12);
    tone('sine', heavy ? 240 : 520 / Math.sqrt(k), heavy ? 70 : 180 / Math.sqrt(k), 0.14 + 0.1 * k, 0.16 * Math.min(1, k));
    if (heavy) thump(0.5 * k, 0.5, 200);
  },
  // Two things knocking together: stone on stone a sharp clack, iron a
  // clang, wood a hollow knock, stone on wood a clonk, glass a clink.
  clack: ({ kind = 'stone', vol = 0.6 } = {}) => {
    if (kind === 'stone') {
      // (Rock on rock: a hard crack, a deep thud under it, and the knock
      // of the block itself ringing a moment.)
      knock(1.3 * vol, 0.07, 1500 + Math.random() * 500, 1.2);
      knock(0.7 * vol, 0.04, 3400, 2);
      thump(1.4 * vol, 0.3, 260);
      thump(0.9 * vol, 0.12, 900);
      tone('triangle', 190 + Math.random() * 40, 85, 0.2, 0.5 * vol);
    } else if (kind === 'iron') {
      knock(0.4 * vol, 0.06, 2600, 4);
      tone('triangle', 720 + Math.random() * 80, 700, 0.35, 0.12 * vol);
      thump(0.4 * vol, 0.08, 400);
    } else if (kind === 'glass') {
      knock(0.3 * vol, 0.04, 4200 + Math.random() * 1200, 6);
      tone('sine', 2400 + Math.random() * 600, 2300, 0.12, 0.05 * vol);
    } else if (kind === 'thud') {
      knock(0.7 * vol, 0.07, 900, 1.5);
      thump(1.1 * vol, 0.2, 320);
      tone('triangle', 150, 80, 0.14, 0.3 * vol);
    } else {
      knock(0.8 * vol, 0.08, 650 + Math.random() * 250, 3);
      thump(0.6 * vol, 0.1, 700);
    }
  },
  // Fireworks going off: a big boom you feel (a crack on top, a long low
  // rumble under it), then the rockets -- three whistles climbing, each
  // ending in its own smaller bang -- and a crackle of sparks dying away.
  bang: () => {
    knock(0.9, 0.12, 1800, 0.6);
    thump(1, 0.9, 220);
    thump(0.8, 1.4, 90);
    tone('sine', 95, 32, 0.9, 0.7);
    tone('triangle', 160, 50, 0.35, 0.35);
    [[0.18, 700, 2300], [0.34, 900, 2900], [0.52, 600, 2000]].forEach(([at, f0, f1]) => {
      tone('sine', f0, f1, 0.42, 0.09, at);
      tone('triangle', f0 * 1.01, f1 * 1.02, 0.42, 0.04, at);
      knock(0.5, 0.1, 1500, 0.7, at + 0.42);
      thump(0.5, 0.35, 260, at + 0.42);
    });
    for (let k = 0; k < 22; k++) knock(0.1 + Math.random() * 0.12, 0.035, 3000 + Math.random() * 4000, 4, 0.55 + k * 0.045 + Math.random() * 0.03);
  },
  tap: () => tone('sine', 660, 880, 0.08, 0.15),
  womp: () => trombone(),
  // (Pitched high enough for phone speakers, which can't play deep bass.)
  vroom: () => {
    tone('sawtooth', 130, 290, 0.3, 0.09, 0, 1700);
    tone('square', 65, 145, 0.3, 0.04, 0, 900);
  },
  bump: () => {
    thump(0.7, 0.12, 2200);
    tone('square', 300, 150, 0.12, 0.07, 0, 1600);
    tone('triangle', 620, 300, 0.07, 0.08);
  },
  // Leaves: a short rustle and a soft thud.
  hedge: () => {
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noise;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 3200;
    f.Q.value = 0.8;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t, Math.random());
    src.stop(t + 0.35);
    thump(0.4, 0.1, 1200);
  },
  // A granny's indignant "Hey!"
  granny: () => {
    tone('sawtooth', 820, 1020, 0.09, 0.06, 0.05, 2600);
    tone('sawtooth', 1020, 640, 0.22, 0.07, 0.14, 2600);
  },
  // A horn (see horn()): a car's, or -- kind 'garbage', 'mixer', 'fire' --
  // a truck's, deeper.
  honk: (kind) => horn(HORNS[kind] || HORNS.car),
  pop: () => tone('sine', 500, 1100, 0.12, 0.1),
  whoosh: () => {
    thump(0.25, 0.22, 2400);
    tone('sine', 420, 980, 0.18, 0.12);
  },
  lose: () => [392, 330, 262].forEach((f, k) => tone('triangle', f, f * 0.97, 0.3, 0.18, k * 0.16)),
  // Breakout: arcade-style square-wave blips.
  wall: () => tone('square', 480, 480, 0.045, 0.07, 0, 3000),
  paddle: () => tone('square', 240, 236, 0.07, 0.1, 0, 2400),
  // Higher rows ring higher, like the 1976 original. row: 0 (bottom) and up.
  brick: (row = 0) => tone('square', 520 + row * 70, 520 + row * 70, 0.06, 0.08, 0, 3500),
  steel: () => tone('square', 900, 880, 0.03, 0.06, 0, 4000),
  miss: () => tone('sawtooth', 440, 70, 0.6, 0.12, 0, 1200),
  // Lunar Lander
  explode: () => {
    thump(0.9, 1.6, 700);
    thump(0.5, 0.5, 3000);
    tone('sine', 110, 28, 1.4, 0.5);
  },
  alarm: () => {
    tone('square', 1046, 1046, 0.09, 0.05, 0, 3000);
    tone('square', 1046, 1046, 0.09, 0.05, 0.14, 3000);
  },
  contact: () => tone('sine', 1320, 1320, 0.12, 0.08),
  // Jigsaw: a piece clicking into place.
  snap: () => {
    thump(0.25, 0.05, 2500);
    tone('triangle', 880, 1320, 0.08, 0.12);
  },
  star: () => tone('triangle', 880, 1320, 0.25, 0.2),
  win: () => [523, 659, 784, 1047].forEach((f, k) => tone('triangle', f, f, 0.3, 0.2, k * 0.11)),
  // Night Driver
  crash: () => {
    thump(1, 0.9, 1800);
    thump(0.6, 0.35, 5000);
    tone('sawtooth', 160, 40, 0.6, 0.18, 0, 900);
  },
  screech: () => {
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noise;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2400;
    f.Q.value = 6;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + 0.7);
  },
  splash: () => {
    thump(0.7, 1.2, 1200);
    thump(0.3, 0.8, 6000);
  },
  // Water Lab: water glugging from one glass into another, and a glass clink.
  pour: (dur = 0.8) => {
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = 3;
    // Glugs: the pitch wobbles, rising as the glass fills.
    f.frequency.setValueAtTime(500, t);
    for (let k = 0, x = t; x < t + dur; k++, x += 0.11) f.frequency.setValueAtTime(500 + 500 * ((x - t) / dur) + (k % 2) * 260, x);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.5, t + 0.06);
    g.gain.setValueAtTime(0.5, t + Math.max(0.07, dur - 0.12));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  },
  clink: () => {
    tone('sine', 2650, 2650, 0.25, 0.06);
    tone('sine', 3980, 3980, 0.18, 0.035);
  },
  // Benji's Town: a recycling bin tipped into the truck -- cans tumbling
  // in, one after another (a tin's clatter: short, not quite in tune), and
  // the rustle of paper going in with them.
  cans: () => {
    [0, 0.07, 0.13, 0.22, 0.3, 0.41, 0.5].forEach((at, k) => {
      const f = 1350 + ((k * 437) % 900);
      tone('triangle', f, f * 0.96, 0.07, 0.05, at);
      tone('sine', f * 2.37, f * 2.3, 0.05, 0.025, at);
    });
    for (const at of [0.02, 0.18, 0.34]) thump(0.07, 0.22, 7000, at);
  },
  // ... and a bin of trash bags: a soft, heavy thud or two.
  bags: () => {
    thump(0.5, 0.22, 500);
    thump(0.3, 0.18, 380, 0.16);
  },
  // Elevator: a lift arriving (the classic two-tone chime), and someone
  // stepping out where they wanted to be.
  ding: () => {
    tone('sine', 1319, 1319, 0.5, 0.09);
    tone('sine', 1047, 1047, 0.8, 0.09, 0.18);
  },
  drop: () => tone('triangle', 660, 990, 0.09, 0.05),
  // ...and a tap it can't take: a short, low buzz.
  buzz: () => {
    tone('sawtooth', 110, 104, 0.2, 0.09, 0, 900);
    tone('square', 116, 110, 0.2, 0.05, 0, 900);
  },
  // Morse Rain: a tile landing on the board (a soft wooden knock), and one
  // cleared.
  tile: () => thump(0.18, 0.06, 900),
  // A fire engine's siren: two tones, high and low, round a few times.
  // A siren starting up: three times round, loud (kind 'police': its
  // quicker wee-woo; anything else, the fire engine's long wail).
  siren: (kind) => siren(kind, 3, 1),
  // The siren as it goes along: once round (0.84 s, so one call after
  // another runs on without a break), quieter.
  wail: (kind) => siren(kind, 1, 0.55),
  // The hose: a rush of water, swelling and dying away.
  spray: (dur = 3) => {
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2400;
    f.Q.value = 0.6;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.32, t + 0.25);
    g.gain.setValueAtTime(0.32, t + dur - 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(t);
    src.stop(t + dur + 0.05);
  },
  // Flames: crackles and pops, here and there.
  crackle: (dur = 1.6) => {
    for (let k = 0; k < dur * 14; k++) {
      const at = Math.random() * dur;
      knock(0.35 + Math.random() * 0.5, 0.02 + Math.random() * 0.03, 1200 + Math.random() * 3000, 1.5, at);
    }
    thump(0.25, 0.5, 500);
  },
  // Hammering: hits (n of them, a steady beat with a little give), each a
  // sharp crack, the knock of the wood and the ring of the nail.
  hammer: (n = 4) => {
    for (let k = 0; k < n; k++) {
      const at = k * 0.34 + Math.random() * 0.04;
      const v = 0.8 + Math.random() * 0.25;
      knock(0.9 * v, 0.035, 3200, 1.1, at);
      knock(0.75 * v, 0.09, 650 + Math.random() * 120, 2.5, at);
      tone('triangle', 2350, 2250, 0.16, 0.05 * v, at);
      tone('sine', 3900, 3800, 0.08, 0.025 * v, at);
    }
  },
  pop: () => tone('triangle', 1200, 1800, 0.07, 0.07),
  checkpoint: () => [784, 988, 1175].forEach((f, k) => tone('square', f, f, 0.12, 0.06, k * 0.09, 4000)),
  // Trial Bike: a flip landed (a quick rising fanfare), a flare bursting
  // over the finish (a soft whoosh, then a crackle of sparks), and a cow.
  flip: () => {
    tone('square', 659, 659, 0.12, 0.07, 0, 3500);
    tone('square', 988, 988, 0.34, 0.08, 0.11, 3500);
    tone('triangle', 1976, 1976, 0.3, 0.06, 0.11);
  },
  flare: () => {
    thump(0.3, 0.6, 900);
    for (let k = 0; k < 7; k++) tone('square', 1800 + Math.random() * 2400, 1500, 0.03, 0.03, 0.12 + k * 0.07 + Math.random() * 0.04, 6000);
  },
  moo: () => {
    tone('sawtooth', 150, 112, 0.7, 0.1, 0, 700);
    tone('sawtooth', 300, 220, 0.7, 0.04, 0.03, 1100);
  },
  // Crystal Cave: the catapult let go (a low pluck with a snap on top),
  // crystals shattering (a bright, glassy burst -- n of them, grander the
  // more there are, up to ten), one landing whole (a dull tick), the roof
  // caving in (a low, rolling rumble), and the cart full, a power-up paid
  // for (a rising two-note chime with a sparkle).
  twang: () => {
    tone('triangle', 220, 160, 0.12, 0.12);
    tone('sine', 1400, 1100, 0.04, 0.03);
  },
  shatter: (n = 3) => {
    const m = Math.min(10, Math.max(1, n)) / 10;
    knock(0.3 + 0.2 * m, 0.08, 4000, 1.2);
    [1500, 2200, 1850, 2900].forEach((f, k) => {
      const hz = f * (1 + 0.25 * m);
      tone(k % 2 ? 'triangle' : 'sine', hz, hz * 0.92, 0.09, 0.05 + 0.04 * m, k * 0.04);
    });
  },
  // Huff & Puff: the wolf blowing (breath, swelling and dying away: noise
  // through a filter that opens and shuts), his foot coming down, and a piece
  // of wood that's nearly had enough.
  blow: (dur = 1.7) => {
    const t = ac.currentTime;
    for (const [type, f0, f1, vol] of [['bandpass', 300, 900, 0.5], ['highpass', 1500, 2600, 0.07]]) {
      const src = ac.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = ac.createBiquadFilter();
      f.type = type;
      f.Q.value = type === 'bandpass' ? 0.9 : 0.5;
      f.frequency.setValueAtTime(f0, t);
      f.frequency.linearRampToValueAtTime(f1, t + dur * 0.4);
      f.frequency.linearRampToValueAtTime(f0, t + dur);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
      g.gain.setValueAtTime(vol, t + dur * 0.8);
      g.gain.linearRampToValueAtTime(0.0001, t + dur);
      src.connect(f);
      f.connect(g);
      g.connect(master);
      src.start(t, Math.random());
      src.stop(t + dur + 0.02);
    }
  },
  stomp: () => {
    thump(0.9, 0.35, 160);
    ping(70, 0.3, 0.5, 0, 38);
  },
  creak: () => {
    for (let k = 0; k < 4; k++) tone('sawtooth', 150 + Math.random() * 60, 120 + Math.random() * 40, 0.035, 0.05, k * (0.035 + Math.random() * 0.02), 900);
  },
  stick: () => knock(0.15, 0.04, 900, 2),
  // The Chopping Game's celebration, the surprise free: like a pane of glass
  // breaking (a bright crash) and its pieces tinkling down for a second and
  // a half, thick and fast at first, then fewer and quieter -- each a click
  // and its own few partials, as a little piece of glass rings.
  glassfall: () => {
    tick(0.17, 0.28, 2800);
    knock(0.15, 0.22, 2200, 0.7);
    knock(0.12, 0.12, 5200, 1.2, 0.01);
    for (let k = 0; k < 30; k++) {
      const u = Math.random() ** 1.6;
      const at = 0.03 + u * 1.6;
      const f = 2400 + Math.random() * 4600;
      const vol = 0.05 * (1 - u * 0.75) * (0.6 + Math.random() * 0.4);
      knock(vol * 2.5, 0.004, Math.min(9000, f * 1.4), 1.5, at);
      ping(f, 0.05 + Math.random() * 0.07, vol, at);
      ping(f * 2.76, 0.035, vol * 0.45, at);
      if (Math.random() < 0.4) ping(f * 5.4, 0.02, vol * 0.25, at);
    }
  },
  // The Chopping Game: the axe into the ice (see iceChop), and a chunk
  // chopped through -- a heavier chop, the crack running right through it
  // (a falling crunch), and its pieces landing on more ice, tinkling.
  chop: () => iceChop(false),
  icebreak: () => {
    iceChop(true);
    knock(0.14, 0.14, 1800, 0.9, 0.01);
    // (Each piece a little ice of its own: a click, and two partials.)
    for (let k = 0; k < 6; k++) {
      const at = 0.16 + k * 0.05 + Math.random() * 0.05;
      const f = 2600 + Math.random() * 3000;
      const vol = 0.026 - k * 0.003;
      knock(vol * 3, 0.004, f * 1.5, 1.5, at);
      ping(f, 0.05 + Math.random() * 0.04, vol, at);
      ping(f * 2.7, 0.03, vol * 0.5, at);
    }
  },
  rumble: () => {
    [0, 0.22, 0.48].forEach((at, k) => thump(0.5 - k * 0.1, 0.4, 600 - k * 150, at));
    tone('sawtooth', 60, 40, 0.8, 0.08, 0, 300);
  },
  cartfull: () => {
    tone('triangle', 784, 784, 0.18, 0.12);
    tone('triangle', 1175, 1175, 0.18, 0.12, 0.12);
    tone('sine', 2400, 2400, 0.2, 0.03, 0.14);
  },
};

// Continuous sounds that play while a control is held (engine rumble,
// thruster hiss). setLoop(name, true/false) starts/stops them.
const LOOPS = {
  engine: { type: 'lowpass', freq: 340, vol: 0.35 },
  rcs: { type: 'highpass', freq: 2600, vol: 0.05 },
  // A car engine: buzzy oscillators whose pitch follows loopLevel().
  motor: { osc: true, vol: 0.09 },
  // Night Driver's tyres: a squeal (a steady, slightly gritty screech whose
  // pitch climbs a little as the slide gets harder) and the brakes
  // chattering at their limit (a low judder, pulsing 17 times a second).
  // Their loudness follows loopLevel().
  squeal: { type: 'bandpass', freq: 2400, q: 4, vol: 0.32, level: true, tone: 1050, toneVol: 0.7 },
  chatter: { type: 'lowpass', freq: 520, vol: 0.9, level: true, pulse: 17 },
};
const playing = {};

// Set a looping sound's level, 0..1 (for the motor: revs).
export function loopLevel(name, value) {
  const cur = playing[name];
  if (!cur) return;
  const t = ac.currentTime;
  if (!cur.oscs) {
    // A noise loop: its loudness (and a squeal's pitch, rising gently).
    const spec = LOOPS[name];
    if (spec?.level) cur.g.gain.setTargetAtTime(Math.max(0.0001, spec.vol * value), t, 0.04);
    if (cur.voice) cur.voice.frequency.setTargetAtTime(spec.tone * (0.94 + 0.1 * value), t, 0.25);
    return;
  }
  const hz = 38 + value * 120;
  cur.oscs[0].frequency.setTargetAtTime(hz, t, 0.05);
  cur.oscs[1].frequency.setTargetAtTime(hz * 1.503, t, 0.05);
  cur.filter.frequency.setTargetAtTime(300 + value * 1400, t, 0.05);
}

function startMotor(spec) {
  const t = ac.currentTime;
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = 400;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(spec.vol, t + 0.15);
  const oscs = ['sawtooth', 'square'].map((type, k) => {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = k ? 57 : 38;
    const og = ac.createGain();
    og.gain.value = k ? 0.4 : 1;
    o.connect(og);
    og.connect(f);
    o.start(t);
    return o;
  });
  f.connect(g);
  g.connect(master);
  return { oscs, filter: f, g, src: { stop: (at) => oscs.forEach((o) => o.stop(at)) } };
}

export function setLoop(name, on) {
  if (!ac || !getSetting('sound')) on = false;
  const cur = playing[name];
  if (on && !cur && LOOPS[name]?.osc) {
    playing[name] = startMotor(LOOPS[name]);
  } else if (on && !cur) {
    const spec = LOOPS[name];
    const t = ac.currentTime;
    const src = ac.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    src.loopStart = Math.random();
    const f = ac.createBiquadFilter();
    f.type = spec.type;
    f.frequency.value = spec.freq;
    if (spec.q) f.Q.value = spec.q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    // Level-driven loops start silent; loopLevel() brings them up.
    if (!spec.level) g.gain.exponentialRampToValueAtTime(spec.vol, t + 0.06);
    src.connect(f);
    let out = f;
    const lfos = [];
    let voice = null;
    if (spec.tone) {
      // A screech: a buzzy tone, filtered to a bright squeak, under the noise.
      voice = ac.createOscillator();
      voice.type = 'sawtooth';
      voice.frequency.value = spec.tone;
      const vf = ac.createBiquadFilter();
      vf.type = 'bandpass';
      vf.frequency.value = spec.tone * 2;
      vf.Q.value = 2;
      const vg = ac.createGain();
      vg.gain.value = spec.toneVol;
      voice.connect(vf);
      vf.connect(vg);
      vg.connect(g);
      lfos.push(voice);
    }
    if (spec.pulse) {
      // Chatter: the sound pulses on and off.
      const am = ac.createGain();
      am.gain.value = 0.5;
      const lfo = ac.createOscillator();
      lfo.type = 'square';
      lfo.frequency.value = spec.pulse;
      const depth = ac.createGain();
      depth.gain.value = 0.5;
      lfo.connect(depth);
      depth.connect(am.gain);
      f.connect(am);
      out = am;
      lfos.push(lfo);
    }
    out.connect(g);
    g.connect(master);
    src.start(t, Math.random());
    lfos.forEach((o) => o.start(t));
    playing[name] = { src: { stop: (at) => [src, ...lfos].forEach((o) => o.stop(at)) }, g, voice };
  } else if (!on && cur) {
    const t = ac.currentTime;
    cur.g.gain.cancelScheduledValues(t);
    cur.g.gain.setValueAtTime(Math.max(0.0001, cur.g.gain.value), t);
    cur.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    cur.src.stop(t + 0.15);
    delete playing[name];
  }
}

export function stopLoops() {
  for (const name of Object.keys(playing)) setLoop(name, false);
  for (const stop of [...clipsPlaying]) stop();
  stopMusic();
}

// Recorded clips: fetched and decoded once, played through the same volume
// as everything else.
const clips = new Map(); // url -> Promise<AudioBuffer | null>
const clipsPlaying = new Set();

export function loadClip(url) {
  if (!ac) return Promise.resolve(null);
  if (!clips.has(url)) {
    clips.set(url, fetch(url)
      .then((r) => r.arrayBuffer())
      .then((data) => new Promise((ok, fail) => ac.decodeAudioData(data, ok, fail)))
      .catch(() => {
        clips.delete(url);
        return null;
      }));
  }
  return clips.get(url);
}

// How many clips are playing (for the tests).
export function clipCount() {
  return clipsPlaying.size;
}

// Starts a clip (once it's loaded) and returns a function that stops it,
// with a quick fade, whenever you like.
export function playClip(url, vol = 0.9) {
  let src = null;
  let g = null;
  let done = false;
  const stop = () => {
    if (done) return;
    done = true;
    clipsPlaying.delete(stop);
    if (!src) return;
    const t = ac.currentTime;
    g.gain.setValueAtTime(g.gain.value, t);
    g.gain.linearRampToValueAtTime(0, t + 0.25);
    src.stop(t + 0.3);
  };
  if (!ac || !getSetting('sound')) return stop;
  clipsPlaying.add(stop);
  loadClip(url).then((buf) => {
    if (!buf || done) return;
    src = ac.createBufferSource();
    src.buffer = buf;
    g = ac.createGain();
    g.gain.value = vol;
    src.connect(g);
    g.connect(master);
    src.onended = () => {
      done = true;
      clipsPlaying.delete(stop);
    };
    src.start();
  });
  return stop;
}

// Morse code: a pure tone keyed on and off (with a few milliseconds' rise
// and fall, so it doesn't click), starting `at` seconds from now; unit is
// the length of a dit. Returns false if there's no sound to be had.
export function playMorse(code, { at = 0, unit = 0.06, freq = 600, vol = 0.45 } = {}) {
  if (!getSetting('sound') || !ac) return false;
  try {
    const t0 = ac.currentTime + 0.02 + at;
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    let t = t0;
    for (const s of code) {
      const d = (s === '.' ? 1 : 3) * unit;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.005);
      g.gain.setValueAtTime(vol, t + d - 0.005);
      g.gain.linearRampToValueAtTime(0, t + d);
      t += d + unit;
    }
    o.connect(g);
    g.connect(master);
    o.start(t0);
    o.stop(t + 0.05);
    return true;
  } catch {
    return false;
  }
}

// A sidetone: the tone of your own key, on while you hold it down.
let side = null;
export function sidetone(on, { freq = 600, vol = 0.4 } = {}) {
  if (!ac || (on && !getSetting('sound'))) return;
  try {
    if (!side) {
      const o = ac.createOscillator();
      const g = ac.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.value = 0;
      o.connect(g);
      g.connect(master);
      o.start();
      side = { o, g };
    }
    const t = ac.currentTime;
    side.g.gain.cancelScheduledValues(t);
    side.g.gain.setValueAtTime(side.g.gain.value, t);
    side.g.gain.linearRampToValueAtTime(on ? vol : 0, t + 0.005);
  } catch {
    // Never let audio problems break the game.
  }
}

// One sound effect played into a recording instead of the speakers (for
// the tests, and for hearing a sound change): an AudioBuffer of secs.
export function renderSfx(name, arg, secs = 0.8, rate = 44100) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const saved = [ac, master, noise];
  const off = new Offline(1, Math.round(secs * rate), rate);
  try {
    ac = off;
    master = off.createGain();
    master.gain.value = 0.6;
    master.connect(off.destination);
    noise = off.createBuffer(1, rate * 2, rate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    SFX[name](arg);
  } finally {
    [ac, master, noise] = saved;
  }
  return off.startRendering();
}

export function sfx(name, arg) {
  if (!getSetting('sound') || !ac || !SFX[name]) return;
  try {
    SFX[name](arg);
  } catch {
    // Never let audio problems break the game.
  }
}

// ------------------------------------------------------------------ music
// Background music, synthesised like everything else. Three tunes so far:
// "muzak", lift music -- a gentle bossa nova in C: electric piano chords,
// a walking bass, a vibraphone melody and a soft shaker, round and round --
// "calliope", a fairground waltz on steam whistles, and "hornpipe", a sea
// shanty on a squeezebox (below).

const MUZAK = {
  bpm: 104,
  // Eight bars of chords (MIDI notes, voiced close), two per bar.
  chords: [
    [[53, 57, 60, 64], [53, 57, 60, 64]], // Fmaj7
    [[52, 55, 59, 62], [57, 61, 64, 67]], // Em7, A7
    [[50, 53, 57, 60], [50, 53, 57, 60]], // Dm7
    [[55, 59, 62, 65], [55, 59, 62, 65]], // G7
    [[48, 52, 55, 59], [48, 52, 55, 59]], // Cmaj7
    [[57, 60, 64, 67], [57, 60, 64, 67]], // Am7
    [[50, 53, 57, 60], [55, 59, 62, 65]], // Dm7, G7
    [[48, 52, 55, 59], [55, 59, 62, 65]], // Cmaj7, G7
  ],
  bass: [41, 40, 38, 43, 36, 45, 38, 36], // roots, bar by bar (an octave down)
  bass2: [null, 45, null, null, null, null, 43, 43], // the chord change mid-bar
  // The tune: [beat (from the top, in eighths), MIDI note, length in eighths].
  melody: [
    [0, 76, 3], [3, 77, 1], [4, 76, 2], [6, 72, 2],
    [8, 74, 4], [12, 73, 2], [14, 74, 2],
    [16, 77, 3], [19, 76, 1], [20, 74, 2], [22, 72, 2],
    [24, 71, 4], [28, 74, 4],
    [32, 79, 3], [35, 77, 1], [36, 76, 2], [38, 74, 2],
    [40, 76, 4], [44, 72, 4],
    [48, 74, 3], [51, 76, 1], [52, 77, 2], [54, 71, 2],
    [56, 72, 6],
  ],
};

let music = null;

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

function musicVoice(out, type, freq, at, dur, vol, { attack = 0.01, release = 0.4, cutoff = 0, trem = 0 } = {}) {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + attack);
  g.gain.setTargetAtTime(vol * 0.5, at + attack, dur * 0.6);
  g.gain.setTargetAtTime(0.0001, at + dur, release / 3);
  let node = o;
  if (cutoff) {
    const f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    o.connect(f);
    node = f;
  }
  if (trem) {
    // A vibraphone's motor: the loudness wobbles.
    const t = ac.createGain();
    const lfo = ac.createOscillator();
    const depth = ac.createGain();
    lfo.frequency.value = trem;
    depth.gain.value = 0.35;
    t.gain.value = 0.65;
    lfo.connect(depth);
    depth.connect(t.gain);
    node.connect(t);
    node = t;
    lfo.start(at);
    lfo.stop(at + dur + release + 0.1);
  }
  node.connect(g);
  g.connect(out);
  o.start(at);
  o.stop(at + dur + release + 0.1);
}

function musicNoise(out, at, dur, vol, freq, type = 'highpass') {
  const src = ac.createBufferSource();
  src.buffer = noise;
  const f = ac.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = ac.createGain();
  g.gain.setValueAtTime(vol, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  src.connect(f);
  f.connect(g);
  g.connect(out);
  src.start(at, Math.random());
  src.stop(at + dur + 0.02);
}

// One eighth-note step of the tune, starting at time `at`.
function muzakStep(out, step, at, e) {
  const bar = Math.floor(step / 8) % 8;
  const inBar = step % 8;
  const half = inBar < 4 ? 0 : 1;
  // Electric piano: the bossa rhythm, on the "and"s.
  if ([0, 3, 6].includes(inBar)) {
    const chord = MUZAK.chords[bar][half];
    chord.forEach((m, k) => {
      musicVoice(out, 'sine', hz(m), at + k * 0.008, e * 1.6, 0.05, { attack: 0.006, release: 0.5 });
      musicVoice(out, 'triangle', hz(m) * 2, at + k * 0.008, e * 0.7, 0.012, { attack: 0.004, release: 0.2, cutoff: 2500 });
    });
  }
  // Bass: root on the one, fifth on the three (or the next chord's root).
  if (inBar === 0) musicVoice(out, 'triangle', hz(MUZAK.bass[bar]), at, e * 2.6, 0.22, { attack: 0.01, release: 0.2, cutoff: 600 });
  if (inBar === 3) musicVoice(out, 'triangle', hz(MUZAK.bass[bar] + 7), at, e * 0.9, 0.14, { release: 0.1, cutoff: 600 });
  if (inBar === 4) {
    const m = MUZAK.bass2[bar] ?? MUZAK.bass[bar] + 7;
    musicVoice(out, 'triangle', hz(m), at, e * 2.6, 0.2, { attack: 0.01, release: 0.2, cutoff: 600 });
  }
  // Vibes: the tune.
  for (const [b, m, len] of MUZAK.melody) {
    if (b === step % 64) musicVoice(out, 'sine', hz(m), at, e * len, 0.07, { attack: 0.005, release: 0.9, trem: 5.5 });
  }
  // Shaker on every eighth (accented on the beat), rim on the clave.
  musicNoise(out, at, 0.06, inBar % 2 ? 0.02 : 0.035, 6000);
  if ([0, 3, 6].includes(inBar) && bar % 2 === 0) musicNoise(out, at, 0.04, 0.05, 1800, 'bandpass');
}

// "calliope": an oom-pah-pah waltz in C (written for the arcade) on a
// steam calliope -- breathy, wobbly whistles a little out of true, a
// low pipe on the one and chords on the two and three, a bass drum.
const CALLIOPE = {
  bpm: 168, // a brisk waltz: three to the bar, in eighths six
  // Sixteen bars: the chord of each bar, and the low pipe's two notes.
  chords: 'C C G G G G C C C C F F C G C C'.split(' '),
  voicing: { C: [60, 64, 67], G: [59, 62, 65, 67], F: [60, 65, 69] },
  bass: { C: [48, 43], G: [43, 38], F: [41, 48] },
  // The tune: [bar, eighth in the bar, MIDI note, length in eighths].
  melody: [
    [0, 0, 67, 2], [0, 2, 72, 2], [0, 4, 76, 2],
    [1, 0, 79, 4], [1, 4, 78, 2],
    [2, 0, 77, 4], [2, 4, 74, 2],
    [3, 0, 71, 2], [3, 2, 74, 2], [3, 4, 77, 2],
    [4, 0, 81, 4], [4, 4, 80, 2],
    [5, 0, 79, 4], [5, 4, 77, 2],
    [6, 0, 76, 2], [6, 2, 79, 2], [6, 4, 76, 2],
    [7, 0, 72, 6],
    [8, 0, 67, 2], [8, 2, 72, 2], [8, 4, 76, 2],
    [9, 0, 79, 2], [9, 2, 84, 4],
    [10, 0, 81, 4], [10, 4, 77, 2],
    [11, 0, 84, 2], [11, 2, 81, 2], [11, 4, 77, 2],
    [12, 0, 76, 4], [12, 4, 79, 2],
    [13, 0, 74, 2], [13, 2, 77, 2], [13, 4, 71, 2],
    [14, 0, 72, 2], [14, 2, 76, 2], [14, 4, 79, 2],
    [15, 0, 84, 4],
  ],
};

// One steam whistle: a reedy square and a pure sine a hair apart, wobbling
// (the steam pressure), with a puff of breath as it speaks.
function whistle(out, freq, at, dur, vol) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.025);
  g.gain.setTargetAtTime(vol * 0.8, at + 0.03, 0.2);
  g.gain.setTargetAtTime(0.0001, at + dur, 0.05);
  const f = ac.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = Math.min(5000, freq * 5);
  f.connect(g);
  g.connect(out);
  const lfo = ac.createOscillator();
  const depth = ac.createGain();
  lfo.frequency.value = 5.5 + Math.random();
  depth.gain.value = freq * 0.009;
  lfo.connect(depth);
  const end = at + dur + 0.3;
  [['square', 1, 0.35], ['sine', 1.003, 1]].forEach(([type, k, v]) => {
    const o = ac.createOscillator();
    const ov = ac.createGain();
    o.type = type;
    o.frequency.value = freq * k;
    depth.connect(o.frequency);
    ov.gain.value = v;
    o.connect(ov);
    ov.connect(f);
    o.start(at);
    o.stop(end);
  });
  lfo.start(at);
  lfo.stop(end);
  musicNoise(out, at, 0.08, vol * 0.25, freq * 2, 'bandpass');
}

function calliopeStep(out, step, at, e) {
  const bar = Math.floor(step / 6) % 16;
  const inBar = step % 6;
  const chord = CALLIOPE.chords[bar];
  // Oom (the low pipe, and a soft drum) ...
  if (inBar === 0) {
    whistle(out, hz(CALLIOPE.bass[chord][Math.floor(step / 6) % 2]), at, e * 1.6, 0.09);
    musicVoice(out, 'sine', 70, at, 0.12, 0.25, { attack: 0.003, release: 0.15 });
  }
  // ... pah, pah.
  if (inBar === 2 || inBar === 4) {
    CALLIOPE.voicing[chord].forEach((m) => whistle(out, hz(m), at, e * 0.9, 0.022));
  }
  for (const [b, k, m, len] of CALLIOPE.melody) {
    if (b === bar && k === inBar) whistle(out, hz(m), at, e * len * 0.92, 0.075);
  }
}

// "hornpipe" (Mad Fish): a jaunty sea-shanty-ish tune in G, written for the
// arcade -- a squeezebox (two reedy voices a shade apart, with a bellows
// wobble) on the tune, a tuba on the one and three, the squeezebox's
// chords on the off-beats, and a tambourine shake.
const HORNPIPE = {
  bpm: 132,
  // Sixteen bars of 4/4 in eighths: the chord of each bar.
  chords: 'G G C G G G D D G G C C G D G G'.split(' '),
  voicing: { G: [55, 59, 62], C: [55, 60, 64], D: [54, 57, 62] },
  bass: { G: [43, 38], C: [36, 43], D: [38, 45] },
  // The tune: [bar, eighth in the bar, MIDI note, length in eighths].
  melody: [
    [0, 0, 67, 1], [0, 1, 71, 1], [0, 2, 74, 2], [0, 4, 71, 1], [0, 5, 74, 1], [0, 6, 79, 2],
    [1, 0, 78, 1], [1, 1, 76, 1], [1, 2, 74, 2], [1, 4, 71, 2], [1, 6, 67, 2],
    [2, 0, 72, 1], [2, 1, 76, 1], [2, 2, 79, 2], [2, 4, 76, 1], [2, 5, 72, 1], [2, 6, 76, 2],
    [3, 0, 74, 3], [3, 3, 72, 1], [3, 4, 71, 2], [3, 6, 69, 2],
    [4, 0, 67, 1], [4, 1, 71, 1], [4, 2, 74, 2], [4, 4, 71, 1], [4, 5, 74, 1], [4, 6, 79, 2],
    [5, 0, 81, 2], [5, 2, 79, 1], [5, 3, 78, 1], [5, 4, 79, 2], [5, 6, 74, 2],
    [6, 0, 76, 1], [6, 1, 74, 1], [6, 2, 72, 1], [6, 3, 71, 1], [6, 4, 69, 2], [6, 6, 66, 2],
    [7, 0, 69, 4], [7, 4, 62, 2], [7, 6, 66, 2],
    [8, 0, 67, 2], [8, 2, 74, 1], [8, 3, 74, 1], [8, 4, 74, 2], [8, 6, 71, 2],
    [9, 0, 72, 1], [9, 1, 71, 1], [9, 2, 69, 2], [9, 4, 67, 2], [9, 6, 71, 2],
    [10, 0, 72, 2], [10, 2, 79, 1], [10, 3, 79, 1], [10, 4, 79, 2], [10, 6, 76, 2],
    [11, 0, 77, 1], [11, 1, 76, 1], [11, 2, 74, 2], [11, 4, 72, 2], [11, 6, 76, 2],
    [12, 0, 74, 1], [12, 1, 76, 1], [12, 2, 74, 1], [12, 3, 71, 1], [12, 4, 67, 2], [12, 6, 71, 2],
    [13, 0, 69, 1], [13, 1, 71, 1], [13, 2, 72, 2], [13, 4, 66, 2], [13, 6, 69, 2],
    [14, 0, 67, 2], [14, 2, 71, 2], [14, 4, 74, 2], [14, 6, 78, 2],
    [15, 0, 79, 4],
  ],
};

// A squeezebox note: two reedy voices a shade apart, the bellows wobbling.
function reed(out, freq, at, dur, vol) {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, at);
  g.gain.linearRampToValueAtTime(vol, at + 0.02);
  g.gain.setTargetAtTime(vol * 0.85, at + 0.03, 0.15);
  g.gain.setTargetAtTime(0.0001, at + dur, 0.04);
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = Math.min(4000, freq * 3);
  f.Q.value = 0.7;
  f.connect(g);
  g.connect(out);
  const end = at + dur + 0.25;
  for (const [type, k] of [['sawtooth', 1], ['square', 1.006]]) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.value = freq * k;
    const ov = ac.createGain();
    ov.gain.value = type === 'square' ? 0.5 : 0.7;
    o.connect(ov);
    ov.connect(f);
    o.start(at);
    o.stop(end);
  }
}

function hornpipeStep(out, step, at, e) {
  const bar = Math.floor(step / 8) % 16;
  const inBar = step % 8;
  const chord = HORNPIPE.chords[bar];
  // Tuba on the one and three ...
  if (inBar === 0 || inBar === 4) {
    musicVoice(out, 'triangle', hz(HORNPIPE.bass[chord][inBar / 4]), at, e * 1.5, 0.24, { attack: 0.01, release: 0.12, cutoff: 500 });
  }
  // ... the squeezebox's chords on the off-beats.
  if (inBar === 2 || inBar === 6) HORNPIPE.voicing[chord].forEach((m) => reed(out, hz(m), at, e * 0.8, 0.012));
  for (const [b, k, m, len] of HORNPIPE.melody) {
    if (b === bar && k === inBar) reed(out, hz(m), at, e * len * 0.9, 0.05);
  }
  // Tambourine.
  musicNoise(out, at, 0.05, inBar % 2 ? 0.012 : 0.028, 7000);
  if (inBar === 2 || inBar === 6) musicNoise(out, at, 0.12, 0.03, 5500);
}

// (steps: eighths to go round once -- after that the tune repeats exactly.)
const TUNES = {
  muzak: { bpm: MUZAK.bpm, swing: 0.12, step: muzakStep, steps: 64 },
  calliope: { bpm: CALLIOPE.bpm, swing: 0, step: calliopeStep, steps: 96 },
  hornpipe: { bpm: HORNPIPE.bpm, swing: 0.18, step: hornpipeStep, steps: 128 },
};

// Background music: the tune, once round, played into a recording (the
// first time it's wanted) and then that looped. Playing a recording is the
// audio system's own work, off the page's thread: a busy page -- a 3D round
// with the physics, a pause to tidy up memory -- can't hold up the notes.
// (They used to be made as they went, a little way ahead, by the page: on a
// phone, after a while, the music stuttered.)
const loops = new Map(); // name -> Promise<AudioBuffer | null>
const LOOP_RATE = 32000;
const TAIL = 2; // seconds for the last notes to die away (wrapped round to the start)

export function musicLoop(name) {
  if (!ac || !TUNES[name]) return Promise.resolve(null);
  if (!loops.has(name)) {
    const tune = TUNES[name];
    const e = 60 / tune.bpm / 2;
    const n = Math.round(tune.steps * e * LOOP_RATE);
    const p = record(name, tune.steps, n + TAIL * LOOP_RATE, LOOP_RATE, 1).then((buf) => {
      // (What rings on past the end belongs at the start, the next time round.)
      const d = buf.getChannelData(0);
      for (let i = n; i < d.length; i++) d[i - n] += d[i];
      const one = ac.createBuffer(1, n, LOOP_RATE);
      one.copyToChannel(d.subarray(0, n), 0);
      return one;
    }).catch(() => {
      loops.delete(name);
      return null;
    });
    loops.set(name, p);
  }
  return loops.get(name);
}

export function startMusic(name = 'muzak', vol = 0.5) {
  if (!ac || !getSetting('sound') || music) return;
  if (!TUNES[name]) name = 'muzak';
  const out = ac.createGain();
  out.gain.value = 0;
  out.connect(master);
  const m = (music = { name, out, src: null });
  musicLoop(name).then((buf) => {
    if (music !== m || !buf) return;
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(out);
    const t = ac.currentTime + 0.05;
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(vol, t + 1.5);
    src.start(t);
    m.src = src;
  });
}

export function stopMusic() {
  if (!music) return;
  const { out, src } = music;
  const t = ac.currentTime;
  out.gain.cancelScheduledValues(t);
  out.gain.setValueAtTime(out.gain.value, t);
  out.gain.linearRampToValueAtTime(0, t + 0.4);
  src?.stop(t + 0.5);
  setTimeout(() => out.disconnect(), 1000);
  music = null;
}

// (musicLoop: the recording, for the tests too.)

// A few seconds of a tune played into a recording (for the tests, and for
// hearing a change): an AudioBuffer.
export function renderMusic(name, secs = 3, rate = 22050) {
  const tune = TUNES[name];
  return record(name, Math.ceil(secs / (60 / tune.bpm / 2)) + 1, Math.round(secs * rate), rate);
}

// A tune's first `steps` eighths, into a recording `length` samples long.
// (gain: the recording's level -- 1 for the music itself, as loud as it
// used to be made live; a little under for the tests' few seconds.)
function record(name, steps, length, rate, gain = 0.6) {
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const tune = TUNES[name];
  const saved = [ac, master, noise];
  const off = new Offline(1, length, rate);
  try {
    ac = off;
    master = off.createGain();
    master.gain.value = gain;
    master.connect(off.destination);
    noise = off.createBuffer(1, rate * 2, rate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const e = 60 / tune.bpm / 2;
    for (let step = 0; step < steps; step++) tune.step(master, step, step * e + 0.002 + (step % 2 ? e * tune.swing : 0), e);
  } finally {
    [ac, master, noise] = saved;
  }
  return off.startRendering();
}
