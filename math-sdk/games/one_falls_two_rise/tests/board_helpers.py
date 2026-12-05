"""Shared helpers for the rule tests."""

from rules import HEAD, PAYING_SYMBOLS

NUM_REELS = 6
NUM_ROWS = 5

_BASE_PAY = {"H1": 1.0, "H2": 0.8, "H3": 0.6, "H4": 0.5, "L1": 0.4, "L2": 0.3, "L3": 0.2, "L4": 0.1}
_KIND_FACTOR = {3: 1, 4: 2, 5: 5, 6: 10}

# A simple paytable for the rule tests (the real one lives in game_config.py).
TEST_PAYTABLE = {
    (kind, symbol): round(_BASE_PAY[symbol] * factor, 2)
    for symbol in PAYING_SYMBOLS
    for kind, factor in _KIND_FACTOR.items()
}


def parse_board(text: str):
    """Build ``(grid, heads)`` from five text rows of six tokens.

    A head is written ``W<mult>`` (``W4`` is a Head Wild with multiplier 4). ``S`` (Scatter) is a handy filler
    because it never pays.
    """
    rows = [line.split() for line in text.strip().splitlines()]
    assert len(rows) == NUM_ROWS and all(len(row) == NUM_REELS for row in rows), "board must be 5 rows x 6 reels"
    grid = [[None] * NUM_ROWS for _ in range(NUM_REELS)]
    heads = {}
    for row, tokens in enumerate(rows):
        for reel, token in enumerate(tokens):
            if token.startswith(HEAD):
                grid[reel][row] = HEAD
                heads[(reel, row)] = int(token[1:])
            else:
                grid[reel][row] = token
    return grid, heads
