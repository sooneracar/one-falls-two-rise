"""Checks on the optimised lookup tables (PHASE-1-MATH §8; GDD 11, 12; T10). Skipped until run.py has written them to
library/publish_files (they are build output, not in git)."""

import os

import pytest

PUBLISH = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "library", "publish_files")
MODES = {"base": 1.0, "ante": 2.0, "bonus": 200.0, "super": 400.0}
MAX_WIN_HUNDREDTHS = 5_000_000  # 50,000x


def read_lookup_table(mode):
    path = os.path.join(PUBLISH, f"lookUpTable_{mode}_0.csv")
    if not os.path.exists(path):
        pytest.skip("no lookup table yet: run games/one_falls_two_rise/run.py first")
    rows = []
    with open(path, encoding="UTF-8") as file:
        for line in file:
            _, weight, payout = line.strip().split(",")
            rows.append((int(weight), int(payout)))
    return rows


@pytest.mark.parametrize("mode", MODES)
def test_gdd11_every_mode_returns_96_50_percent(mode):
    rows = read_lookup_table(mode)
    rtp = sum(weight * payout for weight, payout in rows) / sum(weight for weight, _ in rows) / 100 / MODES[mode]
    assert 0.9645 <= rtp <= 0.9655, f"{mode}: RTP {rtp:.4%}"


@pytest.mark.parametrize("mode", MODES)
def test_gdd12_the_max_win_is_reachable_in_every_mode_and_never_exceeded(mode):
    rows = read_lookup_table(mode)
    assert any(weight > 0 and payout == MAX_WIN_HUNDREDTHS for weight, payout in rows)
    assert max(payout for weight, payout in rows if weight > 0) == MAX_WIN_HUNDREDTHS


@pytest.mark.parametrize("mode", MODES)
def test_t10_every_payout_is_a_multiple_of_0_1x(mode):
    rows = read_lookup_table(mode)
    assert all(payout % 10 == 0 for _, payout in rows)
