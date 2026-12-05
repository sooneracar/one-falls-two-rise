ONE FALLS, TWO RISE - Stake Engine math (TessynLabs)

6 reels x 5 rows, 15,625 ways, tumbles. The Head Wild lands with a multiplier; a head that pays is cut and regrows as
two heads at double the multiplier (at most 3 heads, at most x64). Rules: docs/GDD.md. Events: docs/EVENTS.md.

Files
  rules.py               pure rules (ways with additive head multipliers, rounding to 0.1x, cut/regrow, tumble)
  game_config.py         paytable, reels, tunable chances, the 4 bet modes and their book criteria
  game_executables.py    game flow (wake, chains, regrowth, free spins); gamestate.py runs a round
  game_calculations.py   board helpers, win recording, tumble with fixed heads
  game_events.py         custom events (headWake, headLand, headCut, headRegrow, headsWaiting)
  game_override.py       book criteria repeats (which rounds belong to which criterion)
  game_optimization.py   targets per mode: frequency and RTP share of each book criterion (natural statistics)
  reels/                 BR0 base game, FR0 free spins, WCAP max-win strips (made by tools/make_reels.py)
  tools/make_reels.py    rebuilds the reel strips (deterministic seeds)
  tools/natural_stats.py statistics with all weights 1, and natural base/ante spins (sets the targets)
  tools/natural_weights.py lookup-table weights: natural chances inside each criterion, tilted to hit the targets
  tools/lut_report.py    numbers of the final lookup tables: RTP, frequencies, Studio risk checks
  tools/verify_books.py  independent replay of the books from their events (own ways, tumble and regrow rules)
  tests/                 pytest: rules, game flow, config, optimised lookup tables

Run (from math-sdk/)
  env/bin/python -m pytest games/one_falls_two_rise/tests -q
  env/bin/python games/one_falls_two_rise/run.py --base 100000 --ante 100000 --bonus 20000 --super 20000
  env/bin/python games/one_falls_two_rise/tools/lut_report.py

run.py: simulate books -> generate configs -> lookup-table weights (natural by default, --weights optimizer for the
SDK's Rust optimiser) -> analysis -> Studio format and risk checks. The upload set is library/publish_files (books, lookup tables, index.json).
