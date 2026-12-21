// The whole screen for a game: no browser bars, and (Android) no home and
// back buttons along the edge for little fingers to hit -- they come back
// with a swipe in from the edge. Not everywhere: an iPhone's browser can't
// (canFullscreen() is false there, and the button's not shown).
const el = () => document.documentElement;

export function canFullscreen() {
  return Boolean(document.fullscreenEnabled ?? document.webkitFullscreenEnabled) && Boolean(el().requestFullscreen || el().webkitRequestFullscreen);
}

export function isFullscreen() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

// Resolves true if it's now the whole screen.
export async function enterFullscreen() {
  if (isFullscreen()) return true;
  try {
    if (el().requestFullscreen) await el().requestFullscreen({ navigationUI: 'hide' });
    else await el().webkitRequestFullscreen();
  } catch {
    return false;
  }
  return isFullscreen();
}

export async function exitFullscreen() {
  if (!isFullscreen()) return;
  try {
    if (document.exitFullscreen) await document.exitFullscreen();
    else await document.webkitExitFullscreen();
  } catch {
    // (Already out.)
  }
}

export function toggleFullscreen() {
  return isFullscreen() ? exitFullscreen() : enterFullscreen();
}

// Calls fn(on) whenever it changes; returns how to stop.
export function onFullscreenChange(fn) {
  const f = () => fn(isFullscreen());
  document.addEventListener('fullscreenchange', f);
  document.addEventListener('webkitfullscreenchange', f);
  return () => {
    document.removeEventListener('fullscreenchange', f);
    document.removeEventListener('webkitfullscreenchange', f);
  };
}

// The button for it, in a game's bar (four corners, pointing out -- or, to
// come back, in). Put FULL_BUTTON in the markup, then fullscreenButton(el):
// it stays hidden where the browser can't. Returns how to stop.
const OUT = '<svg viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const IN = '<svg viewBox="0 0 24 24"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
export const FULL_BUTTON = '<button class="icon-btn full-btn" data-act="full" aria-label="Full screen" aria-pressed="false" hidden></button>';

export function fullscreenButton(b, onTap) {
  if (!b || !canFullscreen()) return () => {};
  b.hidden = false;
  const show = () => {
    const on = isFullscreen();
    b.innerHTML = on ? IN : OUT;
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', on ? 'Leave full screen' : 'Full screen');
  };
  show();
  b.onclick = async () => {
    onTap?.();
    await toggleFullscreen();
    show();
  };
  return onFullscreenChange(show);
}
