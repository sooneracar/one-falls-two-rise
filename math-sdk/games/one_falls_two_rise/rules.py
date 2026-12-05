"""Pure rules of ONE FALLS, TWO RISE (no SDK imports, so every rule can be unit-tested on its own).

A board is a reel-major grid of symbol names: ``grid[reel][row]`` (row 0 is the top row). A Head Wild is the name
``"W"``; its multiplier lives in a separate ``heads`` dict keyed by ``(reel, row)``. The paytable is a dict keyed by
``(kind, symbol)``. Rule references (GDD 1-12, gap rules 1-4, T1-T9) point to ``docs/GDD.md``.
"""

from itertools import product
from typing import Dict, List, NamedTuple, Optional, Sequence, Set, Tuple

HEAD = "W"
SCATTER = "S"
PAYING_SYMBOLS = ("H1", "H2", "H3", "H4", "L1", "L2", "L3", "L4")

MAX_HEADS = 3  # GDD 6 (amended 5 Dec 2026, previously 8)
MAX_MULT = 64  # GDD 6 (amended 5 Dec 2026, previously 256)
WAKE_MULT = 2  # GDD 3
MIN_KIND = 3  # a way needs at least 3 reels

FREE_SPINS = 10  # GDD 8
SURE_WAKE_SPIN = 1  # GDD 8 (added 5 Dec 2026): the creature always wakes on the first free spin of a feature
RETRIGGER_SPINS = 5  # GDD 8
BONUS_SCATTERS = 4  # T6
SUPER_SCATTERS = 5  # T6
RETRIGGER_SCATTERS = 3  # GDD 8
SUPER_START_HEADS = 3  # GDD 9
SUPER_START_MULT = 4  # GDD 9
WIN_STEP_CENTS = 10  # T10: every symbol win is a multiple of 0.1x (Engine payouts come in steps of 10 hundredths)

Cell = Tuple[int, int]
Grid = List[List[str]]
Heads = Dict[Cell, int]


class Evaluation(NamedTuple):
    """Result of evaluating one board."""

    wins: List[dict]  # one entry per winning symbol
    total: float  # sum of all wins, in bet multiples
    exploding: List[Cell]  # symbol cells in paying ways, sorted by (reel, row)
    cut: List[Cell]  # head cells in paying ways, sorted by (reel, row) = processing order (T4)


def _prod(values) -> int:
    result = 1
    for value in values:
        result *= value
    return result


def symbol_win(pay: float, count: int) -> float:
    """Win of one symbol (T10): paytable value per way (at most 2 decimals) times ``count`` (multiplied ways),
    rounded UP to a multiple of 0.1x. Computed in integer hundredths, so there is no floating-point drift; every
    positive win is at least 0.1x and every round total stays a multiple of 0.1x (Engine payout rule)."""
    cents = int(round(pay * 100)) * count
    return ((cents + WIN_STEP_CENTS - 1) // WIN_STEP_CENTS) * WIN_STEP_CENTS / 100


def evaluate(grid: Grid, heads: Heads, paytable: dict) -> Evaluation:
    """Closed-form ways evaluation (GDD 1, 5; T1-T3).

    For a symbol X, ``kind`` is the number of consecutive reels from reel 0 that hold X or a head. X pays when
    kind >= 3 and at least one real X sits on those reels. Only full-length ways count. A way pays when it holds a
    real X (T1); its multiplier is the SUM of the head multipliers in it, or 1 without heads (T2, GDD 5).
    """
    num_reels = len(grid)
    wins = []
    exploding: Set[Cell] = set()
    cut: Set[Cell] = set()

    for symbol in PAYING_SYMBOLS:
        real = [0] * num_reels
        head_count = [0] * num_reels
        head_mult = [0] * num_reels
        for reel, column in enumerate(grid):
            for row, name in enumerate(column):
                if name == symbol:
                    real[reel] += 1
                elif name == HEAD:
                    head_count[reel] += 1
                    head_mult[reel] += heads[(reel, row)]
        total = [real[reel] + head_count[reel] for reel in range(num_reels)]

        kind = 0
        while kind < num_reels and total[kind] > 0:
            kind += 1
        if kind < MIN_KIND or not any(real[:kind]):
            continue
        pay = paytable.get((kind, symbol))
        if not pay:
            continue

        multiplied_ways = _prod(real[:kind])
        reels_with_paying_heads = []
        for reel in range(kind):
            others = [q for q in range(kind) if q != reel]
            through = _prod(total[q] for q in others) - _prod(head_count[q] for q in others)
            if head_count[reel] and through > 0:
                multiplied_ways += head_mult[reel] * through
                reels_with_paying_heads.append(reel)

        ways = _prod(total[:kind]) - _prod(head_count[:kind])
        positions: List[Cell] = []
        for reel in range(kind):
            for row, name in enumerate(grid[reel]):
                if name == symbol:
                    positions.append((reel, row))
                    exploding.add((reel, row))
                elif name == HEAD and reel in reels_with_paying_heads:
                    positions.append((reel, row))
                    cut.add((reel, row))

        wins.append(
            {
                "symbol": symbol,
                "kind": kind,
                "ways": ways,
                "win": symbol_win(pay, multiplied_ways),
                "win_without_mult": symbol_win(pay, ways),
                "positions": positions,
            }
        )

    return Evaluation(
        wins=wins,
        total=round(sum(win["win"] for win in wins), 2),
        exploding=sorted(exploding),
        cut=sorted(cut),
    )


def brute_force(grid: Grid, heads: Heads, paytable: dict) -> Evaluation:
    """Reference implementation: enumerate every single way. Slow, used by the tests to check ``evaluate``."""
    num_reels = len(grid)
    wins = []
    exploding: Set[Cell] = set()
    cut: Set[Cell] = set()

    for symbol in PAYING_SYMBOLS:
        cells_per_reel = []
        for reel in range(num_reels):
            cells = [(reel, row) for row, name in enumerate(grid[reel]) if name == symbol or name == HEAD]
            if not cells:
                break
            cells_per_reel.append(cells)
        kind = len(cells_per_reel)
        if kind < MIN_KIND:
            continue
        pay = paytable.get((kind, symbol))
        if not pay:
            continue

        multiplied_ways = 0
        ways = 0
        symbol_cells: Set[Cell] = set()
        head_cells: Set[Cell] = set()
        for way in product(*cells_per_reel):
            way_heads = [cell for cell in way if grid[cell[0]][cell[1]] == HEAD]
            way_symbols = [cell for cell in way if grid[cell[0]][cell[1]] == symbol]
            if not way_symbols:
                continue
            ways += 1
            multiplied_ways += sum(heads[cell] for cell in way_heads) if way_heads else 1
            symbol_cells.update(way_symbols)
            head_cells.update(way_heads)
        if ways == 0:
            continue

        exploding |= symbol_cells
        cut |= head_cells
        wins.append(
            {
                "symbol": symbol,
                "kind": kind,
                "ways": ways,
                "win": symbol_win(pay, multiplied_ways),
                "win_without_mult": symbol_win(pay, ways),
                "positions": sorted(symbol_cells | head_cells),
            }
        )

    return Evaluation(
        wins=wins,
        total=round(sum(win["win"] for win in wins), 2),
        exploding=sorted(exploding),
        cut=sorted(cut),
    )


def spawn_plan(survivors: int, cut_mults: Sequence[int]) -> List[List[int]]:
    """Multipliers of the heads that regrow from each cut head (GDD 4, 6; T4).

    ``cut_mults`` lists the cut heads in cut order (step by step, reel 0 to 5 and row 0 to 4 within a step);
    ``survivors`` is the number of heads alive that were NOT cut (on the board or waiting in the creature). A cut head
    regrows as two heads of double multiplier (capped at MAX_MULT), or as one when the MAX_HEADS limit leaves no room
    for a second.

    The cut heads that are still waiting for their turn count as alive (T4). With ``A`` heads alive before the
    regrowth and ``c`` cut, the first ``min(c, MAX_HEADS - A)`` cut heads regrow as two and the others as one, so the
    total afterwards is ``A + min(c, MAX_HEADS - A)``: never more than MAX_HEADS, and every cut head is replaced.
    """
    cut_count = len(cut_mults)
    alive_before = survivors + cut_count
    doubles = max(0, min(cut_count, MAX_HEADS - alive_before))
    plan = []
    for index, mult in enumerate(cut_mults):
        new_mult = min(mult * 2, MAX_MULT)
        plan.append([new_mult] * (2 if index < doubles else 1))
    return plan


def free_cells(grid: Grid) -> List[Cell]:
    """Cells where a head may land: neither a Scatter nor a Head (gap rule 3)."""
    return [
        (reel, row)
        for reel, column in enumerate(grid)
        for row, name in enumerate(column)
        if name != SCATTER and name != HEAD
    ]


def land_heads(grid: Grid, heads: Heads, mults: Sequence[int], rng) -> List[Tuple[int, int, int]]:
    """Land one head per multiplier, one after the other, on uniformly random free cells (gap rule 3).

    Mutates ``grid`` and ``heads``; returns ``(reel, row, mult)`` for every landed head. ``rng`` needs
    ``randrange`` (the ``random`` module or a ``random.Random``).
    """
    landed = []
    for mult in mults:
        cells = free_cells(grid)
        if not cells:
            break
        reel, row = cells[rng.randrange(len(cells))]
        grid[reel][row] = HEAD
        heads[(reel, row)] = mult
        landed.append((reel, row, mult))
    return landed


def wake_count(rng, p_wake: float, p_two_heads: float, alive: int) -> int:
    """Number of heads a wake lands (GDD 7, T7): 1 or 2 new heads, limited by the MAX_HEADS cap."""
    if rng.random() >= p_wake:
        return 0
    wanted = 2 if rng.random() < p_two_heads else 1
    return max(0, min(wanted, MAX_HEADS - alive))


def tumble_column(
    column: Sequence, fixed_rows: Set[int], removed_rows: Set[int], new_symbols: Sequence
) -> list:
    """Tumble one reel with fixed heads (gap rule 2, T5).

    ``column`` is top to bottom. Heads that were not cut (``fixed_rows``) stay in their cells. Surviving symbols keep
    their order and fall into the lowest non-head cells; ``new_symbols`` (top to bottom, one per removed cell) fill
    the remaining top non-head cells. A cut head's row is in ``removed_rows`` and acts as an ordinary empty cell.
    """
    rows = len(column)
    survivors = [column[row] for row in range(rows) if row not in removed_rows and row not in fixed_rows]
    free_rows = [row for row in range(rows) if row not in fixed_rows]
    fill = list(new_symbols) + survivors
    if len(fill) != len(free_rows):
        raise ValueError("tumble needs exactly one new symbol per removed cell")
    result = list(column)
    for row, symbol in zip(free_rows, fill):
        result[row] = symbol
    return result


def feature_for_scatters(count: int) -> Optional[str]:
    """Scatter count on the final base-game board (T6): 4 -> bonus, 5 or more -> super bonus."""
    if count >= SUPER_SCATTERS:
        return "super"
    if count == BONUS_SCATTERS:
        return "bonus"
    return None


def retrigger_spins(count: int) -> int:
    """Extra free spins for the Scatter count on the board after a free spin's chain (GDD 8, T6)."""
    return RETRIGGER_SPINS if count >= RETRIGGER_SCATTERS else 0
