"""ONE FALLS, TWO RISE: the rules applied to the SDK board (win calculation, head landing, tumble with fixed heads)."""

import random
from collections import defaultdict

import rules
from src.executables.executables import Executables
from src.events.events import win_info_event
from game_events import tumble_board_event


class GameCalculations(Executables):
    """Bridge between the pure rules in rules.py and the SDK board of Symbol objects."""

    def board_grid(self):
        """Return the board as symbol names (``grid[reel][row]``) and the head multipliers keyed by (reel, row)."""
        grid = [[sym.name for sym in column] for column in self.board]
        heads = {
            (reel, row): sym.multiplier
            for reel, column in enumerate(self.board)
            for row, sym in enumerate(column)
            if sym.name == rules.HEAD
        }
        return grid, heads

    def alive_heads(self) -> int:
        """Number of Head Wilds on the board."""
        return sum(1 for column in self.board for sym in column if sym.name == rules.HEAD)

    def put_head(self, reel: int, row: int, mult: int) -> None:
        """Replace one board cell with a Head Wild of the given multiplier."""
        head = self.create_symbol(rules.HEAD)
        head.assign_attribute({"multiplier": mult})
        self.board[reel][row] = head

    def land_heads(self, mults: list) -> list:
        """Land one head per multiplier on random free cells (gap rule 3). Returns [(reel, row, mult)]."""
        grid, heads = self.board_grid()
        landed = rules.land_heads(grid, heads, mults, random)
        for reel, row, mult in landed:
            self.put_head(reel, row, mult)
        self.get_special_symbols_on_board()
        return landed

    def evaluate_board(self):
        """Evaluate the current board. Returns the rules.Evaluation and the head multipliers by cell."""
        grid, heads = self.board_grid()
        return rules.evaluate(grid, heads, self.config.paytable), heads

    def record_win(self, evaluation) -> None:
        """Store the wins of one chain step, add them to the round and transmit them."""
        self.win_data = {
            "totalWin": evaluation.total,
            "wins": [
                {
                    "symbol": win["symbol"],
                    "kind": win["kind"],
                    "win": win["win"],
                    "positions": [{"reel": reel, "row": row} for reel, row in win["positions"]],
                    "meta": {"ways": win["ways"], "winWithoutMult": win["win_without_mult"]},
                }
                for win in evaluation.wins
            ],
        }
        self.win_manager.update_spinwin(evaluation.total)
        win_info_event(self)

    def tumble_with_heads(self, exploding: list, cut: list) -> None:
        """Remove the exploding symbols and the cut heads; heads that survive stay in their cells (gap rule 2, T5).

        New symbols are drawn from the reel strip exactly like the SDK tumble does (same padding bookkeeping), so
        ``new_symbols_from_tumble[reel]`` is [new padding symbol, newly drawn symbols from the top down].
        """
        removed = defaultdict(set)
        for reel, row in list(exploding) + list(cut):
            removed[reel].add(row)

        self.board_before_tumble = [list(column) for column in self.board]
        self.new_symbols_from_tumble = [[] for _ in range(self.config.num_reels)]
        new_board = []
        for reel, column in enumerate(self.board):
            removed_rows = removed.get(reel)
            if not removed_rows:
                new_board.append(list(column))
                continue
            strip = self.reelstrip[reel]
            fixed_rows = {
                row for row, sym in enumerate(column) if sym.name == rules.HEAD and row not in removed_rows
            }
            entering = []  # in the order the symbols enter at the top; the first is the old padding symbol
            drawn = self.new_symbols_from_tumble[reel]
            for i in range(len(removed_rows)):
                position = (self.reel_positions[reel] - 1) % len(strip)
                self.reel_positions[reel] = position
                if i == 0:
                    symbol = self.top_symbols[reel]
                else:
                    symbol = self.create_symbol(strip[position])
                    drawn.insert(0, symbol)
                entering.append(symbol)
            new_board.append(rules.tumble_column(column, fixed_rows, removed_rows, entering[::-1]))
            self.top_symbols[reel] = self.create_symbol(strip[(self.reel_positions[reel] - 1) % len(strip)])
            drawn.insert(0, self.top_symbols[reel])

        self.board = new_board
        self.get_special_symbols_on_board()

    def tumble_removed_cells(self, exploding: list, cut: list) -> None:
        """Tumble the board and transmit it."""
        self.tumble_with_heads(exploding, cut)
        tumble_board_event(self, list(exploding) + list(cut))
