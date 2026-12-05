"""Report of the optimised lookup tables (library/publish_files): the numbers of the Phase 1 report, per mode.

For every mode: RTP, hit rate, feature frequency (bonus / super, base and ante), average feature win, max win 1 in N,
standard deviation and the 7 Studio risk checks, computed with the SDK's own functions (utils.rgs_verification).

    env/bin/python games/one_falls_two_rise/tools/lut_report.py        (from math-sdk/, after run.py)
"""

import json
import os
import sys

from utils.rgs_verification import (
    RISK_CHECKS,
    get_lut_statistics,
    get_max_base_bet,
    get_risk_failures,
    verify_lookup_format,
    verify_submission_limits,
)

GAME_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIBRARY = os.path.join(GAME_DIR, "library")
MODES = [("base", 1.0), ("ante", 2.0), ("bonus", 200.0), ("super", 400.0)]


def feature_books(mode: str) -> dict:
    """Book id -> 'bonus' / 'super', from the force records written while simulating."""
    with open(os.path.join(LIBRARY, "forces", f"force_record_{mode}.json"), encoding="UTF-8") as file:
        records = json.load(file)
    features = {}
    for record in records:
        search = {item["name"]: item["value"] for item in record["search"]}
        if search.get("symbol") == "scatter" and "feature" in search:
            for book_id in record["bookIds"]:
                features[book_id] = search["feature"]
    return features


def read_lut(mode: str) -> list:
    rows = []
    with open(os.path.join(LIBRARY, "publish_files", f"lookUpTable_{mode}_0.csv"), encoding="UTF-8") as file:
        for line in file:
            book_id, weight, payout = line.strip().split(",")
            rows.append((int(book_id), int(weight), int(payout) / 100))
    return rows


def one_in(probability: float) -> str:
    return f"1 / {1 / probability:,.0f}" if probability > 0 else "-"


def mode_numbers(mode: str, cost: float) -> dict:
    rows = read_lut(mode)
    features = feature_books(mode)
    total = sum(weight for _, weight, _ in rows)
    numbers = {
        "mode": mode,
        "cost": cost,
        "rtp": sum(weight * win for _, weight, win in rows) / total / cost,
        "hit_rate": sum(weight for _, weight, win in rows if win > 0) / total,
        "max_win": max(win for _, weight, win in rows if weight > 0),
    }
    numbers["p_max_win"] = sum(weight for _, weight, win in rows if win >= numbers["max_win"]) / total
    for feature in ("bonus", "super"):
        # max-win rounds are counted apart (they reach 50,000x through a super bonus)
        chosen = [(weight, win) for book_id, weight, win in rows if features.get(book_id) == feature and win < 50_000]
        weight_sum = sum(weight for weight, _ in chosen)
        win_sum = sum(weight * win for weight, win in chosen)
        numbers[f"p_{feature}"] = weight_sum / total
        numbers[f"avg_{feature}"] = win_sum / weight_sum if weight_sum else 0.0
    no_feature = [(weight, win) for book_id, weight, win in rows if book_id not in features]
    numbers["base_game_rtp"] = sum(weight * win for weight, win in no_feature) / total / cost
    lut_file = os.path.join(LIBRARY, "publish_files", f"lookUpTable_{mode}_0.csv")
    win_dist, lut_payouts, weights_range, min_win, max_win = verify_lookup_format(lut_file)
    stats = get_lut_statistics(mode, win_dist, cost, lut_payouts, weights_range, min_win, max_win, len(lut_payouts))
    stats.name = mode
    numbers["stats"] = stats
    numbers["std"] = stats.std
    numbers["failures"] = get_risk_failures(stats)
    return numbers


def main(modes):
    results = [mode_numbers(mode, cost) for mode, cost in MODES if mode in modes]
    for r in results:
        s = r["stats"]
        print(
            f"[{r['mode']}] cost {r['cost']:g}x  RTP {r['rtp']:.4%}  hit {r['hit_rate']:.2%}  "
            f"bonus {one_in(r['p_bonus'])} (avg {r['avg_bonus']:.1f}x)  super {one_in(r['p_super'])} "
            f"(avg {r['avg_super']:.1f}x)  max win {r['max_win']:,.0f}x {one_in(r['p_max_win'])}  "
            f"base-game RTP {r['base_game_rtp']:.4f}"
        )
        print(
            f"    std/cost {s.std:.2f}  CVaR(0.1%)/cost {s.cvar:.1f} abs {s.cvar_abs:,.0f}  ETL40 {s.norm_etl40:.3f}  "
            f"ETL10k {s.norm_etl10k:.3f}  sum {s.sum_etl:.3f} abs {s.sum_etl_abs:,.1f}  P>=5k {s.prob5k:.3%}  "
            f"P>=10k {s.prob10k:.3%}  P>=25k {s.prob25k:.4%}  P>=50k {s.prob50k:.5%}  m2m {s.m2m:.2f}"
        )
        passed = len(RISK_CHECKS) - len(r["failures"])
        print(f"    risk checks: {passed} of {len(RISK_CHECKS)} pass {r['failures'] or ''}")
    if len(results) == len(MODES):
        stats = [r["stats"] for r in results]
        issues = verify_submission_limits(stats)
        failed = [check for check in RISK_CHECKS if any(check in get_risk_failures(s) for s in stats)]
        print(f"submission issues: {issues or 'none'}; failed checks: {failed or 'none'}; "
              f"max base bet ${get_max_base_bet(stats, len(failed)):,.0f}")


if __name__ == "__main__":
    main(sys.argv[1:] or [mode for mode, _ in MODES])
