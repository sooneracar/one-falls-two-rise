# Phase 5 — Menus, rules, settings, social mode

Goal: everything a reviewer and a player look for outside the round itself.

- **Info panel** (menu button), two tabs, framed with `ui/plate_corners` (raster):
  - **Rules:** symbol values per way at the current bet for 3/4/5/6 reels (from `game_config.py`), Head Wild and
    Scatter, ways and the 0.1x rounding, tumble, the cut-and-regrow rule (sum of multipliers, 3 heads, x64), base game,
    bonus, super bonus, the four modes with cost and RTP 96.50 %, max win 50,000x and the round ending there, controls,
    "malfunction voids all pays and plays" (`js/rules.js`).
  - **Settings:** sound effects, music, turbo (hidden when the jurisdiction disables turbo).
- **Buy confirmation:** a card's button opens a second step with the price, CONFIRM / CANCEL.
- **Texts in one table** (`js/i18n.js`): English complete; `lang` picks another table when one is added (fallback
  English). Error texts come from the same table.
- **Social mode** (`social=true` or `jurisdiction.socialCasino`): BET → PLAY, BUY BONUS → BONUS, BUY → PLAY,
  BET REPLAY → REPLAY, "gambling limit" → "play limit", rules use play / win wording.
- **Jurisdiction flags** from `/wallet/authenticate`: `disabledTurbo`, `disabledAutoplay` (autoplay button hidden),
  `disabledBuyFeature` (buy button hidden), `disabledSpacebar`, `minimumRoundDuration` (ms, a round never ends sooner).
- **Safe area:** `viewport-fit=cover`; the design frame fits inside `env(safe-area-inset-*)`, the background still
  fills the screen.

Checks: replay of every demo book, the 8 views, screenshots of rules, settings, confirmation and social mode in both
orientations. Pull request "Aşama 5: Menüler" with a Turkish report.
