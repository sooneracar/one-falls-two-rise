# Phase 2 — Playable frontend (core)

Goal: the game runs in the browser, talks to the Stake Engine RGS (or plays local books in demo mode), shows every
round correctly from its book events, and fits every Stake view. Animations are clear and correct but not final
(Phase 3), sound comes in Phase 4, menus/rules/social wording in Phase 5, the final audit in Phase 6.

Inputs: `docs/GDD.md`, `docs/EVENTS.md`, the approved art `OFTR_assets_v1` (raster only, no drawn shapes for game art),
the published math (`math-sdk/games/one_falls_two_rise/library/publish_files`).

## 1. Stack and layout

- `frontend/` at the repository root is the upload folder (`index.html` at its root, relative paths only, works
  offline: no CDN). Plain ES modules, no build step.
- Scene: PixiJS 8 (`frontend/vendor/pixi.esm.js` (the ES module build)) + GSAP 3 (`frontend/vendor/gsap.min.js`), both MIT/standard
  licence, copied from npm. UI: HTML/CSS over the canvas (buttons, balance, bet, panels). All text is HTML or Pixi
  text, never baked into images.
- Modules: `rgs.js` (RGS + replay), `demo.js` (local books), `player.js` (plays a book's events), `scene.js` (Pixi),
  `board.js` (board model), `ui.js` (HTML UI), `layout.js` (views), `format.js` (money), `main.js` (flow).

## 2. RGS (official spec, docs/rgs_docs/RGS.md in the SDK)

- Read `sessionID`, `rgs_url` (never hard-coded; add `https://` when it is a bare host), `lang`, `device`, `currency`
  from the URL. Money is integer millionths (1,000,000 = 1.00).
- `POST /wallet/authenticate` first: balance `{amount, currency}`, `config` (`minBet`, `maxBet`, `stepBet`,
  `defaultBetLevel`, `betLevels`, `jurisdiction`), `round`. Bets only from `betLevels` (or min/step/max); start at
  `defaultBetLevel`.
- Spin: `POST /wallet/play {amount: base bet, sessionID, mode}`; the RGS debits base bet × mode cost. Play the round's
  events; if the round is still active, `POST /wallet/end-round`. Never send a second play while a round is open
  (spin spam, slow network). Show RGS errors (`ERR_IPB`, `ERR_IS`, ...) in plain words.
- Resume: an active `round` from authenticate is played out and ended before the next bet, at its own bet.
- Replay: `?replay=true&game&version&mode&event` (+ `amount`, `currency`, `lang`, `social`) →
  `GET {rgs_url}/bet/replay/{game}/{version}/{mode}/{event}`; no wallet calls. "Start replay" shows the mode, base bet,
  cost multiplier, currency and the amount spent (default 1 USD, or 1 SC in social mode).
- `jurisdiction.socialCasino` or `social=true` is stored for Phase 5 wording; `disabledTurbo` hides turbo.

## 3. Demo mode

Without `sessionID`/`rgs_url`: balance 1,000.00 USD, bet levels 0.10–100, books drawn from `frontend/demo/`
(`books_<mode>.json`: a sample drawn with the lookup-table weights, so frequencies look real; includes max-win books).

## 4. Playing a round (player.js)

Every event in `docs/EVENTS.md`, in order: reveal (drop-in), winInfo (highlight + amount), headCut (slash),
tumbleBoard (explode, fall, refill; surviving heads stay), headWake/headLand (heads land with their x tag),
headRegrow (new multipliers appear at the creature), headsWaiting (waiting heads shown at the creature),
freeSpinTrigger (scatters + intro), updateFreeSpin (counter), freeSpinRetrigger (+5), setWin/setTotalWin,
freeSpinEnd (end panel), wincap, finalWin. Turbo shortens every step. The board model (`board.js`) follows the same
rules as `tools/verify_books.py` (T5 tumble with fixed heads, rows padded by +1).

## 5. Views

Every layout is checked in: Desktop 1920×1080, Laptop 1366×768, Popout L 1024×576, Popout S 480×270, Mobile portrait
390×844 and small 360×640, Mobile landscape 844×390 and small 640×360. Landscape uses `bg_desktop`, portrait
`bg_phone`; the 6×5 board, the creature and the UI never overlap or leave the screen.

## 6. Checks (deliverables)

- `frontend/tools/replay_books.mjs` (Node): replays books of every mode through `board.js`/`player.js` without
  rendering and checks every event against the board model and the final win.
- `frontend/tools/check_views.py` (Playwright): screenshots of all 8 views in base game and free spins, no console
  errors, no overlapping or off-screen UI.
- `frontend/tools/mock_rgs.py`: local mock of the RGS (authenticate, play, end-round, event, replay) to test the live
  path, resuming an open round, spin spam and replay without an account.
- A demo build the owner can open on his phone.
- Pull request "Aşama 2: Oynanabilir arayüz" with a Turkish summary, then stop.
