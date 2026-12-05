"""Custom events of ONE FALLS, TWO RISE (documented in docs/EVENTS.md).

Rows are padded by +1 (row 0 is the symbol above the board), exactly like the standard SDK events. Every event is
built fresh, so it is stored without copying.
"""

from src.events.event_constants import EventConstants
from src.events.events import json_ready_sym

HEAD_WAKE = "headWake"
HEAD_LAND = "headLand"
HEAD_CUT = "headCut"
HEAD_REGROW = "headRegrow"
HEADS_WAITING = "headsWaiting"


def _add(gamestate, event_type: str, **payload) -> None:
    event = {"index": len(gamestate.book.events), "type": event_type}
    event.update(payload)
    gamestate.book.add_event(event, copy=False)


def _head(reel: int, row: int, mult: int) -> dict:
    return {"reel": reel, "row": row + 1, "mult": mult}


def _hundredths(amount: float, cap: float) -> int:
    return int(round(min(amount, cap) * 100))


def win_info_event(gamestate) -> None:
    """The SDK's winInfo event (same payload), but meta.winWithoutMult is rounded like every other amount: the SDK
    truncates it (8.7x -> 869 instead of 870)."""
    cap = gamestate.config.wincap
    wins = []
    for win in gamestate.win_data["wins"]:
        wins.append(
            {
                "symbol": win["symbol"],
                "kind": win["kind"],
                "win": _hundredths(win["win"], cap),
                "positions": [{"reel": pos["reel"], "row": pos["row"] + 1} for pos in win["positions"]],
                "meta": {"ways": win["meta"]["ways"], "winWithoutMult": _hundredths(win["meta"]["winWithoutMult"], cap)},
            }
        )
    _add(gamestate, EventConstants.WIN_DATA.value, totalWin=_hundredths(gamestate.win_data["totalWin"], cap), wins=wins)


def head_wake_event(gamestate, count: int) -> None:
    """The creature wakes up and sends ``count`` heads (1 or 2)."""
    _add(gamestate, HEAD_WAKE, count=count)


def head_land_event(gamestate, heads: list) -> None:
    """Heads land on the board, replacing the symbol in their cell. ``heads`` is a list of (reel, row, mult)."""
    _add(gamestate, HEAD_LAND, heads=[_head(*head) for head in heads])


def head_cut_event(gamestate, heads: list) -> None:
    """Heads that were part of a paying way are cut, in processing order (reel 0 to 5, row 0 to 4)."""
    _add(gamestate, HEAD_CUT, heads=[_head(*head) for head in heads])


def head_regrow_event(gamestate, cut_heads: list, mults: list) -> None:
    """Cut heads regrow (GDD 4): ``from`` lists the cut heads (reel, row, mult) in cut order, ``mults`` the
    multipliers of the heads that grow in their place, in the same order (2 per cut head, or 1 at the head limit).

    Base game: a ``headLand`` event with the new positions follows at once. Free spins: the new heads wait in the
    creature (``headsWaiting`` follows) and land at the start of the next free spin.
    """
    _add(gamestate, HEAD_REGROW, **{"from": [_head(*head) for head in cut_heads], "mults": list(mults)})


def heads_waiting_event(gamestate, mults: list) -> None:
    """Multipliers of the heads that wait in the creature for the next free spin (highest first)."""
    _add(gamestate, HEADS_WAITING, mults=list(mults))


def free_spin_trigger_event(gamestate) -> None:
    """A feature starts: ``totalFs`` free spins; the Scatter count (4 bonus, 5+ super) follows from the positions."""
    positions = [{"reel": pos["reel"], "row": pos["row"] + 1} for pos in gamestate.special_syms_on_board["scatter"]]
    _add(gamestate, EventConstants.FREESPINTRIGGER.value, totalFs=gamestate.tot_fs, positions=positions)


def free_spin_retrigger_event(gamestate, added: int) -> None:
    """Scatters in a free spin add spins: ``added`` more, ``total`` spins in the feature now."""
    _add(gamestate, EventConstants.FREESPINRETRIGGER.value, added=added, total=gamestate.tot_fs)


def tumble_board_event(gamestate, removed_cells: list) -> None:
    """Cells emptied by the explosion (symbols and cut heads) and the new symbols that drop in per reel."""
    special_attributes = list(gamestate.config.special_symbols.keys())
    new_symbols = [
        [json_ready_sym(sym, special_attributes) for sym in column] for column in gamestate.new_symbols_from_tumble
    ]
    exploding = [{"reel": reel, "row": row + 1} for reel, row in sorted(removed_cells)]
    _add(gamestate, EventConstants.TUMBLE_BOARD.value, newSymbols=new_symbols, explodingSymbols=exploding)
