# Mad Fish: how hard is each level?

Mad Fish has thirty-six levels. (Levels 2, 5, 11 and 13 were replaced in
1.154.0 -- Dominoes, The Boulder, See-Saw, Fireworks -- and 15, 21, 24 and
26 in 1.155.0 -- Chain Reaction, The Gate, Rockslide, The Big Wheel -- and their rows in
the tables below are the old levels' until the evaluator is next run:
since then, that each level has an idea of its own matters more than the
line.) This is how we measure how hard each one is,
what the measurements say, and how the levels were tuned with them so that
the game gets harder steadily, with a breather wherever there's something
new to learn.

The measuring is done by `tools/mad-fish-eval.mjs`. It plays the real game
-- the same physics (`games/mad-fish/world.js`), the same levels
(`model.js`) and the same rule for when a shot is over as `play.js` -- a
few thousand shots a level, every one on the physics. Nothing in it is a guess about the level's
looks: a level is as hard as it plays.

```sh
node tools/mad-fish-eval.mjs                 # every level (about forty minutes on four cores)
node tools/mad-fish-eval.mjs 19 20           # just these
node tools/mad-fish-eval.mjs 19 --scale 0.5  # quicker and rougher
node tools/mad-fish-eval.mjs --report --md   # the table again, as Markdown
```

Each level's results are kept as `level-N.json` in a folder (`--out`; in
the temp directory unless you say), and the table is of every level found
there, so you can re-run only the levels you've changed. The dice are
seeded: a level scores the same every time, until it (or the physics) is
changed.

## What's measured

A shot is an **aim**: the angle, how far the slingshot's pulled, when the
fish's trick is tapped, and -- on levels where things move -- when it's let
go. Each level is played four ways.

**Useful angles.** First, the level's *window*: a plain fish is flung at
every angle a degree apart, at every pull that gets as far as the level,
and the window runs from the flattest angle that does any damage at all (a
block cracked, a fisherman hurt) to the steepest, with 3° more each way
for slack. Every other angle does nothing -- into the sea, over the top,
or into a rock that nothing gets through. Where a rock or a lighthouse
stands in front, the window starts at the flattest lob that clears it.
All the aiming below stays inside the window.

**1. Flailing.** Every fish is flung at a random aim in the window, its
trick tapped at a random moment. A hundred games.
*Flail wins* is how often that clears the level: how far luck alone gets
you.

**2. The first shot's landscape.** A sweep: the window 3° at a time, at
three pulls (60%, 80% and a full pull -- a lob over a rock wants a soft
one), the fish's trick aimed at the nearest fisherman; then a degree at a
time either side of the sweep's two best peaks. Thirty to ninety shots.
*First target* is the share of the sweep's shots that reach the level and
dunk at least one fisherman: how big the target is, in the
player's own terms (how much of the slingshot's range works). The same
shots say which fisherman goes in first and by what kind of arc (flat,
middling or lobbed) -- the *ways in*: each fisherman-and-arc pairing that
accounts for at least 8% of the shots that work. A level with one way in is
a puzzle with one answer; a level with six can be played six ways.

**3. A practised player.** Someone who knows the level: for each fish in
turn they sweep the window the same way, from wherever the game stands,
take the few best, and choose the one that does best *on average
when their hand wobbles*. Then their hand does wobble, the shot lands
where it lands, and they plan the next fish from whatever is left
standing. Eight games each for four hands:

| Hand | Angle | Pull | Tap | Letting go |
|---|---|---|---|---|
| steady (x0.5) | ±1° | ±1.5% | ±0.035 s | ±0.075 s |
| practised (x1) | ±2° | ±3% | ±0.07 s | ±0.15 s |
| casual (x2) | ±4° | ±6% | ±0.14 s | ±0.3 s |
| shaky (x3) | ±6° | ±9% | ±0.21 s | ±0.45 s |

(Each is one standard deviation. On a phone a full pull is about 150
pixels, so the practised hand is off by four or five pixels.)
*Practised wins* is the share of the thirty-two games won; *fish used* is
how many fish the wins took.

**4. The key shot.** The practised player's best first aim, forty times
over with a practised hand and with a shaky one: how often it still dunks
someone. This is the precision the level asks for: a level whose key shot
lands 100% / 85% forgives a lot; one at 30% / 15% needs a pixel-perfect
pull.

### The difficulty score

One number, 0 (anyone, any way) to 100 (nobody):

```
difficulty = 60 x (share of games the practised player loses)
           + 25 x (share of games flailing loses)
           + 15 x (how small the first target is: 1 - first target / 50%, at least 0)
```

Most of it is whether a player who knows what to do can do it, across
steady and shaky hands -- which is where precision comes in: a level that
needs exact shots loses the shaky hands' games. A quarter is whether you
can stumble through without knowing; the rest is how long it takes to find
a first foothold.

### How far to trust it

- Thirty-two games is not many: *practised wins* is good to about ±8
  points, the difficulty to about ±5. A difference of three or four between
  two levels is noise; ten is real.
- The practised player is greedy -- the best shot for this fish, not a plan
  for all of them -- so levels that reward a set-up shot score a little
  harder than they are.
- They never learn mid-game and never see the screen: finding the idea of a
  level (that the crane's crate swings, that nets can be ripped) isn't
  measured. That's what the tips and the dips are for.

## The line

What a level *should* score (`target` in the tool): a straight line from
18 at level 1, up 1.4 a level (so adding levels at the end moves no other
level's target) --
with a dip of 6 on any level that brings something new: a fish with a new
trick (School on 4, Zip on 6, Dive on 8, Puff on 9) or a new thing in the
harbour with a tip (props 12, the sea wall 14, casting 16, ladders 17,
boats 18, nets 19, the crane 20, the cradle 22, ice 23, hoisted nets 25,
boats in slings 27). On those levels the player is learning
what to do; doing it should be easy once they've seen it.

## Where the levels stand

*(This table is from before 1.148.0: thirty levels, measured with the
older scorer. 1.148.0 added six levels -- 30 to 35, before The Grand
Harbour -- and the scorer that measures the useful angles and sweeps every
fish's aims; the levels were retuned with it, and a fresh table follows.)*

*Before* is the difficulty when the levels were first measured (1.132.0);
**Now** is after tuning. A star marks a level with something new (its
target has the dip). *By hand* is the practised player's wins with the
steady, practised, casual and shaky hand; *key shot* is how often the best
first aim lands with a practised / shaky hand.

| # | Level | Fish | Men | Before | Now | Target | +/- | Practised wins | By hand | Flail wins | First target | Key shot | Fish used | Ways in |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | The Jetty | 3 | 1 | 14 | **14** | 18 | -4 | 94% | 100 100 88 88 | 72% | 38% | 100 / 50 | 1.1 | 3 |
| 2 | Crates | 3 | 2 | 22 | **22** | 19 | +3 | 94% | 100 88 100 88 | 42% | 37% | 100 / 73 | 1.5 | 6 |
| 3 | Bait Shack | 4 | 1 | 31 | **25** | 21 | +4 | 94% | 100 100 100 75 | 54% | 18% | 95 / 65 | 1.3 | 3 |
| 4 | High and Low * | 4 | 2 | 33 | **22** | 16 | +6 | 94% | 100 100 88 88 | 36% | 42% | 100 / 98 | 1.5 | 3 |
| 5 | The Tackle Shop | 5 | 3 | 42 | **21** | 24 | -3 | 97% | 100 100 100 88 | 40% | 38% | 98 / 85 | 1.6 | 7 |
| 6 | The Long Wharf * | 5 | 3 | 61 | **27** | 19 | +8 | 94% | 100 100 100 75 | 36% | 26% | 85 / 55 | 2.8 | 7 |
| 7 | The Captain | 5 | 1 | 34 | **32** | 26 | +5 | 94% | 100 100 100 75 | 40% | 7% | 88 / 40 | 1.5 | 3 |
| 8 | Stone Roofs * | 5 | 3 | 48 | **32** | 22 | +10 | 91% | 100 100 100 63 | 21% | 28% | 100 / 80 | 2.5 | 7 |
| 9 | The Boathouse * | 5 | 3 | 30 | **21** | 23 | -2 | 97% | 100 100 100 88 | 40% | 37% | 100 / 90 | 1.9 | 6 |
| 10 | The Lighthouse | 4 | 2 | 27 | **26** | 31 | -5 | 91% | 100 100 88 75 | 34% | 38% | 85 / 68 | 2.0 | 3 |
| 11 | Harbour Steps | 6 | 4 | 56 | **37** | 32 | +5 | 88% | 88 100 100 63 | 9% | 26% | 95 / 83 | 3.6 | 4 |
| 12 | The Warehouse * | 4 | 3 | 28 | **27** | 27 | 0 | 91% | 100 100 88 75 | 32% | 35% | 73 / 48 | 2.2 | 5 |
| 13 | Watchtowers | 3 | 3 | 33 | **38** | 35 | +4 | 75% | 100 88 88 25 | 17% | 41% | 100 / 85 | 1.8 | 4 |
| 14 | The Fish Market * | 5 | 4 | 32 | **39** | 30 | +8 | 78% | 100 100 75 38 | 7% | 43% | 93 / 75 | 3.4 | 7 |
| 15 | The Harbour | 4 | 4 | 34 | **40** | 38 | +3 | 72% | 100 88 75 25 | 18% | 41% | 98 / 85 | 3.0 | 5 |
| 16 | Gone Fishing * | 4 | 2 | 44 | **28** | 33 | -5 | 94% | 100 100 100 75 | 33% | 24% | 100 / 68 | 2.0 | 3 |
| 17 | Up the Ladder * | 3 | 3 | 31 | **31** | 34 | -3 | 88% | 100 100 88 63 | 26% | 32% | 100 / 75 | 1.8 | 4 |
| 18 | The Rowing Boat * | 4 | 2 | 47 | **32** | 36 | -3 | 88% | 100 100 100 50 | 22% | 32% | 100 / 73 | 2.5 | 4 |
| 19 | Drying Nets * | 4 | 2 | 28 | **41** | 37 | +3 | 84% | 100 100 75 63 | 11% | 20% | 68 / 33 | 2.6 | 3 |
| 20 | The Crane * | 3 | 3 | 76 | **35** | 39 | -3 | 84% | 100 88 75 75 | 19% | 31% | 90 / 68 | 2.2 | 4 |
| 21 | Two Rods | 3 | 3 | 35 | **44** | 46 | -2 | 78% | 100 88 75 50 | 11% | 20% | 100 / 60 | 2.0 | 6 |
| 22 | The Trawler * | 4 | 3 | 33 | **47** | 41 | +6 | 72% | 100 75 75 38 | 9% | 25% | 98 / 85 | 2.6 | 5 |
| 23 | Winter Harbour * | 3 | 2 | 32 | **41** | 43 | -2 | 81% | 100 88 88 50 | 30% | 11% | 93 / 53 | 1.7 | 4 |
| 24 | The Lookout | 3 | 3 | 31 | **44** | 50 | -6 | 75% | 100 100 75 25 | 8% | 31% | 100 / 88 | 1.8 | 5 |
| 25 | The Net Loft * | 3 | 4 | 31 | **41** | 46 | -5 | 75% | 100 100 63 38 | 16% | 33% | 95 / 68 | 2.0 | 8 |
| 26 | Harbour Ferry | 3 | 3 | 31 | **55** | 53 | +2 | 59% | 88 75 38 38 | 4% | 27% | 90 / 80 | 2.6 | 4 |
| 27 | The Boatyard * | 3 | 3 | 63 | **52** | 48 | +4 | 69% | 100 88 50 38 | 1% | 22% | 88 / 95 | 2.5 | 2 |
| 28 | The Cannery | 4 | 5 | 39 | **57** | 56 | +1 | 59% | 100 88 25 25 | 2% | 22% | 88 / 60 | 3.2 | 5 |
| 29 | Regatta | 4 | 5 | 34 | **55** | 57 | -2 | 53% | 63 50 50 50 | 2% | 42% | 100 / 93 | 3.6 | 4 |
| 30 | The Grand Harbour | 4 | 5 | 26 | **57** | 59 | -2 | 50% | 75 75 38 13 | 0% | 43% | 100 / 98 | 3.4 | 4 |

Off the line by 4.0 on average and 10 at worst (it was 14 and 42). By
fives the difficulty now goes 21, 27, 36, 34, 43, 55 (it went 28, 40, 37,
45, 32, 39); the rank correlation between a level's number and its
difficulty is 0.91 (it was under 0.2).

## What was wrong, and what was done

**It didn't go up.** Levels 1 to 5 climbed nicely (14 to 42) and then the
game stopped getting harder: most of levels 9 to 30 scored about 30, and
the last level (26) was easier than the third. The late levels simply gave
too many fish -- level 30 needed three or four of its seven.

**New things arrived as spikes.** Zip (61), Dive (48), casting (44), boats
(47) and the crane (76) were each *harder* than the levels round them:
just when the player has to work out something new, they also had no
fish to spare.

**The spikes were shelter and a short ration, not precision.** On most
levels the practised player's key shot lands nine times in ten; what made
6, 11 and 20 hard was a fisherman almost no first shot could reach and
exactly one fish per fisherman.

**Two things didn't work as told** (both found by the measuring, both
noticed by players):

- *The crane was a wall.* Its tower stood in front of the dock from the
  seabed up, and in a side-on world nothing flat gets past that: 97% of
  the shots that worked on level 20 were lobs, and the stone you're told to
  hit was nearly unreachable. On 20 and 27 the crane now stands at the far
  end, its jib reaching back over the roofs with the stone hanging in front
  of the shop -- where a flat shot hits it and it swings in through the
  window. The stone is a great block now, three times a clownfish's weight:
  a pendulum that goes on swinging once it's hit, shoving through what it
  meets; a fish that hits it with the swing swings it higher, one against
  it checks it.
- *The nets caught nothing.* Only a fish dropping in between the posts
  from above was netted; one flying at them from the beach hit the front
  post and knocked the lot down. The nets now hang to the deck and go right
  round their posts: a fish flying at them from either side goes on past
  the post and is caught in the nets between them, unless it's heavy or fast
  enough to rip through (an anglerfish, a puffer, a darting zip -- never a
  clownfish, however hard it's flung). Lob over, or rip.

**The tuning**, level by level -- mostly the fish, sometimes the shelter:

| Levels | Change |
|---|---|
| 3, 4, 5, 9 | a fish or two more; the bait shack and the glass shack lose their roofs |
| 6 (Zip) | five fish for three; one shack, then crates, a walker and a man fishing in the open instead of three roofed shacks |
| 7 | a fifth fish; the captain's hut has a wooden ceiling, not stone |
| 8 (Dive) | five fish, only two of them divers (a mistimed dive is a fish wasted); one stone roof, not three; the last man out in the open |
| 11 | six fish for four; the captain's hut is wood |
| 14, 15 | a fish fewer |
| 16, 18 (casting, boats) | a fourth clownfish |
| 19 (nets) | nets that catch, hanging to the deck; a second zip to rip them with |
| 20 (the crane) | the crane moved behind, its block a heavy pendulum; a man out in front; the puffer last |
| 21 to 25 | three fish each; a stone hut on 21, a captain on 22, stone walls on 24 |
| 26 | three fish; both boats' fishermen in cabins, one stone-topped |
| 27 | the crane moved behind, its block a heavy pendulum; three fish, no puffer (it shoved the lot off in one); stone walls downstairs |
| 28, 29 | four fish for five fishermen |
| 30 | four fish for five; the man on the boat in a cabin; a captain in a stone hut |

## Harder to knock down (1.145.0)

Up to here the only knob was the ration: a level got harder by giving
fewer fish. From level 12 on the *buildings* now do some of the work --
strong, with one weak point, or one thing sheltering another -- so a level
takes a shot to open it and a shot to finish it, and the hard part is
seeing where to hit:

| Level | What's there now |
|---|---|
| 12 The Warehouse | a stone storey standing on wooden props (and three stone crates in front): knock the props out |
| 13 Watchtowers | each tower has one stone leg and one wooden one, stone shacks on top; the captain's hut is stone |
| 14 The Fish Market | a stone sea wall at the front of the dock: knock it down, or lob over it; five fish, the puffer first (to blast the wall); the last hut plain wood with a deckhand |
| 15 The Harbour | the captain's stone hut stands on a stone table with wooden legs, a wooden shack on top of it |
| 22 The Trawler | a crane with three blocks hung in a row, touching (a cradle): hit the first and the last flies out through the glass wall behind it |
| 27 The Boatyard | off the crane's jib a stone block and two boats up in slings, a fisherman in each: swing the block and the boats bang together |
| 28 The Cannery | the factory's front post is iron |
| 30 The Grand Harbour | the captain's hut is iron |

Iron is new: over four times as hard to break as stone, and only at the
very end. Blocks hung in a row are half the weight of the crane's single
block and bounce off each other, so a knock runs down the row. A boat in
a sling hangs on two ropes and tips its fisherman out when it's hit hard.

Each was then measured again and its fish adjusted until it sat on the
line (the table above): 13 and 15 a fish or two fewer, 22 a fourth fish.
14 is the one still over (+8): a wall in front of four fishermen is hard
however low it is, and it took a puffer as the opening fish to get it
there.

## What's left

- **6 and 8 are still a little over** (+8, +10). They are the Zip and Dive
  levels; both tricks need a well-timed tap, which is exactly what a shaky
  hand hasn't got. They're no longer spikes (27 and 32, between 21 and 32),
  but they aren't dips either.
- **Fish to spare shrink as you go** -- about three spare on levels 5 to 9,
  one or less from 21 on -- so three stars (which need a fish to spare)
  get properly hard at the end.
- **Variety held up**: every level has at least three ways in, and the mix
  of flat, middling and lobbed first shots differs level to level. 27 is
  the narrowest (nearly all flat shots at the first man: everything's
  under the jib).

## Changing a level

1. Change it in `games/mad-fish/model.js`.
2. `node --test test/mad-fish.test.mjs` (it still stands up by itself, and
   so on).
3. `node tools/mad-fish-eval.mjs N` and compare *Difficulty* with *Target*.
   Within five either way is as close as the measuring can tell.
4. Too hard? Another fish is the gentlest fix; then less shelter (a roof
   off, wood for stone, a man out in the open). Too easy? A fish fewer;
   then more shelter, a captain, stone. The `budget` list in the level's
   JSON says how often the practised player would have won with only the
   first one, two, three ... fish -- so what dropping the last fish would
   do, without running it again.
5. Put the new row in the table above (`--report --md`).
