"""ONE FALLS, TWO RISE: simulate the books, optimise the lookup tables, analyse and check them for Studio.

Run from math-sdk/ (sim counts are optional):

    env/bin/python games/one_falls_two_rise/run.py --base 20000 --ante 20000 --bonus 5000 --super 5000

Pipeline: run_sims -> generate_configs -> lookup-table weights -> analysis -> format and risk checks
(utils.rgs_verification.execute_all_tests). Output: games/one_falls_two_rise/library/ (publish_files = upload set).

Weights: "natural" (default, tools/natural_weights.py) keeps every book's simulated chance inside its criterion and
tilts it just enough to hit the targets of game_optimization.py; "optimizer" runs the SDK's Rust optimiser on the same
targets instead (it reshapes the win distribution inside each criterion).
"""

import argparse

from gamestate import GameState
from game_config import GameConfig
from game_optimization import OptimizationSetup
from optimization_program.run_script import OptimizationExecution
from tools.natural_weights import main as write_natural_weights
from utils.game_analytics.run_analysis import create_stat_sheet
from utils.rgs_verification import execute_all_tests
from src.state.run_sims import create_books
from src.write_data.write_configs import generate_configs

MODES = ["base", "ante", "bonus", "super"]


def parse_args():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--base", type=int, default=20_000, help="base-game books")
    parser.add_argument("--ante", type=int, default=20_000, help="ante-mode books")
    parser.add_argument("--bonus", type=int, default=5_000, help="bonus-buy books")
    parser.add_argument("--super", type=int, default=5_000, help="super-bonus-buy books")
    parser.add_argument("--threads", type=int, default=2, help="Python simulation processes")
    parser.add_argument("--rust-threads", type=int, default=2, help="optimiser threads")
    parser.add_argument("--skip-sims", action="store_true", help="reuse the books already in library/")
    parser.add_argument("--weights", choices=["natural", "optimizer"], default="natural", help="how to weight the books")
    parser.add_argument("--skip-weights", action="store_true", help="keep the lookup tables already in publish_files")
    parser.add_argument("--skip-analysis", action="store_true")
    parser.add_argument("--skip-checks", action="store_true")
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    num_sim_args = {mode: getattr(args, mode) for mode in MODES}
    batching_size = 50_000
    compression = True
    profiling = False

    config = GameConfig()
    gamestate = GameState(config)
    OptimizationSetup(config)

    if not args.skip_sims:
        create_books(gamestate, config, num_sim_args, batching_size, args.threads, compression, profiling)

    generate_configs(gamestate)

    if not args.skip_weights:
        if args.weights == "optimizer":
            OptimizationExecution().run_all_modes(config, MODES, args.rust_threads)
        else:
            write_natural_weights(write=True)
        generate_configs(gamestate)

    if not args.skip_analysis:
        create_stat_sheet(gamestate, custom_keys=[{"symbol": "scatter"}])

    if not args.skip_checks:
        execute_all_tests(config)
