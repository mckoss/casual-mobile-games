#!/usr/bin/env python3
"""Record Huff & Puff's characters: the wolf's huffing and puffing, and the
three little pigs.

A BUILD-TIME tool, like tools/mad-fish-voice.py. The wolf is acted by OpenAI's
text-to-speech, which takes directions (it needs a key, in OPENAI_API_KEY; in
a cloud session that adds the key by itself, any placeholder will do); the
pigs are Microsoft Edge's online read-aloud service, through the community
``edge-tts`` wrapper. It writes games/huff-puff/sounds/<name>.mp3 -- committed,
and cached with the game, so it never calls anything and plays them offline.
Needs ffmpeg. (What the game reads out -- tips, hints, cards -- is the phone's
own voice, not recorded.) What each says on the screen is SAYS in
games/huff-puff/voice.js.

    python3 -m venv .venv && .venv/bin/pip install edge-tts
    .venv/bin/python tools/huff-puff-voice.py            # everyone
    .venv/bin/python tools/huff-puff-voice.py huff puff  # just these
    .venv/bin/python tools/huff-puff-voice.py huff --wolf onyx --out /tmp/onyx

Every take is different: listen before keeping one. The wolf's "I'll huff!"
has to be said before he blows (BOAST in engine.js, and the 0.9 s he breathes
in: 2.2 s or so). Then run npm run build. (Microsoft publishes no grant to
redistribute the pigs: see the note in README.md's credits.)
"""

from __future__ import annotations

import argparse
import asyncio
import json
import os
import subprocess
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WOLF = "ash"
ANA = "en-US-AnaNeural"
MAISIE = "en-GB-MaisieNeural"

# The wolf: who he is, then each line and how he says it. (Not ha.mp3: his
# laugh is a performance the project owner supplied.)
WOLF_IS = (
    "Character: the Big Bad Wolf in a cartoon fairy tale for small children. Voice: very deep, gravelly, "
    "booming and theatrical, a pantomime villain who relishes every word; funny rather than frightening. "
)
WOLF_SAYS = {
    "huff": ("I'll huff!", "A slow, ominous growl of a boast, drawing out 'huff' with lots of breath, building up. Leave it hanging: more is to come."),
    "puff": ("And I'll puff!", "Louder and bigger than the line before, bursting with breath on a long 'puff'."),
    "phew": ("Phew! You win!", "Completely out of breath and worn out, a huge wheezing sigh, then a grudging, good-natured surrender."),
    "stomp": ("No puff left. I'll stomp!", "First wheezy and disappointed, then a sudden wicked idea, 'stomp' heavy and gleeful."),
    "soup": ("Soup? For me?", "Surprised and touched: a big softy after all. Gentle, hopeful, melting."),
    "wolf-whoops": ("Whoops!", "A startled comic yelp as he falls, his dignity gone."),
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


def perform(text: str, how: str, voice: str, dest: Path) -> None:
    ask = urllib.request.Request(
        "https://api.openai.com/v1/audio/speech",
        json.dumps({"model": "gpt-4o-mini-tts", "voice": voice, "input": text, "instructions": WOLF_IS + how, "response_format": "wav"}).encode(),
        {"Content-Type": "application/json", "Authorization": f"Bearer {os.environ['OPENAI_API_KEY']}"},
    )
    with urllib.request.urlopen(ask, timeout=60) as got:
        dest.write_bytes(got.read())


def ffmpeg(*args: str) -> None:
    subprocess.run(["ffmpeg", "-nostdin", "-y", "-loglevel", "error", *args], check=True, stdin=subprocess.DEVNULL, timeout=30)


def finish(raws: list[Path], bitrate: str, out: Path) -> None:
    """Trim each, put them together (one just after another), all as loud."""
    ins = [a for raw in raws for a in ("-i", str(raw))]
    cut = ";".join(f"[{k}]{TRIM},areverse,{TRIM},areverse,adelay={k * 45}[t{k}]" for k in range(len(raws)))
    mix = "".join(f"[t{k}]" for k in range(len(raws))) + f"amix=inputs={len(raws)}:duration=longest"
    ffmpeg(*ins, "-filter_complex", f"{cut};{mix},{LOUDNORM}", "-ac", "1", "-ar", "24000", "-b:a", bitrate, str(out))
    print(out.stem)


async def wolf(name: str, voice: str, out: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        raw = Path(tmp) / "wolf.wav"
        await asyncio.to_thread(perform, *WOLF_SAYS[name], voice, raw)
        finish([raw], "64k", out / f"{name}.mp3")


async def pigs(name: str, out: Path) -> None:
    with tempfile.TemporaryDirectory() as tmp:
        raws = []
        for k, (text, voice, pitch, rate) in enumerate(PIGS_SAY[name]):
            raws.append(Path(tmp) / f"{k}.mp3")
            await speak(text, voice, pitch, rate, raws[-1])
        finish(raws, "48k", out / f"{name}.mp3")


async def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("names", nargs="*", help="which to record (all of them, if none)")
    ap.add_argument("--wolf", default=WOLF, help="another of OpenAI's voices for the wolf")
    ap.add_argument("--out", type=Path, default=ROOT / "games" / "huff-puff" / "sounds")
    args = ap.parse_args()
    names = args.names or [*WOLF_SAYS, *PIGS_SAY]
    if odd := [n for n in names if n not in WOLF_SAYS and n not in PIGS_SAY]:
        ap.error(f"nobody says {', '.join(odd)}")
    args.out.mkdir(parents=True, exist_ok=True)
    await asyncio.gather(*(wolf(n, args.wolf, args.out) if n in WOLF_SAYS else pigs(n, args.out) for n in names))


if __name__ == "__main__":
    asyncio.run(main())
