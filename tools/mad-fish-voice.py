#!/usr/bin/env python3
"""Record Mad Fish's voices: the fishermen's cries ("Oof!", the captain's
"Oy?!"), and children -- the fish -- cheering, and helping ("A little stronger!").

A BUILD-TIME tool, like tools/benji-voice.py: it calls Microsoft Edge's online
read-aloud service (through the community ``edge-tts`` wrapper) and writes
games/mad-fish/sounds/<name>.mp3 -- committed, and precached by the service
worker, so the game never calls anything and plays them offline.

    python3 -m venv .venv && .venv/bin/pip install edge-tts
    .venv/bin/python tools/mad-fish-voice.py

With ffmpeg each clip is trimmed of silence at either end, mono and
loudness-normalised. The read-aloud voice says "Oy" falling, like a greeting:
the captain's asks "Oy?" (rising), shifted up and gliding higher still
(ffmpeg's rubberband filter), a cry of alarm. Then run npm run build. (Microsoft publishes no grant to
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
# voice. The captain: a British one asking "Oy?" (it rises, about 105 Hz to
# 225), shifted up and steeper -- about 165 Hz to 390, a startled cry
# (rise: the shift at the start, at the end).
CRIES = {
    "oof": ("Oof!", "en-US-GuyNeural", "+0Hz", "+0%", None),
    "oy": ("Oy?", "en-GB-RyanNeural", "+0Hz", "+0%", (1.45, 1.8)),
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


def rise(src: Path, dest: Path, r_start: float, r_end: float) -> None:
    """Bend a clip up onto a rising line: one pitch shift (rubberband,
    formants kept, so it's still his voice), its ratio gliding smoothly
    from r_start to r_end over the clip -- a ramp of commands to the one
    filter, so the voice stays whole. (Shifting short slices separately and
    gluing them back made a growl of it, low and rough.)"""
    dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(src)],
                               capture_output=True, text=True, check=True).stdout)
    steps = 40
    with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False) as f:
        for i in range(steps + 1):
            r = r_start * (r_end / r_start) ** ((i / steps) ** 1.3)
            f.write(f"{dur * i / steps:.3f} rubberband pitch {r:.4f};\n")
        cmds = f.name
    fade = max(0, dur - 0.04)
    subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-y", "-i", str(src),
                    "-af", f"asendcmd=f={cmds},rubberband=pitch={r_start}:formant=preserved:pitchq=quality,"
                    f"{LOUDNORM},afade=t=out:st={fade:.3f}:d=0.04",
                    "-ac", "1", "-ar", str(SR), "-b:a", "48k", str(dest)], check=True)
    os.unlink(cmds)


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
