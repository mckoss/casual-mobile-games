#!/usr/bin/env python3
"""Record Mad Fish's two cries: a fisherman's "Oof!" and the captain's "Oy!".

A BUILD-TIME tool, like tools/benji-voice.py: it calls Microsoft Edge's online
read-aloud service (through the community ``edge-tts`` wrapper) and writes
games/mad-fish/sounds/<name>.mp3 -- committed, and precached by the service
worker, so the game never calls anything and plays them offline.

    python3 -m venv .venv && .venv/bin/pip install edge-tts
    .venv/bin/python tools/mad-fish-voice.py

With ffmpeg each clip is trimmed of silence at either end, mono and
loudness-normalised. Then run npm run build. (Microsoft publishes no grant to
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
# The captain: an older British one, pitched down, a touch slower.
CRIES = {
    "oof": ("Oof!", "en-US-GuyNeural", "+0Hz", "+0%"),
    "oy": ("Oy!", "en-GB-RyanNeural", "-20Hz", "-10%"),
}
LOUDNORM = "loudnorm=I=-16:TP=-1.5:LRA=11"
TRIM = "silenceremove=start_periods=1:start_silence=0.03:start_threshold=-45dB"


async def speak(text: str, voice: str, pitch: str, rate: str, dest: Path) -> None:
    import edge_tts

    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    await edge_tts.Communicate(text, voice, pitch=pitch, rate=rate, proxy=proxy).save(str(dest))


def polish(raw: Path, dest: Path) -> None:
    if not shutil.which("ffmpeg"):
        print("  (no ffmpeg: kept as it came)")
        shutil.copy(str(raw), str(dest))
        return
    subprocess.run(
        ["ffmpeg", "-nostdin", "-y", "-loglevel", "error", "-i", str(raw),
         "-af", f"{TRIM},areverse,{TRIM},areverse,{LOUDNORM}",
         "-ac", "1", "-ar", "24000", "-b:a", "48k", str(dest)],
        check=True, stdin=subprocess.DEVNULL, timeout=30,
    )


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for name, (text, voice, pitch, rate) in CRIES.items():
            raw = Path(tmp) / f"{name}.mp3"
            asyncio.run(speak(text, voice, pitch, rate, raw))
            polish(raw, OUT / f"{name}.mp3")
            print(f"{name}: {text} ({voice})")


if __name__ == "__main__":
    main()
