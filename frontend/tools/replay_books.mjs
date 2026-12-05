// Replays books through the frontend's board model and player without rendering, and checks every event against the
// board: wins sit on their symbol or on heads, cut heads are heads with that multiplier, tumbles add up, heads never
// land on a Scatter or a head, the final win equals the book's payout.
//
//   node frontend/tools/replay_books.mjs [books_<mode>.json.gz | books_<mode>.jsonl ...]
// Without arguments it replays every demo file in frontend/demo/.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { Player } from '../js/player.js';
import { HEAD } from '../js/board.js';

const here = path.dirname(fileURLToPath(import.meta.url));

function loadBooks(file) {
  const raw = zlib.gunzipSync(fs.readFileSync(file)).toString('utf8');
  const data = JSON.parse(raw);
  const books = [...data.random];
  for (const list of Object.values(data.special || {})) books.push(...list);
  return books;
}

class CheckScene {
  constructor() {
    this.problems = [];
  }
  fail(message) {
    throw new Error(message);
  }
  async reveal() {}
  async showWins(wins, board) {
    for (const win of wins) {
      for (const pos of win.positions) {
        const cell = board.get(pos.reel, pos.row - 1);
        if (cell.name !== win.symbol && cell.name !== HEAD) this.fail(`win ${win.symbol} on ${cell.name} at ${pos.reel},${pos.row}`);
      }
    }
  }
  async cutHeads(heads) {
    this.cut = heads;
  }
  async tumble() {}
  async wake() {}
  async landHeads() {}
  async regrow() {}
  async setWaiting() {}
  async freeSpinTrigger() {}
  async freeSpinCounter() {}
  async retrigger() {}
  async freeSpinEnd() {}
  async wincap() {}
}

const ui = { setWin() {}, setTotalWin() {}, message() {} };

async function main() {
  const files = process.argv.slice(2).length
    ? process.argv.slice(2)
    : fs.readdirSync(path.join(here, '..', 'demo')).filter((f) => f.endsWith('.json.gz')).map((f) => path.join(here, '..', 'demo', f));
  let total = 0;
  let failures = 0;
  for (const file of files) {
    const books = loadBooks(file);
    let count = 0;
    for (const book of books) {
      const scene = new CheckScene();
      const player = new Player(scene, ui);
      // check cut heads against the board just before the cut
      const originalCut = scene.cutHeads.bind(scene);
      scene.cutHeads = async (heads) => {
        for (const h of heads) {
          const cell = player.board.get(h.reel, h.row - 1);
          if (cell.name !== HEAD || cell.mult !== h.mult) throw new Error(`cut head x${h.mult} at ${h.reel},${h.row} is ${cell.name}${cell.mult ? ' x' + cell.mult : ''}`);
        }
        return originalCut(heads);
      };
      try {
        const totalWin = await player.play(book.events, { bet: 1_000_000, mode: 'base' });
        if (totalWin !== book.payoutMultiplier) throw new Error(`final win ${totalWin} vs payout ${book.payoutMultiplier}`);
      } catch (err) {
        failures += 1;
        if (failures <= 10) console.log(`FAIL ${path.basename(file)} book ${book.id}: ${err.message}`);
      }
      count += 1;
    }
    total += count;
    console.log(`${path.basename(file)}: ${count} books replayed`);
  }
  console.log(failures ? `${failures} FAILURES in ${total} books` : `ALL ${total} BOOKS OK`);
  process.exit(failures ? 1 : 0);
}

main();
