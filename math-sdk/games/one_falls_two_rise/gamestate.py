from game_override import GameStateOverride


class GameState(GameStateOverride):
    """Gamestate for a single round: a base-game spin and, when it triggers one, the bonus."""

    def run_spin(self, sim: int, simulation_seed=None):
        self.reset_seed(sim)
        self.repeat = True
        while self.repeat:
            self.reset_book()
            self.draw_board()
            self.wake_creature()
            self.play_chain()
            self.set_end_tumble_event()
            self.win_manager.update_gametype_wins(self.gametype)

            feature = self.triggered_feature()
            if feature is not None:
                if self.feature_allowed():
                    self.start_feature(feature)
                    self.run_freespin()
                else:
                    self.repeat = True  # this round belongs to another criterion

            self.evaluate_finalwin()
            self.check_repeat()

        self.imprint_wins()

    def run_freespin(self):
        self.reset_fs_spin()
        # The round ends at once when it reaches the max win (T8), so the remaining spins are not played
        while self.fs < self.tot_fs and not self.wincap_triggered:
            self.update_freespin()
            self.draw_board()
            self.land_waiting_heads()
            self.wake_creature()
            self.play_chain()
            self.set_end_tumble_event()
            self.win_manager.update_gametype_wins(self.gametype)

            if not self.wincap_triggered:
                self.retrigger_freespins()
                self.park_heads()

        self.end_freespin()
