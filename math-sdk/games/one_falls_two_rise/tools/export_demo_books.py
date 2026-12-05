"""Export demo books for the frontend's demo mode (frontend/demo/books_<mode>.json.gz).

Each file holds `random`: books drawn with the lookup-table weights (so a demo session feels like the real game) and
`special`: hand-picked books for testing (max win, bonus and super triggers, big wins), reachable with
?demo_force=maxwin|bonus|super|bigwin in demo mode. Books are copied unchanged from library/publish_files.

    env/bin/python games/one_falls_two_rise/tools/export_demo_books.py        (from math-sdk/, after run.py)
"""

import gzip
import io
import json
import os
import random

import zstandard

GAME_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLISH = os.path.join(GAME_DIR, "library", "publish_files")
OUT = os.path.join(os.path.dirname(os.path.dirname(GAME_DIR)), "..", "frontend", "demo")
SAMPLE = {"base": 600, "ante": 600, "bonus": 120, "super": 120}
SEED = 2026


def read_weights(mode):
    weights = {}
    with open(os.path.join(PUBLISH, f"lookUpTable_{mode}_0.csv"), encoding="UTF-8") as file:
        for line in file:
            book_id, weight, _ = line.strip().split(",")
            weights[int(book_id)] = int(weight)
    return weights


def feature_of(book):
    for event in book["events"]:
        if event["type"] == "freeSpinTrigger":
            return "super" if len(event["positions"]) >= 5 else "bonus"
    return None


def main():
    rng = random.Random(SEED)
    os.makedirs(OUT, exist_ok=True)
    for mode, size in SAMPLE.items():
        weights = read_weights(mode)
        ids = list(weights)
        drawn = rng.choices(ids, weights=[weights[i] for i in ids], k=size)
        wanted = set(drawn)
        special = {"maxwin": [], "bonus": [], "super": [], "bigwin": []}
        books = {}
        path = os.path.join(PUBLISH, f"books_{mode}.jsonl.zst")
        with open(path, "rb") as file:
            reader = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(file), encoding="utf-8")
            for line in reader:
                if not line.strip():
                    continue
                book = json.loads(line)
                book_id, payout = book["id"], book["payoutMultiplier"]
                if weights.get(book_id, 0) == 0:
                    continue
                keep = book_id in wanted
                feature = feature_of(book)
                if payout == 5_000_000 and len(special["maxwin"]) < 3:
                    special["maxwin"].append(book_id); keep = True
                elif feature == "bonus" and mode in ("base", "ante") and len(special["bonus"]) < 8:
                    special["bonus"].append(book_id); keep = True
                elif feature == "super" and payout < 5_000_000 and len(special["super"]) < 5:
                    special["super"].append(book_id); keep = True
                elif feature is None and payout >= 50_000 and len(special["bigwin"]) < 5:
                    special["bigwin"].append(book_id); keep = True
                if keep:
                    books[book_id] = book
        out = {
            "mode": mode,
            "random": [books[i] for i in drawn],
            "special": {key: [books[i] for i in ids_] for key, ids_ in special.items() if ids_},
        }
        target = os.path.join(OUT, f"books_{mode}.json.gz")
        with gzip.open(target, "wt", encoding="utf-8") as file:
            json.dump(out, file, separators=(",", ":"))
        print(f"[{mode}] {len(drawn)} drawn, special { {k: len(v) for k, v in special.items()} } -> "
              f"{os.path.getsize(target) / 1e6:.2f} MB")
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as file:
        file.write('{"format": "gz"}\n')


if __name__ == "__main__":
    main()
