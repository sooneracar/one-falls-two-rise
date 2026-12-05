"""Tests for the pure rules in rules.py.

Test names start with the rule they cover: ``gdd<n>`` (GDD section 1), ``gap<n>`` (GDD section 2) and ``t<n>`` (GDD
section 3). The flow rules that need the SDK (bonus, super, wincap, events) are covered in test_game.py.
"""

import random

import pytest

from board_helpers import NUM_REELS, NUM_ROWS, TEST_PAYTABLE, parse_board
from rules import (
    HEAD,
    MAX_HEADS,
    MAX_MULT,
    SCATTER,
    brute_force,
    evaluate,
    feature_for_scatters,
    free_cells,
    land_heads,
    retrigger_spins,
    spawn_plan,
    symbol_win,
    tumble_column,
    wake_count,
)

EMPTY_ROW = "S S S S S S"


def board_with(*rows: str) -> str:
    """Pad the given top rows with Scatter filler up to five rows."""
    return "\n".join(list(rows) + [EMPTY_ROW] * (NUM_ROWS - len(rows)))


# --------------------------------------------------------------------------------------------------------------
# Ways, wild heads and multipliers (GDD 1, 2, 3, 5; T1, T2, T3)
# --------------------------------------------------------------------------------------------------------------

POOLS = [
    ["H1", "H1", "H2", "H2", "S", "S", "S", HEAD],
    ["H1", "H2", "L1", "S", "S", "S", HEAD, HEAD],
    ["H1", "H1", "H1", "S", "S", "S", "S", HEAD],
]


def random_board(rng, pool):
    grid = [[rng.choice(pool) for _ in range(NUM_ROWS)] for _ in range(NUM_REELS)]
    heads = {}
    for reel in range(NUM_REELS):
        for row in range(NUM_ROWS):
            if grid[reel][row] == HEAD:
                heads[(reel, row)] = rng.choice([2, 4, 8, 16, 32, 64, 128, 256])
    return grid, heads


def summary(evaluation):
    return [(w["symbol"], w["kind"], w["ways"], w["win"], w["win_without_mult"], w["positions"]) for w in evaluation.wins]


def test_gdd1_t1_t2_closed_form_matches_brute_force_on_random_boards():
    rng = random.Random(20240601)
    winning = with_heads = 0
    for index in range(1500):
        grid, heads = random_board(rng, POOLS[index % len(POOLS)])
        fast = evaluate(grid, heads, TEST_PAYTABLE)
        slow = brute_force(grid, heads, TEST_PAYTABLE)
        assert summary(fast) == summary(slow)
        assert fast.total == slow.total
        assert fast.exploding == slow.exploding
        assert fast.cut == slow.cut
        winning += bool(fast.wins)
        with_heads += bool(fast.cut)
    # the comparison is only meaningful if many boards really contain wins and heads inside wins
    assert winning > 900
    assert with_heads > 400


def test_gdd1_plain_way_pays_the_paytable_value_for_its_length():
    grid, heads = parse_board(board_with("H1 H1 H1 S S S"))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    assert [(w["symbol"], w["kind"], w["ways"], w["win"]) for w in result.wins] == [("H1", 3, 1, 1.0)]
    assert result.total == 1.0
    assert result.cut == []

    grid, heads = parse_board(board_with("H1 H1 H1 H1 H1 H1"))
    assert evaluate(grid, heads, TEST_PAYTABLE).total == TEST_PAYTABLE[(6, "H1")]


def test_gdd1_two_reels_is_not_a_win_and_a_gap_breaks_the_way():
    grid, heads = parse_board(board_with("H1 H1 S H1 H1 H1"))
    assert evaluate(grid, heads, TEST_PAYTABLE).wins == []


def test_gdd1_ways_multiply_across_reels():
    grid, heads = parse_board(board_with("H1 H1 H1 S S S", "H1 H1 H1 S S S"))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    assert result.wins[0]["ways"] == 8
    assert result.total == 8 * TEST_PAYTABLE[(3, "H1")]


def test_gdd5_t2_head_multipliers_in_one_way_are_added_not_multiplied():
    grid, heads = parse_board(board_with("H1 W4 W8 S S S"))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    assert result.total == TEST_PAYTABLE[(3, "H1")] * 12
    assert result.wins[0]["win_without_mult"] == TEST_PAYTABLE[(3, "H1")]


def test_t1_head_on_reel_zero_substitutes():
    grid, heads = parse_board(board_with("W4 H1 H1 S S S"))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    assert [(w["symbol"], w["kind"], w["win"]) for w in result.wins] == [("H1", 3, 4 * TEST_PAYTABLE[(3, "H1")])]
    assert result.cut == [(0, 0)]
    assert result.exploding == [(1, 0), (2, 0)]


def test_t1_head_substitutes_for_every_paying_symbol_but_not_for_scatter():
    for symbol in ("H1", "H2", "H3", "H4", "L1", "L2", "L3", "L4"):
        grid, heads = parse_board(board_with(f"{symbol} W2 {symbol} S S S"))
        result = evaluate(grid, heads, TEST_PAYTABLE)
        assert [w["symbol"] for w in result.wins] == [symbol]
        assert result.total == 2 * TEST_PAYTABLE[(3, symbol)]
    grid, heads = parse_board(board_with("S W2 S S W2 S", "S W2 S S W2 S"))
    assert evaluate(grid, heads, TEST_PAYTABLE).wins == []


def test_t1_head_extends_a_way():
    grid, heads = parse_board(board_with("H1 H1 H1 W4 S S"))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    assert [(w["kind"], w["win"]) for w in result.wins] == [(4, 4 * TEST_PAYTABLE[(4, "H1")])]


def test_t1_a_way_made_only_of_heads_pays_nothing():
    grid, heads = parse_board(board_with("W2 W2 W2 S S S"))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    assert result.wins == [] and result.total == 0 and result.cut == [] and result.exploding == []

    # (H1, W4, W8) pays; (W2, W4, W8) is heads-only and pays nothing, so the W2 is not in a paying way
    grid, heads = parse_board(board_with("H1 W4 W8 S S S", "W2 S S S S S"))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    assert [(w["ways"], w["win"]) for w in result.wins] == [(1, 12 * TEST_PAYTABLE[(3, "H1")])]
    assert result.cut == [(1, 0), (2, 0)]


def test_t2_a_head_only_multiplies_the_ways_that_go_through_it():
    # reel 0 {H1, H1}, reel 1 {H1, W4}, reel 2 {H1}: 4 ways, two go through the head (x4), two do not (x1)
    grid, heads = parse_board(board_with("H1 H1 H1 S S S", "H1 W4 S S S S"))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    win = result.wins[0]
    assert win["ways"] == 4
    assert win["win"] == TEST_PAYTABLE[(3, "H1")] * (2 * 4 + 2 * 1)
    assert win["win_without_mult"] == TEST_PAYTABLE[(3, "H1")] * 4


def test_t2_a_head_beyond_the_way_has_no_effect_and_is_not_cut():
    grid, heads = parse_board(board_with("H1 H1 H1 S S W4"))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    assert result.total == TEST_PAYTABLE[(3, "H1")]
    assert result.cut == []


def test_t3_a_head_in_several_wins_is_cut_once_and_counts_in_each():
    grid, heads = parse_board(board_with("H1 W4 H1 S S S", "H2 S H2 S S S"))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    assert [w["symbol"] for w in result.wins] == ["H1", "H2"]
    assert result.total == round(4 * TEST_PAYTABLE[(3, "H1")] + 4 * TEST_PAYTABLE[(3, "H2")], 2)
    assert result.cut == [(1, 0)]


def test_t3_t4_cut_heads_come_in_reel_then_row_order_and_scatters_never_explode():
    grid, heads = parse_board(board_with("H1 W2 H1 S S S", "W8 S S S S S", "S S S S S S", "W4 S S S S S"))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    assert result.cut == [(0, 1), (0, 3), (1, 0)]
    assert result.cut == sorted(result.cut)
    assert result.exploding == [(0, 0), (2, 0)]
    assert all(grid[reel][row] != SCATTER for reel, row in result.exploding)


def test_t10_symbol_wins_are_rounded_up_to_a_multiple_of_0_1():
    assert symbol_win(0.03, 1) == 0.1  # any positive win pays at least 0.1x
    assert symbol_win(0.03, 4) == 0.2  # 0.12 -> 0.2
    assert symbol_win(0.05, 2) == 0.1  # exactly 0.1 stays 0.1
    assert symbol_win(0.01, 10) == 0.1 and symbol_win(0.01, 11) == 0.2
    assert symbol_win(0.2, 3) == 0.6  # multiples of 0.1 are unchanged
    assert symbol_win(0.07, 1000) == 70.0  # integer arithmetic, no floating-point drift
    assert symbol_win(0.5, 0) == 0.0


SMALL_PAYTABLE = {key: round(value / 10, 2) for key, value in TEST_PAYTABLE.items()}  # 0.01 .. 1.0 per way


def test_t10_rounding_applies_per_symbol_win_and_the_total_stays_a_multiple_of_0_1():
    grid, heads = parse_board(board_with("H1 H1 H1 S S S", "H1 H1 S S S S"))  # 2 x 2 x 1 = 4 ways of H1
    result = evaluate(grid, heads, SMALL_PAYTABLE)
    assert SMALL_PAYTABLE[(3, "H1")] == 0.1 and result.wins[0]["win"] == 0.4
    grid, heads = parse_board(board_with("L4 L4 L4 S S S", "L4 L4 S S S S"))  # 4 ways x 0.01 = 0.04 -> 0.1
    result = evaluate(grid, heads, SMALL_PAYTABLE)
    assert result.wins[0]["win"] == 0.1 and result.total == 0.1
    rng = random.Random(5)
    for index in range(300):
        grid, heads = random_board(rng, POOLS[index % len(POOLS)])
        fast, slow = evaluate(grid, heads, SMALL_PAYTABLE), brute_force(grid, heads, SMALL_PAYTABLE)
        assert summary(fast) == summary(slow) and fast.total == slow.total
        assert round(fast.total * 10) == pytest.approx(fast.total * 10, abs=1e-9)


def test_gdd2_gdd1_board_is_6_by_5_with_15625_ways():
    assert (NUM_REELS, NUM_ROWS) == (6, 5)
    grid, heads = parse_board("\n".join(["H1 H1 H1 H1 H1 H1"] * 5))
    result = evaluate(grid, heads, TEST_PAYTABLE)
    assert result.wins[0]["ways"] == 5**6 == 15625


# --------------------------------------------------------------------------------------------------------------
# Cut and multiply (GDD 4, 6; T4)
# --------------------------------------------------------------------------------------------------------------


def test_gdd4_cut_head_regrows_as_two_heads_of_double_multiplier():
    assert spawn_plan(0, [2]) == [[4, 4]]  # the GDD example: x2 cut -> two x4
    assert spawn_plan(1, [8]) == [[16, 16]]


def test_gdd6_limit_is_three_heads_and_multiplier_cap_is_x64():
    assert (MAX_HEADS, MAX_MULT) == (3, 64)


def test_gdd6_at_three_heads_a_cut_head_is_replaced_by_one_head_that_still_doubles():
    assert spawn_plan(2, [2]) == [[4]]  # 3 alive before -> one x4 replaces the cut x2
    assert spawn_plan(0, [2, 4, 8]) == [[4], [8], [16]]


def test_gdd6_multiplier_is_capped_at_64_and_a_64_head_stays_64():
    assert spawn_plan(0, [32]) == [[64, 64]]
    assert spawn_plan(0, [64]) == [[64, 64]]
    assert spawn_plan(2, [64]) == [[64]]


def test_t4_simultaneous_cuts_are_processed_in_order_and_the_first_ones_get_the_room():
    assert spawn_plan(0, [2, 4]) == [[4, 4], [8]]  # 2 alive -> room for one extra head, the first cut gets it
    assert spawn_plan(1, [2, 4]) == [[4], [8]]  # 3 alive -> no room
    assert spawn_plan(1, [2]) == [[4, 4]]
    assert spawn_plan(0, [4, 2]) == [[8, 8], [4]]  # order decides, not the multiplier


def literal_spawn_counts(survivors, cut_count):
    """A naive reading that ignores the cut heads still waiting for their turn (it can exceed the head limit)."""
    alive = survivors
    counts = []
    for _ in range(cut_count):
        spawned = 2 if alive + 2 <= MAX_HEADS else 1
        counts.append(spawned)
        alive += spawned
    return counts


def test_gdd6_t4_regrowth_never_exceeds_the_limit_and_replaces_every_cut_head():
    for alive_before in range(0, MAX_HEADS + 1):
        for cut_count in range(1, alive_before + 1):
            survivors = alive_before - cut_count
            plan = spawn_plan(survivors, [2] * cut_count)
            counts = [len(spawned) for spawned in plan]
            assert all(count >= 1 for count in counts)
            assert survivors + sum(counts) <= MAX_HEADS
            literal = literal_spawn_counts(survivors, cut_count)
            if survivors + sum(literal) <= MAX_HEADS:
                assert counts == literal


def test_t4_cut_heads_waiting_for_their_turn_count_as_alive():
    assert literal_spawn_counts(0, 3) == [2, 1, 1]  # the naive reading would end with 4 heads
    assert [len(spawned) for spawned in spawn_plan(0, [2, 2, 2])] == [1, 1, 1]  # T4: 3 heads


# --------------------------------------------------------------------------------------------------------------
# Landing heads (GDD 3, 7; gap rule 3; T7)
# --------------------------------------------------------------------------------------------------------------


def test_gap3_heads_never_land_on_a_scatter_or_on_another_head():
    rng = random.Random(7)
    for _ in range(500):
        grid, heads = parse_board(
            board_with("S H1 W2 S L1 H2", "L2 S L3 W4 H3 S", "H4 L4 S H1 W8 L1")
        )
        forbidden = {(reel, row) for reel in range(NUM_REELS) for row in range(NUM_ROWS) if grid[reel][row] in (SCATTER, HEAD)}
        landed = land_heads(grid, heads, [2, 2], rng)
        assert len(landed) == 2
        assert len({(reel, row) for reel, row, _ in landed}) == 2
        for reel, row, mult in landed:
            assert (reel, row) not in forbidden
            assert grid[reel][row] == HEAD and heads[(reel, row)] == mult == 2


def test_gap3_a_head_lands_on_the_only_free_cell_and_nowhere_when_there_is_none():
    grid = [[SCATTER] * NUM_ROWS for _ in range(NUM_REELS)]
    grid[3][2] = "L1"
    heads = {}
    assert free_cells(grid) == [(3, 2)]
    assert land_heads(grid, heads, [2, 2], random.Random(1)) == [(3, 2, 2)]
    assert heads == {(3, 2): 2}
    assert free_cells(grid) == []
    assert land_heads(grid, heads, [4], random.Random(1)) == []


def test_gdd3_landing_cells_are_uniform_over_the_free_cells():
    rng = random.Random(11)
    counts = {}
    for _ in range(6000):
        grid, heads = parse_board(board_with("S S S S S S", "S S S S S S", "S H1 H2 H3 S S", "S S S S S S", "S S S S S S"))
        reel, row, _ = land_heads(grid, heads, [2], rng)[0]
        counts[(reel, row)] = counts.get((reel, row), 0) + 1
    assert set(counts) == {(1, 2), (2, 2), (3, 2)}
    assert all(1700 < count < 2300 for count in counts.values())


class FixedRng:
    def __init__(self, values):
        self.values = list(values)

    def random(self):
        return self.values.pop(0)


def test_gdd7_t7_wake_lands_one_or_two_heads_and_never_more_than_the_cap_allows():
    assert wake_count(FixedRng([0.5]), 0.1, 0.4, alive=0) == 0  # no wake
    assert wake_count(FixedRng([0.05, 0.9]), 0.1, 0.4, alive=0) == 1
    assert wake_count(FixedRng([0.05, 0.1]), 0.1, 0.4, alive=0) == 2
    assert wake_count(FixedRng([0.05, 0.1]), 0.1, 0.4, alive=MAX_HEADS - 1) == 1
    assert wake_count(FixedRng([0.05, 0.1]), 0.1, 0.4, alive=MAX_HEADS) == 0


def test_gdd7_wake_frequency_follows_the_probability():
    rng = random.Random(3)
    wakes = sum(wake_count(rng, 0.2, 0.5, alive=0) > 0 for _ in range(20000))
    assert 0.18 < wakes / 20000 < 0.22


# --------------------------------------------------------------------------------------------------------------
# Tumble with fixed heads (gap rule 2; T5)
# --------------------------------------------------------------------------------------------------------------


def test_gap2_t5_a_surviving_head_stays_and_symbols_fall_past_it():
    column = ["a", "b", HEAD, "d", "e"]
    result = tumble_column(column, fixed_rows={2}, removed_rows={1, 3}, new_symbols=["n1", "n2"])
    assert result == ["n1", "n2", HEAD, "a", "e"]


def test_gap2_t5_symbols_skip_the_head_cell_when_they_fall_through_it():
    column = ["a", HEAD, "c", "d", "e"]
    result = tumble_column(column, fixed_rows={1}, removed_rows={2, 3, 4}, new_symbols=["n1", "n2", "n3"])
    assert result == ["n1", HEAD, "n2", "n3", "a"]


def test_t5_a_cut_head_cell_is_an_ordinary_empty_cell():
    column = ["a", HEAD, "c", "d", "e"]
    result = tumble_column(column, fixed_rows=set(), removed_rows={1, 3}, new_symbols=["n1", "n2"])
    assert result == ["n1", "n2", "a", "c", "e"]


def test_t5_a_scatter_is_not_removed_and_falls_like_a_normal_symbol():
    column = ["a", SCATTER, "c", "d", "e"]
    result = tumble_column(column, fixed_rows=set(), removed_rows={3, 4}, new_symbols=["n1", "n2"])
    assert result == ["n1", "n2", "a", SCATTER, "c"]


def test_t5_a_column_without_removals_does_not_change():
    column = ["a", HEAD, "c", "d", "e"]
    assert tumble_column(column, fixed_rows={1}, removed_rows=set(), new_symbols=[]) == column


def test_t5_tumble_needs_one_new_symbol_per_removed_cell():
    with pytest.raises(ValueError):
        tumble_column(["a", "b", "c", "d", "e"], fixed_rows=set(), removed_rows={0, 1}, new_symbols=["n1"])


# --------------------------------------------------------------------------------------------------------------
# Scatters and features (GDD 8, 9; T6)
# --------------------------------------------------------------------------------------------------------------


def test_t6_scatter_counts_decide_the_feature():
    assert [feature_for_scatters(count) for count in range(0, 8)] == [None, None, None, None, "bonus", "super", "super", "super"]


def test_gdd8_t6_three_or_more_scatters_in_a_bonus_add_five_spins():
    assert [retrigger_spins(count) for count in range(0, 8)] == [0, 0, 0, 5, 5, 5, 5, 5]
