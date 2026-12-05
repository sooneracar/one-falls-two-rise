# Phase 3 — Animations and effects

Goal: every moment of a round reads clearly and feels premium, with the approved raster art only (OFTR_assets_v1:
symbols, creature head and neck texture, fx sprites). No drawn game art; Pixi Graphics only as masks. Logic stays as
in Phase 2 (the book events drive everything); only the presentation changes.

Code: `js/fx.js` (timing, particles, shake, count-ups), `js/creature.js` (eyes, neck and head strike, cut, tags kept
in the creature), `js/scene.js` (board, wins, features, celebrations). `tools/lab.html` plays any demo book for review.

## 1. Ambient (always running, real time)

- Mist drifting behind the board; embers rising from the bottom of the frame.
- The eyes glow and pulse, blink every 4–7 s. Heads and Scatters on the board glow softly.
- The tags waiting in the creature bob gently.

## 2. Board

- The game opens with its first board already in place (no drop).
- New board: column by column the old symbols fall away and the new ones drop in with a squash on landing. A
  Scatter lands with a flash and sparkles. Reels marked by `anticipation` wait 0.75 s longer each: their old symbols
  leave on time, so the waiting columns stay empty with a green glow until their symbols drop; Scatters already on
  the board pulse with it.
- After a feature the board of the spin that triggered it comes back in place (crossfade, no drop).
- Wins: the other symbols dim; winning symbols lift with a gold glow and sparkles; the amount appears at the centre
  of the win. When heads take part, it first shows the win with every head x1 (`meta.winWithoutMult`), then the
  heads' multipliers fly into it and it counts up to the real amount.
- Explosion: winning symbols flash, swell and burst into sparks, stars and dust.
- Tumble: symbols fall with gravity (time grows with the distance) and squash when they land; heads stay put.
- The WIN field and the balance count up.

## 3. The creature

- Wake: the world darkens, the eyes shut and snap open with a flare, embers burst, the screen shakes.
- Head strike: the head comes out of the dark between the eyes, rears up and lunges along a curve to its cell, the
  neck following it (a tapered mesh with `creature/neck_rope.webp`, made from the approved neck texture by
  `tools/make_neck_rope.py`: power-of-two size, rounded shading, soft edges). Impact: shake, cracked glass, sparks,
  dust, the neighbours jolt; the head sinks into the Head Wild medallion and its tag pops in; the neck pulls back.
  Heads that come from the tags in the creature take their tag with them.
- Cut: a gold slash crosses the medallion, it splits in two halves that fly apart; its tag flies up into the
  creature.
- Regrowth: each cut tag swirls and turns into its new tags (two at double the multiplier, one at the 3-head limit,
  never above x64, in the order of `headRegrow.mults`). Base game: they strike at once. Free spins: at the end of the
  spin the heads still on the board send their tag up too, and the row shows `headsWaiting` (highest first).

## 4. Features and wins

- Trigger: the Scatters glow with a swirl one after another, a flash and a shake, the background crossfades to the
  bonus look, the intro card flies in and counts up its free spins. Super bonus: its three x4 heads fly from the
  card into the creature.
- Free-spin counter pulses on every spin; a retrigger bursts "+5 FREE SPINS" under it.
- Feature end: the end panel drops in and counts up the bonus total; then back to the base look.
- Big wins against what the round cost: BIG ≥ 20x, MEGA ≥ 100x, EPIC ≥ 500x. The count climbs through the tiers with
  a spark fountain; the bonus end panel shows the tier under the amount. Max win 50,000x has its own banner. Never a
  celebration for a round that lost money.
- Pace: at normal speed every round animation runs at 1.3x its written duration (owner's note: too fast); turbo at
  0.4x. A tap on the game (or Space) during a count-up or a feature card jumps to its end; a tap anywhere else changes
  nothing (Phase 4: the "tap to hurry" was removed after the owner saw a bonus speed up by itself).

## 5. Also in this phase

- Buy panel: bet −/+ inside the panel, prices follow the bet (owner's note on Phase 2).
- Turning the phone during a round: the round finishes in its frame, then the new frame is built.

## 6. Checks

- `tools/replay_books.mjs` still replays every demo book; `tools/check_views.py` (8 views, now also the buy panel)
  without console errors or overlaps; rounds reviewed frame by frame in the lab; the test build updated.
- Pull request "Aşama 3: Animasyonlar" with a Turkish summary, then stop.
