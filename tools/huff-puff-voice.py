#!/usr/bin/env python3
"""Record Huff & Puff's characters: the wolf's huffing and puffing, and the
three little pigs.

A BUILD-TIME tool, like tools/mad-fish-voice.py: it calls Microsoft Edge's
online read-aloud service (through the community ``edge-tts`` wrapper) and
writes games/huff-puff/sounds/<name>.mp3 -- committed, and cached with the
game, so it never calls anything and plays them offline. Needs ffmpeg. (What
the game reads out -- tips, hints, cards -- is the phone's own voice, not
recorded.) What each says on the screen is SAYS in games/huff-puff/voice.js.

    python3 -m venv .venv && .venv/bin/pip install edge-tts
    .venv/bin/python tools/huff-puff-voice.py
    .venv/bin/python tools/huff-puff-voice.py --wolf en-US-RogerNeural --out /tmp/roger

Then run npm run build. (Microsoft publishes no grant to redistribute this
output: see the note in README.md's credits.)
"""

from __future__ import annotations

import argparse
import asyncio
import os
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WOLF = "en-IE-ConnorNeural"
ANA = "en-US-AnaNeural"
MAISIE = "en-GB-MaisieNeural"
# Played slower, the voice is deeper and its owner bigger; then more chest.
BIG = "asetrate=24000*0.86,aresample=24000,bass=g=5:f=130"

# (text, rate); one after another, if there are several. (A laugh has to be one
# word: "Ha, ha!" is read out as two.)
WOLF_SAYS = {
    "huff": ("I'll huff!", "-15%"),
    "puff": ("And I'll puff!", "-10%"),
    "ha": [("Bwahahaha!", "+25%"), ("Down it comes!", "+10%")],
    "phew": ("Phew! You win!", "+10%"),
    "stomp": ("No puff left. I'll stomp!", "+10%"),
    "soup": ("Soup? For me?", "+5%"),
    "wolf-whoops": ("Whoops!", "+0%"),
}
# One or more pigs, together: [(text, voice, pitch, rate)].
PIGS_SAY = {
    "pig-whoops": [("Whoops!", ANA, "+15Hz", "+0%")],
    "oh-no": [("Oh no!", MAISIE, "+30Hz", "+10%")],
    "whee": [("Wheee!", MAISIE, "+45Hz", "+10%"), ("Wheee!", ANA, "+20Hz", "+10%")],
    "made-it": [("We made it!", ANA, "+10Hz", "+5%"), ("We made it!", MAISIE, "+35Hz", "+5%")],
    "hooray": [("Hooray!", ANA, "+0Hz", "+0%"), ("Hooray!", MAISIE, "+25Hz", "+0%"), ("Hooray!", ANA, "+45Hz", "+10%")],
}
LOUDNORM = "loudnorm=I=-16:TP=-1.5:LRA=11"
TRIM = "silenceremove=start_periods=1:start_silence=0.03:start_threshold=-45dB"


async def speak(text: str, voice: str, pitch: str, rate: str, dest: Path) -> None:
    import edge_tts

    proxy = os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy")
    await edge_tts.Communicate(text, voice, pitch=pitch, rate=rate, proxy=proxy).save(str(dest))


def ffmpeg(*args: str) -> None:
    subprocess.run(["ffmpeg", "-nostdin", "-y", "-loglevel", "error", *args], check=True, stdin=subprocess.DEVNULL, timeout=30)


async def record(name: str, parts: list[tuple[str, str, str, str]], fx: str, out: Path, in_turn: bool = False) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        trimmed = []
        for k, (text, voice, pitch, rate) in enumerate(parts):
            raw = Path(tmp) / f"{k}.mp3"
            await speak(text, voice, pitch, rate, raw)
            wav = Path(tmp) / f"{k}.wav"
            ffmpeg("-i", str(raw), "-af", f"{TRIM},areverse,{TRIM},areverse,adelay={k and 120 if in_turn else k * 45}", str(wav))
            trimmed += ["-i", str(wav)]
        how = f"concat=n={len(parts)}:v=0:a=1," if in_turn else f"amix=inputs={len(parts)}:duration=longest,"
        mix = how if len(parts) > 1 else ""
        ffmpeg(*trimmed, "-filter_complex", f"{mix}{fx + ',' if fx else ''}{LOUDNORM}",
               "-ac", "1", "-ar", "24000", "-b:a", "48k", str(out / f"{name}.mp3"))
    print(name)


async def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--wolf", default=WOLF, help="another voice for the wolf")
    ap.add_argument("--out", type=Path, default=ROOT / "games" / "huff-puff" / "sounds")
    args = ap.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    await asyncio.gather(
        *(record(n, [(t, args.wolf, "-25Hz", r) for t, r in (says if isinstance(says, list) else [says])], BIG, args.out, True)
          for n, says in WOLF_SAYS.items()),
        *(record(n, parts, "", args.out) for n, parts in PIGS_SAY.items()),
    )


if __name__ == "__main__":
    asyncio.run(main())
