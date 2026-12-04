"""ONE FALLS, TWO RISE: game configuration (paytable, reel strips, tunable parameters and the four bet modes)."""

import os
from src.config.config import Config
from src.config.distributions import Distribution
from src.config.betmode import BetMode


class GameConfig(Config):
    """Load all game specific parameters and elements."""

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __init__(self):
        super().__init__()
        self.game_id = "one_falls_two_rise"
        self.game_name = "ONE FALLS, TWO RISE"
        self.provider_number = 0
        self.working_name = "ONE FALLS, TWO RISE (6x5 ways, tumble, cut-and-multiply head wilds)"
        self.wincap = 50000.0
        self.win_type = "ways"
        self.rtp = 0.965
        self.construct_paths()

        # Game dimensions: 6 reels x 5 rows = 15,625 ways
        self.num_reels = 6
        self.num_rows = [5] * self.num_reels

        # Paytable (GDD 4): kinds 3-6, H1 > H2 > H3 > H4 > L1 > L2 > L3 > L4. Every pay is a multiple of 0.1 so
        # that every round pays a multiple of 0.1x (Studio payout rule).
        self.paytable = {
            (3, "H1"): 0.5,
            (4, "H1"): 1.0,
            (5, "H1"): 3.0,
            (6, "H1"): 8.0,
            (3, "H2"): 0.4,
            (4, "H2"): 0.8,
            (5, "H2"): 2.0,
            (6, "H2"): 5.0,
            (3, "H3"): 0.3,
            (4, "H3"): 0.6,
            (5, "H3"): 1.5,
            (6, "H3"): 4.0,
            (3, "H4"): 0.3,
            (4, "H4"): 0.5,
            (5, "H4"): 1.0,
            (6, "H4"): 3.0,
            (3, "L1"): 0.2,
            (4, "L1"): 0.4,
            (5, "L1"): 0.8,
            (6, "L1"): 2.0,
            (3, "L2"): 0.2,
            (4, "L2"): 0.3,
            (5, "L2"): 0.6,
            (6, "L2"): 1.5,
            (3, "L3"): 0.1,
            (4, "L3"): 0.3,
            (5, "L3"): 0.5,
            (6, "L3"): 1.0,
            (3, "L4"): 0.1,
            (4, "L4"): 0.2,
            (5, "L4"): 0.4,
            (6, "L4"): 0.8,
        }

        self.include_padding = True
        # "W" is the Head Wild. Its multiplier is set when it lands; strips never contain it.
        self.special_symbols = {"wild": ["W"], "scatter": ["S"], "multiplier": ["W"]}

        # Scatters on the final board of a base-game spin: 4 -> bonus, 5 or more -> super bonus (T6), both with 10
        # free spins. In free spins, 3 or more add 5 spins. The game itself counts with rules.feature_for_scatters
        # and rules.retrigger_spins; these tables only tell the SDK from how many Scatters on a feature starts.
        board_cells = sum(self.num_rows)
        self.freespin_triggers = {
            self.basegame_type: {count: 10 for count in range(4, board_cells + 1)},
            self.freegame_type: {count: 5 for count in range(3, board_cells + 1)},
        }
        self.anticipation_triggers = {
            self.basegame_type: min(self.freespin_triggers[self.basegame_type].keys()) - 1,
            self.freegame_type: min(self.freespin_triggers[self.freegame_type].keys()) - 1,
        }

        # Tunable parameters of the creature (GDD 7, 10; T7)
        self.p_wake_base = 0.04  # chance that the creature wakes in a base-game spin
        self.p_wake_ante = 0.20  # same chance in the ante mode (higher, GDD 10)
        self.p_wake_fs = 0.30  # same chance in every free spin (higher than in the base game, gap rule 1)
        self.p_two_heads = 0.25  # share of wake-ups that land two heads instead of one

        # Reels
        reels = {"BR0": "BR0.csv", "FR0": "FR0.csv", "WCAP": "WCAP.csv"}
        self.reels = {}
        for r, f in reels.items():
            self.reels[r] = self.read_reels_csv(os.path.join(self.reels_path, f))

        self.padding_reels[self.basegame_type] = self.reels["BR0"]
        self.padding_reels[self.freegame_type] = self.reels["FR0"]

        plain_reels = {self.basegame_type: {"BR0": 1}, self.freegame_type: {"FR0": 1}}
        # The max-win books are drawn on a strip tilted towards H1 (the mechanics stay the same).
        wincap_reels = {self.basegame_type: {"BR0": 1}, self.freegame_type: {"FR0": 1, "WCAP": 5}}
        base_reels_only = {self.basegame_type: {"BR0": 1}}

        def spin_mode(name, cost, quotas):
            """Base and ante: normal spins, a feature may trigger on any spin."""
            return BetMode(
                name=name,
                cost=cost,
                rtp=self.rtp,
                max_win=self.wincap,
                auto_close_disabled=False,
                is_feature=True,
                is_buybonus=False,
                distributions=[
                    Distribution(
                        criteria="wincap",
                        quota=quotas["wincap"],
                        win_criteria=self.wincap,
                        conditions={
                            "reel_weights": wincap_reels,
                            "scatter_triggers": {5: 1},
                            "force_wincap": True,
                            "force_freegame": True,
                        },
                    ),
                    Distribution(
                        criteria="freegame",
                        quota=quotas["freegame"],
                        conditions={
                            "reel_weights": plain_reels,
                            "scatter_triggers": {4: 5, 5: 1},
                            "force_wincap": False,
                            "force_freegame": True,
                        },
                    ),
                    Distribution(
                        criteria="0",
                        quota=quotas["0"],
                        win_criteria=0.0,
                        conditions={
                            "reel_weights": base_reels_only,
                            "force_wincap": False,
                            "force_freegame": False,
                        },
                    ),
                    Distribution(
                        criteria="basegame",
                        quota=quotas["basegame"],
                        conditions={
                            "reel_weights": base_reels_only,
                            "force_wincap": False,
                            "force_freegame": False,
                        },
                    ),
                ],
            )

        def buy_mode(name, cost, scatters):
            """Bonus and super buy: the first spin is a normal spin forced to end with exactly 4 / 5 Scatters."""
            return BetMode(
                name=name,
                cost=cost,
                rtp=self.rtp,
                max_win=self.wincap,
                auto_close_disabled=False,
                is_feature=False,
                is_buybonus=True,
                distributions=[
                    Distribution(
                        criteria="wincap",
                        quota=0.001,
                        win_criteria=self.wincap,
                        conditions={
                            "reel_weights": wincap_reels,
                            "scatter_triggers": {scatters: 1},
                            "final_scatters": scatters,
                            "force_wincap": True,
                            "force_freegame": True,
                        },
                    ),
                    Distribution(
                        criteria="freegame",
                        quota=0.999,
                        conditions={
                            "reel_weights": plain_reels,
                            "scatter_triggers": {scatters: 1},
                            "final_scatters": scatters,
                            "force_wincap": False,
                            "force_freegame": True,
                        },
                    ),
                ],
            )

        self.bet_modes = [
            spin_mode("base", 1.0, {"wincap": 0.001, "freegame": 0.1, "0": 0.4, "basegame": 0.499}),
            spin_mode("ante", 2.0, {"wincap": 0.001, "freegame": 0.1, "0": 0.4, "basegame": 0.499}),
            buy_mode("bonus", 100, 4),
            buy_mode("super", 400, 5),
        ]
