// Board model: what is on the 6x5 board at every moment of a round, built only from the book events
// (docs/EVENTS.md). Same rules as math-sdk/games/one_falls_two_rise/tools/verify_books.py:
// rows in events are padded by +1, a tumble keeps surviving heads in place (T5), the old top padding symbol enters
// the board last and newSymbols[reel][0] becomes the new padding.

export const REELS = 6;
export const ROWS = 5;
export const HEAD = 'W';
export const SCATTER = 'S';

export class Board {
  constructor() {
    this.cells = Array.from({ length: REELS }, () => Array(ROWS).fill(null)); // {name, mult?}
    this.pad = Array(REELS).fill(null);
    this.padBottom = Array(REELS).fill(null);
  }

  reveal(event) {
    event.board.forEach((reel, r) => {
      this.pad[r] = reel[0].name;
      this.padBottom[r] = reel[ROWS + 1] ? reel[ROWS + 1].name : null;
      for (let row = 0; row < ROWS; row += 1) this.cells[r][row] = { name: reel[row + 1].name };
    });
  }

  get(reel, row) {
    return this.cells[reel][row];
  }

  snapshot() {
    return { cells: this.cells.map((col) => col.map((c) => ({ ...c }))), pad: [...this.pad], padBottom: [...this.padBottom] };
  }

  restore(snap) {
    this.cells = snap.cells.map((col) => col.map((c) => ({ ...c })));
    this.pad = [...snap.pad];
    this.padBottom = [...snap.padBottom];
  }

  heads() {
    const out = [];
    for (let r = 0; r < REELS; r += 1)
      for (let row = 0; row < ROWS; row += 1)
        if (this.cells[r][row].name === HEAD) out.push({ reel: r, row, mult: this.cells[r][row].mult });
    return out;
  }

  /** heads: [{reel, row (padded), mult}] */
  landHeads(heads) {
    for (const h of heads) {
      const cell = this.cells[h.reel][h.row - 1];
      if (cell.name === HEAD || cell.name === SCATTER) throw new Error(`head on ${cell.name} at ${h.reel},${h.row}`);
      this.cells[h.reel][h.row - 1] = { name: HEAD, mult: h.mult };
    }
  }

  /**
   * Apply a tumbleBoard event. Returns per reel the moves the scene animates:
   * {reel, removed: [rows], fixed: [rows], falls: [{from, to}], enters: [{row, name, fromAbove}]}.
   */
  tumble(event) {
    const removedByReel = new Map();
    for (const cell of event.explodingSymbols) {
      if (!removedByReel.has(cell.reel)) removedByReel.set(cell.reel, new Set());
      removedByReel.get(cell.reel).add(cell.row - 1);
    }
    const moves = [];
    for (const [reel, removed] of removedByReel) {
      const column = this.cells[reel];
      const fixed = [];
      for (let row = 0; row < ROWS; row += 1) if (column[row].name === HEAD && !removed.has(row)) fixed.push(row);
      const survivors = [];
      for (let row = 0; row < ROWS; row += 1) if (!removed.has(row) && !fixed.includes(row)) survivors.push(row);
      const incoming = event.newSymbols[reel] || [];
      const entering = incoming.slice(1).map((s) => s.name).concat([this.pad[reel]]);
      if (entering.length !== removed.size) throw new Error(`reel ${reel}: ${removed.size} removed, ${entering.length} enter`);
      const freeRows = [];
      for (let row = 0; row < ROWS; row += 1) if (!fixed.includes(row)) freeRows.push(row);
      // free rows top to bottom are filled by: entering symbols (top), then the survivors in their order (bottom)
      const newColumn = column.slice();
      const falls = [];
      const enters = [];
      freeRows.forEach((row, i) => {
        if (i < entering.length) {
          newColumn[row] = { name: entering[i] };
          enters.push({ row, name: entering[i], slot: i - entering.length }); // slot < 0: starts above the board
        } else {
          const from = survivors[i - entering.length];
          newColumn[row] = column[from];
          if (from !== row) falls.push({ from, to: row });
        }
      });
      this.cells[reel] = newColumn;
      this.pad[reel] = incoming[0] ? incoming[0].name : this.pad[reel];
      moves.push({ reel, removed: [...removed].sort((a, b) => a - b), fixed, falls, enters });
    }
    return moves;
  }

  scatterCount() {
    let n = 0;
    for (let r = 0; r < REELS; r += 1) for (let row = 0; row < ROWS; row += 1) if (this.cells[r][row].name === SCATTER) n += 1;
    return n;
  }
}
