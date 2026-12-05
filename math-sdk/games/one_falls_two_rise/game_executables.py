"""ONE FALLS, TWO RISE: the steps of a round (wake the creature, play a chain of wins, start and run the bonus)."""

import random

import rules
from game_calculations import GameCalculations
from game_events import (
    free_spin_retrigger_event,
    free_spin_trigger_event,
    head_cut_event,
    head_land_event,
    head_regrow_event,
    head_wake_event,
    heads_waiting_event,
)
from src.events.events import update_freespin_event

# A base-game spin may repeat "chain -> regrow -> win" many times; this limit only catches a broken reel or paytable
# setup (a spin that would never end) during simulation, it is never reached by a valid game.
MAX_CYCLES_PER_SPIN = 10_000


class GameExecutables(GameCalculations):
    """Game specific executable functions. Used for grouping commonly used/repeated applications."""

    def tunable(self, name: str):
        """A tunable parameter of the game. A distribution may override it to tilt the sampling of its rounds."""
        return self.get_current_distribution_conditions().get(name, getattr(self.config, name))

    def wake_chance(self) -> float:
        """Chance that the creature wakes up: highest in free spins, higher in the ante mode than in the base mode.
        On the first free spin of a feature it always wakes (GDD 8); the super already has 3 heads, so it lands none."""
        if self.gametype == self.config.freegame_type:
            if self.fs == rules.SURE_WAKE_SPIN:
                return 1.0
            return self.tunable("p_wake_fs")
        if self.betmode == "ante":
            return self.tunable("p_wake_ante")
        return self.tunable("p_wake_base")

    def wake_creature(self) -> None:
        """Roll the wake chance. On a wake, 1 or 2 new x2 heads land (GDD 7, T7), within the head limit."""
        count = rules.wake_count(random, self.wake_chance(), self.tunable("p_two_heads"), self.alive_heads())
        if count > 0:
            head_wake_event(self, count)
            head_land_event(self, self.land_heads([rules.WAKE_MULT] * count))

    def land_waiting_heads(self) -> None:
        """The heads that waited in the creature land at the start of a free spin (GDD 8)."""
        if self.waiting_heads:
            mults, self.waiting_heads = self.waiting_heads, []
            head_land_event(self, self.land_heads(mults))

    def run_tumble_chain(self) -> list:
        """One tumble chain: pay the board, cut the heads in paying ways and explode the symbols, tumble, repeat until
        no way pays (T3, T5). Cut heads leave the board and nothing regrows during the chain (GDD 4).

        Ends at once when the round reaches the max win (T8). Returns the cut heads [(reel, row, mult)] in cut order.
        """
        cut_in_chain = []
        while True:
            evaluation, heads = self.evaluate_board()
            if evaluation.total == 0:
                return cut_in_chain
            self.record_win(evaluation)
            if self.evaluate_wincap():
                return cut_in_chain
            cut = [(reel, row, heads[(reel, row)]) for reel, row in evaluation.cut]
            if cut:
                head_cut_event(self, cut)
                cut_in_chain.extend(cut)
            self.tumble_removed_cells(evaluation.exploding, evaluation.cut)

    def play_chain(self) -> None:
        """All the chains of one spin (GDD 4 as amended on 5 Dec 2026, T7).

        Base game: when a chain ends, the heads cut in it regrow at once (2 per cut head, or 1 at the head limit, with
        double multiplier) and land on random free cells; a win starts a new chain, so the cycle repeats until the new
        heads bring no win. Free spins: the heads cut during the spin regrow at the end of the spin (``park_heads``)
        and land at the start of the next free spin.
        """
        for _ in range(MAX_CYCLES_PER_SPIN):
            cut_in_chain = self.run_tumble_chain()
            if self.wincap_triggered or not cut_in_chain:
                return
            if self.gametype == self.config.freegame_type:
                self.cut_this_spin.extend(cut_in_chain)
                return
            plan = rules.spawn_plan(self.alive_heads(), [mult for _, _, mult in cut_in_chain])
            mults = [mult for group in plan for mult in group]
            head_regrow_event(self, cut_in_chain, mults)
            head_land_event(self, self.land_heads(mults))
        raise RuntimeError("a base-game spin did not end: check the reel strips and the paytable")

    def triggered_feature(self):
        """The feature the final board of a base-game spin triggers (T6): "bonus", "super" or None."""
        if self.wincap_triggered:
            return None
        return rules.feature_for_scatters(self.count_special_symbols("scatter"))

    def feature_allowed(self) -> bool:
        """Only rounds of a criterion that asks for a feature may play one. A criterion may also fix which feature
        ("feature": "bonus" / "super") or the exact Scatter count on the final board ("final_scatters")."""
        conditions = self.get_current_distribution_conditions()
        if not conditions["force_freegame"]:
            return False
        required_feature = conditions.get("feature")
        if required_feature is not None and required_feature != self.triggered_feature():
            return False
        required = conditions.get("final_scatters")
        return required is None or required == self.count_special_symbols("scatter")

    def start_feature(self, feature: str) -> None:
        """Start the bonus: 10 free spins. Heads alive in the base game are not carried over (gap rule 4)."""
        self.record(
            {
                "kind": self.count_special_symbols("scatter"),
                "symbol": "scatter",
                "gametype": self.gametype,
                "feature": feature,
            }
        )
        self.tot_fs = rules.FREE_SPINS
        free_spin_trigger_event(self)
        if feature == "super":
            self.waiting_heads = [rules.SUPER_START_MULT] * rules.SUPER_START_HEADS
            heads_waiting_event(self, self.waiting_heads)
        else:
            self.waiting_heads = []

    def update_freespin(self) -> None:
        """Called before a new reveal during the free spins."""
        self.fs += 1
        update_freespin_event(self)
        self.win_manager.reset_spin_win()
        self.win_data = {}
        self.cut_this_spin = []

    def retrigger_freespins(self) -> None:
        """Scatters on the board after a free spin's chain add 5 spins (GDD 8, T6)."""
        added = rules.retrigger_spins(self.count_special_symbols("scatter"))
        if added:
            self.tot_fs += added
            free_spin_retrigger_event(self, added)

    def park_heads(self) -> None:
        """End of a free spin (GDD 4, 8; T4, T7): the heads still on the board keep their multipliers, the heads cut
        during the spin regrow, and all of them wait in the creature for the next free spin."""
        _, heads = self.board_grid()
        survivors = list(heads.values())
        regrown = []
        if self.cut_this_spin:
            plan = rules.spawn_plan(len(survivors), [mult for _, _, mult in self.cut_this_spin])
            regrown = [mult for group in plan for mult in group]
            head_regrow_event(self, self.cut_this_spin, regrown)
        self.cut_this_spin = []
        self.waiting_heads = sorted(survivors + regrown, reverse=True)
        heads_waiting_event(self, self.waiting_heads)
