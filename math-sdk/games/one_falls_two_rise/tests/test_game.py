"""Flow tests on the real game state and the real config (GDD 4, 6, 7, 8, 9, 10, 11, 12; gap 1, 3, 4; T4, T6, T7, T8).

Boards are written as five text rows of six tokens (see board_helpers.parse_board). Refills from the reel strip are
Scatters, which never pay and never take a head, so every board below behaves deterministically. Where a test needs
heads on chosen cells, ``Landing`` replaces the random landing and checks gap rule 3 itself.
"""

import pytest

import rules
from board_helpers import parse_board
from game_config import GameConfig
from gamestate import GameState

CONFIG = GameConfig()


def make_state(betmode="base", criteria="basegame", freegame=False, config=CONFIG):
    gamestate = GameState(config)
    gamestate.betmode, gamestate.criteria = betmode, criteria
    gamestate.reset_seed(0)
    gamestate.reset_book()
    gamestate.draw_board(emit_event=False)  # sets the reel strip bookkeeping that the tumble needs
    if freegame:
        gamestate.reset_fs_spin()
        gamestate.cut_this_spin = []
    return gamestate


def set_board(gamestate, text, refill="S"):
    grid, heads = parse_board(text)
    board = []
    for reel in range(6):
        column = []
        for row in range(5):
            symbol = gamestate.create_symbol(grid[reel][row])
            if grid[reel][row] == rules.HEAD:
                symbol.assign_attribute({"multiplier": heads[(reel, row)]})
            column.append(symbol)
        board.append(column)
    gamestate.board = board
    gamestate.reelstrip = [[refill] * 30 for _ in range(6)]
    gamestate.reel_positions = [15] * 6
    gamestate.top_symbols = [gamestate.create_symbol(refill) for _ in range(6)]
    gamestate.get_special_symbols_on_board()


def board_heads(gamestate):
    return gamestate.board_grid()[1]


def events(gamestate, kind=None):
    return [event for event in gamestate.book.events if kind is None or event["type"] == kind]


def types(gamestate):
    return [event["type"] for event in gamestate.book.events]


def padded(reel, row, mult):
    return {"reel": reel, "row": row + 1, "mult": mult}


class Landing:
    """Lands heads on the given cells, in order, instead of random free cells; asserts gap rule 3."""

    def __init__(self, cells):
        self.cells = list(cells)

    def __call__(self, grid, heads, mults, rng):
        landed = []
        for mult in mults:
            reel, row = self.cells.pop(0)
            assert grid[reel][row] not in (rules.SCATTER, rules.HEAD)
            grid[reel][row] = rules.HEAD
            heads[(reel, row)] = mult
            landed.append((reel, row, mult))
        return landed


def pay(kind, symbol):
    return CONFIG.paytable[(kind, symbol)]


# --------------------------------------------------------------------------------------------------------------
# Base game: regrowth when the chain ends, and the cycle (GDD 4 as amended on 5 Dec 2026, T7)
# --------------------------------------------------------------------------------------------------------------


def test_gdd4_base_cut_head_regrows_only_when_the_chain_ends_and_lands_at_once():
    gamestate = make_state()
    set_board(
        gamestate,
        """
        H1 W2 H1 S S S
        S S S S S S
        S S S S S S
        S S S S S S
        S S S S L3 L4
        """,
    )
    gamestate.play_chain()

    # 1 way through the x2 head = 2 multiplied ways (T2); each symbol win is rounded up to 0.1x (T10)
    assert gamestate.win_manager.running_bet_win == pytest.approx(rules.symbol_win(pay(3, "H1"), 2))
    assert [event["heads"] for event in events(gamestate, "headCut")] == [[padded(1, 0, 2)]]
    regrow = events(gamestate, "headRegrow")
    assert [(event["from"], event["mults"]) for event in regrow] == [([padded(1, 0, 2)], [4, 4])]
    # nothing lands while the chain runs: the order is win -> cut -> tumble -> (no win) -> regrow -> land
    order = [t for t in types(gamestate) if t in ("winInfo", "headCut", "tumbleBoard", "headRegrow", "headLand")]
    assert order == ["winInfo", "headCut", "tumbleBoard", "headRegrow", "headLand"]
    # the only free cells (gap rule 3) were (4, 4) and (5, 4): the two x4 heads landed there and paid nothing
    assert board_heads(gamestate) == {(4, 4): 4, (5, 4): 4}


def test_gdd4_gdd6_base_regrown_heads_that_win_start_a_new_chain_and_regrow_within_the_limit(monkeypatch):
    gamestate = make_state()
    set_board(
        gamestate,
        """
        H1 W2 H1 S S L4
        S S S S S L4
        S S S S S L4
        S S S S S S
        H2 L2 L3 S S S
        """,
    )
    monkeypatch.setattr(rules, "land_heads", Landing([(1, 4), (2, 4), (5, 0), (5, 1), (5, 2)]))
    gamestate.play_chain()

    regrow = events(gamestate, "headRegrow")
    assert [(event["from"], event["mults"]) for event in regrow] == [
        ([padded(1, 0, 2)], [4, 4]),  # chain 1: the x2 head regrows as two x4
        ([padded(1, 4, 4), padded(2, 4, 4)], [8, 8, 8]),  # chain 2: two x4 cut, 3-head limit -> 2 + 1 heads of x8
    ]
    # chain 2 paid H2 on reels 0-2 through the two x4 heads: 4 + 4 = x8 (T2)
    assert gamestate.win_manager.running_bet_win == pytest.approx(
        rules.symbol_win(pay(3, "H1"), 2) + rules.symbol_win(pay(3, "H2"), 8)
    )
    assert board_heads(gamestate) == {(5, 0): 8, (5, 1): 8, (5, 2): 8}
    assert len(board_heads(gamestate)) <= rules.MAX_HEADS


def test_gdd6_base_at_three_heads_a_cut_head_regrows_as_one():
    gamestate = make_state()
    set_board(
        gamestate,
        """
        H1 W2 H1 S W2 W2
        S S S S S S
        S S S S S S
        S S S S S S
        S S S S S L4
        """,
    )
    gamestate.play_chain()
    assert [event["mults"] for event in events(gamestate, "headRegrow")] == [[4]]
    assert sorted(board_heads(gamestate).values()) == [2, 2, 4]


# --------------------------------------------------------------------------------------------------------------
# Free spins: cut heads leave, regrow at the end of the spin, wait and land next spin (GDD 4, 8; T4, T7)
# --------------------------------------------------------------------------------------------------------------


def test_gdd4_gdd8_free_spin_cut_heads_regrow_at_the_end_of_the_spin_and_wait_with_the_survivors():
    gamestate = make_state(criteria="freegame", freegame=True)
    set_board(
        gamestate,
        """
        H1 W4 H1 S S W8
        S S S S S S
        S S S S S S
        S S S S S S
        S S S S S S
        """,
    )
    gamestate.play_chain()
    # during the spin the cut head just leaves; nothing regrows or lands
    assert events(gamestate, "headRegrow") == [] and events(gamestate, "headLand") == []
    assert board_heads(gamestate) == {(5, 0): 8}
    assert gamestate.cut_this_spin == [(1, 0, 4)]

    gamestate.park_heads()
    assert [(event["from"], event["mults"]) for event in events(gamestate, "headRegrow")] == [([padded(1, 0, 4)], [8, 8])]
    assert gamestate.waiting_heads == [8, 8, 8]
    assert events(gamestate, "headsWaiting")[-1]["mults"] == [8, 8, 8]
    assert gamestate.cut_this_spin == []

    # next free spin: the three waiting x8 heads land at the start (GDD 8)
    gamestate.update_freespin()
    set_board(
        gamestate,
        """
        L1 S S S S S
        S S L2 S S S
        S S S S S L3
        S S S S S S
        S S S S S S
        """,
    )
    gamestate.land_waiting_heads()
    assert board_heads(gamestate) == {(0, 0): 8, (2, 1): 8, (5, 2): 8}
    assert gamestate.waiting_heads == []


def test_gdd6_t4_free_spin_with_three_heads_a_cut_head_regrows_as_one():
    gamestate = make_state(criteria="freegame", freegame=True)
    set_board(
        gamestate,
        """
        H1 W2 H1 S S W2
        S S S S S W2
        S S S S S S
        S S S S S S
        S S S S S S
        """,
    )
    gamestate.play_chain()
    gamestate.park_heads()
    assert events(gamestate, "headRegrow")[-1]["mults"] == [4]
    assert gamestate.waiting_heads == [4, 2, 2]


def test_gap1_gdd9_gap4_bonus_starts_without_heads_super_with_three_x4_and_base_heads_are_not_carried():
    for feature, expected in (("bonus", []), ("super", [4, 4, 4])):
        gamestate = make_state(criteria="freegame")
        set_board(
            gamestate,
            """
            S W2 S S W4 S
            S S S S S S
            S S S S S S
            S S S S S S
            S S S S S S
            """,
            refill="L1",
        )
        gamestate.start_feature(feature)
        assert gamestate.waiting_heads == expected
        assert gamestate.tot_fs == rules.FREE_SPINS == 10


def scatter_board(count):
    cells = ["S" if index < count else "L1" for index in range(6)]
    return f"""
        {" ".join(cells)}
        L2 L3 L4 L2 L3 L4
        L3 L4 L2 L3 L4 L2
        L4 L2 L3 L4 L2 L3
        L2 L3 L4 L2 L3 L4
        """


def test_t6_each_feature_criterion_plays_only_its_own_feature():
    """Books: the bonus criterion only keeps rounds that end with exactly 4 Scatters, the super criterion 5 or more."""
    expected = {
        ("base", "freegame"): {4: True, 5: False, 6: False},
        ("base", "superfreegame"): {4: False, 5: True, 6: True},
        ("ante", "freegame"): {4: True, 5: False, 6: False},
        ("bonus", "freegame"): {4: True, 5: False, 6: False},
        ("super", "freegame"): {4: False, 5: True, 6: True},
        ("base", "basegame"): {4: False, 5: False, 6: False},
    }
    for (betmode, criteria), by_count in expected.items():
        for count, allowed in by_count.items():
            gamestate = make_state(betmode=betmode, criteria=criteria)
            set_board(gamestate, scatter_board(count))
            assert gamestate.triggered_feature() == ("bonus" if count == 4 else "super")
            assert gamestate.feature_allowed() is allowed, (betmode, criteria, count)


def test_books_never_hold_a_feature_round_that_pays_nothing():
    for betmode, criteria in (("base", "freegame"), ("base", "superfreegame"), ("bonus", "freegame")):
        for final_win, repeat in ((0.0, True), (12.3, False)):
            gamestate = make_state(betmode=betmode, criteria=criteria)
            gamestate.triggered_freegame, gamestate.final_win, gamestate.repeat = True, final_win, False
            gamestate.check_repeat()
            assert gamestate.repeat is repeat, (betmode, criteria, final_win)


# --------------------------------------------------------------------------------------------------------------
# Max win (GDD 12, T8)
# --------------------------------------------------------------------------------------------------------------


def test_gdd12_t8_the_round_stops_at_the_max_win_and_pays_exactly_50000x(monkeypatch):
    config = GameConfig()  # the config is a singleton: monkeypatch restores the real paytable after the test
    monkeypatch.setattr(config, "paytable", {key: 100_000.0 for key in config.paytable})
    gamestate = make_state(config=config)
    set_board(
        gamestate,
        """
        H1 W2 H1 S S S
        S S S S S S
        S S S S S S
        S S S S S S
        S S S S L3 L4
        """,
    )
    gamestate.play_chain()
    assert gamestate.wincap_triggered
    assert events(gamestate, "tumbleBoard") == [] and events(gamestate, "headRegrow") == []
    gamestate.win_manager.update_gametype_wins(gamestate.gametype)  # as run_spin does after the chain
    gamestate.evaluate_finalwin()
    assert gamestate.final_win == config.wincap == 50000


# --------------------------------------------------------------------------------------------------------------
# Config: modes, RTP, max win, wake chances, paytable granularity (GDD 7, 10, 11, 12; gap 1; T9)
# --------------------------------------------------------------------------------------------------------------


def test_gdd10_gdd11_gdd12_four_modes_rtp_9650_and_max_win_50000():
    modes = {mode.get_name(): mode for mode in CONFIG.bet_modes}
    assert list(modes) == ["base", "ante", "bonus", "super"]
    assert modes["base"].get_cost() == 1.0 and modes["ante"].get_cost() == 2.0
    for mode in modes.values():
        assert mode.get_rtp() == 0.965
        assert mode.get_wincap() == 50000
    assert CONFIG.wincap == 50000


def test_gap1_gdd10_wake_chances_free_spins_and_ante_above_the_base_game():
    assert 0 < CONFIG.p_wake_base < CONFIG.p_wake_fs < 1
    assert CONFIG.p_wake_base < CONFIG.p_wake_ante < 1


def test_t10_paytable_values_have_at_most_two_decimals_and_symbol_wins_are_multiples_of_0_1():
    for value in CONFIG.paytable.values():
        assert value >= 0.01 and round(value * 100) == pytest.approx(value * 100, abs=1e-9)
    for (kind, symbol), value in CONFIG.paytable.items():
        for count in (1, 3, 7, 25, 1536):
            win = rules.symbol_win(value, count)
            assert win >= 0.1 and round(win * 10) == pytest.approx(win * 10, abs=1e-9)


def test_t10_win_event_amounts_are_exact_hundredths():
    """The SDK's winInfo truncated meta.winWithoutMult (8.7x -> 869); the game's own event rounds every amount."""
    from game_events import win_info_event

    gamestate = make_state()
    gamestate.win_data = {
        "totalWin": 8.7,
        "wins": [
            {"symbol": "L1", "kind": 6, "win": 8.7, "positions": [{"reel": 0, "row": 0}],
             "meta": {"ways": 144, "winWithoutMult": 8.7}},
        ],
    }
    win_info_event(gamestate)
    event = gamestate.book.events[-1]
    assert event["type"] == "winInfo" and event["totalWin"] == 870
    assert event["wins"][0]["win"] == 870 and event["wins"][0]["meta"] == {"ways": 144, "winWithoutMult": 870}
    assert event["wins"][0]["positions"] == [{"reel": 0, "row": 1}]


def test_gdd8_the_creature_always_wakes_on_the_first_free_spin_of_a_feature(monkeypatch):
    """GDD 8 (added 5 Dec 2026): first free spin -> sure wake (1 or 2 x2 heads); later spins use p_wake_fs."""
    gamestate = make_state(criteria="freegame", freegame=True)
    gamestate.fs = 1
    assert gamestate.wake_chance() == 1.0
    for spin in (2, 5, 10, 11):
        gamestate.fs = spin
        assert gamestate.wake_chance() == CONFIG.p_wake_fs < 1
    gamestate.fs = 1
    for seed in range(40):
        gamestate.reset_seed(seed)
        gamestate.book.events = []
        set_board(gamestate, scatter_board(0))
        gamestate.wake_creature()
        wakes = events(gamestate, "headWake")
        assert len(wakes) == 1 and wakes[0]["count"] in (1, 2)
        assert all(head["mult"] == 2 for head in events(gamestate, "headLand")[0]["heads"])


def test_gdd8_gdd9_the_sure_wake_lands_no_head_in_the_super_which_already_has_three():
    gamestate = make_state(betmode="super", criteria="freegame", freegame=True)
    gamestate.fs = 1
    set_board(gamestate, scatter_board(0))
    gamestate.waiting_heads = [4, 4, 4]
    gamestate.land_waiting_heads()
    gamestate.book.events = []
    gamestate.wake_creature()
    assert events(gamestate, "headWake") == [] and len(board_heads(gamestate)) == 3
