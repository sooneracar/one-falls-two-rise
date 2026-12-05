# Phase 1 — Math model (rules → simulation → optimisation → Engine checks)

**Read first:** `.github/copilot-instructions.md`, `docs/GDD.md` (Turkish governs), the SDK docs in
`math-sdk/docs/`, and the sample games `math-sdk/games/0_0_ways`, `0_0_scatter` (tumble, ante 2x and super bonus
buy modes) and `0_0_expwilds`.

**Goal:** a complete, tested Engine math model in `math-sdk/games/one_falls_two_rise/` with 4 bet modes at RTP
96.50%, max win 50,000x reachable in every mode, and every Studio check passing. Then open one pull request and
**stop**. No frontend work in this phase.

## 1. Identity

- `game_id = "one_falls_two_rise"`, working name "ONE FALLS, TWO RISE", provider TessynLabs.
- Board 6 reels x 5 rows. `wincap = 50000.0`. `rtp = 0.965` for every mode.

## 2. Symbols

| id | role | asset name |
|----|------|------------|
| H1 | high (highest pay) | h1_sword |
| H2 | high | h2_egg |
| H3 | high | h3_ruby |
| H4 | high | h4_chalice |
| L1 | low | l1_fang |
| L2 | low | l2_claw |
| L3 | low | l3_scale |
| L4 | low (lowest pay) | l4_horn |
| W  | Head Wild, carries a `multiplier` attribute (2..256) | wild |
| S  | Scatter (no pay) | scatter |

Heads never come from the reel strips: they only enter the board through the creature (wake) and through
spawning (cut). Reel strips contain H1–L4 and S only.

## 3. Mechanics (exact implementation of GDD §1–§3)

### 3.1 Spin flow — base and ante (GDD 1, 3, 4, 7, gap 3, gap 4, T3–T7)

1. Draw a 6x5 board from the reel strips.
2. Wake check: with probability `p_wake_base` (ante mode: `p_wake_ante`, higher) the creature wakes and lands
   `k` heads, `k` in {1, 2} with tunable split. Every head from a wake has multiplier 2.
3. Landing (gap 3): each head goes to a uniformly random cell that holds neither a Scatter nor a Head; it replaces
   the symbol in that cell.
4. Evaluate wins (§3.4). If there is no win, go to step 7.
5. Explode every symbol cell that is part of a paying way; cut (remove) every head that is part of a paying way (T3).
   No new head lands while the chain runs.
6. Tumble with fixed heads (§3.5), then go back to step 4.
7. Chain over (GDD 4 as amended on 5 Dec 2026). If heads were cut in this chain, regrow them (§3.3), land the new
   heads with the step-3 rule and go back to step 4 (a win starts a new chain). If no head was cut, go to step 8.
8. Count Scatters on the final board (T6): exactly 4 → bonus; 5 or more → super bonus.
9. All heads vanish at the end of the base spin (GDD 7). Heads alive when a bonus triggers are not carried into
   it (gap 4).

### 3.2 Free spins — bonus and super (GDD 8, 9, gap 1, T6, T7)

- 10 free spins in both. Bonus starts with 0 waiting heads (gap 1). Super starts with 3 waiting heads, each x4 (GDD 9).
- Each free spin: draw a new board → land all waiting heads (step-3 rule) → wake check with `p_wake_fs`
  (higher than `p_wake_base`, gap 1) adding 1–2 new x2 heads within the cap → steps 4–6 of §3.1 (cut heads leave
  the board; nothing regrows during the spin).
- After the tumble chain: 3 or more Scatters on the board → +5 free spins (no cap other than max win).
- At the end of a free spin, the heads still on the board keep their multipliers and the heads cut during the spin
  regrow (§3.3); all of them wait in the creature and land at the start of the next free spin (GDD 4, 8).
  When the bonus ends, all heads are discarded.

### 3.3 Head limits and regrowth (GDD 4, 6, T4 — amended 5 Dec 2026)

- At most 3 heads alive at once (on the board plus waiting). Multiplier cap 64.
- New multiplier = `min(2 * cut_multiplier, 64)`.
- Regrowth processes the heads cut since the last regrowth in cut order (reel 0→5, row 0→4 within each step).
  With `S` heads alive that were not cut (board and waiting) and `c` cut heads, the first `min(c, 3 - S - c)` cut
  heads regrow as 2 heads and the others as 1 (cut heads that wait for their turn count as alive), so the total
  never exceeds 3 and every cut head is replaced by at least one head (`rules.spawn_plan`).
- A wake lands `min(k, 3 - alive)` heads.

### 3.4 Win evaluation — custom ways (GDD 1, 5, T1, T2)

Do **not** use `Ways.get_ways_data` multiplier strategies: they multiply wild multipliers across reels and only
seed wins from symbols present on reel 0 (the sample `0_0_ways` readme says so). GDD 5 requires addition and
T1 requires heads on reel 0 to substitute too.

For each paying symbol X (H1..L4), over reels r = 0, 1, 2, …:
- `n_r` = cells on reel r holding X; `h_r` = heads on reel r; `M_r` = sum of their multipliers; `t_r = n_r + h_r`.
- `kind` = number of consecutive reels from reel 0 with `t_r > 0`. X wins only if `kind >= 3` (paytable kinds
  3..6) and at least one real X is on reels `< kind`.
- A way = one cell per reel on reels `< kind`, each cell X or a head. It pays only if it contains at least one
  real X (T1). Its multiplier is the sum of the head multipliers in it, or 1 if it has no head (T2).
- Sum of paying-way multipliers (all products over reels `q < kind`):
  `W_X = Π n_q + Σ_r M_r * (Π_{q≠r} t_q − Π_{q≠r} h_q)`
- Win for X = `pay(kind, X) * W_X` (bet multiples). Step win = sum over X.
- Exploding cells: every X cell on reels `< kind` of a winning X.
- Cut heads (T3): a head on reel r `< kind` of a winning X is cut when `Π_{q≠r} t_q − Π_{q≠r} h_q > 0` for that X.
  A head is cut once even if it is in several wins.
- Required test: compare `W_X` and the cut set against brute-force enumeration of every way on at least 1,000
  random boards that contain heads.

### 3.5 Tumble with fixed heads (gap 2, T5)

Per reel: heads that were not cut stay in their cells. Surviving symbols keep their order and fall into the lowest
non-head cells; new symbols from the reel strip fill the remaining top non-head cells. A cut head's cell is an
ordinary empty cell. The SDK's `Tumble.tumble_board` has no fixed cells: write a game-specific version.

### 3.6 Max win (GDD 12, T8)

Use the SDK wincap handling: once the round total reaches 50,000x, set it to exactly 50,000x and end the round,
including any remaining free spins.

### 3.7 Events (for the frontend)

Use standard SDK events where they fit (reveal, winInfo, tumbleBoard, setWin, setTotalWin, freeSpinTrigger,
updateFreeSpin, freeSpinEnd, finalWin, wincap). Add custom events in `game_events.py`:
`headWake {count}`, `headLand {heads:[{reel,row,mult}]}`, `headCut {heads:[{reel,row,mult}]}`,
`headRegrow {from:[{reel,row,mult}], mults:[…]}` (cut heads regrow: in the base game when a chain ends, followed by
`headLand` with the new positions; in free spins at the end of the spin, followed by `headsWaiting`),
`headsWaiting {mults:[…]}` (end of each free spin: every head that waits, survivors and regrown heads, highest first),
`freeSpinRetrigger {added, total}`. The frontend must be able to replay any round from the events alone. Keep
payloads minimal. Document every event (fields and one JSON example) in `docs/EVENTS.md`.

## 4. Bet modes (GDD 10, 11)

| name | cost | start |
|------|------|-------|
| base | 1.0 | normal spin |
| ante | 2.0 | normal spin; only the wake chance is higher (`p_wake_ante`), same reels |
| bonus | 200 (owner, 5 Dec 2026) | buy: the first spin is a normal spin whose final board is forced to exactly 4 Scatters |
| super | 400 (owner, 5 Dec 2026) | buy: the first spin is a normal spin whose final board is forced to exactly 5 Scatters |

Every mode: `rtp=0.965`, `max_win=50000`. Set up distributions as in the sample games (zero win, base wins,
bonus trigger, super trigger, forced wincap) so that every mode's books contain 50,000x outcomes. Dedicated reel
strips or probabilities for a distribution are fine, but every book must be a legal outcome under the GDD:
probabilities may differ, mechanics never.

## 5. Tunable parameters (GDD §4) — choose, justify, report

Paytable (kinds 3–6, order H1 > H2 > H3 > H4 > L1 > L2 > L3 > L4), base and free-spin reel strips, `p_wake_base`,
`p_wake_ante`, `p_wake_fs`, the 1-head/2-head split and the buy prices. Constraints: RTP 0.965 in every mode;
base standard deviation >= 0.6; volatility as high as possible while every mode passes all Studio risk checks
(T9). The owner gave no hit-rate or bonus-frequency targets: propose values and explain them in the report.

## 6. Buy prices

Simulate the bonus and super features with all weights 1 and measure their mean payout. Propose
`price ≈ mean / 0.965`, rounded to a clean value (owner's prices since 5 Dec 2026: bonus 200x, super 400x). If a
measured mean is more than ±30% away from them,
report it in the pull request instead of changing rules or mechanics: prices are the owner's decision.

## 7. Runs in this pull request (development size)

- Keep the whole pipeline under about 25 minutes on a 2-core runner. Suggested sims: base 20k, ante 20k,
  bonus 5k, super 5k (raise them if the run is fast).
- Pipeline: run_sims → generate_configs → lookup-table weights for all 4 modes → analysis → format checks
  (`utils.rgs_verification.execute_all_tests`). Weights (decided in this phase, see the report): `natural`
  (default) keeps each book's simulated chance inside its criterion and tilts it just enough to hit the targets;
  the SDK's Rust optimiser stays available (`run.py --weights optimizer`).
- Required result: no submission issues, every Studio risk check passing in every mode ("Risk checks: 6 of 6 pass" in
  the vendored SDK), max base bet $1,000.
  If this cannot be reached without breaking a rule, stop and explain in the pull request.
- Add `.github/workflows/math-full.yml` (`workflow_dispatch`, sim counts as inputs, defaults base 200k, ante 200k,
  bonus 50k, super 50k) that runs the same pipeline at full size and uploads `publish_files` and the report as an
  artifact. Do not run it in this pull request.
- Add `.github/workflows/tests.yml` that runs the game tests on every pull request.

## 8. Tests (pytest, deterministic, seeded)

At least one test for every GDD rule 1–12, gap rule 1–4 and clarification T1–T10, including:
- closed-form ways vs brute force (§3.4); a heads-only way pays nothing; a head on reel 0 substitutes for any
  symbol; x4 + x8 on one way = x12; a head affects only the ways through it;
- cut → two heads at double multiplier; at 3 heads → one head, still doubled; x64 stays x64; simultaneous cut order;
- tumble with fixed heads (exact column before/after); heads never land on Scatter or Head cells;
- base: heads cleared after the spin and never carried into a bonus; bonus starts with no heads; heads persist and
  re-land between free spins; super starts with 3 heads at x4; 4 Scatters → bonus, 5+ → super, 3+ in a bonus → +5;
- wincap: the round ends at exactly 50,000x;
- from the optimised lookup tables (skip if missing): every mode RTP within 96.45–96.55%.

## 9. Deliverables

- `math-sdk/games/one_falls_two_rise/` (game code, reels, `run.py`, `readme.txt`, `tests/`)
- `docs/EVENTS.md`
- `docs/reports/PHASE-1-MATH-RAPOR.md` in Turkish, plain language: per-mode table (cost, RTP, hit rate, bonus
  1 in N, super 1 in N, average bonus win, max win 1 in N, standard deviation, risk checks), the proposed paytable,
  every chosen parameter with a one-line reason, the buy price proposal, and "Sahibine sorular".
- `.github/workflows/math-full.yml`, `.github/workflows/tests.yml`
- Pull request title: `Aşama 1: Matematik`. Description in Turkish: what was done, the results table, the questions.
  Then **stop** and wait for the owner's approval.
