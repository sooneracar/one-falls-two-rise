"""ONE FALLS, TWO RISE: targets for the Rust optimiser (one entry per bet mode).

Every mode returns 96.5 % (GDD 11). Each mode is split into criteria ("fences"); the optimiser gives every win amount
inside a fence a weight so that the fence hits its RTP and hit rate. The fence values follow the natural game, measured
with tools/natural_stats.py (books with all weights 1, and 200,000 unforced base and ante spins). Bonus and super
have their own fences, so a super triggered in the base game keeps the value of a bought super.

- base: bonus (4 Scatters) 1 in 470 spins, mean 218.5x; super (5+ Scatters) 1 in 6,700, mean 388.4x (both natural
  means, 0x features left out; 470 : 6,700 keeps the natural ratio of 4 to 5+ Scatters, about 14 : 1); base-game wins
  (with and without the creature) on 1 spin in 3.68 (natural 27.2 %) with the rest of the RTP: 0.432 (natural
  0.43-0.48, heavy tail from the creature); the max win 0.01 (1 in 5 million spins).
- ante (2x cost, only the wake chance is higher): the same bonus and super frequencies and values (half the RTP share
  of the 2x cost); base-game wins on 1 spin in 3.38 (natural 29.6 %) return 0.694 of the cost (4.7x per win); the max
  win 0.01 (1 in 2.5 million spins).
- bonus (200x) / super (400x) buy: the free spins return 0.96 of the cost (natural mean 214.5x / 385.1x), the max win
  0.005 (1 in 50,000 bonus buys, 1 in 25,000 super buys).

Volatility (T9: as high as possible while every mode passes Studio's risk checks): the max win gets 1 % of the RTP in
base and ante, 0.5 % in the buy modes; this roughly doubles the base-game standard deviation and keeps every risk measure
well inside its limit.
"""

from optimization_program.optimization_config import (
    ConstructScaling,
    ConstructParameters,
    ConstructConditions,
    verify_optimization_input,
)

RTP = 0.965
WINCAP_RTP = {"base": 0.01, "ante": 0.01, "bonus": 0.005, "super": 0.005}  # share of the cost returned by 50,000x
BONUS_HIT_RATE, BONUS_AVG_WIN = 470, 218.5  # base and ante: 1 in N spins, mean win in base bets
SUPER_HIT_RATE, SUPER_AVG_WIN = 6700, 388.4
BASE_HIT_RATE = 3.68  # base-game wins (no feature): 1 in N base spins
ANTE_HIT_RATE = 3.38  # same in the ante mode (the creature wakes more often)


def spin_mode_parameters():
    return ConstructParameters(
        num_show=5000,
        num_per_fence=10000,
        min_m2m=4,
        max_m2m=8,
        pmb_rtp=1.0,
        sim_trials=5000,
        test_spins=[50, 100, 200],
        test_weights=[0.3, 0.4, 0.3],
        score_type="rtp",
    ).return_dict()


def buy_mode_parameters():
    return ConstructParameters(
        num_show=5000,
        num_per_fence=10000,
        min_m2m=1,
        max_m2m=10,
        pmb_rtp=1.0,
        sim_trials=5000,
        test_spins=[10, 20, 50],
        test_weights=[0.6, 0.2, 0.2],
        score_type="rtp",
    ).return_dict()


class OptimizationSetup:
    """Game specific optimisation setup: amends game_config.opt_params."""

    def __init__(self, game_config):
        self.game_config = game_config
        wincap = game_config.wincap
        cost = {mode.get_name(): mode.get_cost() for mode in game_config.bet_modes}

        def spin_mode(name):
            super_rtp = round(SUPER_AVG_WIN / SUPER_HIT_RATE / cost[name], 5)
            bonus_rtp = round(BONUS_AVG_WIN / BONUS_HIT_RATE / cost[name], 5)
            base_rtp = round(RTP - WINCAP_RTP[name] - super_rtp - bonus_rtp, 5)
            hit_rate = BASE_HIT_RATE if name == "base" else ANTE_HIT_RATE
            return {
                "conditions": {
                    "wincap": ConstructConditions(
                        rtp=WINCAP_RTP[name], av_win=wincap, search_conditions=wincap
                    ).return_dict(),
                    "superfreegame": ConstructConditions(
                        rtp=super_rtp, hr=SUPER_HIT_RATE, search_conditions={"feature": "super"}
                    ).return_dict(),
                    "freegame": ConstructConditions(
                        rtp=bonus_rtp, hr=BONUS_HIT_RATE, search_conditions={"feature": "bonus"}
                    ).return_dict(),
                    "0": ConstructConditions(rtp=0, av_win=0, search_conditions=0).return_dict(),
                    "basegame": ConstructConditions(hr=hit_rate, rtp=base_rtp).return_dict(),
                },
                "scaling": ConstructScaling([]).return_dict(),
                "parameters": spin_mode_parameters(),
            }

        def buy_mode(name):
            return {
                "conditions": {
                    "wincap": ConstructConditions(
                        rtp=WINCAP_RTP[name], av_win=wincap, search_conditions=wincap
                    ).return_dict(),
                    "freegame": ConstructConditions(rtp=round(RTP - WINCAP_RTP[name], 5), hr="x").return_dict(),
                },
                "scaling": ConstructScaling([]).return_dict(),
                "parameters": buy_mode_parameters(),
            }

        self.game_config.opt_params = {
            "base": spin_mode("base"),
            "ante": spin_mode("ante"),
            "bonus": buy_mode("bonus"),
            "super": buy_mode("super"),
        }

        verify_optimization_input(self.game_config, self.game_config.opt_params)
