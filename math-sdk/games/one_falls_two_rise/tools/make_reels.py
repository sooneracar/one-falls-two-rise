"""Generate the reel strips of ONE FALLS, TWO RISE (reels/BR0.csv, FR0.csv, WCAP.csv). Deterministic: same seeds ->
same strips. Each strip is built from runs of one symbol (run length drawn from `stack`), then `scatters` single
Scatter cells are spread evenly over the strip.

    python games/one_falls_two_rise/tools/make_reels.py        (from math-sdk/)
"""

import csv
import os
import random

NUM_REELS = 6
# Symbol weights (share of runs): flat = all 8 symbols about equally likely (fewer near-certain matches on 15,625 ways)
FLAT = {"H1": 5, "H2": 5, "H3": 6, "H4": 6, "L1": 7, "L2": 7, "L3": 8, "L4": 8}
# Max-win strips: mostly the top symbol in long runs (only used by the forced max-win books, see game_config)
TOP = {"H1": 14, "H2": 3, "H3": 2, "L1": 1}

STRIPS = {
    # name: (seed, weights, (min run, max run), scatters per strip, strip length)
    "BR0": (10, FLAT, (2, 3), 2, 100),  # base game: hit rate ~27 %
    "FR0": (20, FLAT, (3, 4), 1, 100),  # free spins: 1 Scatter per strip -> retrigger ~3-4 % per bonus
    "WCAP": (30, TOP, (4, 6), 1, 100),
}


def make_strips(seed: int, weights: dict, stack: tuple, scatters: int, length: int) -> list:
    rng = random.Random(seed)
    strips = []
    for _ in range(NUM_REELS):
        names, shares = list(weights), list(weights.values())
        strip = []
        while len(strip) < length:
            name = rng.choices(names, shares)[0]
            if strip and strip[-1] == name:
                continue
            strip.extend([name] * rng.randint(*stack))
        strip = strip[:length]
        step = length / scatters
        for index in range(scatters):
            strip[int(index * step + rng.randrange(max(1, int(step) - 2)))] = "S"
        strips.append(strip)
    return strips


def write_csv(path: str, strips: list) -> None:
    with open(path, "w", newline="", encoding="UTF-8") as file:
        writer = csv.writer(file, lineterminator="\n")
        for row in range(len(strips[0])):
            writer.writerow([strip[row] for strip in strips])


if __name__ == "__main__":
    folder = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "reels")
    for name, params in STRIPS.items():
        write_csv(os.path.join(folder, f"{name}.csv"), make_strips(*params))
        print(f"wrote reels/{name}.csv")
