# ONE FALLS, TWO RISE — book events

Every round in the books is a list of events. The frontend replays a round from its events alone.

- **Amounts** are integers in hundredths of the base bet: `20` = 0.2x, `5000000` = 50,000x. Every amount is a
  multiple of 10 (0.1x steps, GDD T10).
- **Positions**: `reel` 0–5 from the left, `row` 1–5 from the top. Rows are padded by +1: row 0 and row 6 are the
  padding symbols just above and below the board (`reveal` sends 7 symbols per reel).
- **Heads** (the Head Wild, symbol `W` in the SDK) are never on a reel strip. They only appear through `headLand`, so
  the frontend keeps the head positions and multipliers itself: a head stays in its cell until `headCut` removes it,
  or the spin ends.

## Order of events

Base spin (and the first spin of a bought feature):

```
reveal
[headWake → headLand]                                  the creature wakes (1 or 2 x2 heads)
( winInfo → [headCut] → tumbleBoard )*                 one tumble chain: pay, cut, explode, drop
( headRegrow → headLand → ( winInfo → [headCut] → tumbleBoard )* )*
                                                       chain over and heads were cut: they regrow and land at once;
                                                       if the new heads win, a new chain runs (GDD 4)
[setWin] → setTotalWin                                 setWin only when the spin won
[freeSpinTrigger → free spins…]                        4 Scatters = bonus, 5+ = super
[freeSpinEnd]
finalWin
```

Each free spin:

```
updateFreeSpin → reveal
[headLand]                                             the heads that waited in the creature land again
[headWake → headLand]                                  always on the first free spin of a bonus (GDD 8); never on
                                                       the super's first spin (it already has 3 heads)
( winInfo → [headCut] → tumbleBoard )*                 one chain; cut heads do not regrow during the spin
[setWin] → setTotalWin
[freeSpinRetrigger]                                    3+ Scatters: +5 spins
[headRegrow] → headsWaiting                            cut heads regrow at the end of the spin and wait with the
                                                       survivors for the next spin
```

Max win: as soon as the round reaches 50,000x, `wincap` is sent and the round ends (`setTotalWin`, `freeSpinEnd` if in
free spins, `finalWin` with 5000000).

## Standard SDK events

### reveal
A new board (base spin or free spin). `board[reel]` holds 7 symbols top to bottom (padding, 5 board rows, padding).
Scatters carry `"scatter": true`. `gameType` is `basegame` or `freegame`. `anticipation[reel]` > 0 marks reels that
spin longer while a feature could still trigger.

```json
{"index": 0, "type": "reveal", "board": [[{"name": "L1"}, {"name": "L1"}, {"name": "L4"}, {"name": "L4"},
 {"name": "S", "scatter": true}, {"name": "L1"}, {"name": "L1"}], "… 5 more reels …"],
 "paddingPositions": [72, 77, 75, 97, 91, 23], "gameType": "basegame", "anticipation": [0, 0, 0, 0, 0, 1]}
```

### winInfo
The wins of one step of a chain. One entry per paying symbol (ways pay, GDD 1). `positions` are all cells of that win,
symbols and heads. `meta.ways` is the number of ways; `win` counts every way through heads with the sum of their
multipliers (T2); `meta.winWithoutMult` is the same win with every head counted x1. Both are rounded up to 0.1x (T10).
`totalWin` is the sum of the step.

```json
{"index": 1, "type": "winInfo", "totalWin": 20, "wins": [{"symbol": "L4", "kind": 3, "win": 20,
 "positions": [{"reel": 0, "row": 2}, {"reel": 0, "row": 3}, {"reel": 1, "row": 2}, {"reel": 1, "row": 3},
 {"reel": 1, "row": 4}, {"reel": 2, "row": 2}, {"reel": 2, "row": 3}], "meta": {"ways": 12, "winWithoutMult": 20}}]}
```

### tumbleBoard
`explodingSymbols` are the emptied cells: winning symbols and cut heads. Heads that were not cut stay in their cells
(gap rule 2); the other symbols of a reel fall into the lowest free cells around them. `newSymbols[reel]` are the
symbols that drop in from the top of that reel, top to bottom.

```json
{"index": 2, "type": "tumbleBoard", "newSymbols": [[{"name": "H2"}, {"name": "H2"}],
 [{"name": "H3"}, {"name": "L4"}, {"name": "L4"}], [{"name": "L4"}, {"name": "H4"}], [], [], []],
 "explodingSymbols": [{"reel": 0, "row": 2}, {"reel": 0, "row": 3}, {"reel": 1, "row": 2}, "…"]}
```

### setWin
Win of the spin that just ended (sent only when it won). `winLevel` is the SDK's win-size tier for celebrations.

```json
{"index": 3, "type": "setWin", "amount": 20, "winLevel": 2}
```

### setTotalWin
Running total of the round after the spin.

```json
{"index": 4, "type": "setTotalWin", "amount": 20}
```

### freeSpinTrigger
A feature starts with `totalFs` free spins. The Scatter positions tell which feature: 4 = bonus, 5 or more = super.

```json
{"index": 5, "type": "freeSpinTrigger", "totalFs": 10,
 "positions": [{"reel": 0, "row": 4}, {"reel": 2, "row": 3}, {"reel": 4, "row": 4}, {"reel": 5, "row": 4}]}
```

### updateFreeSpin
Free spin `amount` of `total` starts.

```json
{"index": 6, "type": "updateFreeSpin", "amount": 1, "total": 10}
```

### freeSpinRetrigger
3 or more Scatters on the board after a free spin's chain: `added` spins, `total` spins in the feature now.

```json
{"index": 60, "type": "freeSpinRetrigger", "added": 5, "total": 15}
```

### freeSpinEnd
The feature is over; `amount` is what the free spins paid.

```json
{"index": 99, "type": "freeSpinEnd", "amount": 19810, "winLevel": 7}
```

### wincap
The round reached the max win (50,000x) and ends now.

```json
{"index": 100, "type": "wincap", "amount": 5000000}
```

### finalWin
Total win of the round. Always the last event.

```json
{"index": 100, "type": "finalWin", "amount": 19830}
```

## Custom events (game_events.py)

### headWake
The creature wakes and sends `count` heads (1 or 2, fewer if the 3-head limit is near). The next event is `headLand`.

```json
{"index": 8, "type": "headWake", "count": 2}
```

### headLand
Heads land on the board, replacing the symbol in their cells (never on a Scatter or another head, gap rule 3). Sent
after `headWake` (new x2 heads), after `headRegrow` in the base game, and at the start of a free spin for the heads
that waited (`headsWaiting` of the previous spin).

```json
{"index": 9, "type": "headLand", "heads": [{"reel": 3, "row": 3, "mult": 2}, {"reel": 0, "row": 1, "mult": 2}]}
```

### headCut
Heads that were part of a paying way are cut (GDD 4), in processing order (reel 0 to 5, row 1 to 5). They leave the
board with the next `tumbleBoard`.

```json
{"index": 16, "type": "headCut", "heads": [{"reel": 1, "row": 3, "mult": 2}, {"reel": 3, "row": 2, "mult": 2}]}
```

### headRegrow
The heads cut during a chain (base game) or during a free spin regrow from the neck: `from` lists the cut heads,
`mults` the multipliers of the new heads in the same order. Each cut head becomes two heads at double its multiplier,
or one head at double when the 3-head limit is reached, never above x64 (GDD 4, 6, T4). In the base game a
`headLand` with the new positions follows; in free spins `headsWaiting` follows.

```json
{"index": 20, "type": "headRegrow", "from": [{"reel": 1, "row": 3, "mult": 2}, {"reel": 3, "row": 2, "mult": 2}],
 "mults": [4, 4, 4]}
```

### headsWaiting
End of a free spin: every head that waits in the creature for the next spin, survivors and regrown heads, highest
multiplier first. They land with the next spin's `headLand`.

```json
{"index": 11, "type": "headsWaiting", "mults": [2, 2]}
```

The super bonus starts with `headsWaiting` `[4, 4, 4]` right after `freeSpinTrigger` (GDD 9).
