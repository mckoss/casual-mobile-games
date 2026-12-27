# Pocket Arcade: design notes

How each game works and why, for keeping development consistent. The
README says what the games are; this says how they're meant to play.

## Principles shared by every game

- **Offline first, no accounts, no ads.** What you play is cached as you
  play it, so it works with no network after that: the app shell on the
  first visit, a game when it's opened, the whole arcade once you're on its
  home screen or have installed it. A link to one game (`#/morse`) is
  shareable and downloads just that game; every level page has a link to
  the arcade. Once you've had the whole arcade, every update makes sure it
  has all of it (new games too) before it offers to install -- but only
  downloads what changed: `sw-manifest.js` lists a hash of each file, and a
  file whose copy on the device still matches is copied across from the
  old cache. (Not HTTP ETags: GitHub Pages bases them on when each file was
  deployed, so every file looks new after every release.) A downloaded
  file is checked against that hash too: for a few minutes after a release
  the CDN can still hand out the old copy of a file, and kept, an iPad ran
  the new version's styles with the old version's game till the next
  update. A file with the wrong hash is asked for again with `?v=<hash>`,
  which no cache on the way has seen.
  Graphics are mostly drawn on a canvas and most sound is synthesised (Web
  Audio), which keeps the download small -- but recorded audio and images
  are fine where they make a game better (Lunar Lander's "The Eagle has
  landed" clip and its Earthrise scenery), as long as they're cached for
  offline play. The sound comes on with the first tap (as phones require:
  on the press, the lift or the click -- an iPhone may not count the
  press -- with a moment of silence played right then, which is what iOS
  waits for), plays as media (the iPhone's audio session set to
  playback, so the ring/silent switch doesn't silence it -- Web Audio is
  otherwise "ambient"), and comes back on when the app does (iOS leaves
  it "interrupted" after the phone's locked or the app's put away).
  Background music (the lift's bossa nova, the calliope, the hornpipe) is
  synthesised too, but not as it plays: each tune, once round, is played
  into a recording when the game opens (`musicLoop`, an offline audio
  context; a second or so, mostly off the page's thread) and that's
  looped -- what's still ringing at the end of the recording added back
  in at its start, so the join can't be heard. Playing a recording is
  the audio system's own work, so a busy page (a 3D round, the physics,
  a pause to tidy up memory) can't hold the notes up. (Made note by note
  as it went, a little way ahead, the music stuttered on a phone after a
  few rounds of Carnival Shoot-Out.)
- **Phone first.** Every game plays with one thumb on a phone, upright
  unless the game needs the width (Breakout plays either way); tablets get
  the extra room used well, not just stretched.
- **Levels are the same for everyone.** Level *n* is built from a seed
  (`seedFor(n)`), so it's the same day, maze or puzzle on every device and
  every replay. Generated puzzles are checked solvable, and par is the
  solver's best.
- **Short sessions.** A level takes a few minutes at most; progress (the
  furthest level and the best stars) is saved on the device.
- **Fair scoring.** Stars measure how well you did against something
  concrete -- par moves, the computer's dispatcher, the letters found
  first time -- and the end card says what it was.
- **Learn by playing.** Rules are shown by a short intro card or a hint the
  first time they matter, not a manual.
- **Changelog for players.** `CHANGELOG.md` entries describe what players
  can see -- new games and features, changes to how things play, anything
  taken away -- not internal fixes or renames.

## Benji's Town

For a three-year-old (Benji, who loves cars): no reading, no losing, big
pictures and a sound for every touch.

- Free play: no levels, no days, no missions. One little town, and
  everything there is to do in it, any time: along the bottom, a big
  picture for each thing to do (🗑️ the bins, ✉️ the post, 🚌 the school
  run, 💰 the money, 🥕 the farm's food, 🚕 a taxi ride, 🐕 the dog's walk,
  🧱 a house, 🏗️ the tower, 🚑 🚁 the hospital, ✈️ a flight, ⛴️ dinner on
  Island City, 🔥 a fire, 🦹 a robber), each in its helper's colour. Tap
  one and its helper's off to do it (driving: into its seat) -- or tap
  the helper itself, in the town, when it has nothing to do. Done, and
  it can be done again, as often as you like; while it's under way its
  picture has a gold ring round it. (`ACTIVITIES`, and `newJobs` for the
  jobs of each, in `town.js`; `startActivity` in `play.js`.)
- The day and the night still go round: the clock runs by itself (a
  whole day about six minutes, `FREE_DAY`) whatever you're doing --
  "Good morning!", "Lunch time!", "Good evening!", and at night "It's
  night time! Turn on your headlights!": the sky deep blue, the moon and
  the stars out, lights on in the windows, the streetlamps on the corners
  and the cars' headlights glowing. Nobody goes home to bed; everything
  can be done at any time, night or day. The sky goes round with the
  clock: gold at sunrise and sunset, the sun going over. The title shows
  the time of day (🌅 🌤️ ☀️ 🌇 🌙).
- The town grows as you build: houses built and the tower's storeys stay
  built, kept from one visit to the next (`{ built, tower }`, saved as
  each is done). With every lot built on, 🧱 starts again on empty lots;
  with the tower finished, 🏗️ digs a new one. (From the days it used to
  have, a town carries on as far as it had got: `fromDay`.) The button
  top right starts a new town, for a grown-up -- it asks first.

- A town on a 17 x 17 grid (it was 13 x 13, three streets each way, till
  it was found a little small): four streets each way, three tiles
  apart (room to queue between the corners), each running on two tiles
  past its last corner to a turning circle at the edge of town -- round an
  island with a little tree, keeping it on your left, instead of a U-turn.
  Between them houses, the post office, the dump, the builders' yard, the
  park, a shop, a café, the school, the bank and empty lots (the dump,
  the police station, the school and the bank each beside the end of a
  street, where their trucks park out of the traffic) (the post office's sign a red postbox 📮, so it
  isn't mistaken for a house waiting for a letter ✉️). Cars and people
  potter about; tap one and it honks or hops. A job at a place is done
  by pulling up on any street beside it (a corner house has two), and a
  helper's jobs come in any order -- except the trip to the dump, and
  home from the park, which come last.
- In 3D, seen from above at an angle (isometric), like a toy town on a
  block of earth: houses with walls, doors, windows and pitched roofs,
  trucks with cabs and wheels (the mixer's drum turning), people with legs
  that walk. Two big round-arrow buttons at the bottom turn the town a
  quarter turn either way (a smooth half-second spin), to see behind
  things; anything standing between you and a helper turns see-through.
- The camera follows the action: tap a helper and it glides in close and
  follows it on its job (the postal worker at the door, the dog in the
  park); a moment after it's done, it eases back out to show all the
  helpers. It starts on the whole town. Dragging the ground looks round the town
  (it stays where you left it for eight seconds). Zoom in and out with the
  ＋ and － buttons top right (faded at either end), a pinch, or a mouse
  wheel: the camera keeps on following the action, that much closer in or
  further out -- from a little more than the whole town to a couple of
  houses across, whatever it's doing (close in on a helper at work, you
  can still pull right out to the whole town, and it stays out: the zoom
  is kept relative to where the camera would be, and limited only by how
  close it comes on screen, `fitK`).
- Kept smooth on a phone: the canvas is at most twice the screen's pixels
  (three times, on a big phone, was more than twice the drawing every
  frame for no visible difference); each emoji picture is drawn once at
  each size and kept as a bitmap (drawing the SVG every frame, dozens of
  them, was costly); and a slow frame doesn't slow the town down -- the
  time since the last frame goes by in steps of a twentieth of a second,
  so the helpers and the confetti keep their pace. The confetti is a
  quick burst: about two seconds down the screen.
- Road safety, shown not told. Every street has a sidewalk down each side,
  and people (the dog walker too) keep to them, crossing only at the zebra
  crossings by the intersections. Four intersections, corner to corner
  across town, have traffic lights: east-west and north-south take turns
  (green, yellow, then a moment of all red). Each light stands on the far
  right-hand corner for the traffic it's for, facing it, as in a real
  (drive-on-the-right) town: its lamps show only from in front -- from the
  driver's seat, the one lit up ahead on the right is yours, and the cross
  street's show their backs. Cars stop at the line on red,
  and people wait at the curb for the little walking man -- the red hand
  blinks when it's about to change, and nobody starts out then. At the
  other intersections cars go through one at a time; at the lights, only
  cars coming the same way, or from opposite ways both going straight on,
  go through together (no turning across anyone, and a truck turning
  swings wide). Everywhere, a car waits for anyone on a crosswalk it's
  about to drive over, and people don't step out while a car is going
  over theirs. Cars keep to the right-hand lane and queue behind each
  other; no car ever drives into another (each is a box the size it's
  drawn), and none goes into an intersection without room to get out of
  it, or past a car waiting there ahead of it. Cars never turn round in
  the street: going somewhere behind them, they go round the block, and
  only down the end of a street to a door there. A truck parked at a door
  stops clear of the crosswalk; held up behind one, a car pulls up behind
  it if that's where it was going, or waits -- and a helper with nothing
  to do that's in the way drives off home, to the end of its street --
  or, home already (parked there in the others' way), once round the block
  and back. (Pulled up short behind one, a car never stops with its tail
  in an intersection, and is set going along the street it's on.) And
  nobody is stuck for good: a helper driving itself, held up by cars for
  five seconds -- not by a light or someone crossing, by a jam -- honks,
  and the cars in its way pull over to the curb as they do for the fire
  engine. Driving yourself, the horn is yours to press, any time: a big
  📣 button along the bottom, beside the headlight switch (and a tap on the
  windshield; held up behind a car, the horn glows). Every press honks -- a real
  horn's sound, two notes together, deeper for the trucks -- the cars
  ahead make way, and a helper parked just in front with nothing to do
  drives off out of the way at once. A honking car drives down the middle to get by, still
  stopping for the lights and for people; and if it's still boxed in, it
  has right of way through the cars on the move for a moment (never
  through a parked one, and never stopping half way). When a helper is held up at a red light,
  the town says so: "Red light stop!" ... "Green light go!" (or "Wait
  for the walking man!" ... "Walk!").
- Helpers with jobs (driving, shown along the top in pictures that tick off): the
  **garbage truck** empties the bins put out by houses, then takes the load
  to the dump; the **mail van** takes letters and packages to the houses
  with a letter or package bubble, and at each the **postal worker** hops
  out, step by step and slowly enough to follow: round to the back of the
  van, the back doors swing open and out comes the letter or parcel, up to
  the house with it ("Here's your letter!", "A package for you!"), and
  back to hop in again (about seven seconds); the **dog walker** takes the dog to the park to play -- and
  there a big tennis-ball button by the dog throws the ball ("Fetch!"): it flies
  across the park, the dog runs after it, picks it up and brings it back
  ("Good dog!"), as often as you like (walking the dog yourself, the
  button's in the middle of the view once you've stopped there: you turn
  to look where it's going first, watch it fly, and watch the dog run for
  it and bring it back -- the park's trees near you see-through
  meanwhile -- then look ahead again; the ball lands where you can see it
  if anywhere can, never in the pond or on a tree) -- and home again; the **cement mixer** builds a house on an empty lot in three
  trips (slab, walls, roof), going back to the yard to load up in between
  -- concrete for the slab and the walls; for the roof, wood and tiles,
  so the drum comes off and it's a flatbed stacked with timbers and roof
  tiles (🪵 on its button) -- and at each, a spell of hammering (synthesised, like every sound:
  for each hit, a crack, the knock of the wood and the ring of the nail).
  Houses built stay built: the town grows as you go. The **school
  bus** (long and yellow, a head in a window for each child on board)
  goes round the houses where a child is waiting out front with a
  backpack 🎒 -- at each, the child walks out to the bus and hops on
  ("Hop on the bus!") -- then to the school (red brick, a bell tower, a
  flag), where they all get off and go in ("Have a great day at
  school!"). The **money truck** (armoured, dark green, a gold stripe)
  goes round the shops with money waiting (💰 by the door: the shop, the
  café, the post office) -- the guard goes in and comes out with a bag
  ("Here's the money!") -- then to the bank (white stone, columns, a
  pointed roof), the bags out of the back and into the bank ("The money
  is safe in the bank!"). Both work like the garbage truck: pick-ups in
  any order, the drop-off whenever there's something on board. The
  **food truck** (a white refrigerated box painted with fruit and
  vegetables) brings food from the **farm** (a little red barn and rows
  of vegetables, 🥕 waiting) to the **grocery store** (a big low shop,
  glass all along the front under a green awning). And the
  **taxi** (yellow, checked, a sign on the roof; it waits at the taxi
  stand) takes someone waiting outside their house, waving 🙋, to the
  grocery store ("Hop in!" -- then the driver asks "Where would you like
  to go?" and they answer "To the store, please!", 🛒), waits while they
  shop ("I got the groceries!"), and takes them home with their bag
  ("Thank you!") -- in that order. Driving the taxi yourself, once
  they're in, the camera comes back into the cab and the driver turns
  right round to the back seat (the world turning behind, the dashboard
  sliding away and the back of the cab sliding in): the back window with
  the street behind, the fare buckled in on the back seat in their own
  colour, smiling; the question in a bubble from the driver, then their
  answer in a bubble with a picture of the store, waving and talking --
  and round to the front again (about six seconds, `ASK`).
- The **hospital** (tall and white, a red cross over the door, a helipad
  on the roof) and its **ambulance** (white, a red stripe and cross, a
  light bar): someone poorly waits outside their house 🤒; the ambulance
  goes for them like the fire engine -- lights, its own quick siren,
  through red lights, everyone pulling over -- they're helped in ("Into
  the ambulance!"), and taken in to the doctors ("The doctors will help
  you feel better!"). And the **helicopter** (red and white, its rotor
  spinning) waits on the hospital roof: someone hurt out at the park or
  the farm 🤕, and it flies -- up off the roof, straight across town high
  over the houses, down on the street beside them -- picks them up and
  flies them back to the roof. (It flies itself; driving, you watch.)
- The **big building site** (2 x 2, behind an orange fence): 🏗️, a step
  at a time. First the **excavator** (yellow, on tracks, its arm
  scooping) digs the hole -- once ("Dig, dig, dig!"), and again deeper
  ("The hole is dug!"); then each time the **steel truck** (an orange
  cab, a flatbed) loads girders at the builders' yard ("Steel for the
  tower!") and brings them to the site: another storey ("Another floor on
  the tower!") -- glass between steel bands, the newest a bare steel
  frame, a yellow crane beside it -- six storeys, then the roof ("The
  tower is finished!"). Like the houses, it stays built, kept from one
  visit to the next -- and finished, 🏗️ starts a new one.
- The **airport** (a glassy terminal with its control tower, at the
  east edge of town, its runway out past the edge) and its **airplane**
  (white, a blue stripe, a row of windows): ✈️, a trip to
  **Island City** -- an island out in the sea west of town, with its own
  airstrip, tall bright buildings and palm trees. "All aboard!", along the
  runway and "Up we go!", high over the whole town, out over the sea,
  down onto the island ("Welcome to Island City!"), a while there, round,
  and all the way back ("Home again!"), the camera following it. One tap
  does the whole trip; it's done once it's home -- and then it can go
  again, as often as you like.
- **The ferry, and dinner on Island City:** at the west end of a street,
  on the shore, the **ferry terminal** (a little blue building, ⛴️), a
  wooden ramp out from the end of the street -- and the **car ferry**
  (white, a blue band, a flat grey car deck open at both ends, its little
  wheelhouse up on one side) that goes back and forth to Island City (it's
  double-ended: it sails back the way it came). **The family's car** is
  parked at their house (in its colour). Or drive it yourself -- it's
  always there in the picker, and it's yours as long as you like, job or
  no job (it doesn't put you back out over the town): anywhere about
  town, and down to the terminal and straight onto the ferry; over there
  ▲ takes you to the restaurant, then back to the ferry, and home (an
  outing of your own: `h.fun`, its stage). ⛴️ (or a tap on the car) and
  the family's off out to dinner on the island: drive to the terminal ("Let's drive onto the ferry!")
  and straight up the ramp onto the ferry's deck ("All aboard the
  ferry!"); it carries you across -- driving, you sit in the car on the
  deck, the island coming nearer -- and you drive off up the island's
  landing ("Welcome to Island City!"). **Island City** has a road now:
  up from the ferry's landing and round the south of the island (south of
  the airstrip), a white line down the middle, to a turning circle at
  the west end; on it the **restaurant** (🍝) and, next door, the **pizza
  place** (🍕). ▲ and you drive along it to the restaurant: out they get,
  in they go, and out again -- "Yum! Dinner was delicious!" -- then back
  along the road to the ferry ("Let's take the ferry home!"), across, off
  onto the street at the terminal, and home ("Let's drive home!").
  Four jobs in the tray (⛴️ 🍝 ⛴️ 🏠), one after another. If the ferry's
  over the other side when you get there, it comes across for you. (The
  island's places aren't on the town's streets: `Play.isle()` lays them
  out along its road, and a car there just goes along it to the next
  stop -- `isleDrive`; the ferry, `ferryUpdate`, carries the car on its
  deck and puts it back on the street, or on the island's road.) The sea
  goes all the way round Benji's Town (and the airport, out past it).
- At night it's dark: driving, the headlight switch glows till you turn
  them on, and "Turn on your headlights!" is said once a drive.
- **Surprises:** now and then by itself (every two or three minutes,
  `SURPRISE`) -- or any time from the bar, 🔥 or 🦹 -- a fire, or a
  robber; never both at once, nor while you're up in the airplane or the
  helicopter.
- **Fire!** A fire breaks out at a house: flames licking up from the roof and smoke rising, a crackle, and
  "Fire! Call the fire engine!" -- the camera takes a look, a 🔥 joins the
  jobs in the tray, and the **fire engine** (red, a ladder on top, a
  light bar on the cab) waits by the **firehouse** next to the post office
  (red brick, a big white garage door, a 🚒 sign), its button bouncing.
  Off it goes with its siren -- driven by you, or by itself -- lights
  flashing red and blue (a glow round each end of the light bar; from the
  driver's seat, in the top corners of the windshield), and the siren
  going round, quieter, all the way there -- a real siren's sound: one
  buzzy tone that never stops, sliding up and down (the fire engine's a
  slow, deep wail; the police car's a quicker, higher wee-woo, wee-woo),
  each round of it running straight on into the next. It doesn't stop for red
  lights, and drives down the middle of the street; every car within
  earshot (three tiles) pulls over to the curb and stops
  till it's gone by -- even a helper stopped on a job -- then eases back
  into its lane. A car caught in an intersection or part way round a
  corner keeps going, hugging the curb to get by, and any car the fire
  engine is waiting on gives way however far off it is. (It still waits
  for anyone on a crosswalk.) And should it still be held up by cars for
  a moment, it has right of way through them for a second or so: it can
  never be stuck. In sixty busy towns in the tests it always gets there,
  and no two other cars ever touch. At the house the hose arcs water onto the roof for
  three seconds, lights still flashing (a rush of
  water; driving, the camera floats out of the cab to watch), the flames
  die down and the smoke turns to steam: "You put out the fire, great
  job!".
- **Robbers!** A robber turns up
  at the shop or the café -- a cartoon burglar all in black (a black
  turtleneck, a black mask over the eyes, a black beanie) with a bag of
  swag, their picture over them -- standing outside on
  the side you can see: an alarm, and "Robber! Call the police!". The
  **police car** (white, a blue stripe, a light bar on its roof) waits at
  the **police station** on the east side of town (grey stone, a blue
  door and band, bars on its windows: the jail; a 🚓 sign). It races
  there as the fire engine does -- lights flashing red and blue, siren
  going, through the red lights, everyone pulling over -- and the officer
  (a peaked cap, a badge) gets out, puts the handcuffs on ("You caught
  the robber!", the camera out of the car to watch) and walks them back
  to the car. Then "Time to take the robber to jail!": off to the police
  station, lights off now, and in through its door with them: 🔒, "You
  took the robber to jail! Great job!". Two jobs in the tray (🦹, then 🔒,
  in that order).
- Driving anything else when there's a fire (or a robber on the loose):
  a big pulsing button at the top right of the windshield, 🚒 (or 🚓) --
  tap it and you're straight into the fire engine's (or the police car's)
  driver's seat, siren going. No need to find the small switch up top and
  look for it in the town.
- **What you're off to do, said:** starting a job -- sending a helper off
  from above, getting into a seat, switching to someone else (the
  picker, a job along the top, the big fire or robber button) -- it says
  what you're doing, in words that start you off: "Let's pick up the
  money for the bank!", "Let's get fresh food from the farm!", "Let's
  take the kids to school!", "Let's fly to Island City!" (one for every
  kind of job; `startLine`). Then, as each step's done, what's next
  ("Time to take the money to the bank!").
- **Who you are, and anyone else:** driving, a round badge top left shows
  what you're in -- the truck itself, as it looks in the town, in its
  colours, in a ring of its colour -- with the picture of the job you're
  on in a bubble. Tap it and everyone you could be comes up big over the
  view (everyone with something to do now, and the airplane, which can
  always fly again; you in a gold ring): tap one and you're in their seat
  at once. Or tap a job along the top: into the seat of whoever does it
  (yours clear along there, everyone else's faded). The one you left
  stops where it is, its button over it, for later.
- **Steering the airplane:** riding in it, ◀ and ▶ are along the bottom
  (faded till it's off the ground); whenever it's up in the air -- on its
  way out, back, coming in to land -- they steer ("Steer left or right!",
  once a trip), and so does a finger on the view: drag it left or right
  and the yoke turns that way, the further the harder (held still, on as
  it's going). Hold one and it banks round that way,
  at a steady speed and height, anywhere over the town and the sea (not
  off the edge of the world: it turns back). Let go and the autopilot
  takes it back: round to a point out on the line the runway it's
  heading for runs along, in along that line to the fix, and down to
  land as ever (`flyFree`). The yoke leans with the turn.
- **Riding in the helicopter and the airplane:** they fly themselves, and
  driving you ride along in the cockpit -- up front, looking out (and
  down at the town the higher you are), the instrument panel and its
  dials along the bottom and the yoke leaning into the turns; nothing to
  press. The helicopter goes on to its next job by itself; out of the
  cockpit to watch someone get in or out; back to the town a moment
  after it's all done. The seat view now has the sea to the west, Island
  City out in it, and the airport's runway.
- The fire engine, once the fire's out, and the police car, once the
  robber's in jail, drive back to where they park by themselves -- not
  left standing in the road.
- Driving, a headlight switch (a lamp and its beams). At night, from the
  driver's seat, it's properly dark -- a darkness over the view with the
  light cut out of it only where light falls: with the headlights off,
  just the pools of light under the street lamps (soft at the edges) and
  other cars' small headlamps and the patch of road ahead of them; with
  them on, a beam of light on the road ahead, and the fronts of the
  buildings in it lit (their own outlines, as they face the light) --
  nothing glowing in the air. (It once added big glowing blobs on top:
  glare.) The light on the ground is soft all over, no edges anywhere:
  across the beam it falls off as a gaussian, wider the further out;
  along it, as the light spreads (inverse square, softened near the car)
  -- it just fades away. It's built from fuzzy round blobs laid flat on
  the ground, drawn on a quarter-size map of how much dark is left (soft,
  so small will do, and quick) that's stretched over the darkness.
- Each helper that can be sent on a job has a big round button over it,
  in its colour, with a picture of its next job (a bin, a letter, the dog,
  a brick) and a little green "go" -- kept in view at the edge of the
  screen, pointing the way, when the helper's off it. Tap the button (or
  the helper) and it goes to that job; only then does a bouncing arrow in
  its colour show where, with little yellow arrows along the road (or
  sidewalk) pointing the way (and, once the mail van's out, the houses waiting for a letter
  or parcel show it). Every step is a tap: at the job it stops, and its
  button comes back for the next -- the dog plays in the park till you
  send them home, the mixer waits empty till you send it to load up.
- Jobs in any order: the bins -- trash (green) and recycling (blue) --
  whichever you like, and the dump whenever the truck has something on
  board (ticked off when it's all in); the letters and parcels any way
  round. Only what can't be: home before the park, the walls before the
  floor. Several helpers can be out at once (driving, the jobs of
  everything under way go along the top: tap one to do that one next).
- A treat on the way, any time: tap the shop's sign (the apple) or the
  café's (the ice cream cone) and the helper you're driving -- or watching,
  or the nearest one out on a trip -- goes there (the arrow and dots show
  the way at once; driving, you take it there). Right by it already --
  stopped outside, or going past its door -- it stops there and then and
  in they go at once (busy a moment there, as soon as that's done). At
  the door the driver
  hops out (the dog walker leaves the dog waiting), goes in, and comes
  out with an apple or an ice cream -- "A delicious apple!", "Yum! Ice
  cream!" -- hops back in, and goes on with the trip.
- Done, it says what you did: "You picked up all the garbage!", "You
  delivered all the mail!", "You took the dog for a walk!", "You built a
  house! Great job!". The cement mixer starts empty: "Time to build a
  house! Get some concrete for the foundation." -- then "Now build the
  foundation!", "Get more concrete for the walls!", "Now build the
  walls!", "Get wood and tiles for the roof!", "Now put the roof on!".
- Everything it says comes one line at a time, each after the last (and
  one that's waited too long, out of date by then, is left out). Left a moment with nothing going on, it says
  what to do next -- "The garbage needs to be picked up!", "Time to
  deliver the mail!", "Time to take the dog for a walk!" -- and that
  helper's button bounces, with a glowing ring, till it's tapped (a
  couple of seconds after something's chosen, then every ten seconds or
  so while nobody's busy, each helper in turn; never while one's out at
  work).
- The switch top right (your choice, kept) shows what a tap on it does:
  a steering wheel -- be the driver -- or the town from above -- back to
  watching them go. It's a real switch, in the middle of a job too: on,
  and you're straight into a driver's seat -- the one you're watching at
  it (on its way, on a job, up in the airplane, at the park with the dog:
  the airplane's cockpit, the dog walker's shoes, the ball there to
  throw), if any; else the one you last got out of, if it's still got
  work; else the helper the town's suggesting, or any with a job; off, and you're back over the town,
  that helper stopping at the next corner till you're back. As the driver, tap a helper's button and the view
  drops into its seat: the same little town all round at street level, in
  perspective, from the cab of the garbage truck, the mail van or the
  cement mixer (a dashboard and a steering wheel that turns as you turn) --
  or walking the dog, the dog trotting ahead.
- Made for a three-year-old: a button you can press does something you
  can see and hear at once -- never later on -- and nothing is ever
  stuck. A button that would do nothing right now is faded, and does
  nothing: no queued presses. Two ways to drive, chosen with a switch in
  the top bar (there while you're driving, showing what a tap does: a gas
  pedal, or three arrows; and kept):
  - **The simple buttons** (to begin with): three big buttons along the
    bottom, and the headlights and the horn up on the windshield. Driving
    goes one block at a time, and ◀ ▲ ▶ work only while you're stopped --
    mashing them as you go does nothing, and one press never takes you
    past the next corner. Stopped at the line, ◀ ▲ ▶ are the way through
    the corner -- the little yellow arrows along the road swing round
    through it, the wheel turns, and it's said ("Left!", "Straight on!",
    "Right!") -- and off you go, through it and up the next block, slowing
    down to stop at the line at the next corner ("Which way?"), the way to
    the job glowing. Stopped anywhere else (to begin with, after a job), ▲
    takes you on to the corner; held up behind a car, ▲ is the horn.
  - **The pedals:** everything along the bottom, made for two thumbs: a
    steering wheel far left, the headlights and the horn in the middle,
    and a big green gas pedal far right. Hold
  the gas and you speed up, the engine rising with you (a synthesised
  motor, ticking over in the cab, revving as you put your foot down); let
  go and you slow down, coasting to a stop. No brake: the lights, people
  crossing and the cars in front stop you all the same, and the engine
  ticks over while you wait. A thumb on the steering wheel, slid left or
  right, turns it (and the wheel in the cab with it); turned well over,
  that's the way you'll turn at the next corner -- the little arrow
  beside the wheel lit up yellow till you've turned, the little yellow
  arrows along the road swinging round through the corner at once, and
  it's said ("Left!", "Right!"). Let go and the wheel springs back to the
  middle, the way still chosen (so one finger will do: steer, then the
  gas); turned back to the middle while you hold it, straight on again.
  Choose nothing and it's straight on; the arrow beside the wheel for the
  way to the job glows. (For a while it was ◀ and ▶ buttons that stayed
  lit.) (Before
  the gas pedal, driving went one block at a time: ▲ to the next corner,
  then ◀ ▲ ▶ through it.)
  Walking the dog, you keep going (round the bends, the way to the job)
  and ◀ ▲ ▶ choose where the way next divides, the little arrows along
  the sidewalk going the way you chose. At the end of a street (the edge of town) you go
  round the turning circle by yourself, and it's said ("Turn around!") -- no reverse
  gear to get stuck in; the arrows fade till there's a corner ahead.
  Round it, the driver looks where the road goes (`roadAhead`): a little
  way on round the curve and then out down the street (not a step behind
  the car, at the houses on the outside of it); back in the lane, straight
  down the street, even with the car still a little askew stopped at the
  light just after. At
  each job you stop: the arrows and the gas fade while it's done (off the
  gas -- press it again to go on). A finger dragged across the windshield looks round
  (the view follows the finger, like a panorama); let go and a moment
  later you look ahead again. A tap on the windshield honks.
- The rules hold you just the same, but you're told why, every time: at a
  red light a big traffic light shows up top and the town says "Red
  light. Stop!" (press anything and it says "Wait for green!"), and when
  it turns green you go on by yourself ("Green light go!"); someone on the
  crosswalk -- even one you've just turned toward -- and it's "Wait!
  Someone's crossing."; on foot, "Wait for the walking man!" ... "Walk!"
  -- and while you wait at the curb you look across the crosswalk at the
  walk signal on the far side, zoomed in a little.
  Jobs happen as you get there; at a house the mail van stops and the
  camera floats out of the cab to watch from the street just behind the
  van -- the postal worker taking it out of the back and up to the door
  -- and floats back in after.
  When the helper's jobs are done (or with the switch, top right)
  you're back over the town. Helpers start facing into town.
- Everything done: first what you did ("You built a house! Great
  job!"), and then -- once that's said, never over it -- a cheer, the
  "yay" from the letter tracer (`sounds/yay.mp3`, the project owner's
  own), with a shower of confetti as it starts. The cheer waits its turn
  in the line of things to say like any other line (and neither it nor
  the "Great job!" before it is dropped for waiting). No stars, no
  score.
- A step of a job done and more to do, it says what's next straight away
  (and, from above, that helper's button bounces): "Time to deliver the
  next package!", "Time to pick up the next garbage!", the mixer loaded
  -- "Time to drive to the construction site!" -- or the next kind of
  job ("Time to take the garbage to the dump!"). You're never left
  wondering what to do.
- Everything it says is in a child's voice: short clips recorded once (by
  `tools/benji-voice.py`, from the list in `voice.js`) and precached, so
  they play offline. A line without a clip -- or one that won't play -- is
  spoken by the phone's own voice instead.
- Its pictures -- the things to do along the bottom, the jobs along the
  top and on the helpers' buttons, the shop signs, the time of day -- are
  emoji, but drawn from pictures that
  come with the game (Noto Emoji, the Android look; `emoji/`, fetched by
  `tools/benji-emoji.py`, precached), not the device's emoji font: some
  browsers have none (a Tesla's), and every picture came out blank. One
  is our own: the robber (`emoji/1f9b9.svg`, in place of Noto's 🦹
  supervillain, who looked like Dracula).
- `town.js` (the town, routes along the streets, the things to do and their jobs),
  `clock.js` (the time of day, and the light and the sky with it),
  `streets.js` (the sidewalks and crosswalks, and the lights' timing) and
  `traffic.js` (lanes, stopping, queueing, waiting to cross) are all tested
  in Node -- a few minutes of busy traffic, checking every step that cars
  go on green, people start across on the walk signal, and nobody is ever
  on a crosswalk with a car; `steer.js` (driving yourself: the street or
  sidewalk on ahead, turning where asked, and which way to turn for the
  job -- tested by following the turn shown from everywhere to every door);
  the 3D, in three.js (Carnival's cut-down copy): `view.js` (the two
  cameras as maths -- from above, and the driver's eye -- so taps and the
  signs drawn over the town line up with it), `models.js` (the houses,
  buildings, vehicles, people and trees, with real materials: siding, brick,
  shingles, glossy clear-coated car paint, glass, all drawn as textures in
  code), `scene.js` (the renderer: sun or moon with shadows, the sky in
  the paint and glass, the ground drawn once and laid on the town, at
  night lit windows, lamp pools and headlights, a pool of the town's
  things made once and moved each frame); `draw.js` (the flat pictures
  that face you: lights, walk signals, bubbles, arrows), `play.js` (the
  screen and its camera). The hub card is a picture of the game
  (`card.webp`), so the hub never loads three.js.

## The Chopping Game

For little ones, like Benji's Town: nothing to read and nothing to get
wrong. Something's frozen in a block of ice -- the shape of it just shows
through -- and every tap on the ice chops it: the chunk there cracks or, if
that was its last chop, shatters and its pieces tumble away. One chop a
tap: holding a finger down (or sliding it) doesn't keep chopping -- the
chopping is the fun. The surprise is big -- nine tenths of the block across
-- and with the last of the ice over it gone it's free: the chunks out in
the corners that cover none of it needn't be chopped (a child who's
uncovered it all isn't left wondering why it isn't done), they just fall
away; the last of the block goes like a pane of glass breaking,
bits of ice burst out and then shower down the screen, tumbling and glinting
as they catch the light (no confetti: it's ice), the surprise jumps for joy,
its name appears, and (with the sound on) there's a cheer -- Benji's Town's
"yay" -- over the tinkling, then its name said out loud, and only then does the big green
button for the next block appear (no button before it does something).

- **The block** (`model.js`, runs in Node) is cut into chunks like cracked
  ice: the cells of a Voronoi diagram of points scattered over a grid, so
  they fit together exactly, no gaps, and every one is convex and big
  enough to tap. The same block every time for a level.
- **Which chunks it's under** (`needs`): to begin with, any chunk over the
  square the surprise is drawn in; then, once its picture's loaded, just
  those over the picture itself -- it's drawn small off screen, and a
  chunk counts if any of the picture (not see-through) is under it.
- **Nothing waited for:** every surprise's picture is fetched as soon as
  the game opens (and kept by the service worker), not as each block
  comes -- so on the web, not installed, a slow connection never holds up
  a picture or the freeing of the block; its sounds are all synthesised,
  and the cheer is loaded ahead too.
- **Little fingers:** a tap just off a chunk -- a small piece left over,
  missed by a whisker -- still chops it (the nearest one within about
  six hundredths of the block, `REACH`).
- **Kept smooth on a phone:** the celebration is about seventy bits of
  ice (it was a hundred and eighty, and lagged), each turned and tumbled
  straight on the canvas's transform rather than saved and restored; a
  broken chunk goes in two pieces a side; the snow is one path; the sky's
  gradient is made once; and the canvas is at most twice the screen's
  pixels.
- **Getting harder, gently:** 6 big chunks to begin with, then more (up to
  5 × 6); from the third block some ice is thicker, a deeper blue, and
  takes two chops (from the seventh, a few take three). A chop that doesn't
  break a chunk cracks it, so each chop shows.
- **Surprises:** a hundred, in turn (a penguin, a puppy, a present, a
  unicorn ... then animals, things that go, things to eat and things to
  play with taking turns, to a dragon at 100; then round again), drawn
  from Benji's Town's emoji pictures (Google's Noto Emoji) so they look the
  same on every device. Chosen for bold, flat colours -- a few with a
  touch of shading at most (a test keeps it so) -- each one plain to a
  little one, and none twice (no bunny's face as well as a bunny). The ones found so far line the top of the screen, and the
  game goes on from the last block (no levels to choose).
- **The sound of it** (`iceChop` in `js/lib/audio.js`) is built in layers,
  as an axe into ice is: the steel edge striking (a tick of noise a few
  milliseconds long), the axe's weight behind it (a short falling thunk),
  the block ringing (four inharmonic partials, bright and brief -- ice is
  stiff and brittle), and the ice crazing just after (splinters). A chunk
  chopped through is a heavier chop, a crunch as the crack runs through,
  and its pieces tinkling down. Pitch and timing vary a little each time.
  The celebration (`glassfall`) is glass breaking: a bright crash, then
  thirty pieces tinkling down over a second and a half, thick and fast at
  first and then fewer and quieter, each a click and its own partials.

## Color Me

For little ones, a coloring book of the Chopping Game's hundred pictures.
A page of them all to pick from -- the ones you've coloured as you
coloured them, the rest grey -- then the picture as a real coloring-book
page: white paper, its parts outlined in black and its little dark bits
(eyes, nostrils) printed in black, with the picture in colour small in the
corner to go by. Under it (down the side, on a screen wider than it's
tall: a phone or an iPad held sideways) a box
of crayons, and any crayon goes anywhere: it's colouring, not matching.

- **The crayons:** the picture's own colours first -- big, round the
  rainbow -- then, after a dashed line and smaller, a few others (`EXTRA`,
  four at most: the basic colours least like any of its own), and the
  eraser. The one picked stays picked till another's tapped.
- **Scribbling** (`scribble`, `finish` in `model.js`): a finger down picks
  the part it's in, and the colour goes on there and nowhere else -- inside
  the lines -- wherever the finger goes, till it's lifted (a new part, a
  new touch). It's the child who colours a part in: only once it's nearly
  all coloured (`FILL`, 85%) do the last little bits a finger missed fill
  in, with the colour there's most of, a pop and a burst of stars. (It was
  under half, and filled in a part a child had only just started on.)
  What's counted is a part's inside (`core`): not under its line (colour
  doesn't show there -- a little part is half line) nor the strip along
  it a scribble doesn't quite reach. A part with hardly any inside counts
  all of it that shows, and needs less (`FILL_SMALL`, 60%: one dab nearly
  does it). A white part is the paper (`paper`): nothing to colour (the
  magic crayon's white would be invisible -- a butterfly with twenty white
  spots never finished). Checked by colouring every picture as a child
  might -- dabs a little way in from the lines -- and with one rough go
  most come out done; the rest are a part or two short, with white
  showing. Then, left a few seconds with three parts or fewer to go, the
  white bits of them twinkle. Scribbled over again, a part changes. The eraser rubs out;
  rubbed mostly out (`EMPTY`, under half), a part isn't coloured in any
  more. Every part coloured
  in (with anything), it's done: the picture bounces, stars everywhere, a
  cheer -- Benji's Town's "yay" -- its name said out loud, and the big
  green button for the next picture not done yet (colouring can go on).
- **Hold the picture in the corner** and the page shows the picture's
  own colours, every part (`sample`), in place of yours; let go and yours
  come back -- to see what's different. Your colouring isn't touched.
- **How to colour** (the button at the top shows which; tapped, a menu of
  the three, each with its picture -- kept): **Crayons** (the palette),
  the box to pick from; the **magic crayon** (a wand): no crayons to pick
  -- a finger down on a part colours it in the picture's own colour for it
  (`own`), still the child's scribbling that colours it in. A finger down
  on the paper, a line or just off the picture takes the nearest part still
  to colour within a fingertip (`magicPart`, `MAGIC_REACH`, 36 pixels on
  the screen); none near, nothing yet -- but scraping round, the first part
  still to colour it comes that near is the one (no more scrubbing about
  with nothing happening). The stroke stays in its part, and carries on
  into any other part in the same colour it goes over (`alike`) -- the
  little spots on a wing, a stripe broken by a line -- each counted, and
  one undo for the lot; and **baby mode** (a baby's face), for the littlest: a
  tap fills a whole part in its own colour, straight away -- and a baby's
  aim is forgiven (`babyPart`): in a part still to colour, that one (a good
  aim pays); anywhere else -- a line, a part done, the paper just off the
  picture -- the nearest part still to colour within a fingertip and a
  half on the screen (`BABY_REACH`, 70 pixels, however far it's zoomed);
  none near, the part under the finger again, or the nearest any. Only a
  tap on bare paper well away from the picture does nothing. (Random taps
  colour the butterfly in about 135.)
- **Undo** (the arrow at the top): every scribble, back to the start (the
  last sixty) -- a part as it was before it (`snapshot`, `restore`).
- **Zoom:** two fingers pinch to zoom in (up to five times) and move
  about, for the little bits, and the brush gets finer as you go in; a
  mouse wheel zooms too, and a button zooms back out. A second finger
  landing just after the first doesn't leave a scribble.
- **The lines** (the bean at the top: a bold line round it, or dashed when
  they're hidden -- it was a star, which looked like "favourite") can be hidden: the colouring then
  goes right up to its edges, and only the parts not coloured yet keep
  theirs.
- **The colours** (`palette`): the picture's pixels counted coarsely (32
  steps of each of red, green and blue), then the commonest colours taken
  that look different enough from each other (`SAME`, by the "redmean"
  distance) -- so a flat's shading counts as the same colour -- up to ten,
  leaving out the rare ones; a few rounds of settling each on the average
  of what's nearest it.
- **The page** (`page`): every pixel given its nearest colour; touching
  pixels of the same colour make a part. Tiny parts -- the smooth edge
  between two colours, a glint (`SPECK`) -- join the part they share the
  most edge with. Small dark parts (`INK`) are printed in black, not
  coloured. Lines a pixel or two thick round the outside and between
  parts. Worked out at about the size it's shown (up to 720 pixels across);
  the colouring has a little grain to it, like crayon on paper.
- **Printing** (the printer on the page of pictures, `print.js`): a tick
  on each picture tapped, then Print -- and if any of them are coloured,
  the question: outlines to colour in, or as coloured (one not started
  prints its outlines either way). US Letter, eight to a sheet at most and
  more on more sheets (`sheets`): one picture fills the sheet, two one over
  the other, then two across; each with its name under it. Drawn afresh at
  the size it prints (the outlines at 800 to 1400 pixels, not blown up from
  the screen; a colouring at the size it was coloured), into a part of the
  page only a printer sees (`@media print`), then the browser's print.
- **Start again** (the curly arrow at the top): a clean page -- and one
  undo brings it all back.
- **Kept:** every picture as it was left, every scribble (`pack`: the
  page run-length coded, in IndexedDB, `store.js`, saved a moment after
  each scribble and on leaving), to carry on with -- worked out again at
  the size it was coloured at, so the parts come out the same. Nothing's
  ever rubbed out but by the child (the eraser, Start again). Also which
  pictures are done, each started one small as it was coloured for the
  page of them all, the last one picked, the lines on or off and the
  magic crayon.

- **Full screen:** a button in the bar (the page of pictures, and a
  picture) takes the whole screen, and takes it back (`js/lib/fullscreen.js`):
  on Android no browser bars and no home and back buttons at the edge for
  little fingers to find (they take a swipe in from the edge to bring
  back). It stays through the pictures; leaving Color Me leaves it. Not
  shown where the browser can't (an iPhone). Mad Fish, the Chopping Game
  and Benji's Town (the other games for little ones) have the same button.

## Carnival Shoot-Out

A fairground shooting gallery, but with a slingshot, in 3D -- for children
of about five to nine. You stand at the counter of a striped booth; rows of
figures ride their conveyors across it, each row a shelf higher and further
back than the one before, and ten ball buddies a round take their turn.

- **The buddies** are balls with faces -- big eyes, a smile, rosy cheeks, a
  tuft of hair -- white gloves and orange shoes (`figures.js`, all three.js
  shapes: nothing to download). They wait in line along the counter,
  bouncing, shuffle up as the line moves on, and the next one runs up to
  the slingshot and hops into the pouch, turning round to face you, waving.
  In flight its arms go up and its mouth opens in an O (wheee).
- **Shooting:** put a finger anywhere and pull down: the pouch comes back
  toward you and down, the bands stretch, and the buddy looks where you're
  aiming. Pull further for more power (the speed and the angle both rise:
  the nearest row is a little pull, the back row nearly the whole way);
  pull to one side to send it the other way. Too small a pull isn't a shot
  -- it just goes back. (`launch` in `model.js`.)
- **The arc** while you aim: dots along the way it'll go, shrinking with
  distance -- but not to the end. The last couple of metres before it comes
  down (or reaches the back), and never more than about three-quarters of
  it, so it shows the way without giving the hit away (`shown`).
- **The rows** (`round`): two to start, three from round 2, four from round
  4, further back worth more (10, 20, 30, 50) and drawn bigger (so the far
  ones aren't too small to see). Alternate rows run left-to-right and
  right-to-left, round and round -- out from behind one side curtain, back
  behind the other; from round 2 some rows rock back and forth instead.
  Every round a little quicker. From round 3, one golden star worth 100.
- **Harder as you go:** past round 4 speed alone made little difference,
  so each of the next rounds brings something new to get past, and every
  round after has more of it (each said once, at the start of the round
  that brings it):
  - round 5, **pop-up boards** (`boards`, `boardUp`): striped boards in
    front of the two nearest rows that spring up out of the shelf, stay a
    while and drop again -- a buddy bounces off one that's up. Two to
    start, up to five, quicker as the rounds go on;
  - round 6, **lurching belts** (`jerk`, `travelled`): the nearest and the
    third rows speed up, stall and jerk back a little each time round
    instead of running steadily (and the belt itself moves with them);
  - round 7, **the screen** (`screen`, `windowX`): a painted wall across
    the gallery in front of the back two rows, with a window in it sliding
    from side to side -- shoot through the window to reach them. The
    window narrows (2.1 m down to 1.25) and quickens as the rounds go on.
  All of it moves by the conveyors' clock and is moved like the figures
  (kinematic bodies, by their velocity), so it's the same every time.
- **Physics** (cannon-es): a buddy is a ball that bounces off the shelves,
  the panels and the floor, and off other buddies. The figures riding the
  conveyors are moved by their velocity (so a hit feels which way they're
  going); one that's hit turns into a real body and tumbles off the back of
  its shelf, shrinks away, and is gone for the rest of the round. Fixed
  steps of 1/120 s.
- **A fixed supply:** the figures on the shelves at the start (eleven to
  twenty of them) are all there are -- none come back. (They used to,
  so the golden star came round again and again and the trick was to wait
  for it.) Every one is worth going for, and there's always more than
  ten buddies' worth and enough for three stars; knock them all down and
  the round ends there, with buddies to spare.
- **A hit:** the points float up off it, confetti bursts out, the booth's
  bulbs chase round faster, a pop and a ding; the score at the top bumps.
  Knock down more than one with the same buddy: 25 more for each after the
  first ("combo").
- **Stars:** one for playing a round through; two and three for about four
  and seven hits' worth (at what its rows are worth). Every round opens the
  next -- nothing's lost by missing. The cheer for three stars is Benji's
  Town's "yay".
- **Your scoreboard** (`record`), a round each -- you against yourself:
  your best five rounds (points, then figures down, with the date) and the
  most figures you've ever knocked down in it, shown when the round's
  over, your new one in red, with "New best score!" or "Most ever knocked
  down!" when it is. Your best shows under the score while you play, and
  on the round's tile on the round list. (Kept in localStorage, `scores`.)
- **The booth:** a midnight-blue back wall painted with stars and a moon,
  red curtains at the sides, striped posts and a scalloped valance, light
  bulbs all round that chase, and a painted panel in front of each shelf;
  the belts move with their figures.
- **The calliope** (`calliope` in `js/lib/audio.js`, written for the
  arcade): an oom-pah-pah waltz in C, sixteen bars round and round, on
  steam whistles -- each a reedy square and a pure sine a hair apart,
  wobbling as steam pressure does, with a puff of breath as it speaks -- a
  low pipe and a soft drum on the one, chords on the two and three. The
  note button turns it off (and it's remembered).
- **Kept light:** three.js and cannon-es are copied in cut down to what the
  game uses (about 570 KB and 80 KB); shapes and materials are shared; the
  canvas is at most twice the screen's pixels; figures behind the curtains
  aren't drawn; and the hub's card is plain 2D, so the arcade doesn't load
  the 3D engine until you play.

## Mad Fish

The fish are mad at the fishermen. A slingshot on the beach, a queue of
fish waiting their turn behind it, and out over the water the fishermen's
docks, piers, shacks and lighthouses -- knock them down and dunk every
fisherman in the sea. Thirty levels, in 2D (Canvas), with real physics.

- **The story** (`story.js`): the first time in, six picture pages tell why
  the fish are mad -- the reef they lived on, the fishermen building their
  docks over it, the old boots and tin cans and the foghorn, Granny Puff
  scooped up in a net, Bop's slingshot -- before the levels (tap or Next;
  Skip), and a button under the levels to read it again.
- **The fish** are round, each with its own colours and a trick -- a tap
  while it flies (`power` in `world.js`), once:
  - *Bop*, a clownfish (orange and white stripes): no trick, the one you
    start with.
  - *School*, a little blue-and-red neon tetra: splits into five, fanned out
    round the way it's going -- for spreading the damage.
  - *Zip*, a royal gramma (purple to yellow): darts off at twice the speed
    -- for punching through.
  - *Puff*, a pufferfish: puffs up spiky and half as big again (`PUFF`;
    it was twice, and shoved too much aside) -- for shoving a storey off
    its dock.
  - *Dive*, a big dark anglerfish with a glowing lure: turns heavy as stone
    and dives straight down -- for stone roofs.
  Each new fish comes with a card saying what it does, until you've used
  its trick. They're all a little mad: a cross brow, a scowl. Fish that come
  down in the sea swim home.
- **Shooting:** put a finger down at the slingshot -- or near it (`grab`
  in `play.js`: 45% of the screen's narrow way about the pouch, room for a
  full pull on a phone held upright, and further still to its right: a
  full pull and a bit, so there's the room to draw right back on an iPad); a press anywhere else is no shot --
  and pull back (`launch` in `model.js`): the further, the faster, up to a full pull (`reach`): the finger goes
  half as far again as the pouch comes back on the screen, and at least
  100 px (the docks drawn small, a one-to-one pull would be too twitchy to
  aim); the pouch and the fish come back with it. A pull
  too small isn't a shot. A poke at the score (`poke`): the fish in the
  pouch hops up, turns a backflip and lands back in it; no fish in the
  pouch, and the next hops in there and then. While aiming, dots show the first part of the
  arc (`shown`: under half of it), not where it comes down. Two fingers
  pinch to zoom and pan.
- **The docks** are built by the level (`LEVELS`), from a few builders:
  a dock (pilings driven into the seabed that never move, and wooden planks
  across them), posts, planks, crates, barrels, roofs, a shack (two walls,
  a plank, a fisherman inside, maybe a roof), a lighthouse (stone storeys up
  to a glass lamp room with the keeper, and a roof). From a low jetty with
  one fisherman, through the long wharf, the captain's
  hut, stone roofs, the boathouse and the lighthouse, to
  the warehouse, the fish market and the whole harbour:
  taller and busier as they go, two docks at different heights, more
  fishermen, a captain (big, navy, a white beard, tougher). The decking
  is tougher than the rest (`DECK`): the dock is the floor.
- **Something to work out, not just more of the same:** the aim is that
  each level has an idea of its own -- a contraption to spot and set off --
  rather than a taller pile of the last one. The first of these replace
  the plainest early levels (and the difficulty line matters less than
  that each level is its own small surprise):
  - *Dominoes* (2): stone slabs stood in a row along the pier, the last a
    pillar with the lookout on top. Tip the first and they all go.
  - *The boulder* (5): a great round stone (`boulder`: it never breaks)
    at the top of three docks stepping down away from the beach. A shove
    and it rolls down them, through everyone.
  - *See-saws* (11, `seesaw`): a plank across a post standing in the sea,
    one end down on the dock with a fisherman standing on it (leaning with
    it: pieces and fishermen can start at an angle, `a`), the other up in
    the air. Come down on the high end -- the anglerfish's dive is made
    for it -- and he's flung in.
  - *Fireworks* (13, `fireworks`, `blast` in `world.js`): crates of
    festival fireworks (red, a gold star, rockets sticking out) against
    and under stone huts. A crate broken goes off (`BOOM`): everything
    within 2.4 m is flung away, the nearer the harder, and knocked about
    as if hit that hard -- stone included, which is the point; fishermen
    are thrown but hardly hurt (it's what falls on them, or the sea, that
    does it); the decking and what hangs off a crane don't mind. A flash,
    a shower of coloured sparks, "BANG!", and a bang with crackle and
    whistles (`bang` in `audio.js`).
  And, further on (where it had been mostly more of the same):
  - *A chain reaction* (15): dominoes along the top of a crag (`crag`: a
    rock with a flat top and a long slope down), a boulder at the brink
    beyond them, and on the dock at the foot of the slope a crate of
    fireworks against the captain's stone hut. One fish at the first
    domino does the lot.
  - *The gate* (21, `gate`): the fishermen under a crane's long jib
    (nothing comes down through that) with its tower behind them, and in
    front an iron gate that's down a while, hauled up, up a while and let
    down again, for ever. It never breaks: shoot when it's up.
  - *A rockslide* (24): two boulders on top of a crag in front of the
    dock. Shove the back one into the front one and both come down the
    slope and along the dock. A boulder (`boulder`) is heavier than
    stone, never breaks, rolls along the decking without going through
    it, and bowls over whoever it rolls into.
  - *The big wheel* (26, `wheel`, `bigWheel` in `draw.js`): a Ferris
    wheel on the dock, six coloured baskets going round (`turned`), a
    fisherman in four of them. The wheel and its frame stand behind
    (nothing hits them); the baskets are like the lift's -- they go where
    they go, stay level, never break, and carry their riders. Knock a
    rider out and he falls.
- **Harder to knock down, not just fewer fish** (from 12): strong
  buildings with one weak point, so a level takes a shot to open and a
  shot to finish. The warehouse (12) has a stone storey standing on
  wooden props;
  the fish market (14) hides behind a stone sea wall -- knock it down or
  lob over; the harbour's stone hut (15) stands on a table with wooden
  legs. The tips say where to look the first time.
- **The fishermen** are little people (`fisherman` in `draw.js`): boots
  and legs, a yellow oilskin (a captain's is a navy coat with brass buttons
  and a cap), a face, and a big sou'wester. Each is doing something
  (`ACTS`): fishing off the end of a dock (rod, line and a float that bobs
  and dips), walking up and down, drinking tea, reading the paper, napping
  (Zs), sweeping or looking out through a spyglass. Walkers (from level 4:
  along the docks and the wharf...) walk their beat and turn at
  the ends; they glide just off the floor, so they don't push the dock
  around or keep it awake. When a fish comes at them every fisherman
  panics (a "!") and a walker runs for it, fast, the other way, as far as
  his beat goes. Hit, tipped or with nothing under him, he stops walking
  and falls like anything else.
- **The harbour comes to life** (levels 16 to 36, `world.js`), one new
  thing at a time, each with a tip the first time (`tip`), and most of
  them together in the last:
  - *Casting* (16): a fisherman with a rod casts out over and over (`CAST`:
    winds up, the line flies out, sits, is reeled in). While it's flying,
    the line -- rod tip to hook -- catches any fish it meets ("Hooked!"):
    reeled in and tossed back. Shoot between casts, or over.
  - *Ladders* (17): a ladder up the side to the next storey, and a
    fisherman whose beat goes up it (`route`). Climbers run for the far end
    of their route when a fish comes, up or down the ladder; knock the
    ladder over while he's on it and he falls. (Fishermen don't collide
    with ladders: they're on them.)
  - *Boats* (18): a hull (kinematic: it sails to and fro on its own,
    eased in, bobbing) with fishermen and cabins aboard, riding along by
    friction. Hole the hull ("SUNK!") and it goes, and everyone aboard
    goes in.
  - *Nets* (19) hung to dry between two posts catch a fish dropping into
    them or flying at them from either side ("Netted!"): they hang to
    the deck and go right round their posts, so a fish coming at a post
    goes on past it (it doesn't touch it) and is caught in the nets
    themselves, between the posts. Lob one over them; or hit them hard enough -- more than `TEAR`'s
    push or speed: an anglerfish, a puffer, a darting zip, never a
    clownfish -- and the fish rips right through ("RIPPED!"), slowed,
    leaving rags (and may knock the post down behind them). From 25
    some are *hoisted*: hauled up and let down on pulleys, over and over
    (`lift`), and catch nothing while they're down.
  - *The crane* (20): fixed on its own pier at the far end of the dock
    (in front, its tower would be a wall no flat shot gets past), its jib
    reaching back over the roofs, a great stone block hanging off it on
    a rope in front of the shop, three times a clownfish's weight
    (`HUNG`), that never breaks: it only swings. A fish sets it swinging, and it goes on swinging (hardly
    damped), shoving through whatever it meets, while you aim the next
    fish too -- which swings it higher if it hits with the swing, and
    checks it if against. A shot is over when everything *else* is
    still; a fisherman knocked in while you're aiming counts.
  - *A cradle* (22): three lighter blocks (`CRADLE`) hung off one jib in
    a row, touching, and bouncy against each other (`CLACK`). Knock the
    first and the knock goes down the row: the last flies out, through the
    glass wall behind it. (`crane(..., { row })`: each block is its own
    rope.)
  - *Slings* (27): boats hauled out of the water, each hanging level from
    the jib on two ropes with a fisherman standing in it (`sling`), in a
    row after a stone block. Swing the block and the boats bang together
    and tip their fishermen out.
  - *Ice* (23): floats, light and very slippery.
  - *A lighthouse on its rock* (10) and *a rock* (24): out in the sea in
    front of the docks, as fixed and as hard as the land (`rock`), and
    too tall for any shot under about 45 degrees to get past: lob over.
    The lighthouse's lamp goes round, its beam sweeping the harbour.
  - *The lift* (30, 33): a crane standing *behind* the docks (drawn in
    the background: nothing hits it, fish and basket go by in front), its
    driver at the cab window, its jib both ways. Off it, under a trolley,
    a wicker basket (`lift`) with two or three fishermen in it: it waits
    on the low dock, rises, runs along the jib and sets down on top of a
    tower (or over a hut, onto the far end of the dock), waits, and goes
    back, for ever (`stops`, eased from each to the next). It's a boat
    that flies: kinematic, its riders glide with it, and it never breaks
    -- knock them out of it.
  - *All together* (31 to 36): the lighthouse to lob over with nets behind
    it, a quay all of stone and iron, the lift over the captain's hut, a
    block swinging into a slung boat, a rock and a boat in front of an ice
    tower, and the grand harbour last.
  Walkers and anyone on a boat glide just off their floor: after the level
  settles, their routes are lifted onto the floors as they actually lie.
- **Materials:** wood (floats, fairly tough), glass (sinks, breaks easily),
  stone (sinks, heavy, hard to break) and, near the end (28, 32, 36), iron
  (dark riveted plate: a fish won't break it at all -- go round, or over).
  Every piece and fisherman has
  hit points -- scaled by size -- that a hard knock takes away (the push of
  a contact over a threshold, when the two were coming together fast
  enough: weight just resting doesn't count, so a tall stack doesn't crush
  itself); at none, a piece breaks into splinters for
  points. Stone only cracks under a fish, however hard it's flung: one
  fish takes off at most `CRACK` of it, and it takes a second to break it
  through (not a diving anglerfish -- heavy as stone, that's its job). A fisherman is in when he's in the water past the shore (or he's
  knocked out). Fishermen get dizzy-eyed when they're hurt, and cry out
  when they take a real knock (`OUCH`) or go in: a deckhand "Oof!", the
  captain a startled "Oy?!" (a real person's, recorded for the game: the
  read-aloud voices only ever said it calmly) -- recorded clips
  (`games/mad-fish/sounds/`, the rest made by `tools/mad-fish-voice.py`), each man no more than once a second and
  never two at once.
- **Knocks are heard** (`onKnock`, `knocked` in `play.js`, `clack` in
  `audio.js`): any two things coming together hard enough to hurt make a
  sound by what they're made of -- stone on stone a sharp clack, iron a
  clang, wood a hollow knock, stone on wood a clonk, glass or ice a clink,
  a fish a thud -- louder the harder, no more than one every 70 ms.
  Only a real knock is heard: the two meeting faster than `HEARD`
  (1.1 m/s), and the same two things no more than twice a second (a
  boulder sat on the planks rattled like a helicopter).
  Stone on stone is the big one (dominoes): a hard crack with a deep thud
  under it.
- **Splashes are heard** (`onPlop`, `plopped`; `plop` in `audio.js`): a
  fish coming down in the sea goes in with a small splash, and every piece
  of the docks that falls in with one its own size -- a plank a plop, a
  wall a proper splash, stone a deep kerplunk -- and the spray to match.
- **Physics:** [planck.js](https://github.com/piqnt/planck.js) (Box2D),
  fixed steps of 1/60 s. The sea holds things up by how much of them is
  under (and slows them), so wood bobs and stone sinks. Each level settles
  for two seconds before you see it, with no damage, and then sleeps --
  every level stands by itself (a test checks).
- **The camera:** at the start a look along the docks, then the whole level
  while aiming; following the fish in closer while it flies. On a phone
  held upright the waterline comes up and the sea and the sand under it
  fill the bottom. A fish is never off the screen: the camera keeps a box
  round its whole way since the slingshot (every fish of a school) and
  goes out at once, as far as it takes, to keep it in sight -- however
  high it goes, or far on, or back (`fitScale`) -- clear of the score at
  the top, the waterline going down the screen to make room.
- **The shot ends** when everything's still (or after ten seconds); the
  level's won when every fisherman's in, and every fish left over hops up
  for 1,000. Stars: one for winning, two and three for the fishermen and a
  third, then half, of the docks' worth (three needs a fish to spare).
- **Sideways, on a phone:** the harbour is wide. Where the phone lets a
  page hold its way up -- the installed app, or the whole screen (the
  button in the bar) in the browser -- it's held sideways (a phone locked
  by hand locks upright); held upright anyway, a card says to turn it, and
  how to keep it so (a tap puts it away). A tablet plays either way.
- **Voices:** the fish are children (the read-aloud voices of an American
  girl and an English one, some pitched up or down for a crowd): "Oh no,
  wrong way!" when one's flung backwards, "A little stronger!" when a pull
  is let go too short or a fish comes down short of the docks (each no
  more than once in five seconds). Out of fish, a sad trombone -- wah, wah,
  wah, waaah (`womp`, made in `js/lib/audio.js`). Won, each fish left over
  cheers in its own kind's voice, bouncing for as long as it's speaking
  (`CHEERS`, `BOUNCE`): the clownfish an ordinary child ("Yay!"), the zip
  and the tiny tetras higher and quicker, bouncing fast ("Woo-hoo!",
  "Yippee!"), the pufferfish a big booming grown-up ("HOORAY!"), the
  anglerfish deepest and slowest ("Well done, everyone!"). Two of a kind
  say different things, over each other. None left, Benji's Town's "Yay!".
- **Stuck:** out of fish on the same level three times (`SKIP_AFTER`;
  counted per level, `fails`, cleared by a win), and the dialog offers
  *Skip level* as well as *Try again*: the next level opens and you're on
  it; the skipped one keeps no stars and waits to come back to.
- **Checked:** `tools/mad-fish-solve.mjs` plays every level greedily (the
  best of a spread of angles and pulls for each fish, the trick near the
  fishermen) to check each can be won with the fish it gives, and how
  easily -- on levels where things move, waiting a second or two first,
  too. Tuned so no level falls to most first shots.
- **How hard:** `tools/mad-fish-eval.mjs` scores each level 0 to 100 by
  playing it a few thousand times -- flailing, and as a practised player
  with a steady hand and a shaky one -- and the levels are tuned to go up a
  straight line, with a dip wherever there's a new fish or a new thing to
  learn. How it's measured, and every level's score: `FISH_README.md`.
- **The hornpipe** (`hornpipe` in `js/lib/audio.js`, written for the
  arcade): a sea dance in G, sixteen bars of quavers with a little swing,
  on a squeezebox (two reeds a hair apart, through a soft filter), a tuba
  on the one and three and a tambourine. The note button turns it off.
- **Kept light:** planck.js is copied in cut down to what the game uses
  (about 200 KB) by `tools/build-libs.mjs`; the hub's card is drawn with
  the game's own pictures, without the physics.

## Huff & Puff

The three little pigs are engineers. A
junior bridge builder for ages six and up: join pieces of straw, stick,
brick and rope into houses the wolf can't blow down, bridges that carry a
cart, and towers that stand up to the wind; press the button and watch;
see what gave first, and build it better. Twenty-four levels in four
chapters.

- **Building:** drag from a joint to a point on the grid (or tap one, then
  the other). A piece snaps to the nearest point it can reach, so a finger
  that goes too far still builds something sensible. Pieces have a longest
  length (`max`), and cost coins by the metre, rounded up: each button shows
  its price in coins to count, and a mark in the ground shows how long a
  meter is (one dot to the next). A piece through
  a joint is joined there; one that ends on another cuts it in two. Rub out,
  undo, two fingers to look closer. What you build is kept.
- **The physics** (`engine.js`) are a pin-jointed truss: every piece a very
  stiff spring, every joint a hinge. That's the whole lesson, for nothing:
  a square folds flat and a triangle can't. Steps are fixed (960 a second)
  and there's no chance in it, so a building always does the same, on any
  device, and the tests can check every level in Node.
- **The materials** are each good at one thing (`MATS`): straw is cheap and
  weak; sticks push and pull, but squeezed, a long one bends (its limit
  falls with the square of its length, as a real column's does); bricks are
  very strong squeezed and very weak pulled, and heavy; rope only pulls.
- **Seeing the forces:** in a test every piece glows from green to red by
  how near it is to breaking, with arrows for squeezed (→←) or pulled (←→),
  and time slows when one snaps. Back at building, the pieces keep the
  colours of their worst moment, with a red cross on the first to go, and
  the card says in words what happened: folded, pulled apart, bent, squashed.
- **The tests:** the wolf huffs (gently) and puffs (hard), stronger the
  higher up, and pushing on whatever's tall and wide; he walks round and
  blows from the other side; snow weighs on the roof; he stomps, and the
  ground shakes; a cart of pigs, then pumpkins, crosses the bridge, pressing
  on the road where its wheels are. In the last level it's the wolf himself,
  asked to supper.
- **The levels** each have one idea (the tip says it; the bulb gives a hint,
  and then a blueprint to build along). *Windy houses*: a brace, a stronger
  material, a brace on every floor, one brace for a whole row, rope on the
  side that's pulled, an X, building from nothing, bricks under snow.
  *Bridges*: props, a trestle, a truss above, hanging, brick arch with rope
  hangers, a long truss, a pier, a cable-stayed bridge. *Tall buildings*: a
  ladder of triangles, a wide base, guys, a water tower, an earthquake, a
  skyscraper. *Master builders*: wind and a load; eight squares with nothing
  in the middle.
- **Stars** are for coins: the blueprint always gets two at least, and a
  computer search (simulated annealing) found a building for each level that
  gets three, with something in hand (kept in `test/huff-puff.test.mjs`).
- **Read out loud** (`voice.js`), for those too little to read: the level's
  name and tip, hints, what a material is good at, why it won't build there,
  and the card at the end. A speaker
  button says the tip or the card again, and "Read to me" on the list of
  levels turns the rest off. It's the phone's own voice, not recordings like
  Benji's Town's: there are ten minutes or more of words here (some 2.5 MB of
  clips), and some have numbers in them. What's drawn on the screen is what's
  said; `spoken` puts words to the signs (→← and ✕).
- **The characters** are recorded, not read by the phone (`SAYS`, made by
  `tools/huff-puff-voice.py`): the wolf's huffing and puffing, gloating,
  stomping and giving up, in a big deep voice; the pigs' "Oh no!", "Wheee!"
  and "Hooray!". They act, so they get voices of their own; they speak even
  with "Read to me" off, and the reading waits for them to finish.
- **Free play** is always open, from a button above the list of levels (with
  a picture of what you've built there): an empty plot, all four materials,
  no coins, no stars. Pieces can start from any dot, even in the air. The
  wolf only comes if he's called; he blows gently, once from each side, and it
  stands unless half of its joints come down. Then it's all back as it was.
- **Nobody's hurt:** a pig who comes down lands on her feet, and the wolf is
  more silly than scary: he loses his hat and goes dizzy.

## Car Jam

A top-down parking-lot puzzle. The lot is jammed full of cars and hedged in,
with only a few gates out to the ring road. Swipe a car (or tap it to drive
forwards) and it drives until it hits something; a car can only leave if it
lines up with a gate and its way there is clear, so you have to shuffle cars
out of each other's way to get everyone out. Clear every car to win.

- **Endless levels, generated on the device from a seed.** Level *n* is the
  same lot for everyone, and each level is a little tougher than the last,
  forever: the lot grows from a 3×3 tutorial to a packed 9×11 (the most that
  fits a phone), gates get scarcer (under a third of the edge is open on big
  lots), and every level from 3 on needs at least one car moved aside, rising
  to several. The generator searches harder for tough layouts the further you
  get.
- **Grannies** cross the street at the crosswalks. Cars wait for them (and they
  let you know about it).
- **Cones, trees, barriers and bollards** that never move, and **trucks** that
  take three spaces.
- **Stars** for matching par (the fewest possible moves, computed by the
  solver), plus **Undo**, **Restart** and a **Hint** button that always knows
  the best next move.

## Tap Maze

A board packed with non-crossing lines, each ending in an arrowhead. Tap an
arrow (or swipe it the way it points) and it slithers along its own line and
off the board, but only if nothing lies between its head and the edge. Tap a
blocked arrow and it bumps and bounces back, costing one of your three hearts.
Clear every arrow to win; hearts left are your stars.

- **Endless seeded mazes**: boards grow to 10×14, lines get longer and
  twistier, and the chain of arrows blocking other arrows gets deeper level by
  level. Every maze is checked to be clearable.
- **Hint** shows an arrow that is free to go; **Restart** resets the hearts.

## Breakout

The arcade classic. Pick **portrait** (8 columns) or **landscape** (14 columns,
like the 1976 original) before you play; once a game starts the screen
orientation is locked (Android Chrome: installed app, or fullscreen in a tab).
Where it can't be locked (iOS), turning the phone pauses the game until you
turn it back. Drag anywhere to move the paddle, tap to launch.

- Classic rules: rows score 1/3/5/7 from the bottom, the ball speeds up after
  4 and 12 hits and on reaching the orange and red rows, and the paddle
  shrinks once the ball breaks through to the back wall. Three balls, a bonus
  ball for each wall cleared.
- Endless walls: later walls are faster, vary their pattern, and add tough
  (multi-hit) and steel (unbreakable) bricks. Best score is kept per
  orientation.
- Square-wave sound effects for wall bounces, the paddle, and bricks (pitch
  rises with the row).

## Lunar Lander

Lift off from the launch pad, fly over the mountains and set down gently on
the base before the fuel runs out. Hold **THRUST** for the main engine and the
two rotate buttons for the side thrusters (arrow keys / WASD / space work too).

- Realistic momentum and rotational inertia under lunar gravity (1.62 m/s²):
  the side thrusters change the spin rate, so you counter-fire to stop.
  Equal bursts left and right cancel exactly. The side thrusters push at
  13°/s² -- the same for you and every autopilot -- so a quick
  tenth-of-a-second tap is a touch of about 1.3°/s, and a second's hold
  13°/s. With assist off, only a slow spin (under 2°/s) left alone ebbs
  away, at 0.5°/s², to a stop: a tap's nudge coasts to rest, since nulling
  a spin that small by hand is next to impossible. A spin of 2°/s or more
  is all yours -- it keeps going till you counter it. (History: at first
  26°/s², with slow spins under 1.5°/s halving every second; then a
  progressive button for you alone, dropped -- same controls for
  everyone; then 5°/s² with every spin ebbing, which felt sluggish and
  made fast spins die away by themselves.) The autopilots steer gently
  (they lean less and turn ahead of time). The spin rate shows in tenths when it's
  slow. The main engine gets punchier as fuel burns off.
- The camera follows the lander and zooms in as it gets close to anything
  -- the ground below, or the walls of a shaft, a cave or a tunnel, or rock
  overhead (the nearest surface in any direction) -- so the gap you're
  judging is always big on screen, in landscape too. Down among rock the
  far hills, the sky and the Earth fade out: seen through a shaft the hills
  would look like ground just below. The ground and any rock are filled as
  one shape through the terrain's own points (no seams where they meet, no
  shimmer as the view moves); craters lie only on gentle slopes, clipped
  to the ground.
- Green-phosphor instrument panel, laid out like the Apollo lunar module's:
  RANGE to the base, PRPLNT QTY (propellant, a bar) and the mission TIME
  as readouts; the attitude ball (red past 10°) with the lean and spin rate;
  the cross-pointer, its needles moving with the speed sideways and up or
  down (on a scale finer near zero), to be landed with the cross inside its
  dotted box; the ALT and RATE tapemeters, scales sliding past fixed
  pointers (altitude above the base, finer below 100 m; vertical speed,
  red past the 3 m/s safe touchdown); and caution lights -- DES QTY (low
  propellant), TERRAIN (high ground between you and the base), CONTACT
  (the probes under the feet touching: within 1.7 m) and ASSIST.
- Scored on touchdown speed, drift, tilt, centring and fuel left. Too hard,
  too fast sideways, too tilted, or a hull strike: fireball and wreckage.
- **ASSIST** (on to start) springs the lander back upright when you let go
  and damps sideways drift. A landing flown with it on at any point is
  marked with a little **A** on the mission grid (and said so on the score
  card) until the mission's been landed with it off: the stars count
  either way, the A says how they were earned.
- Scenery from Apollo 8's *Earthrise* photo: the Earth hangs over the far
  lunar horizon, and the ground you fly over is the photo's surface.
- Endless missions: every one is test-flown by an autopilot when generated,
  so it is always possible; fuel is what it needed plus a margin that shrinks
  from 2× to 1.25×, while mountains rise and the base narrows. (That careful
  pilot flies slowly: its fuel is what a careful player needs.) From 11,
  caves, tunnels and shafts in turn, with an open course between; from 27
  also the switchback (down a shaft, along a gallery, down a second shaft
  and back under the gallery to the base) and the zigzag tunnel (climbing
  and diving), as the caves and tunnels get lower and the shafts narrower.
- **Apollo 11** (a card above the missions, open to everyone): the first
  landing, down from orbit (`apollo.js`). Powered descent starts 15 km up at
  1,690 m/s; the guidance computer flies it, time sped up (16×, the TIME
  button), through P63 to High Gate (2 km, 140 m/s) and P64 to Low Gate
  (150 m) -- aiming, as Eagle's did, into West crater and its boulders. You
  choose where to take over (Low Gate like Armstrong, High Gate, or the
  whole descent), and can take over any time by touching a control; then
  it's P66, and you land anywhere flat and clear. Over flat ground the
  Moon's curve is a lift of vx²/R, which balances gravity at orbital speed;
  the engine is punchier than the missions' (as Eagle's was). The program
  alarms (1202, 1201), the gates, "60 seconds" / "30 seconds" (of fuel,
  hovering), "Contact light" and Aldrin-style altitude calls come up as
  messages -- the key ones in the real voices, from NASA's recordings; ALT reads the radar altitude, RANGE the distance to where Eagle
  landed. Here ASSIST is the LM's attitude hold: a turn button turns at a
  steady 20°/s and the lean holds when you let go. Scored like a mission,
  fuel counting full at a minute's hover; the card compares your fuel with
  Eagle's (about 25 s). Best stars per start are kept.
- The fly-over before each mission marks the highest peak on the way with
  its height as ALT will read it (above the base).
- The route shown before each mission and on the score card, and flown for
  **Show me**, is the autopilot's fastest landing (`pilot.js`): a smooth
  curve from pad to base -- over everything with room to spare, or through
  the cave, tunnel or shaft -- curving into a straight drop onto the base;
  the fastest speed along it the engine allows at each point (speeding up,
  slowing down and bending the flight against gravity, leaning at most 40°);
  the curve reshaped a point at a time for the quickest flight. A pilot
  follows it, turning ahead of time (turning is slow) and pulsing the
  engine; the boldest plan that lands wins, flown exactly the same in Show me.
- The main engine gives a light rumble you can feel (on phones that
  vibrate), as well as its sound.

## Night Driver

The 1976 Atari arcade racer: at night, all you see of the road is the white
posts along each side. Your left thumb drags the steering wheel and your right
thumb holds **GAS** and **BRAKE**. Both work at once (multi-touch); on a
keyboard, use the arrows or WASD.

- Seven-segment LED score, time and speed (mph). The clock runs down; every
  3 km adds time, a little less each time.
- Bends tighten the further you go, so the sharpest ones need the brake. Hit a
  post and you stop and lose time.
- After the opening stretch the road starts to fork. A green overhead sign
  says where each branch goes (read it while you can), in jokes and
  riddles: *FREE EGGS → take the EGGS-IT*, *EXIT 404: road not found*, *What
  has a bed but never sleeps?* One branch ends in a hazard, drawn
  realistically: a brick wall, a road on fire, a bridge that's out, the Grand
  Canyon (you fall in), a boiling volcano (you fall in), or a road washed
  away. Brake to a stop in time and you're sent back to the right road.
- The drawbridge is a gamble: both leaves are up, and at 70 mph or more you
  jump the river for +1000. Any slower and you're swimming.
- It starts out looking like the 1976 screen (big posts, steep arcade
  perspective) and eases into ordinary perspective before the first sign.
- No 3D engine: it's a hand-written perspective projection on a 2D canvas,
  with particle flames, smoke and embers, and short animated falls.

## Water Lab

A water-pouring puzzle in a closed system: beakers of different sizes and
shapes on a lab bench, some water, no tap and no drain. Drag a beaker onto
another (or tap one, then the other) to pour: it tips over and pours until
it's empty or the other is full. Measure the amount asked for: Professor
Fizz, the lab's host (salt-and-pepper hair, aviator glasses, moustache),
tells you what he needs and reacts as you go.

- Glassware of different shapes (graduated cylinder, beaker, Erlenmeyer and
  round-bottomed flasks, bottle, conical glass). Each is round in cross
  section, so the water level and the graduation marks follow real volume:
  marks crowd together in a wide bulb and spread out up a narrow neck. The
  number under each beaker says how much is in it.
- Goals: "I need exactly 4 ml of water" (in any beaker) to begin with; from
  level 7, every third level is an exact split (4 ml, 4 ml, empty), with gold
  lines on the beakers that must hold those amounts.
- Endless levels from a seed. Each is explored by breadth-first search over
  its states (water is conserved, so states lie on a plane), which proves it
  solvable and finds the fewest pours possible; harder levels have longer
  shortest solutions, or more beakers. Hint shows the next pour of a
  shortest solution from wherever you are.
- **Map** (beside Hint, and on the end-of-level card): the whole solution
  space in a pop-up -- every state the water can reach from the start, and
  every pour between them. With three beakers the total never changes, so
  a state (a, b, c) is a point in a plane, a·U₀ + b·U₁ + c·U₂ (unit
  vectors 120° apart), and a pour of t ml from beaker i to j moves it
  t·(Uⱼ − Uᵢ): one of just six directions, those of a hexagonal lattice.
  So every pour is a straight line along a lattice axis, as long as the
  amount poured (a compass shows which direction is which pour), and the
  states lie round the edge of the parallelogram the beakers allow (after
  any pour a beaker is empty or full); faint dots fill in the lattice
  points you can't reach. Every pour between reachable states is drawn,
  so the lattice is cross-connected all through, not just a tree out from
  the start. With four beakers the same idea, with unit vectors to a
  tetrahedron's corners, puts the states in a 3D lattice (stacked
  tetrahedra and octahedra), each pour along one of 12 directions --
  drawn in perspective-free 3D that you turn round with a finger (nearer
  states bigger and brighter); with five, the 4D lattice is shown through
  five vectors in 3D. Marked: the start, where you are now, the states that solve it
  (gold), your pours so far (blue) and the shortest way on (dashed gold).
  Drag to look round (or, in 3D, to turn it), pinch or the wheel to zoom,
  tap a state to see its volumes and how far it is from the start and
  from solving.

- **In 3D** (`lab3d.js`, with Carnival Shoot-Out's three.js): the bench,
  the tiled wall, the glassware and Professor Fizz (`fizz3d.js`: the same
  puppet, to the flat one's measurements, at a hatch in the wall). Each
  glass is its profile from `shapes.js` turned into a solid, so it's the
  shape its marks were worked out for; the marks are arcs etched round the
  front of it, the gold line a ring right round. The water is the inside
  of the glass cut off by a level plane -- tip the glass and the water
  stays level in it, the same volume (found by slicing the tipped glass
  into discs), and pours out in a stream. `play.js` still runs the game
  and lays it out in screen pixels; the scene is in the same pixels, seen
  from in front and above with the lens shifted rather than the camera
  tilted, so anything on the plane through the middle of the glasses is
  exactly where the flat game had it: touches, the labels and the speech
  bubble (still drawn flat, on a canvas over the 3D one) need no
  conversion. Where there's no WebGL the flat lab is drawn, as before.

## Tangram

The classic Chinese puzzle: the seven pieces cut from a square -- two large
triangles, a medium one, two small ones, a square and a parallelogram --
and a figure in solid silhouette to make with all seven, no overlapping.

- Twelve figures, simple to hard: a house, a sailboat, a rocket, a cat, a
  rabbit, a swan, a rectangle, a runner, then the convex shapes -- the
  parallelogram, the trapezoid, the triangle -- and last the square the
  pieces came from. Pictures come first because their parts give the
  pieces away (a roof is two large triangles); the plain convex shapes
  give nothing away, and the square is famously the hard one.
- Every figure is stored as one way of making it (each piece's turn, flip
  and place), in games/tangram/figures.js -- generated by
  tools/tangram-figures.mjs, where the figures are designed: each as an
  outline, which the solver (games/tangram/solver.js) finds a way to make,
  or as the seven pieces' corners, checked to be the real pieces and not
  overlapping. The solver fills the topmost-leftmost corner of what's left
  with each piece in each of its turns, so it handles figures that mix
  pieces at 45° to each other -- the cat's head is a square on its corner
  over a body of upright triangles. To add a figure: add its design there,
  look at it with `--sheet`, and run the tool; a test fails if figures.js
  is out of date.
- Drag a piece to move it; tap it to turn it 45° (clockwise). Flip turns
  the parallelogram over -- the one piece whose mirror image is different
  (it says so on the first figure that needs it). The pieces start on a
  mat beside the figure, laid out to make them as big as the screen
  allows.
- A piece dropped near a corner snaps onto it: a corner of the figure,
  of another piece, or one where pieces meet in the stored solution (so a
  piece put about right lands exactly right). A click when a piece lands
  where the stored solution has it, a softer sound otherwise.
- Done when the pieces cover the silhouette (checked at points spread over
  it): they have its area between them, so covering it means nothing
  sticks out -- and any other way of making the figure counts too.
- Hint puts one more piece in its place (the large ones first), moving any
  piece in the way back to the mat. Three stars without a hint, two for
  one or two, one otherwise.

## Elevator Operator

You run the lifts for a whole working day -- 7 AM to 7:30 PM, with an
analog clock, the sun rising and crossing the sky and the city going dark at
night -- in an office building: parking below the street, the lobby at
street level, a restaurant on the 2nd floor, offices, a health club on the
top storey and a helipad on the roof. It's a career told a day at a time:
three days at each building, with more people every day. Maple Street
Offices (6 storeys, about five minutes a day; on the first day just one
lift and 6 people, then a second lift and 12), then Riverside House (10
storeys), Harbor Plaza (15, two parking levels) and The Empire (20, crowned
like the Empire State Building), each day a little longer as the buildings
grow: about 5, 6, 7½ and 10 minutes. From level 13 you run Parkview (the
apartments) and Commerce Tower (the offices) across the street from each
other, two lifts each, with more residents and workers every day and days
growing from 10 minutes to 15 at the hardest levels. Whenever the screen
is at rest -- nobody waiting or walking, the lifts empty and parked -- the
game eases up to five times as fast (▶▶ by the clock), and back down before
the next person sets off. Banners mark the day's moments (the doors open, the morning rush, lunchtime, home time,
nightfall). Played upright on a phone (either way on a tablet), to lift
music. On a big screen the building is as tall as it can be and no wider
than it needs to be, with the rest of the city round it -- just scenery,
windows lighting up and going dark through the day, and someone passing
behind a lit window now and then.

- **Tap a floor in a lift's shaft** to send it there. Tap more floors to
  line up more stops -- as many as you like (numbered in its shaft) --
  and it goes to them in order; none is ever dropped for a later tap,
  and a tap on a floor that's lined up already is ignored (it isn't
  lined up a second time, later on). A
  lift you haven't sent anywhere waits with its
  doors open. At each stop it goes on only once everyone for that floor is
  out and everyone waiting there is in -- nobody is ever carried past their
  floor.
- There's no swipe: one used to send the lift straight to the nearest
  floor that way where someone wanted it, and threw away the stops lined
  up to do it -- a slip of the finger and the plan was gone. A finger that
  slides on a shaft is a tap on the floor it came down on.
- When a lift stops, anyone for that floor walks out (one at a time), then
  everyone waiting who's going its way walks in (nobody gets in with people
  going the other way; an empty lift goes the way the first one in wants),
  up to 6 -- shown side by side, the same size as
  everyone on the floors (the lifts are drawn wide enough). People walk up
  to the lifts, press the button (it lights), and only then walk into a lift
  standing there, into their place in the car (and out the same way). On a
  phone the twin towers are one above the other. Each rider's floor is
  marked in that lift's shaft by a small arrow in the colour of their shirt,
  in the column where they stand. The call buttons light green for up, red
  for down.
- Every level is a different day: the first at each building an ordinary
  one, then each with a twist of its own -- rain (everyone drives, and
  lunches in), a traffic jam (all late at once), free pizza at noon, review
  week (meetings everywhere), a lunchtime fitness class, an all-hands
  meeting on the top floor, Friday (long lunches out, home by four), a trade
  fair (helicopters), launch day (working late), an early start. And each
  day the building is busy in different places: tenants of different sizes
  (some floors busy, some quiet, now and then one nearly empty) and one
  floor where most of the day's meetings are. A level is always the same
  day, with the same people. A bar at the top fills as they
  get where they're going.
- The day is made of people, each with their own day: an office worker
  arrives in the morning rush (around 8:30) -- walking in off the street,
  driving down into the garage, or now and then by helicopter -- may go to a
  meeting on another floor, goes to lunch around 12:30 (out to the street,
  down to the restaurant or up to the gym, back half an hour or so later),
  and leaves around 5:30, some by way of the gym. Each keeps their looks all
  day, and nobody starts a trip before finishing the last. The peaks come
  out like the surveys of modern office buildings (Peters Research): the
  morning rush nearly all arrivals (surveys: about 85%), lunch in and out.
- Two towers: at dawn every resident is asleep in the apartments; around 8
  they all leave -- most across the street to work in the offices (walking
  lobby to lobby, driving garage to garage, or flying roof to roof), the rest
  into town -- and come home in the evening, so the apartments end the day
  full.
- True occupancy: the only ways in or out of a building are its lobby,
  garage and roof; nobody ever sets off from a floor with nobody on it, and
  each floor shows how many people are on it.
- People are little 8-bit figures who walk out of their offices, press the
  call button by the lifts (it lights up: ▲ green, ▼ red) and queue; a "…" bubble
  means they've waited 20 s, a red "!" 40 s.
- At the end: a histogram of everyone's trip times (from pressing the button
  to getting out), yours against the computer's, the average and median, and
  the score: the RMS (root mean square) trip -- square every trip, average,
  take the square root, so a long wait counts for much more than a short
  one -- the computer dispatcher's over yours, with exactly the same people.
  The best possible schedule can't be computed in any reasonable time, so the
  yardstick is the "collective control" used by real lift groups: each lift
  keeps going its way, stopping where its riders want to get off and where
  people are waiting that the other lift isn't already heading for, and
  turns to its next job if the other lift gets there first. Idle lifts wait
  where the next calls will likely come from at that time of day -- the
  lobby while people are arriving, up among them when they're about to
  leave (offices at lunch and in the evening, homes in the morning). It's
  tried a few ways (with and without the staging, or assigning each call to
  whichever lift would get there soonest) and the best taken. You can watch
  it run your day.
- The music is synthesised: a bossa nova in C on electric
  piano, bass, vibraphone and shaker (the ♪ button turns it off).

## Morse Rain

Learn Morse code by ear. A cloud of Scrabble-like letter tiles drifts about
the screen; you hear the code for one of them -- a 600 Hz tone, always keyed
at 20 words a minute, so you learn each character as a sound -- again and
again until you find it. No hurry: through the lessons it comes round at
5 words a minute (every 2.4 seconds); after them, each review level a word
a minute quicker, up to 15 (every 0.8 seconds) -- any faster and there's no
time to find the tile in the cloud. Review levels show their speed.

- **Tap a tile with the letter you heard** and it's gone; then you hear the
  next. Clear the screen to win.
- Tap the wrong letter and a copy of the right one floats in, sounding
  again. If the cloud grows to twice its size, the level's over. Stars for
  how many you found without a wrong tap -- and, a little (a quarter of a
  wrong tap each), how many you only found after hearing them more than
  once, whether repeated or asked for again.
- The lessons: E I A N T to start, then a couple of new characters each
  level by how long their codes are (the rest of the short letters, the
  four-symbol ones), with reviews, then numbers and punctuation (. , ? /);
  after that, reviews of the lot with bigger, livelier clouds. The new ones
  are played half the time; before each lesson, tap one to hear it.
- **Letters to work on**, listening and sending apart. Each keeps a
  trouble weight for every character. Listening: a point each time its code
  sounded again before you found it (repeated, or asked for), three for each
  wrong letter tapped while it was the one to find. Sending: three when its
  tile reached the ground, one when you only shot it down low (the bottom
  quarter). After every ordinary game, won or lost, all the weights are
  multiplied by 0.9 and that game's points added, so older games fade (ten
  games on, a third) and the list follows you. Practice rounds don't count
  at all: they only drill the hardest letters, and counting them would keep
  those at the top. The screen (from each level page, which shows the top
  three) ranks them, marks the hardest seven, plays any you tap, and has
  your totals. **Practise** starts a level of just those seven, at the pace
  of your furthest level; no stars, no unlocking.
- All by ear: the dots and dashes are never shown (learning them printed
  only gets in the way of hearing them), so it needs the sound on.
- **Two sets of lessons, each with its own levels and stars, chosen by
  tabs on the level page: Listen (above) and Send.**
- **Sending**, Missile Command style: tiles drift down the screen (swaying
  a little). Tap anywhere to key -- a short tap a dit, a long one a dah --
  and you hear only your own sidetone. A pause ends the letter, and the
  cannon at the bottom fires a homing shot at the lowest tile with that
  letter, so the urgent ones come first (any can be hit). Key a letter
  that isn't there and the shot flies off across the screen carrying it
  (and it floats up by the cannon); key something that isn't a character
  at all and out pops a dud, which drops straight to the ground -- splat
  -- with a red ? by the cannon. A tile reaching the ground costs one of
  three lives. Stars by lives left (and not too much keyed at nothing).
- Timing is in units: a dit is one unit on, a dah three; one off between
  the parts of a letter, three between letters.
- Key a letter (of two or more parts) with excellent timing -- every dit
  and every pause inside it within about 15% of one unit, every dah of
  three, at your own speed -- and "Excellent timing!" fires two shots, at
  the two lowest tiles of that letter. The board keys anywhere (the
  header's buttons and the cards don't), with a KEY pad under the cannon
  to aim for.
- The rain comes at a sending speed, in words a minute (five letters a
  word, about five tiles on the screen at any speed): 5 wpm on the first
  level, a little quicker each level after (to 12). There are always at
  least three tiles to aim at while more are to come: clear them and the
  next drop in at once (placed away from the others near the top). It
  speeds up only when you're well ahead: a shot that leaves fewer than
  three (not counting those already shot at), all in the top half, makes
  it 10% faster (easing in, never past 20 wpm). A shot low (the bottom
  quarter) eases it back a little, and a life lost by a quarter (never
  below 5). The speed shows by the lives (with a rising arrow while it's
  climbing), and the top speed on the score card.
- Each level's tile shows your best effective speed there: letters keyed
  right a minute (five to a word), from the first tile in to the last
  letter sent -- so misses and dawdling count against it. The score card
  shows it too, and whether it's a new best.
- The keyer reads you by your own rhythm, not a fixed speed: it learns your
  dit and dah from your last 16 presses (where their lengths jump from
  short to long; or, all of a kind, whichever they're nearer), starting
  from about 15 words a minute, and remembers your speed between levels.
  As it learns, it re-reads the letter so far. It learns your pauses
  inside a letter too (only those short enough to be one -- under two and
  a half units by your presses): tapping on glass they're often longer
  than your dits. A pause twice that ends a letter -- halfway, keyed
  perfectly, between the one unit inside a letter and the three between
  letters -- so letters keyed one straight after another, properly spaced,
  each fire on their own. It starts generous (a letter ends after 0.24 s),
  for a beginner's pauses, and remembers both between levels. (A letter's ended by the next
  press too, if the screen hasn't caught up yet.) The lessons are the same
  as listening's.

## 15

The sliding puzzle. Tap a tile in line with the gap and it slides in, with
any tiles between; every tile moved counts as a move.

- **Exactly one solution, always solvable.** Every level is made from a
  seed. Small boards (up to 3x3) start an exact number of moves from
  solved, picked from a table of every position; bigger ones a number of
  random moves back from solved, or a full shuffle. Half of all
  arrangements can't be solved (the parity rule), and none of these is one.
  Tiles show numbers, a picture or a sequence (js/lib/patterns.js), and no
  two tiles of a level look alike: pictures are checked for it by tests
  (games/fifteen/solver.js, test/patterns.test.mjs).
- **The levels are difficulty only**: a board size (shown under each level
  number) and how scrambled -- 2x3, 3x3, 3x4, then 4x4, deeper each time,
  then 4x4s fully shuffled.
- **The tiles are the player's choice, for any level** -- a strip of
  previews on the level page, or the Tiles button mid-game (the board stays
  as it is): numbers; pictures (gradient, colour wheel, spiral, stained
  glass, topographic map, landscape -- drawn from the level's seed); sequences
  (a clock, the moon -- northern hemisphere, unlabelled, its phases evenly
  spaced by how much is lit, so the shadow's edge moves the same each frame
  even near full -- a plant growing, the sun across the sky, a glass of
  water filling); or a photo of your own (saved on the device, shared with
  Jigsaw, cropped to the board). "Numbers in the corner" puts little
  numbers on any of them. Pictures and photos are checked as they're cut
  (the same test as the pattern library's): if any two tiles look alike,
  they're numbered anyway, so there's always one solution.
- **The walk.** The game knows, after every move, exactly how far the board
  is from solved: a table of every position for small boards; IDA* with
  additive 5-5-5 pattern databases (and the board's mirror across the
  diagonal) for 3x4 and 4x4. The 4x4 databases ship ready-made
  (games/fifteen/tables-4x4.bin.gz, 544 KB; tools/build-fifteen-tables.mjs)
  since building them on a phone takes about 20 seconds. Every move changes
  the distance by exactly one, so the game keeps a best line as you play
  and only searches (one search, no deeper than one less) when you leave
  it; this runs in a worker, under a millisecond a move.
- **The score card** draws the walk: distance from solved after every move,
  down steps green and up (wrong-way) steps red, against a dashed best
  line. Moves = best + 2 x wrong-way moves. It names your longest climb the
  wrong way and your perfect finish. Stars: three for wrong-way moves at
  most a fifth of the best, two for at most as many as the best; a hint
  (the tile of a best next move glows) caps it at two.
- Hold Peek to see the picture or sequence solved. Solving it fills the gap:
  with the picture's missing corner, or a tile with a star.

## Trial Bike

A side-on trials bike over rough country, in the line of *Trials* and
*Elastomania*: there's nothing on the course but ground shaped against you,
and the whole game is in handling the bike. Your right thumb holds **GAS**
or **BRAKE**, your left drags the rider **back** (nose up) or **forward**
(nose down); both work at once, as in Night Driver. Arrows or WASD on a
keyboard.

- **One rigid body, two tyres.** The bike and rider are a single body with
  two wheels fixed to it; each tyre pushes back where it sinks into the
  ground (a stiff, damped spring, which is also the suspension) and grips
  along it up to a friction limit. The rear wheel drives, both brake, and a
  lean is a torque on the body -- in the air it turns the bike, on the
  ground it shifts weight between the wheels. The front lifts under hard
  throttle by itself, because the drive pushes at the ground, below the
  centre of mass. Nothing is scripted: a wheelie, a loop, an endo and a
  nose-first landing all fall out of the same few forces.
- **Crashes.** The rider's helmet touching the ground is a crash, as is
  falling out of the world, and so is a bad landing: coming down on the
  front wheel pitched more than 20° nose-down into the ground at over 7 m/s
  (about a 2.5 m fall), or on either wheel at over 11 m/s (about 6 m) --
  and a little less nose-down than that, the helmet reaches the ground
  first anyway. So a drop has to be landed on the back wheel or flat, and a
  cliff on both. Down in a pit below its lips is a crash too.
  Anything else -- a stall against a ledge, a nose-wheelie -- is yours to
  recover from. The bike tumbles for a moment, then the first touch puts
  you back on the last flag with the clock still running -- and where the
  wreck slides counts: past a flag, you go again from that one; over the
  line, you've finished, crash and all. Stuck with nowhere to go, the ↶
  button does the same at the price of a crash.
- **Endless courses from a seed**, and every one test-ridden. Course *n* is
  built from its seed (and re-rolled from the same seed, up to a dozen
  times, until the computer rider can finish it): a slow rise and fall of
  the land, with obstacles along it in a random order drawn from the kinds
  that course allows.
  Everything the bike can do is met early -- course 1 is hills and one
  small jump, then a log and a long climb on course 2, a drop-off on 3, a
  ledge up and down and a cliff on 4 and a gap on 5 -- and from there they
  grow in size and number and, more and more often, come one straight after
  another (a drop at the top of a climb, a cliff off the end of a jump).
  Hills and climbs are never steeper than about 35°, there's a run-up
  before every gap and the land holds level across it, and where a jump, a
  drop or a cliff comes down there's open ground -- or the next part of a
  combination, a further fall or the next kicker, never a log or a ledge.
  Two of the kinds are jumps with a reason: a **launch** (from course 5) is
  a kicker straight into a pit, so the speed is the whole question, and a
  **step-down** (from course 3) is a low roller at the brow of a long bank,
  where the faster line comes down on the bank and the timid one on the
  level past the roller. (A landing is measured straight into the ground,
  so a fast one on a bank is soft.) The far side of every pit is a steep
  bank, and a bike that comes up short slides down into it -- a fall, not
  a stall. From course 3, each course has a
  **set piece** past the middle, with a flag just before it and more
  course after: three kickers in a row, one long wall of a climb, a climb
  to a crest and a cliff straight off it, three ledges up and a cliff down
  the lot, or the big gap -- taken in turn from those the course's
  obstacles allow, never the same one two courses running, so the course
  has a moment the rest builds to. The computer rider rides each
  course at three paces as it is generated; one it can't finish is
  re-rolled, and its best time, rounded up to the second, is **par**.
- **Stars** against par and your crashes: three for beating par clean, two
  for within 1.5× par with at most one crash, one for getting there. The
  course tile shows your best time.
- **Flips.** Turn the bike over in the air (lean hard off a jump) and come
  down on the wheels -- either wheel first, three quarters of a turn or
  more -- and each turn takes two seconds off your clock: the only way to
  beat the computer rider's time by much, since it never flips. A turn that
  ends on the helmet is just a crash. One landed gets
  the big celebration: a fanfare, the banner swelling (with DOUBLE! or
  TRIPLE! under it for more), a flare going up from behind the finish for
  every turn, and the crowd there forty strong, arms up and jumping, for
  the rest of the ride.
- Every tenth course, someone grazes on a hilltop who doesn't mind the
  bikes, so long as they go over.
- **The computer rider** reads the ground ahead of the rear wheel -- the
  first wall (a rise too sheer to roll over), the first edge (ground falling
  away) and, if that edge is a pit, how wide -- and holds the bike's pitch to
  a target: the slope under it, nose-up for a wheelie sized to the wall,
  nose-up off an edge, and in the air the slope where it will come down. It
  carries the speed a gap needs and eases off everywhere else. **SHOW ME**,
  offered after a crash, runs it on the course, at 1×, 2× or 4×.
- **GHOST** (on from course 3, until you say otherwise) rides the computer's par run beside you: a
  faint blue bike and rider, behind yours, at the point the par ride had
  reached at your time on the clock (so it waits on the start line until
  you touch the gas, and a flip doesn't move it -- the bonus shows at the
  finish), with a hollow amber ring for it on the course line in the
  instruments. With it on, the finish card says who won and by how much,
  and beating it is the headline.
- **Landscape plays best** (the course is wide) but it works upright too,
  with the ground lower to leave room for the jumps. Not locked: the camera
  keeps the bike a third of the way across so you see what's coming.
- Sound is the shared motor loop, pitched to the speed, with a bump on a
  hard landing, the checkpoint chime at each flag, a fanfare and the
  flares' whoosh and crackle for a flip, and one other, from the hilltop.

## Crystal Cave

A bubble shooter in a cave, in the line of *Puzzle Bobble*: a honeycomb
roof of coloured crystals hangs from the top, and you fire crystals up into
it from a catapult at the bottom. Drag anywhere to aim -- a dotted guide
shows the shot as far as its first bounce off a wall, and where it will
land if that's sooner -- and let go to fire; tap the loaded crystal to swap
it for the next. Arrows, space and down on a keyboard. Upright.

- **The rules.** A shot bounces off the side walls, stops at the first
  crystal it touches (or the roof) and snaps into the nearest empty cell.
  Three or more of a colour touching shatter, and whatever is no longer
  joined to the roof drops into the mole's cart. Every few shots the roof
  creeps down a row; a crystal crossing the line at the bottom is a
  cave-in, and you go again from the start. The crystal you're handed is
  always a colour still on the roof (one waiting when its colour goes is
  drawn again). Clear the roof to win.
- **Levels from a seed**, and every one proved. Level *n* is a roof built
  from its seed in one of six shapes from level 3 (a slab, a V, stalactites,
  wings, pillars, an arch), its colours leaning on their neighbours' so there
  are pairs and small clumps to go for -- never more than four of a colour
  touching, so no roof falls at a touch -- and a seeded sequence of crystals
  to fire, so the same shots always meet the same crystals. The roof grows
  deeper (four rows to seven) and takes on more colours (three to five), grey
  **stone** that never matches and only drops when cut loose comes in from
  level 6, and the creep comes sooner (every ten shots, down to every five).
  Every tenth level the roof is a picture, hanging by its own top: a heart,
  a star, a smiley, a diamond, the mole himself.
- **The computer miner** plays every roof as it is generated: it tries an
  aim every two degrees across the arc, scores each shot by what it shatters
  and drops (and against adding to a low row), looks one shot ahead for its
  three best, and takes the best. A roof it can't clear, or clears in fewer
  shots than the level deserves (six, rising to eighteen by level 30) or
  more than twice that, is re-rolled from the same seed (up to sixteen
  tries; if none lands in that band, the nearest that clears is taken); its
  shot count is **par**, and its run is kept, so **SHOW ME** after a cave-in
  plays it back. (A roof none of sixteen tries can clear -- none of levels
  1-50 is -- would ship with a guessed par, no SHOW ME, and a word on screen.)
- **Stars** against par: three for clearing the roof in par or fewer shots,
  two within half as many again, one for clearing it. The level tile shows
  your fewest shots.
- **The cart pays.** Every eight crystals dropped -- dropped, not
  shattered: a shatter clears the roof, a drop fills the cart, so the shot
  that cuts a clump loose does both -- the cart is full and the crystal
  put up NEXT is a power-up (a drop big enough for two pays the second on
  the shot after), in turn: **BLAST** shatters itself and everything around
  it, **PRISM** matches any colour and joins every group around it that
  reaches three, **DRILL** stops at nothing and bores out everything on its
  way, off the walls and all, up to the roof. Each level's first payout is
  one further round, so all three come up. A power-up can be swapped like
  any crystal. The computer miner earns and uses them the same way, so par
  is fair. Each kind is a package: an entry in the engine's table (the
  engine traces the shot and the kind says what happens where it lands) and
  one in the view's table of looks -- a new kind is a new entry in each,
  not an edit to either.
- **Chambers.** The cave changes every five levels: a lamplit mine, an ice
  grotto, a lava vault, a mushroom hollow, a cenote under a shaft of
  daylight -- each its own palette, its own dressing on the walls and floor,
  and its own drift in the air. The middle of the screen stays quiet in all
  of them, so the shot and its guide read. Every tenth level from 15 the
  **lights are out**: the roof shows only in the mole's headlamp, a beam
  that follows your aim. (Par is the same; the computer miner needs no
  light.)
- A bat hangs from a ledge on the right wall, and yawns when you clear the
  roof. The mole jumps for joy when the cart pays and when the roof is
  cleared, and a cleared roof showers gems.
- Sound is the catapult's twang, a glassy shatter that grows with the group,
  a dull tick for a crystal that lands whole, the clink of each one into the
  cart, a rumble for the cave-in, a chime when the cart pays, and the shared
  fanfare for a roof cleared.

## Jigsaw

Turn your own photos into jigsaw puzzles. **Choose photo** opens the photo
picker and **Take photo** the camera; the picture is scaled to at most 2048 px
and saved on the device in IndexedDB (nothing is uploaded), so it's there for
future puzzles. Two built-in pictures are included too, and nine patterns
from the library 15 uses (js/lib/patterns.js) -- gradients, a colour
wheel, a spiral, stained glass, a topographic map, marble, a Truchet weave,
a landscape -- each a new one every time you pick it (its seed is kept with
the puzzle in progress, so it draws the same again when you come back).
Every piece has its own shape, so even the subtle gradient has one
solution.

- About 100 pieces by default (24 / 48 / 100 / 150 / 200), with the grid fitted
  to the photo so pieces are near-square, and classic tab-and-blank shapes.
- The picture fills as much of the screen as possible with a border on every
  side; loose pieces start scattered around it and turned every which way.
  Tap a piece to turn it a quarter; drag it near its spot, the right way up,
  and it snaps in. Pieces sit on an oak table, lit from the top left, and
  cast shadows on it.
- The picture stays hidden until the puzzle is done: hold the eye button to
  see it in a pop-up. Also: show edge pieces only, and scatter. The puzzle in
  progress is saved for later.
