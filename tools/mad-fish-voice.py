#!/usr/bin/env python3
"""Record Mad Fish's voices: the fishermen's cries ("Oof!", the captain's
"Oy?!"), and children -- the fish -- cheering, and helping ("A little stronger!").

A BUILD-TIME tool, like tools/benji-voice.py: it calls Microsoft Edge's online
read-aloud service (through the community ``edge-tts`` wrapper) and writes
games/mad-fish/sounds/<name>.mp3 -- committed, and precached by the service
worker, so the game never calls anything and plays them offline.

    python3 -m venv .venv && .venv/bin/pip install edge-tts numpy
    .venv/bin/python tools/mad-fish-voice.py

With ffmpeg each clip is trimmed of silence at either end, mono and
loudness-normalised. The read-aloud voice says "Oy" falling, like a greeting:
the captain's is bent (numpy, and ffmpeg's rubberband filter) onto a rising
line, high, a cry of alarm. Then run npm run build. (Microsoft publishes no grant to
redistribute this output: see the note in README.md's credits.)
"""

from __future__ import annotations

import asyncio
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "games" / "mad-fish" / "sounds"

# name: (text, voice, pitch, rate, rise). A deckhand: an ordinary American
# voice. The captain: a British one, his "Oy?!" bent to rise from about 190 Hz
# to 340, stretched a little (rise: start Hz, end Hz, stretch).
CRIES = {
    "oof": ("Oof!", "en-US-GuyNeural", "+0Hz", "+0%", None),
    "oy": ("Oy?!", "en-GB-RyanNeural", "+15Hz", "+0%", (190, 340, 1.3)),
    # The fish are children (the read-aloud voices of an American girl and an
    # English one, some pitched up or down to make a crowd of them).
    "wrong-way": ("Oh no, wrong way!", "en-US-AnaNeural", "+0Hz", "+0%", None),
    "stronger": ("A little stronger!", "en-US-AnaNeural", "+0Hz", "-5%", None),
    # Each kind of fish cheers in its own voice, two ways (cheer-<kind>-1, -2):
    # the clownfish an ordinary child; the little ones -- the darting zip and
    # the tiny tetras of the school -- higher and quicker; the pufferfish a
    # big booming grown-up; the anglerfish from the deep, deepest of all.
    "cheer-bop-1": ("Yay!", "en-US-AnaNeural", "+0Hz", "+0%", None),
    "cheer-bop-2": ("We did it!", "en-US-AnaNeural", "-10Hz", "+0%", None),
    "cheer-zip-1": ("Woo-hoo!", "en-GB-MaisieNeural", "+40Hz", "+20%", None),
    "cheer-zip-2": ("Wheee!", "en-GB-MaisieNeural", "+45Hz", "+20%", None),
    "cheer-school-1": ("Yippee!", "en-US-AnaNeural", "+60Hz", "+25%", None),
    "cheer-school-2": ("Hooray!", "en-GB-MaisieNeural", "+60Hz", "+25%", None),
    "cheer-puff-1": ("HOORAY!", "en-US-GuyNeural", "-12Hz", "-10%", None),
    "cheer-puff-2": ("Ha ha! We got them!", "en-US-GuyNeural", "-10Hz", "-5%", None),
    "cheer-dive-1": ("We got them!", "en-US-ChristopherNeural", "-28Hz", "-15%", None),
    "cheer-dive-2": ("Well done, everyone!", "en-US-ChristopherNeural", "-28Hz", "-15%", None),
}
# Extra sound on some: the pufferfish booms (a short echo, the low end up).
FX = {
    "cheer-puff-1": "bass=g=6,aecho=0.8:0.6:60|120:0.35|0.2",
    "cheer-puff-2": "bass=g=6,aecho=0.8:0.6:60|120:0.35|0.2",
}
SR = 24000
LOUDNORM = "loudnorm=I=-16:TP=-1.5:LRA=11"
TRIM = "silenceremove=start_periods=1:start_silence=0.03:start_threshold=-45dB"


async def speak(text: str, voice: str, pitch: str, rate: str, dest: Path) -> None:
    import edge_tts

    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    await edge_tts.Communicate(text, voice, pitch=pitch, rate=rate, proxy=proxy).save(str(dest))


def polish(raw: Path, dest: Path, fx: str | None = None) -> None:
    if not shutil.which("ffmpeg"):
        print("  (no ffmpeg: kept as it came)")
        shutil.copy(str(raw), str(dest))
        return
    subprocess.run(
        ["ffmpeg", "-nostdin", "-y", "-loglevel", "error", "-i", str(raw),
         "-af", f"{TRIM},areverse,{TRIM},areverse,{fx + ',' if fx else ''}{LOUDNORM}",
         "-ac", "1", "-ar", "24000", "-b:a", "48k", str(dest)],
        check=True, stdin=subprocess.DEVNULL, timeout=30,
    )


def pcm(path: Path, af: str = "anull"):
    import numpy as np

    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-af", af, "-f", "s16le", "-ac", "1", "-ar", str(SR), "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(float)


def f0(w):
    """The pitch of a short slice (autocorrelation), or None if unvoiced."""
    import numpy as np

    w = w - w.mean()
    if np.sqrt((w ** 2).mean()) < 250:
        return None
    ac = np.correlate(w, w, "full")[len(w) - 1:]
    lo, hi = SR // 500, SR // 70
    k = lo + int(np.argmax(ac[lo:hi]))
    return SR / k if ac[k] > 0.3 * ac[0] else None


def rise(src: Path, dest: Path, f_start: float, f_end: float, stretch: float) -> None:
    """Bend a clip onto a rising pitch: short overlapping slices, each
    shifted (formants kept) to the line, cross-faded back together."""
    import numpy as np

    x = pcm(src, f"rubberband=tempo={1 / stretch}:pitchq=quality")
    L, H = int(0.05 * SR), int(0.0125 * SR)
    starts = list(range(0, max(1, len(x) - L), H))
    fs = [f0(x[s:s + L]) for s in starts]
    med = float(np.median([f for f in fs if f]))
    out = np.zeros(len(x) + L)
    wsum = np.zeros(len(x) + L)
    win = np.hanning(L)
    for i, s in enumerate(starts):
        seg = np.pad(x[s:s + L], (0, max(0, L - len(x[s:s + L]))))
        t = i / max(1, len(starts) - 1)
        r = min(4, max(0.5, f_start * (f_end / f_start) ** (t ** 1.2) / (fs[i] or med)))
        y = subprocess.run(
            ["ffmpeg", "-v", "error", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
             "-af", f"rubberband=pitch={r:.4f}:formant=preserved:pitchq=quality", "-f", "s16le", "-"],
            input=np.pad(seg, (L, L)).astype(np.int16).tobytes(), capture_output=True, check=True).stdout
        y = np.frombuffer(y, np.int16).astype(float)[L:2 * L]
        out[s:s + L] += np.pad(y, (0, L - len(y))) * win
        wsum[s:s + L] += win
    y = (out / np.maximum(wsum, 1e-3))[:len(x)]
    fade = max(0, len(y) / SR - 0.05)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-",
                    "-af", f"{LOUDNORM},afade=t=out:st={fade:.3f}:d=0.05", "-b:a", "48k", str(dest)],
                   input=np.clip(y, -32000, 32000).astype(np.int16).tobytes(), check=True)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name, (text, voice, pitch, rate, up) in CRIES.items():
            raw = Path(tmp) / f"{name}.mp3"
            asyncio.run(speak(text, voice, pitch, rate, raw))
            if up:
                trimmed = Path(tmp) / f"{name}-trim.mp3"
                polish(raw, trimmed)
                rise(trimmed, OUT / f"{name}.mp3", *up)
            else:
                polish(raw, OUT / f"{name}.mp3", FX.get(name))
            print(f"{name}: {text} ({voice})")


if __name__ == "__main__":
    main()
