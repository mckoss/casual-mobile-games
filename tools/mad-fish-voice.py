#!/usr/bin/env python3
"""Record Mad Fish's voices: a deckhand's cry ("Oof!"), and children -- the
fish -- cheering, and helping ("A little stronger!").

A BUILD-TIME tool, like tools/benji-voice.py: it calls Microsoft Edge's online
read-aloud service (through the community ``edge-tts`` wrapper) and writes
games/mad-fish/sounds/<name>.mp3 -- committed, and precached by the service
worker, so the game never calls anything and plays them offline.

    python3 -m venv .venv && .venv/bin/pip install edge-tts
    .venv/bin/python tools/mad-fish-voice.py

With ffmpeg each clip is trimmed of silence at either end, mono and
loudness-normalised. (The captain's "Oy?!" is a recording, not made here.)
Then run npm run build. (Microsoft publishes no grant to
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

# name: (text, voice, pitch, rate). A deckhand: an ordinary American voice.
# (The captain's "Oy?!" isn't made here: it's a recording of a real person's
# startled cry -- games/mad-fish/sounds/oy.mp3, cut from it, the hum taken
# out, levelled like these. The read-aloud voices only ever said it
# calmly.)
CRIES = {
    "oof": ("Oof!", "en-US-GuyNeural", "+0Hz", "+0%"),
    # The fish are children (the read-aloud voices of an American girl and an
    # English one, some pitched up or down to make a crowd of them).
    "wrong-way": ("Oh no, wrong way!", "en-US-AnaNeural", "+0Hz", "+0%"),
    "stronger": ("A little stronger!", "en-US-AnaNeural", "+0Hz", "-5%"),
    # Each kind of fish cheers in its own voice, two ways (cheer-<kind>-1, -2):
    # the clownfish an ordinary child; the little ones -- the darting zip and
    # the tiny tetras of the school -- higher and quicker; the pufferfish a
    # big booming grown-up; the anglerfish from the deep, deepest of all.
    "cheer-bop-1": ("Yay!", "en-US-AnaNeural", "+0Hz", "+0%"),
    "cheer-bop-2": ("We did it!", "en-US-AnaNeural", "-10Hz", "+0%"),
    "cheer-zip-1": ("Woo-hoo!", "en-GB-MaisieNeural", "+40Hz", "+20%"),
    "cheer-zip-2": ("Wheee!", "en-GB-MaisieNeural", "+45Hz", "+20%"),
    "cheer-school-1": ("Yippee!", "en-US-AnaNeural", "+60Hz", "+25%"),
    "cheer-school-2": ("Hooray!", "en-GB-MaisieNeural", "+60Hz", "+25%"),
    "cheer-puff-1": ("HOORAY!", "en-US-GuyNeural", "-12Hz", "-10%"),
    "cheer-puff-2": ("Ha ha! We got them!", "en-US-GuyNeural", "-10Hz", "-5%"),
    "cheer-dive-1": ("We got them!", "en-US-ChristopherNeural", "-28Hz", "-15%"),
    "cheer-dive-2": ("Well done, everyone!", "en-US-ChristopherNeural", "-28Hz", "-15%"),
}
# Extra sound on some: the pufferfish booms (the low end up -- no echo: it
# sounded like a child in a bathroom).
FX = {
    "cheer-puff-1": "bass=g=6",
    "cheer-puff-2": "bass=g=6",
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


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name, (text, voice, pitch, rate) in CRIES.items():
            raw = Path(tmp) / f"{name}.mp3"
            asyncio.run(speak(text, voice, pitch, rate, raw))
            polish(raw, OUT / f"{name}.mp3", FX.get(name))
            print(f"{name}: {text} ({voice})")


if __name__ == "__main__":
    main()
