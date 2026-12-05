"""ONE FALLS, TWO RISE: overrides of the universal state functions."""

from game_executables import GameExecutables


class GameStateOverride(GameExecutables):
    """Overrides or extends functions of the universal state."""

    def reset_book(self):
        super().reset_book()
        # Multipliers of the heads that wait in the creature for the next free spin
        self.waiting_heads = []
        # Heads cut during the current free spin; they regrow at the end of the spin (GDD 4)
        self.cut_this_spin = []

    def assign_special_sym_function(self):
        # Heads are created with their multiplier when they land, never from a reel strip
        self.special_symbol_functions = {}

    def check_repeat(self):
        """Draw the round again unless it belongs to the criterion that is being generated."""
        if self.repeat is False:
            win_criteria = self.get_current_betmode_distributions().get_win_criteria()
            if win_criteria is not None and self.final_win != win_criteria:
                self.repeat = True

            if self.get_current_distribution_conditions()["force_freegame"] != self.triggered_freegame:
                self.repeat = True

            # Rounds that pay nothing belong to the "0" criterion
            if self.criteria == "basegame" and self.final_win == 0:
                self.repeat = True

            # A feature round in the books always pays something: a 0x bonus (about 2 % of bonuses with all weights
            # 1) is left out, so the zero-win weight never lands on a feature (a probability choice, not a mechanic)
            if self.get_current_distribution_conditions()["force_freegame"] and self.final_win == 0:
                self.repeat = True

        self.repeat_count += 1
        self.check_current_repeat_count()
