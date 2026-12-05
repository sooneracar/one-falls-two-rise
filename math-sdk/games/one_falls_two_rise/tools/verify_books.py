"""Independent check of the books: replays rounds from their events alone, with its own ways evaluation written from
the GDD (T1, T2, T10), its own tumble (T5) and its own regrowth rule (GDD 4, 6, T4). Does not use the game code.

Checked for every book:
- finalWin = payoutMultiplier, payout <= 50,000x, every amount a multiple of 0.1x; the wins add up to the payout
  (or the round stopped at exactly 50,000x with a wincap event);
- heads: multipliers x2..x64, never more than 3 alive, never land on a Scatter or a head;
- every headRegrow follows T4 and every headsWaiting lists the survivors and the regrown heads;
- features: 4 Scatters = bonus (no heads, sure wake on the first free spin), 5+ = super (heads x4, x4, x4), 10 spins,
  +5 per retrigger, spin count;
  the criterion of the book matches its feature; a feature never pays 0x.
For every replayed book (--replay N per mode): the board is rebuilt through every tumble, every winInfo is
recomputed (ways, win per symbol, total) and every headCut / explosion is checked.

    env/bin/python games/one_falls_two_rise/tools/verify_books.py --replay 2000
"""

import io
import json
import os
import sys
from itertools import product

import zstandard

GAME_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUBLISH = os.path.join(GAME_DIR, "library", "publish_files")
SYMBOLS = ["H1", "H2", "H3", "H4", "L1", "L2", "L3", "L4"]
HEAD, SCATTER = "W", "S"
MAX_HEADS, MAX_MULT, CAP = 3, 64, 5_000_000
REELS, ROWS = 6, 5


class Fail(Exception):
    pass


def check(condition, message):
    if not condition:
        raise Fail(message)


def regrow_plan(survivors: int, cut_mults: list) -> list:
    """T4 from the GDD text: cut heads in order; alive = survivors + new heads so far + cut heads not yet processed;
    a cut head gives 2 heads if the total stays within 3, else 1; new multiplier = double, at most x64."""
    out, born = [], 0
    for index, mult in enumerate(cut_mults):
        waiting_cut = len(cut_mults) - index  # this one and the ones after it
        alive = survivors + born + waiting_cut
        count = 2 if alive + 1 <= MAX_HEADS else 1
        out += [min(2 * mult, MAX_MULT)] * count
        born += count
    return out


def evaluate(board, heads, paytable):
    """Ways wins of a board (board[reel][row] = symbol name, heads = {(reel, row): mult}). T1: a way needs at least one
    real symbol; T2: a way through heads pays times the sum of their multipliers; T10: round up to 0.1x."""
    wins, cut, exploding = {}, set(), set()
    for symbol in SYMBOLS:
        usable, symbol_cells, head_mult, head_count = [], [], [], []
        for reel in range(REELS):
            cells = [row for row in range(ROWS) if board[reel][row] == symbol]
            hs = [row for row in range(ROWS) if (reel, row) in heads]
            if not cells and not hs:
                break
            usable.append(len(cells) + len(hs))
            symbol_cells.append(cells)
            head_mult.append(sum(heads[(reel, row)] for row in hs))
            head_count.append(len(hs))
        kind = len(usable)
        if kind < 3 or (kind, symbol) not in paytable:
            continue

        def prod(values):
            result = 1
            for value in values:
                result *= value
            return result

        ways = prod(usable) - prod(head_count)
        if ways == 0:
            continue
        multiplied = prod(len(c) for c in symbol_cells) + sum(
            head_mult[r] * (prod(usable[q] for q in range(kind) if q != r) - prod(head_count[q] for q in range(kind) if q != r))
            for r in range(kind)
        )
        cents = round(paytable[(kind, symbol)] * 100)
        wins[symbol] = {
            "kind": kind,
            "ways": ways,
            "win": -(-cents * multiplied // 10) * 10,
            "winWithoutMult": -(-cents * ways // 10) * 10,
        }
        for reel in range(kind):
            exploding.update((reel, row) for row in symbol_cells[reel])
            # a head pays if some way through it holds a real symbol on another reel
            if head_count[reel] and prod(usable[q] for q in range(kind) if q != reel) - prod(
                head_count[q] for q in range(kind) if q != reel
            ):
                cut.update((reel, row) for row in range(ROWS) if (reel, row) in heads)
    return wins, cut, exploding


def brute_multiplied(board, heads, symbol, kind):
    total = 0
    cells = [[row for row in range(ROWS) if board[reel][row] == symbol or (reel, row) in heads] for reel in range(kind)]
    for way in product(*cells):
        hs = [heads[(reel, row)] for reel, row in enumerate(way) if (reel, row) in heads]
        if len(hs) == kind:
            continue
        total += sum(hs) if hs else 1
    return total


def tumble(board, heads, pad, exploding_cells, new_symbols):
    """T5: removed cells empty, surviving heads stay, other symbols fall into the lowest free non-head cells, entering
    symbols fill the top. newSymbols[reel] = [new top padding, new symbols top to bottom]; the old padding enters last."""
    removed = {}
    for cell in exploding_cells:
        removed.setdefault(cell["reel"], set()).add(cell["row"] - 1)
    for reel, rows in removed.items():
        column = board[reel]
        fixed = {row for row in range(ROWS) if (reel, row) in heads and row not in rows}
        survivors = [column[row] for row in range(ROWS) if row not in rows and row not in fixed]
        entering = [s["name"] for s in new_symbols[reel][1:]] + [pad[reel]]
        check(len(entering) == len(rows), f"reel {reel}: {len(rows)} cells removed, {len(entering)} symbols enter")
        stack = entering + survivors  # top to bottom, fills the non-head cells
        free_rows = [row for row in range(ROWS) if row not in fixed]
        check(len(stack) == len(free_rows), "tumble: cell count")
        new_column = list(column)
        for row, name in zip(free_rows, stack):
            new_column[row] = name
        board[reel] = new_column
        pad[reel] = new_symbols[reel][0]["name"]
        for row in rows:
            heads.pop((reel, row), None)


def verify_book(book, mode, paytable, replay):
    events = book["events"]
    check(events[-1]["type"] == "finalWin", "last event is finalWin")
    payout = book["payoutMultiplier"]
    check(events[-1]["amount"] == payout and payout <= CAP and payout % 10 == 0, "final win")
    wincap = any(e["type"] == "wincap" for e in events)
    check(not wincap or payout == CAP, "wincap amount")
    win_sum = sum(e["totalWin"] for e in events if e["type"] == "winInfo")
    check(win_sum == payout or (wincap and win_sum >= CAP), f"wins add up ({win_sum} vs {payout})")

    board, heads, pad = None, {}, None
    in_free, feature = False, None
    spins_played = total_spins = 0
    chain_cut, spin_cut = [], []  # cut heads (multipliers) since the last regrow (base) / in this free spin
    waiting = []  # heads that wait in the creature for the next free spin
    expect_land = None  # multipliers the next headLand must carry (waiting heads or base regrowth)
    woke = False
    regrown = []
    cut_expected, exploding_expected = set(), set()
    previous = None
    for event in events:
        kind = event["type"]
        if kind == "reveal":
            board = [[s["name"] for s in reel[1:6]] for reel in event["board"]]
            pad = [reel[0]["name"] for reel in event["board"]]
            heads, spin_cut, chain_cut, regrown, woke = {}, [], [], [], False
            in_free = event["gameType"] == "freegame"
            if in_free:
                check(previous == "updateFreeSpin", "a free spin starts with updateFreeSpin")
                expect_land = list(waiting) if waiting else None
            else:
                expect_land = None
        elif kind == "headLand":
            mults = [h["mult"] for h in event["heads"]]
            if expect_land is not None:
                check(mults == expect_land, f"landed {mults}, expected {expect_land}")
                expect_land = None
            else:
                check(previous == "headWake" and len(mults) == woke_count, "new heads come from a wake")
                check(all(m == 2 for m in mults), "a wake lands x2 heads (GDD 3)")
            for h in event["heads"]:
                cell = (h["reel"], h["row"] - 1)
                check(h["mult"] in (2, 4, 8, 16, 32, 64), "head multiplier")
                check(cell not in heads, "a head never lands on a head (gap rule 3)")
                if replay:  # only replayed books keep the board up to date through tumbles
                    check(board[cell[0]][cell[1]] not in (SCATTER, HEAD), "a head never lands on a Scatter (gap rule 3)")
                heads[cell] = h["mult"]
                board[cell[0]][cell[1]] = HEAD
            check(len(heads) <= MAX_HEADS, "at most 3 heads")
        elif kind == "headWake":
            check(event["count"] in (1, 2) and not woke, "one wake of 1 or 2 heads per spin")
            check(expect_land is None, "waiting heads land before a wake")
            woke, woke_count = True, event["count"]
            check(len(heads) + woke_count <= MAX_HEADS, "a wake stays within 3 heads")
        elif kind == "winInfo":
            check(event["totalWin"] == min(sum(w["win"] for w in event["wins"]), CAP), "totalWin")
            for w in event["wins"]:
                check(w["win"] >= 10 and w["win"] % 10 == 0, "every win is a multiple of 0.1x (T10)")
            if replay:
                expected, cut_expected, exploding = evaluate(board, heads, paytable)
                got = {w["symbol"]: w for w in event["wins"]}
                check(set(got) == set(expected), f"paying symbols {sorted(got)} vs {sorted(expected)}")
                for symbol, w in got.items():
                    e = expected[symbol]
                    got_values = (w["kind"], w["meta"]["ways"], w["win"], w["meta"]["winWithoutMult"])
                    # the event caps a single symbol win at the max win, like the round
                    expected_values = (e["kind"], e["ways"], min(e["win"], CAP), min(e["winWithoutMult"], CAP))
                    check(
                        got_values == expected_values,
                        f"win (kind, ways, win, winWithoutMult) {got_values} vs {expected_values}",
                    )
                    if e["ways"] <= 400:
                        cents = round(paytable[(e["kind"], symbol)] * 100)
                        multiplied = brute_multiplied(board, heads, symbol, e["kind"])
                        check(-(-cents * multiplied // 10) * 10 == e["win"], "closed form vs brute force")
                exploding_expected = exploding | cut_expected
        elif kind == "headCut":
            cells = [(h["reel"], h["row"] - 1) for h in event["heads"]]
            for h, cell in zip(event["heads"], cells):
                check(heads.get(cell) == h["mult"], "a cut head is on the board")
            check(cells == sorted(cells), "cut order: reel 0 to 5, top to bottom (T4)")
            if replay:
                check(set(cells) == cut_expected, f"cut heads {cells} vs {sorted(cut_expected)}")
            chain_cut += [h["mult"] for h in event["heads"]]
            spin_cut += [h["mult"] for h in event["heads"]]
        elif kind == "tumbleBoard":
            if replay:
                cells = {(c["reel"], c["row"] - 1) for c in event["explodingSymbols"]}
                check(cells == exploding_expected, "exploding cells")
                tumble(board, heads, pad, event["explodingSymbols"], event["newSymbols"])
            else:
                for c in event["explodingSymbols"]:
                    heads.pop((c["reel"], c["row"] - 1), None)
        elif kind == "headRegrow":
            from_mults = [h["mult"] for h in event["from"]]
            check(event["mults"] == regrow_plan(len(heads), from_mults), f"T4: {event}, {len(heads)} survivors")
            if in_free:
                check(from_mults == spin_cut, "free spin: every head cut in the spin regrows at its end")
                regrown = event["mults"]
            else:
                check(from_mults == chain_cut, "base: the heads cut in the chain regrow when it ends")
                chain_cut = []
                expect_land = list(event["mults"])
        elif kind == "headsWaiting":
            if in_free and spins_played == 1 and previous != "freeSpinTrigger":
                if feature == "bonus":
                    check(woke, "the creature always wakes on the first free spin of a bonus (GDD 8)")
                else:
                    check(not woke, "the super's first spin lands no new head (3 heads already)")
            if previous == "freeSpinTrigger":
                check(feature == "super" and event["mults"] == [4, 4, 4], "only the super starts with heads (3 x4)")
            else:
                check(in_free, "heads wait only in free spins")
                expected = sorted(list(heads.values()) + (regrown if spin_cut else []), reverse=True)
                check(event["mults"] == expected, f"headsWaiting {event['mults']} vs {expected}")
            waiting = list(event["mults"])
        elif kind == "freeSpinTrigger":
            scatters = len(event["positions"])
            feature = "super" if scatters >= 5 else "bonus"
            check(scatters >= 4 and event["totalFs"] == 10 and not in_free, "trigger: 4+ Scatters, 10 free spins")
            total_spins, waiting = 10, []
        elif kind == "updateFreeSpin":
            spins_played += 1
            check(event["amount"] == spins_played and event["total"] == total_spins, "free spin count")
            if spins_played > 1:
                check(previous == "headsWaiting", "every free spin ends with headsWaiting")
        elif kind == "freeSpinRetrigger":
            check(event["added"] == 5, "retrigger +5")
            total_spins += 5
            check(event["total"] == total_spins, "retrigger total")
        previous = kind

    if feature:
        check(spins_played == total_spins or wincap, f"spins played {spins_played} of {total_spins}")
        check(payout > 0, "a feature never pays 0x")
        if mode == "bonus":
            check(feature == "bonus", "bonus buy plays a bonus")
        if mode == "super":
            check(feature == "super", "super buy plays a super")
        if mode in ("base", "ante") and book["criteria"] in ("freegame", "superfreegame"):
            check(feature == ("bonus" if book["criteria"] == "freegame" else "super"), "criterion vs feature")
    else:
        check(mode in ("base", "ante"), "buy modes always play a feature")


def main(replay_per_mode: int):
    sys.path.insert(0, GAME_DIR)
    from game_config import GameConfig

    paytable = GameConfig().paytable
    failures, kinds = 0, {}
    for mode in ("base", "ante", "bonus", "super"):
        count = replayed = 0
        path = os.path.join(PUBLISH, f"books_{mode}.jsonl.zst")
        with open(path, "rb") as file:
            reader = io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(file), encoding="utf-8")
            for line in reader:
                if not line.strip():
                    continue
                book = json.loads(line)
                replay = replayed < replay_per_mode or book["criteria"] in ("wincap", "superfreegame") and replayed < 3 * replay_per_mode
                try:
                    verify_book(book, mode, paytable, replay)
                except Fail as error:
                    failures += 1
                    kind = str(error).split(":")[0][:50]
                    kinds[kind] = kinds.get(kind, 0) + 1
                    if kinds[kind] <= 3:
                        print(f"FAIL [{mode} book {book['id']}] {str(error)[:400]}")
                count += 1
                replayed += bool(replay)
        print(f"[{mode}] {count} books checked, {replayed} replayed in full")
    for kind, count in sorted(kinds.items(), key=lambda item: -item[1]):
        print(f"  {count:>7}  {kind}")
    print("ALL BOOKS PASS" if failures == 0 else f"{failures} FAILURES")
    return failures


if __name__ == "__main__":
    replay_count = int(sys.argv[sys.argv.index("--replay") + 1]) if "--replay" in sys.argv else 500
    sys.exit(1 if main(replay_count) else 0)
