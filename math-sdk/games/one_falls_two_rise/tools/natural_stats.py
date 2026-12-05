"""Natural statistics of the simulated books (every book weight 1, before optimisation), per mode and criterion.

Used to set the optimiser targets (game_optimization.py) and the buy prices (PHASE-1-MATH §6: price ~ mean / 0.965).
Forced max-win books are listed apart: their count is set by the quota, not by the game.

    env/bin/python games/one_falls_two_rise/tools/natural_stats.py               (from math-sdk/, after run.py)
    env/bin/python games/one_falls_two_rise/tools/natural_stats.py --spins 200000

--spins plays natural base and ante spins with the real game code and no forcing (the books force the criteria):
base-game RTP and hit rate, the creature, and how often 4 / 5+ Scatters end a spin.
"""

import io
import json
import os
import statistics
import sys

import zstandard

GAME_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FOLDER = os.path.join(GAME_DIR, "library", "publish_files")
SEED_OFFSET = 10_000_000  # natural spins use other seeds than the books


def read_books(mode: str):
    with open(os.path.join(FOLDER, f"books_{mode}.jsonl.zst"), "rb") as file:
        reader = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(file), encoding="utf-8")
        for line in reader:
            if line.strip():
                yield json.loads(line)


def feature_of(book: dict):
    """'bonus' (4 Scatters) or 'super' (5+) from the freeSpinTrigger event, None if no feature."""
    for event in book["events"]:
        if event["type"] == "freeSpinTrigger":
            return "super" if len(event["positions"]) >= 5 else "bonus"
    return None


def describe(label: str, wins: list) -> str:
    if not wins:
        return f"  {label:<22} books 0"
    ordered = sorted(wins)
    nonzero = sum(1 for win in wins if win > 0)
    return (
        f"  {label:<22} books {len(wins):>7}  mean {statistics.fmean(wins):9.2f}x  median {ordered[len(ordered) // 2]:8.1f}x"
        f"  win>0 {nonzero / len(wins):6.1%}  p99 {ordered[int(0.99 * (len(ordered) - 1))]:9.1f}x  max {ordered[-1]:9.1f}x"
    )


def main(modes):
    for mode in modes:
        groups = {}
        for book in read_books(mode):
            win = book["payoutMultiplier"] / 100
            key = book["criteria"]
            if key == "freegame":
                key = f"freegame/{feature_of(book)}"
            groups.setdefault(key, []).append(win)
        print(f"[{mode}]")
        for key in sorted(groups):
            print(describe(key, groups[key]))
        feature_books = groups.get("freegame/bonus", []) + groups.get("freegame/super", [])
        if feature_books:
            print(describe("freegame (all)", feature_books))


def natural_spins(mode: str, num_spins: int) -> None:
    """Base-game spins as the reels give them: no forced board, no repeat. A feature is counted, not played."""
    sys.path.insert(0, GAME_DIR)
    from game_config import GameConfig
    from gamestate import GameState

    gamestate = GameState(GameConfig())
    gamestate.betmode, gamestate.criteria = mode, "basegame"
    wins, woke_wins, features = [], [], {"bonus": 0, "super": 0}
    for sim in range(num_spins):
        gamestate.reset_seed(SEED_OFFSET + sim)
        gamestate.reset_book()
        gamestate.create_board_reelstrips()
        gamestate.wake_creature()
        gamestate.play_chain()
        win = gamestate.win_manager.running_bet_win
        wins.append(win)
        if any(event["type"] == "headWake" for event in gamestate.book.events):
            woke_wins.append(win)
        feature = gamestate.triggered_feature()
        if feature:
            features[feature] += 1
    rtp_b = statistics.fmean(wins)
    hit = sum(1 for win in wins if win > 0) / num_spins
    print(f"[{mode} natural, {num_spins} spins]")
    print(f"  base-game RTP {rtp_b:.4f} per 1x bet, hit rate {hit:.2%} (1 in {1 / hit:.2f}), mean win when won {rtp_b / hit:.3f}x")
    if woke_wins:
        print(
            f"  creature woke {len(woke_wins) / num_spins:.2%}: mean win {statistics.fmean(woke_wins):.2f}x, "
            f"win>0 {sum(1 for win in woke_wins if win > 0) / len(woke_wins):.1%}"
        )
    for name, count in features.items():
        rate = count / num_spins
        print(f"  {name}: {count} spins" + (f" (1 in {1 / rate:,.0f})" if count else ""))


if __name__ == "__main__":
    if len(sys.argv) > 2 and sys.argv[1] == "--spins":
        for spin_mode in ("base", "ante"):
            natural_spins(spin_mode, int(sys.argv[2]))
    else:
        main(sys.argv[1:] or ["base", "ante", "bonus", "super"])
