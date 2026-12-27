// Huff & Puff: the rules, with no drawing (it runs in Node too). Pieces go
// from joint to joint on a grid of metres; what they're made of decides how
// hard they can be pulled and squeezed, what they weigh, how much wind they
// catch and what they cost. Then the levels: what's standing already, where
// you can build from, what has to stay up, and the test at the end.

export const G = 10; // (a pig weighs about 8)

// pull / squeeze: the force that breaks it, pulled apart or squeezed.
// buckle: squeezed, a piece longer than this bends sideways and gives way
//   sooner (by the square of its length, as real columns do).
// stiff: force for one whole length's stretch. weight: per metre.
// wind: how much wind it catches, per metre of its height. cost: per metre.
export const MATS = {
  straw: { name: 'Straw', pull: 15, squeeze: 9, buckle: 1.5, stiff: 900, weight: 0.4, wind: 0.5, cost: 1, max: 3, about: 'light and cheap, but weak' },
  stick: { name: 'Stick', pull: 42, squeeze: 42, buckle: 2.1, stiff: 5000, weight: 1, wind: 0.3, cost: 2, max: 3, about: 'good at pushing and pulling, but long ones bend' },
  brick: { name: 'Brick', pull: 9, squeeze: 170, buckle: 2.4, stiff: 9000, weight: 5, wind: 0.5, cost: 3, max: 2.3, about: 'hard to squash, but easy to pull apart' },
  rope: { name: 'Rope', pull: 60, squeeze: 0, buckle: 1, stiff: 3200, weight: 0.3, wind: 0.05, cost: 1, max: 8, about: 'only works when it is pulled' },
  // (Only ever there from the start.)
  wall: { name: 'Wall', pull: 60, squeeze: 90, buckle: 9, stiff: 6000, weight: 1.5, wind: 0.7, cost: 0, max: 9, about: 'boards: they catch the wind' },
  roof: { name: 'Roof', pull: 60, squeeze: 90, buckle: 9, stiff: 6000, weight: 1.5, wind: 0.5, cost: 0, max: 9, about: 'thatch' },
  beam: { name: 'Beam', pull: 60, squeeze: 90, buckle: 9, stiff: 6000, weight: 1.5, wind: 0.3, cost: 0, max: 9, about: 'a strong floor beam' },
  road: { name: 'Road', pull: 38, squeeze: 90, buckle: 9, stiff: 6000, weight: 2, wind: 0.2, cost: 0, max: 9, about: 'the road' },
};

export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const key = (p) => `${p[0]},${p[1]}`;
// (Rounded up, so two short pieces never cost less than a long one.)
export const costOf = (mat, len) => Math.ceil(MATS[mat].cost * len - 1e-6);
export const pieceCost = (p) => (p.fixed ? 0 : costOf(p.mat, dist(p.a, p.b)));
export const total = (pieces) => pieces.reduce((n, p) => n + pieceCost(p), 0);

// How hard this piece can be squeezed before it gives: less, if it's long.
export function squeezeLimit(mat, len) {
  const m = MATS[mat];
  return m.squeeze * Math.min(1, (m.buckle / len) ** 2);
}

// 'wall 3,0 3,2; stick 0,0 1,1' -> pieces.
const SHORT = { s: 'stick', w: 'straw', b: 'brick', r: 'rope' };
export function parse(text, fixed = false) {
  return text.split(';').map((t) => t.trim()).filter(Boolean).map((t) => {
    const [mat, a, b] = t.split(/\s+/);
    const p = { mat: SHORT[mat] || mat, a: a.split(',').map(Number), b: b.split(',').map(Number) };
    if (fixed) p.fixed = true;
    return p;
  });
}
const points = (text) => text.split(' ').filter(Boolean).map((t) => t.split(',').map(Number));
const spread = (x0, x1, y = 0) => Array.from({ length: x1 - x0 + 1 }, (_, k) => `${x0 + k},${y}`).join(' ');
const roadway = (x0, x1, y = 0) => Array.from({ length: x1 - x0 }, (_, k) => `road ${x0 + k},${y} ${x0 + k + 1},${y}`).join('; ');

// ----------------------------------------------------------------- tests
// What happens when you press Test, one after another.
const puff = (force, dir = 1, blows = 2) => ({ t: 'puff', force, dir, blows });
const cart = (weight, who = 'pigs') => ({ t: 'cart', weight, who });
const snow = (weight) => ({ t: 'snow', weight });
const stomp = (size) => ({ t: 'stomp', size });

// ---------------------------------------------------------------- levels
// box: [x0, y0, x1, y1], where you can build. anchors: joints fixed in the
// ground. stands: what's there already (it costs nothing and stays). pigs:
// joints with a pig on, who has to stay up there; keep: joints that have to
// stay put with nobody on. gap: a river from x to x. mats: what you're
// given; coins: how much you can spend. stars: spend this or less for
// three, two. tip: the idea, before; hint: what to do, if you ask; plan: one
// way to do it (the blueprint); fact: a word about the real thing, after.
// rooms, inside, flags, sign: only to look at.
export const CHAPTERS = [
  { name: 'Windy houses', from: 1, about: 'Stop the wolf blowing them down.' },
  { name: 'Bridges', from: 9, about: 'Get the pigs over the river.' },
  { name: 'Tall buildings', from: 17, about: 'Up where the wind is strongest.' },
  { name: 'Master builders', from: 23, about: 'Everything at once.' },
];

const HOUSE = 'wall 3,0 3,2; wall 5,0 5,2; beam 3,2 5,2; roof 3,2 4,3; roof 5,2 4,3';

export const LEVELS = [
  // ---- Windy houses
  {
    name: 'The wobbly house', box: [1, 0, 7, 4], anchors: '3,0 5,0', stands: HOUSE, keep: '4,3',
    mats: ['stick'], coins: 12, stars: [6, 9], tests: [puff(8)],
    tip: 'A square folds flat when you push it. A **triangle** can’t! Drag a stick from corner to corner.',
    hint: 'Join the bottom of one wall to the top of the other.',
    fact: 'Look out for triangles on cranes, roofs and bicycles. They’re there for the same reason.',
    rooms: ['3,0 3,2 4,3 5,2 5,0'], inside: '4,0', flags: '4,3',
    plan: 's 3,0 5,2',
  },
  {
    name: 'Straw or sticks?', box: [1, 0, 7, 4], anchors: '3,0 5,0', stands: 'wall 3,0 3,3; wall 5,0 5,2; roof 3,3 5,2', keep: '3,3 5,2',
    mats: ['straw', 'stick'], coins: 12, stars: [6, 8], tests: [puff(9)],
    tip: 'Straw is cheap, but weak. The wolf blows **harder** today. Watch the colours: green is easy, red is nearly breaking.',
    hint: 'One straw snaps. Is there something stronger, or could two share the work?',
    fact: 'A push or a pull on part of a building is called a **load**.',
    rooms: ['3,0 3,3 5,2 5,0'], inside: '4,0', flags: '3,3',
    plan: 's 3,0 5,2',
  },
  {
    name: 'Upstairs, downstairs', box: [1, 0, 7, 6], anchors: '3,0 5,0',
    stands: 'wall 3,0 3,2; wall 5,0 5,2; beam 3,2 5,2; wall 3,2 3,4; wall 5,2 5,4; beam 3,4 5,4; roof 3,4 4,5; roof 5,4 4,5', keep: '4,5',
    mats: ['straw', 'stick'], coins: 14, stars: [12, 13], tests: [puff(3.4)],
    tip: 'Two floors, two squares. The wind on the top floor has to get **all the way down** to the ground.',
    hint: 'Every floor needs a brace. Which floor works harder?',
    fact: 'The bottom of a building has to carry the wind from every floor above it.',
    rooms: ['3,0 3,2 5,2 5,0', '3,2 3,4 4,5 5,4 5,2'], inside: '4,0 4,2', flags: '4,5',
    plan: 's 3,0 5,2; s 3,2 5,4',
  },
  {
    name: 'The long barn', box: [0, 0, 8, 4], anchors: '1,0 3,0 5,0 7,0',
    stands: 'wall 1,0 1,2; beam 3,0 3,2; beam 5,0 5,2; wall 7,0 7,2; beam 1,2 3,2; beam 3,2 5,2; beam 5,2 7,2; roof 1,2 2,3; roof 2,3 3,2; roof 3,2 4,3; roof 4,3 5,2; roof 5,2 6,3; roof 6,3 7,2', keep: '2,3 6,3',
    mats: ['straw', 'stick'], coins: 20, stars: [6, 12], tests: [puff(4)],
    tip: 'Three squares in a row, all holding hands along the top. Do they **all** need a brace?',
    hint: 'If one square can’t fold, the ones joined to it can’t either.',
    fact: 'Real barns and big sheds often have braces in only one or two of their squares.',
    rooms: ['1,0 1,2 2,3 3,2 4,3 5,2 6,3 7,2 7,0'], inside: '2,0 4,0 6,0', flags: '2,3 6,3',
    plan: 's 1,0 3,2',
  },
  {
    name: 'Rope trick', box: [1, 0, 7, 4], anchors: '1,0 3,0 5,0 7,0', stands: `${HOUSE}; rope 5,0 3,2`, keep: '4,3',
    mats: ['rope'], coins: 3, stars: [3, 3], tests: [puff(14)],
    tip: 'Rope is strong when it’s **pulled**, and no use at all when it’s pushed. One’s there already, and you can afford **one more**.',
    hint: 'The wind pushes the roof away from the wolf. Which two joints would get further apart if it fell?',
    fact: 'Tents and sailing boats’ masts are held up by ropes, and all a rope ever does is pull.',
    rooms: ['3,0 3,2 4,3 5,2 5,0'], inside: '4,0', flags: '4,3',
    plan: 'r 3,0 5,2',
  },
  {
    name: 'The wolf walks round', box: [1, 0, 7, 5], anchors: '2,0 4,0 6,0', stands: 'wall 2,0 2,2; beam 4,0 4,2; wall 6,0 6,2; beam 2,2 4,2; beam 4,2 6,2; roof 2,2 4,4; roof 6,2 4,4; beam 4,2 4,4', keep: '4,4',
    mats: ['rope', 'straw'], coins: 12, stars: [6, 9], tests: [puff(6.6), puff(6.6, -1)],
    tip: 'He blows from one side, then **walks round** and blows from the other!',
    hint: 'One rope for each way the wind blows makes an X.',
    fact: 'Lots of buildings have a big X of thin steel rods. One rod works when the wind blows one way, one for the other.',
    rooms: ['2,0 2,2 4,4 6,2 6,0'], inside: '3,0 5,0', flags: '4,4',
    plan: 'r 2,0 4,2; r 4,0 2,2',
  },
  {
    name: 'Lookout post', box: [0, 0, 8, 5], anchors: spread(1, 7), stands: '', pigs: '4,3',
    mats: ['straw', 'stick'], coins: 40, stars: [23, 30], tests: [puff(16), puff(16, -1)],
    tip: 'Nothing to start with this time! Build up to the pig, before her balloon pops.',
    hint: 'Legs spread wide hold better than legs close together, but no stick is longer than three meters.',
    fact: 'Legs spread wide are hard to push over: think of a stool, or a camera on its tripod.',
    plan: 's 2,0 3,2; s 4,0 3,2; s 4,0 5,2; s 6,0 5,2; s 3,2 5,2; s 3,2 4,3; s 5,2 4,3',
  },
  {
    name: 'Snowed under', box: [0, 0, 8, 5], anchors: spread(1, 7), stands: 'roof 2,2 4,3; roof 4,3 6,2; beam 2,2 4,2; beam 4,2 6,2; beam 4,2 4,3', keep: '4,3 2,2 6,2',
    mats: ['stick', 'brick'], coins: 40, stars: [20, 24], tests: [snow(90), puff(7.5)],
    tip: 'Snow is heavy, and it **squashes** what’s under it. Bricks love to be squashed.',
    hint: 'Bricks straight up under the snow. Then a brace, so the wind can’t fold it.',
    fact: 'Stone and brick are strong when they’re squeezed, and weak when they’re stretched.',
    inside: '3,0 5,0',
    plan: 'b 2,0 2,2; b 6,0 6,2; s 2,2 4,0; s 4,0 6,2',
  },
  // ---- Bridges
  {
    name: 'Over the brook', box: [0, -2, 6, 3], gap: [2, 4, 2], anchors: '2,0 4,0 2,-1 4,-1', stands: roadway(2, 4),
    mats: ['straw', 'stick'], coins: 12, stars: [3, 6], tests: [cart(18)],
    tip: 'The road bends in the middle, where it’s only joined. Hold it **up from below**.',
    hint: 'Two sticks from the banks, meeting under the middle of the road.',
    fact: 'Slanting props that hold something up are called **struts**.',
    plan: 's 2,-1 3,0; s 3,0 4,-1',
  },
  {
    name: 'The stream', box: [0, -3, 8, 3], gap: [2, 6, 3], anchors: '2,0 6,0 2,-1 6,-1 2,-2 6,-2', stands: roadway(2, 6),
    mats: ['straw', 'stick'], coins: 34, stars: [15, 22], tests: [cart(28)],
    tip: 'A wider one: three joints in the road to hold up now. Everything has to lean on the **banks** in the end.',
    hint: 'Hold up each joint, and join what holds them so it can’t fold.',
    fact: 'Every push on a bridge ends up in the ground at its ends, so good banks matter as much as a good bridge.',
    plan: 's 2,-1 3,0; s 6,-1 5,0; s 2,-2 3,-1; s 6,-2 5,-1; s 3,-1 4,0; s 5,-1 4,0; s 3,-1 3,0; s 5,-1 5,0',
  },
  {
    name: 'Boats below', box: [0, 0, 8, 4], gap: [2, 6, 2], anchors: '2,0 6,0', stands: roadway(2, 6), boats: true,
    mats: ['straw', 'stick'], coins: 40, stars: [20, 27], tests: [cart(28)],
    tip: 'Boats need to sail under, so there’s no building below. Hold the road up from **above**.',
    hint: 'Triangles standing on the road, joined along the top.',
    fact: 'A row of triangles holding up a road is called a **truss**.',
    plan: 's 2,0 3,1; s 3,1 3,0; s 3,1 4,0; s 3,1 5,1; s 5,1 4,0; s 5,1 5,0; s 5,1 6,0',
  },
  {
    name: 'Hang it', box: [0, 0, 8, 4], gap: [2, 6, 2], anchors: '2,0 6,0 2,3 6,3', stands: roadway(2, 6), cliffs: 3, boats: true,
    mats: ['rope'], coins: 24, stars: [11, 16], tests: [cart(24)],
    tip: 'Tall posts, and nothing but rope. Everything rope holds has to **hang** from something.',
    hint: 'From the top of the posts straight down to the joints in the road.',
    fact: 'The Golden Gate Bridge hangs from two giant cables, and each is made of more than 27,000 wires.',
    plan: 'r 2,3 3,0; r 2,3 4,0; r 6,3 4,0; r 6,3 5,0',
  },
  {
    name: 'Squeeze and pull', box: [0, 0, 8, 4], gap: [2, 6, 2], anchors: '2,0 6,0', stands: roadway(2, 6), boats: true,
    mats: ['brick', 'rope'], coins: 40, stars: [19, 23], tests: [cart(19)],
    tip: 'Bricks for what’s **squeezed**, rope for what’s **pulled**. Look for the arrows: →← is squeezed, ←→ is pulled.',
    hint: 'A brick arch over the road, and the road hung from it on ropes.',
    fact: 'Engineers have names for these: being squeezed is **compression**, and being pulled is **tension**.',
    plan: 'b 2,0 3,1; b 3,1 5,1; b 5,1 6,0; r 3,1 3,0; r 5,1 5,0; r 3,1 4,0; r 5,1 4,0',
  },
  {
    name: 'Big river', box: [0, 0, 10, 4], gap: [2, 8, 2], anchors: '2,0 8,0', stands: roadway(2, 8), boats: true,
    mats: ['stick', 'rope'], coins: 60, stars: [29, 36], tests: [cart(16)],
    tip: 'Six meters across. A row of triangles is called a **truss**: real railway bridges are made this way.',
    hint: 'Triangles all along, with the top joined up. The middle of the top works hardest.',
    fact: 'Lots of railway bridges are trusses. Next time you cross one, count the triangles.',
    plan: 's 2,0 3,1; r 3,1 3,0; s 3,1 4,0; s 3,1 5,1; s 4,0 5,1; r 5,1 5,0; s 5,1 6,0; s 5,1 7,1; s 6,0 7,1; r 7,1 7,0; s 7,1 8,0',
  },
  {
    name: 'The rock in the river', box: [0, -2, 10, 4], gap: [1, 9, 2], anchors: '1,0 9,0 1,-1 9,-1 5,-1', rock: [5, -1], stands: roadway(1, 9),
    mats: ['stick', 'rope', 'brick'], coins: 70, stars: [29, 38], tests: [cart(24)],
    tip: 'Eight meters, but there’s a rock half way. Two short bridges are easier than one **long** one.',
    hint: 'A pillar on the rock first. Then each half is a bridge you’ve built before.',
    fact: 'A support standing in the water is called a **pier**.',
    plan: 'b 5,-1 5,0; s 1,-1 2,0; s 5,-1 4,0; s 2,0 3,1; s 3,1 4,0; r 3,1 3,0; s 5,-1 6,0; s 9,-1 8,0; s 6,0 7,1; s 7,1 8,0; r 7,1 7,0',
  },
  {
    name: 'The great rope bridge', box: [0, -2, 10, 5], gap: [1, 9, 2], anchors: '1,0 9,0 0,0 10,0 3,-1 7,-1', rock: [3, -1, 7, -1], stands: roadway(1, 9),
    mats: ['stick', 'rope', 'brick'], coins: 90, stars: [32, 42], tests: [cart(16), cart(25, 'pumpkins')],
    tip: 'Two rocks to build towers on, and a second cart full of **pumpkins**. Heavy!',
    hint: 'Towers up from the rocks, ropes from the top to the road on both sides so they balance.',
    fact: 'A bridge with ropes fanning out from its towers is called a **cable-stayed** bridge.',
    plan: 'b 3,-1 3,0; b 7,-1 7,0; b 3,0 3,2; b 7,0 7,2; r 3,2 1,0; r 3,2 2,0; r 3,2 4,0; r 3,2 5,0; r 7,2 5,0; r 7,2 6,0; r 7,2 8,0; r 7,2 9,0',
  },
  // ---- Tall buildings
  {
    name: 'Crow’s nest', box: [1, 0, 7, 5], anchors: '3,0 5,0', stands: '', pigs: '4,4',
    mats: ['stick'], coins: 40, stars: [25, 32], tests: [puff(4.8), puff(4.8, -1)],
    tip: 'Four meters up, on a small plot. Build it like a **ladder of triangles**.',
    hint: 'Two legs, a rung, a cross brace, and again.',
    fact: 'Electricity pylons are built just like this: tall ladders of triangles.',
    plan: 's 3,0 3,2; s 5,0 5,2; s 3,2 5,2; s 3,0 5,2; s 3,2 4,4; s 5,2 4,4',
  },
  {
    name: 'Wide at the bottom', box: [0, 0, 8, 7], anchors: spread(1, 7), stands: '', pigs: '4,6',
    mats: ['stick', 'straw'], coins: 75, stars: [52, 62], tests: [puff(3.6), puff(3.6, -1)],
    tip: 'The wind is stronger higher up, and a tall tower is a long **lever**. Where do the legs want to be?',
    hint: 'A wide base, getting narrower on the way up, with a rung every two meters.',
    fact: 'The Eiffel Tower’s legs spread wide at the bottom, which helps it stand up to the wind.',
    plan: 's 2,0 3,2; s 6,0 5,2; s 3,2 5,2; s 2,0 4,1; s 4,1 5,2; s 6,0 4,1; s 4,1 3,2; s 3,2 3,4; s 5,2 5,4; s 3,4 5,4; s 3,2 5,4; s 3,4 4,6; s 5,4 4,6',
  },
  {
    name: 'Tie it down', box: [0, 0, 8, 7], anchors: '0,0 4,0 8,0', stands: 'beam 4,0 4,3; beam 4,3 4,6', pigs: '4,6',
    mats: ['rope'], coins: 40, stars: [24, 30], tests: [puff(10), puff(10, -1)],
    tip: 'One thin mast. Radio masts taller than any tower stand up just like this, on **ropes**.',
    hint: 'Ropes from the mast down to both sides. The joint half way up needs them too.',
    fact: 'The ropes that hold up a mast are called **guys**.',
    plan: 'r 0,0 4,3; r 8,0 4,3; r 4,6 0,0; r 4,6 8,0',
  },
  {
    name: 'The water tower', box: [0, 0, 8, 6], anchors: spread(1, 7), stands: 'beam 3,4 5,4', tank: '3,4 5,4', tankWeight: 60,
    mats: ['stick', 'brick', 'rope'], coins: 70, stars: [38, 46], tests: [puff(1.8), puff(1.8, -1)],
    tip: 'A tank full of water, four meters up. Heavy things up high need strong legs **and** braces.',
    hint: 'Bricks straight up under the tank. Then stop them folding.',
    fact: 'Water towers are up high so the weight of the water pushes it down the pipes to your tap.',
    plan: 'b 3,0 3,2; b 3,2 3,4; b 5,0 5,2; b 5,2 5,4; s 3,2 5,2; s 3,0 5,2; s 3,2 5,4',
  },
  {
    name: 'Stomp!', box: [0, 0, 8, 6], anchors: spread(2, 6), stands: '', pigs: '3,4 5,4',
    mats: ['stick', 'rope', 'straw'], coins: 80, stars: [33, 42], tests: [stomp(0.04), stomp(0.057)],
    tip: 'The wolf’s out of puff, so he **stomps**. The ground shakes, and everything heavy up high wants to stay behind.',
    hint: 'Keep it light, and brace every square both ways.',
    fact: 'Where there are earthquakes, buildings are made to bend and sway without breaking.',
    plan: 's 3,0 3,2; s 5,0 5,2; s 3,2 5,2; s 3,0 5,2; s 3,2 3,4; s 5,2 5,4; s 3,4 5,4; s 3,2 5,4',
  },
  {
    name: 'Skyscraper', box: [0, 0, 8, 9], anchors: spread(1, 7), stands: '', pigs: '4,8 3,4 5,4',
    mats: ['stick', 'rope', 'brick'], coins: 120, stars: [72, 88], tests: [puff(1), puff(1, -1), puff(1.2, 1, 1)],
    tip: 'Eight meters high, with a pig on the roof and two on the balcony. Use **everything** you know.',
    hint: 'Strong and wide at the bottom, light at the top.',
    fact: 'The tops of real skyscrapers sway a little in a strong wind. They’re built to.',
    plan: 's 2,0 3,2; s 6,0 5,2; s 3,2 5,2; s 4,0 3,2; s 4,0 5,2; s 3,2 3,4; s 5,2 5,4; s 3,4 5,4; s 3,2 5,4; s 5,2 3,4; s 3,4 3,6; s 5,4 5,6; s 3,6 5,6; s 3,4 5,6; s 3,6 4,8; s 5,6 4,8',
  },
  // ---- Master builders
  {
    name: 'The windy bridge', box: [0, 0, 10, 5], gap: [2, 8, 2], anchors: '2,0 8,0 1,0 9,0', stands: `${roadway(2, 8)}; wall 5,0 5,2`, keep: '5,2', boats: true,
    mats: ['stick', 'rope', 'brick'], coins: 80, stars: [32, 40], tests: [puff(9), puff(9, -1), cart(18)],
    tip: 'A sign in the middle of the bridge catches the **wind**, and then the cart comes over.',
    hint: 'A truss for the cart. Tie the top of the sign to it on both sides.',
    fact: 'Engineers try out models of big bridges in **wind tunnels** before they build them.',
    sign: '5,0 5,2',
    plan: 's 2,0 3,1; r 3,1 3,0; s 3,1 4,0; s 3,1 5,2; s 4,0 5,2; s 6,0 5,2; s 5,2 7,1; s 6,0 7,1; r 7,1 7,0; s 7,1 8,0',
  },
  {
    name: 'The wolf comes to dinner', box: [0, -2, 10, 5], gap: [1, 9, 2], anchors: '0,0 1,0 9,0 10,0 1,-1 9,-1', stands: roadway(1, 9), boats: true,
    mats: ['stick', 'rope', 'brick'], coins: 130, stars: [68, 80], tests: [cart(11), cart(18, 'wolf')],
    tip: 'All that blowing has made him hungry, so the pigs have asked him to supper. He’s **big**. Can your bridge hold a wolf?',
    hint: 'Eight meters with nothing in the middle: a deep truss, bricks along the top, and help from the banks.',
    fact: 'Real bridges get tested too. Sometimes a row of heavy trucks is parked on a new one before it opens.',
    plan: 'b 1,0 2,2; s 2,2 2,0; b 2,2 4,2; s 2,2 3,0; s 3,0 4,2; r 4,2 4,0; b 4,2 6,2; s 4,2 5,0; s 5,0 6,2; r 6,2 6,0; b 6,2 8,2; s 6,2 7,0; s 7,0 8,2; s 8,2 8,0; b 8,2 9,0',
  },
];
export const COUNT = LEVELS.length;

// Free play: a plot, everything to build with, and nothing to pay or to
// pass. Pieces can start from any dot, and the wolf only comes if he's called.
// (Its plan is just the picture on its button, till there's something built.)
const FREE = {
  name: 'Free play', free: true, box: [0, 0, 8, 8], anchors: spread(0, 8), stands: '', inside: '1,0 4,0 7,0',
  mats: ['straw', 'stick', 'brick', 'rope'], coins: Infinity, stars: [Infinity, Infinity], tests: [puff(4), puff(4, -1)],
  tip: 'Build **whatever you like**! Drag from dot to dot. The wolf only comes if you call him.',
  plan: 'b 2,0 2,2; b 6,0 6,2; s 2,2 4,2; s 4,2 6,2; s 4,0 2,2; s 4,0 6,2; s 2,2 3,3; s 3,3 4,4; s 4,4 5,3; s 5,3 6,2; w 3,3 4,2; w 5,3 4,2; w 4,2 4,4',
};

export const freePlay = () => ready('free', FREE);
export const level = (n) => ready(n, LEVELS[n - 1]);

function ready(n, d) {
  const stands = parse(d.stands, true);
  const pigs = points(d.pigs || '');
  const tank = points(d.tank || '');
  return {
    n,
    ...d,
    anchors: points(d.anchors),
    stands,
    pigs,
    tank,
    keep: points(d.keep || ''),
    inside: points(d.inside || ''),
    flags: points(d.flags || ''),
    sign: d.sign && points(d.sign),
    rooms: (d.rooms || []).map(points),
    plan: parse(d.plan),
    chapter: CHAPTERS.filter((c) => c.from <= n).at(-1),
  };
}

export function stars(L, spent) {
  return spent <= L.stars[0] ? 3 : spent <= L.stars[1] ? 2 : 1;
}

// ------------------------------------------------------------- building
// Is (x, y) inside the ground (or the river)? Joints can't go there.
export function buried(L, [x, y]) {
  if (L.anchors.some((a) => a[0] === x && a[1] === y)) return false;
  if (!L.gap) return y <= 0;
  const [x0, x1, deep] = L.gap;
  if (x <= x0 || x >= x1) return y <= (L.cliffs && (x === x0 || x === x1) ? L.cliffs : 0);
  return y <= -deep;
}

// Strictly between a and b, on the line?
function between(p, a, b) {
  const cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  if (Math.abs(cross) > 1e-9) return false;
  const d = (p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]);
  return d > 1e-9 && d < dist(a, b) ** 2 - 1e-9;
}

// Every joint there is to build from: anchors, pigs, ends of pieces.
export function joints(L, pieces) {
  const m = new Map();
  const add = (p) => m.set(key(p), p);
  L.anchors.forEach(add);
  L.pigs.forEach(add);
  for (const p of [...L.stands, ...pieces]) {
    add(p.a);
    add(p.b);
  }
  return [...m.values()];
}

// Can a piece of `mat` go from a to b? '' if it can, or why not.
export function refuse(L, pieces, mat, a, b) {
  const len = dist(a, b);
  if (len < 0.5) return 'short';
  if (len > MATS[mat].max + 1e-6) return 'long';
  const [x0, y0, x1, y1] = L.box;
  if (b[0] < x0 || b[0] > x1 || b[1] < y0 || b[1] > y1) return 'outside';
  if (buried(L, a) || buried(L, b)) return 'buried';
  // (Not through the bank.)
  for (let k = 1; k < 12; k++) {
    const p = [a[0] + ((b[0] - a[0]) * k) / 12, a[1] + ((b[1] - a[1]) * k) / 12];
    if (under(L, p)) return 'buried';
  }
  for (const s of L.stands) if (between(b, s.a, s.b) || between(a, s.a, s.b)) return 'solid';
  const all = [...L.stands, ...pieces];
  const parts = split(L, pieces, { mat, a, b });
  if (parts.every((q) => all.some((p) => same(p, q)))) return 'taken';
  // (All of it counted again: cutting a piece in two can cost a coin.)
  if (total(place(L, pieces, mat, a, b)) > L.coins) return 'coins';
  return '';
}
function under(L, [x, y]) {
  if (!L.gap) return y < -1e-6;
  const [x0, x1, deep] = L.gap;
  if (x > x0 + 1e-6 && x < x1 - 1e-6) return y < -deep;
  return y < -1e-6;
}
const same = (p, q) => (key(p.a) === key(q.a) && key(p.b) === key(q.b)) || (key(p.a) === key(q.b) && key(p.b) === key(q.a));

// The new piece, cut at any joint it passes through (so it's joined there).
function split(L, pieces, p) {
  const on = joints(L, pieces).filter((q) => between(q, p.a, p.b)).sort((q, r) => dist(q, p.a) - dist(r, p.a));
  const pts = [p.a, ...on, p.b];
  return pts.slice(1).map((q, k) => ({ mat: p.mat, a: pts[k], b: q }));
}

// The pieces with a new one put in: a new list.
export function place(L, pieces, mat, a, b) {
  const all = [...L.stands, ...pieces];
  const parts = split(L, pieces, { mat, a, b }).filter((q) => !all.some((p) => same(p, q)));
  // Its ends may land half way along pieces already there: those are cut in two.
  const out = [];
  for (const p of pieces) {
    const cuts = [a, b].filter((q) => between(q, p.a, p.b)).sort((q, r) => dist(q, p.a) - dist(r, p.a));
    if (!cuts.length) {
      out.push(p);
      continue;
    }
    const pts = [p.a, ...cuts, p.b];
    for (let k = 1; k < pts.length; k++) out.push({ mat: p.mat, a: pts[k - 1], b: pts[k] });
  }
  return [...out, ...parts];
}

// Every dot on the grid that a joint can go on.
export function grid(L) {
  const [x0, y0, x1, y1] = L.box;
  const out = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (!buried(L, [x, y])) out.push([x, y]);
  return out;
}

// The pieces with no way down to the ground, through others or not.
export function adrift(L, pieces) {
  const held = new Set(L.anchors.map(key));
  let left = [...L.stands, ...pieces];
  for (;;) {
    const on = left.filter((p) => held.has(key(p.a)) || held.has(key(p.b)));
    if (!on.length) return left;
    for (const p of on) held.add(key(p.a)).add(key(p.b));
    left = left.filter((p) => !on.includes(p));
  }
}

// Anything missing before it's worth a test? (A pig with nothing under her.)
export function unready(L, pieces) {
  const has = new Set([...L.stands, ...pieces].flatMap((p) => [key(p.a), key(p.b)]));
  return L.pigs.filter((p) => !has.has(key(p)));
}
