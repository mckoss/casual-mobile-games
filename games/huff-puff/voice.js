// Huff & Puff out loud, for anyone too little to read: the phone's own voice
// (nothing to download, and it can read a number of coins it's never seen).
// A line at a time, in turn; the wolf has a deep voice, everyone else a
// bright one.

const HOW = {
  pig: { rate: 0.9, pitch: 1.25 }, // (as Benji's Town's)
  wolf: { rate: 0.85, pitch: 0.4 },
};

// What's on the screen, as it should be said: no tags or asterisks, words for
// the signs, and no CAPITALS (some voices spell them out).
export function spoken(text) {
  return text
    .replace(/<\/?b>/g, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\*\*/g, '')
    .replace(/→←/g, 'arrows pointing in')
    .replace(/←→/g, 'arrows pointing out')
    .replace(/✕/g, 'cross')
    .replace(/’/g, "'")
    .replace(/…/g, ' ')
    .replace(/\b[A-Z]{2,}\b/g, (w) => w.toLowerCase())
    .replace(/\s+/g, ' ')
    .trim();
}

// A sentence at a time: some browsers stop dead after fifteen seconds of one
// long piece of speech.
export const sentences = (text) => (spoken(text).match(/[^.!?]+(?:[.!?]+|$)/g) || []).map((s) => s.trim()).filter(Boolean);

export class Voice {
  constructor({ on }) {
    this.on = on; // is the sound on?
    this.queue = [];
    this.now = null;
    this.turn = 0;
    // Nothing may speak till the screen's been touched (someone sent a link
    // straight to a level): what there is to say waits for that. An iPhone
    // wants its first word said during the touch itself, so it gets a silent
    // one.
    this.ready = false;
    this.touch = () => {
      if (this.ready) return;
      this.ready = true;
      window.removeEventListener('click', this.touch, true);
      if (!this.can()) return;
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      window.speechSynthesis.speak(u);
      this.next();
    };
    window.addEventListener('click', this.touch, true);
  }

  can() {
    return Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
  }

  // cut: instead of what's being said now, not after it.
  say(text, { who = 'pig', cut = false } = {}) {
    if (!this.on() || !this.can()) return;
    if (cut) this.quiet();
    for (const s of sentences(text)) this.queue.push({ text: s, who });
    this.next();
  }

  next() {
    if (this.now || !this.queue.length) return;
    if (!this.ready && !navigator.userActivation?.hasBeenActive) return;
    const { text, who } = this.queue.shift();
    const turn = ++this.turn;
    const done = () => {
      if (turn !== this.turn) return;
      clearTimeout(this.safety);
      this.now = null;
      this.next();
    };
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US';
      // (One that's on the phone, if there is one, so it speaks offline.)
      const voices = window.speechSynthesis.getVoices?.() || [];
      const mine = voices.filter((v) => /^en[-_]US/i.test(v.lang) && v.localService);
      const voice = mine.find((v) => v.default) || mine[0];
      if (voice) u.voice = voice;
      Object.assign(u, HOW[who]);
      u.onend = u.onerror = done;
      this.now = u; // (kept hold of: Chrome can lose one that isn't, and its onend)
      // (And if it never says it's finished, on after a while anyway.)
      this.safety = setTimeout(done, 3000 + text.length * 130);
      window.speechSynthesis.speak(u);
    } catch {
      done(); // (no voice: just the words, then)
    }
  }

  quiet() {
    this.queue.length = 0;
    this.turn += 1;
    clearTimeout(this.safety);
    if (this.now) window.speechSynthesis.cancel();
    this.now = null;
  }

  destroy() {
    this.quiet();
    window.removeEventListener('click', this.touch, true);
  }
}
