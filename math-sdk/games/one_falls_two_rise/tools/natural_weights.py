"""Lookup-table weights that keep the natural shape of the game (an alternative to the Rust optimiser).

The Rust optimiser draws a new, smooth win distribution inside every criterion ("fence"). For this game it squeezed
the features: base-game bonuses almost always paid 50-200x, and bonuses over 1,000x became about 60 times rarer than
the reels make them. That contradicts T9 (highest volatility) and makes the features feel unlike their mechanics.

This step keeps every book's natural chance inside its criterion and changes it only as much as needed to hit the
targets of game_optimization.py exactly:
- each criterion gets its probability (1 / hit rate) and its RTP share from game_optimization.py;
- inside a criterion every book starts with the same weight (as simulated); an exponential tilt exp(theta * win), the
  smallest change in the information sense, moves the mean to the target (theta is tiny: the targets were measured
  from the same books).

    env/bin/python games/one_falls_two_rise/tools/natural_weights.py            (print the numbers only)
    env/bin/python games/one_falls_two_rise/tools/natural_weights.py --write    (write publish_files/lookUpTable_*_0.csv)
"""

import io
import json
import math
import os
import sys

import zstandard

GAME_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIBRARY = os.path.join(GAME_DIR, "library")
TOTAL_WEIGHT = 10**15  # sum of the integer weights of one table (uint64 has room for 1.8e19)


def read_book_criteria(mode: str) -> dict:
    criteria = {}
    with open(os.path.join(LIBRARY, "publish_files", f"books_{mode}.jsonl.zst"), "rb") as file:
        reader = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(file), encoding="utf-8")
        for line in reader:
            if line.strip():
                book = json.loads(line)
                criteria[book["id"]] = book["criteria"]
    return criteria


def read_payouts(mode: str) -> list:
    """(book id, payout in hundredths) from the simulated table (all weights 1)."""
    rows = []
    with open(os.path.join(LIBRARY, "lookup_tables", f"lookUpTable_{mode}.csv"), encoding="UTF-8") as file:
        for line in file:
            book_id, _, payout = line.strip().split(",")
            rows.append((int(book_id), int(payout)))
    return rows


def fence_targets(opt_params: dict, cost: float, wincap: float) -> dict:
    """criterion -> (probability, mean win in base bets), from the optimiser conditions of the mode."""
    targets, free = {}, None
    for name, cond in opt_params["conditions"].items():
        rtp, hit_rate, av_win = cond.get("rtp"), cond.get("hr"), cond.get("av_win")
        if name == "0":
            free_zero = name
            continue
        if hit_rate == "x":
            free = (name, rtp)
            continue
        if hit_rate is not None:
            targets[name] = (1 / hit_rate, rtp * hit_rate * cost)
        else:  # rtp and average win: the max-win criterion
            targets[name] = (rtp * cost / av_win, av_win)
    rest = 1 - sum(probability for probability, _ in targets.values())
    if free is not None:
        name, rtp = free
        targets[name] = (rest, rtp * cost / rest)
    else:
        targets[free_zero] = (rest, 0.0)
    assert abs(sum(p for p, _ in targets.values()) - 1) < 1e-12
    return targets


def tilt(wins: list, target: float) -> list:
    """Weights exp(theta * win) / sum, with theta found by bisection so that the weighted mean equals target."""
    if max(wins) == min(wins):
        assert abs(wins[0] - target) < 1e-9, (wins[0], target)
        return [1 / len(wins)] * len(wins)
    assert min(wins) < target < max(wins), (min(wins), target, max(wins))

    def weights(theta):
        top = max(theta * win for win in wins)
        raw = [math.exp(theta * win - top) for win in wins]
        total = sum(raw)
        return [value / total for value in raw]

    def mean(theta):
        return sum(w * win for w, win in zip(weights(theta), wins))

    low, high = -1.0, 1.0
    while mean(low) > target:
        low *= 2
    while mean(high) < target:
        high *= 2
    for _ in range(200):
        middle = (low + high) / 2
        if mean(middle) < target:
            low = middle
        else:
            high = middle
    return weights((low + high) / 2)


def mode_weights(mode: str, cost: float, opt_params: dict, wincap: float) -> list:
    criteria = read_book_criteria(mode)
    rows = read_payouts(mode)
    targets = fence_targets(opt_params, cost, wincap)
    by_fence = {}
    for book_id, payout in rows:
        by_fence.setdefault(criteria[book_id], []).append((book_id, payout))
    assert set(by_fence) == set(targets), (sorted(by_fence), sorted(targets))
    weights = {}
    for name, books in by_fence.items():
        probability, mean_win = targets[name]
        shares = tilt([payout / 100 for _, payout in books], mean_win)
        for (book_id, _), share in zip(books, shares):
            weights[book_id] = max(1, round(probability * share * TOTAL_WEIGHT))
    return [(book_id, weights[book_id], payout) for book_id, payout in rows]


def main(write: bool) -> None:
    sys.path.insert(0, GAME_DIR)
    from game_config import GameConfig
    from game_optimization import OptimizationSetup

    config = GameConfig()
    OptimizationSetup(config)
    for bet_mode in config.bet_modes:
        mode, cost = bet_mode.get_name(), bet_mode.get_cost()
        table = mode_weights(mode, cost, config.opt_params[mode], config.wincap)
        total = sum(weight for _, weight, _ in table)
        rtp = sum(weight * payout for _, weight, payout in table) / total / 100 / cost
        print(f"[{mode}] books {len(table)}  RTP {rtp:.6%}")
        if write:
            path = os.path.join(LIBRARY, "publish_files", f"lookUpTable_{mode}_0.csv")
            with open(path, "w", encoding="UTF-8") as file:
                for book_id, weight, payout in table:
                    file.write(f"{book_id},{weight},{payout}\n")
            print(f"  wrote {os.path.relpath(path, GAME_DIR)}")


if __name__ == "__main__":
    main("--write" in sys.argv[1:])
