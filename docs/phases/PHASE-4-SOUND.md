# Phase 4 — Sound and music

Goal: the approved sound sets on every moment of a round, in time with the Phase 3 animations, and a sound on/off
button. Files: `assets/audio/music` (OFTR_music_v1: 3 tracks) and `assets/audio/sfx` (OFTR_sfx_v2: 31 effects), as
delivered, with their manifests (loop points, durations). Levels are pre-balanced: every bus at 1.0.

## Engine (`js/sound.js`)

- Web Audio only (no `<audio>` element, no library): decoded buffers, a music bus, an effects bus and a master gain.
- Opus/WebM where the browser can decode it, MP3 otherwise (per file, so a failed decode falls back).
- Loops (music, anticipation, win counter, cave ambience) play only between their manifest loop points
  (`loopStart` / `loopEnd`), never the whole file, with a short fade-in.
- Variants: a random one, never the same twice in a row; land, burst and click also vary their rate by ±3 %.
- The base music and the cave ambience start as soon as the game opens, rising from silence over 3 s (owner's
  note). Browsers allow that only when the page that opened the game passed on the player's click; otherwise they
  start with the first touch, with the same fade-in.
- A limiter on the master output keeps stacked sounds from clipping (the owner's recording peaked just over 0 dBFS);
  the master gain 0.89 offsets the limiter's makeup gain, so the delivered levels stay as they are.
- Sound stops while the game is hidden (another tab, phone locked) and comes back with it.
- Loading never delays the game: effects and the base music load after the scene; the bonus music and the win sting
  load the first time they are needed.

## What plays when

| Moment | Sound |
|---|---|
| Spin pressed | s01 spin start |
| Buy confirmed in the buy panel | s19 buy confirm |
| Other buttons | s07 click |
| A column lands (reveal, tumble) | s02 symbol land |
| A Scatter lands | s05 scatter land: 1st rate 1.0, 2nd +2 semitones, 3rd and later +4 |
| Reels wait for a possible feature | s06 anticipation loop, stopped with a 150 ms fade when the last reel lands |
| Win highlight | s03 win shimmer |
| Heads' multipliers apply to a win | s13 multiplier up (pitch of the highest multiplier) |
| Winning symbols burst | s04 tumble burst |
| The creature wakes | s08 creature wake |
| A head hits its cell | s09 head strike |
| A head is cut | s10 gold slash, then s11 gold dissolve as the halves fade |
| Heads regrow | s12 double roar, s13 per new tag (pitch of its multiplier) |
| Bonus / super bonus trigger | s14 / s16 |
| Intro card | s15 bonus intro; music crossfades base → bonus |
| +5 free spins | s17 extra spins |
| Feature end panel | s18 bonus end; music back to base after the panel |
| Count-ups (panels, big wins) | s20 win counter loop, stopped with a 100 ms fade |
| BIG / MEGA / EPIC tier reached, max win | s21 / s22 / s23 (max win s23), m3 win sting with the music ducked |
| Always | s24 cave ambience, m1 base music (m2 in free spins) |

Turbo does not change the sounds, only when they start. A skipped count-up stops its counter loop.

Also in this phase: the "tap to hurry" of Phase 3 is gone (owner's note: a bonus seemed to speed up by itself). A tap
or Space only skips a count-up or a feature card that is on screen.

## Sound button

`ui/btn_sound_on` / `ui/btn_sound_off` next to the controls (landscape: above the menu button; portrait: bottom
right). It mutes and unmutes everything at once. Menus and settings stay for Phase 5.

## Checks

- `tools/replay_books.mjs`, `tools/check_views.py` (the new button never overlaps), no console errors.
- The lab logs every sound with its time; strikes, cuts and Scatter landings checked against the animation.
- The test build updated; pull request "Aşama 4: Ses ve müzik" with a Turkish report, then stop.
