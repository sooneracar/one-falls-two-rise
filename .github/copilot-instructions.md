# Copilot instructions — ONE FALLS, TWO RISE (TessynLabs)

This repository is a Stake Engine (Engine) slot game. The owner, Soner, reads Turkish and tests every phase
before approving the next one.

## Non-negotiable rules

1. **Phase lock.** Do only the phase named in your task (`docs/phases/PHASE-*.md`). When it is done, open one
   pull request and stop. Never start the next phase and never add work that belongs to a later phase.
2. **The GDD is law.** `docs/GDD.md` §1 and §2 are the owner's locked rules, word for word (Turkish governs).
   Implement them exactly. Do not add features, modes, symbols, values or options the GDD does not state.
   §3 (T1–T10) defines how ambiguous points are implemented: follow it exactly. §4 lists the only tunable
   parameters: choose them, justify them and report them.
3. **Never guess game behaviour.** If a point that changes what the player sees or wins is still unclear, or a
   rule conflicts with an Engine requirement, do not invent a solution: describe it in the pull request under
   "Sahibine sorular" and keep every locked rule true. Purely internal implementation choices (data structures,
   file layout, performance) are yours to make; document them briefly.
4. **Engine compliance.** Every mode: RTP 96.50% (allowed 96.0–96.70%, max 0.5 point difference between modes),
   max win 50,000x reachable, cheapest mode exactly 1x, base game standard deviation >= 0.6, and all Studio risk
   checks in `math-sdk/utils/rgs_verification.py` passing (6 groups) (each failure lowers the maximum bet). Games are
   stateless: no jackpots, gamble features, continuation or early cash-out.
5. **Language.** Code, comments and commit messages in English. Pull request descriptions, reports and questions
   for the owner in Turkish: plain, short, no jargon.
6. **Free tools only.** No paid services, external APIs, telemetry or new accounts.
7. **Do not commit generated simulation output** (books, lookup tables, `library/`, `target/`, `env/`). Commit
   code, tests, docs and small reports only.
8. **Keep the vendored SDK intact.** `math-sdk/` is engineio/math-sdk at commit 141b4e8 (MIT). Do not edit
   `math-sdk/src`, `math-sdk/utils` or `math-sdk/optimization_program`; put game code in
   `math-sdk/games/one_falls_two_rise/`. If an SDK change is truly needed, explain why in the pull request.

## Environment

- The setup workflow (`.github/workflows/copilot-setup-steps.yml`) prepares `math-sdk/env` (Python 3.12) and
  builds the Rust optimiser. Use `math-sdk/env/bin/python`.
- If the venv is missing:
  `cd math-sdk && python3 -m venv env && grep -v '^-e ' requirements.txt > /tmp/req.txt && env/bin/python -m pip install -r /tmp/req.txt && env/bin/python -m pip install -e .`
  (the `-e git+...` line in `requirements.txt` re-installs the SDK from the old repository; skip it).
- Game tests: `cd math-sdk && env/bin/python -m pytest games/one_falls_two_rise/tests -q`
