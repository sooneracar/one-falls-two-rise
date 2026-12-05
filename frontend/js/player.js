// Plays one round from its book events (docs/EVENTS.md), in order, on the scene and the UI.
// The board model follows every event; the scene only animates what the model says.

import { Board } from './board.js';
import { winAmount } from './format.js';

const MODE_COST = { base: 1, ante: 2, bonus: 200, super: 400 };
const MAX_WIN = 5_000_000; // hundredths of the base bet (50,000x)

export class Player {
  /**
   * scene: animation target (scene.js, or a stub in tests); ui: {setWin(micro), setTotalWin(micro), message(text)}.
   * hooks.onEvent(index) is called after each event (used to save progress with /bet/event).
   */
  constructor(scene, ui, hooks = {}) {
    this.scene = scene;
    this.ui = ui;
    this.hooks = hooks;
    this.board = new Board();
  }

  async play(events, { bet, mode, startAt = 0 }) {
    this.bet = bet;
    this.mode = mode;
    this.cost = bet * (MODE_COST[mode] || 1); // what the round cost, in millionths
    this.totalWin = 0; // hundredths of the base bet
    this.liveWin = 0; // running win shown while the round plays (wins of every tumble step)
    this.hadFeature = false;
    this.freeSpins = { active: false, current: 0, total: 0, feature: null };
    this.lastCut = [];
    this.pendingWake = false;
    await this.scene.roundStart?.({ mode, cost: this.cost });
    for (let i = 0; i < events.length; i += 1) {
      const event = events[i];
      const skipAnimation = i < startAt; // resumed round: rebuild state silently up to the saved event
      await this.handle(event, skipAnimation);
      if (!skipAnimation) this.hooks.onEvent?.(event.index ?? i);
    }
    await this.scene.roundEnd?.();
    return this.totalWin;
  }

  money(hundredths) {
    return winAmount(this.bet, hundredths);
  }

  async handle(event, quiet) {
    const s = this.scene;
    const run = (promise) => (quiet ? undefined : promise);
    switch (event.type) {
      case 'reveal': {
        this.board.reveal(event);
        if (event.gameType === 'freegame' && !this.freeSpins.active) this.freeSpins.active = true;
        await run(s.reveal(this.board, { freeSpin: event.gameType === 'freegame', anticipation: event.anticipation }));
        break;
      }
      case 'winInfo': {
        this.liveWin = Math.min(this.liveWin + event.totalWin, MAX_WIN);
        if (!quiet) this.ui.setWin(this.money(this.liveWin));
        // the same wins with every head counted x1: the scene shows the heads' multipliers being applied
        const plain = event.wins.reduce((sum, w) => sum + (w.meta && w.meta.winWithoutMult !== undefined ? w.meta.winWithoutMult : w.win), 0);
        await run(s.showWins(event.wins, this.board, this.money(event.totalWin), this.money(Math.min(plain, event.totalWin))));
        break;
      }
      case 'headCut': {
        this.lastCut = event.heads;
        await run(s.cutHeads(event.heads));
        break;
      }
      case 'tumbleBoard': {
        const moves = this.board.tumble(event);
        await run(s.tumble(moves, this.board));
        break;
      }
      case 'headWake': {
        this.pendingWake = true;
        await run(s.wake(event.count));
        break;
      }
      case 'headLand': {
        // new heads after a wake come straight from the creature; every other landing takes the tags waiting in
        // the creature (regrown heads in the base game, the waiting heads at the start of a free spin)
        const fromTray = !this.pendingWake;
        this.pendingWake = false;
        this.board.landHeads(event.heads);
        await run(s.landHeads(event.heads, this.board, { fromTray }));
        break;
      }
      case 'headRegrow': {
        await run(s.regrow(event.from, event.mults, this.freeSpins.active));
        break;
      }
      case 'headsWaiting': {
        // before the first free spin (super bonus): the heads arrive with the feature
        await run(s.setWaiting(event.mults, { start: this.freeSpins.current === 0 }));
        break;
      }
      case 'setWin': {
        await run(s.spinWin?.(this.money(event.amount), event.winLevel));
        break;
      }
      case 'setTotalWin': {
        this.totalWin = event.amount;
        this.liveWin = event.amount;
        if (!quiet) this.ui.setTotalWin(this.money(event.amount));
        break;
      }
      case 'freeSpinTrigger': {
        const feature = event.positions.length >= 5 ? 'super' : 'bonus';
        this.freeSpins = { active: true, current: 0, total: event.totalFs, feature };
        this.hadFeature = true;
        this.baseBoard = this.board.snapshot(); // shown again when the feature ends
        await run(s.freeSpinTrigger(event.positions, feature, event.totalFs));
        break;
      }
      case 'updateFreeSpin': {
        this.freeSpins.current = event.amount;
        this.freeSpins.total = event.total;
        await run(s.freeSpinCounter(event.amount, event.total));
        break;
      }
      case 'freeSpinRetrigger': {
        this.freeSpins.total = event.total;
        await run(s.retrigger(event.added, event.total));
        break;
      }
      case 'freeSpinEnd': {
        await run(s.freeSpinEnd(this.money(event.amount), this.freeSpins.feature, this.money(event.amount) / this.cost));
        this.freeSpins.active = false;
        // back to the base game: the board of the spin that triggered the feature (heads stay in the feature)
        if (this.baseBoard) this.board.restore(this.baseBoard);
        if (!quiet) s.showBaseBoard?.(this.board);
        break;
      }
      case 'wincap': {
        await run(s.wincap(this.money(event.amount)));
        break;
      }
      case 'finalWin': {
        this.totalWin = event.amount;
        if (!quiet) this.ui.setTotalWin(this.money(event.amount));
        // a feature already showed its own end panel: no second celebration for the same money
        if (!this.hadFeature) await run(s.finalWin?.(this.money(event.amount), this.money(event.amount) / this.cost, event.amount));
        break;
      }
      default:
        // unknown events are ignored so newer books never break the game
        break;
    }
  }
}
