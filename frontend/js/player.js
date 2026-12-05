// Plays one round from its book events (docs/EVENTS.md), in order, on the scene and the UI.
// The board model follows every event; the scene only animates what the model says.

import { Board } from './board.js';
import { winAmount } from './format.js';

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
    this.totalWin = 0; // hundredths of the base bet
    this.freeSpins = { active: false, current: 0, total: 0, feature: null };
    this.lastCut = [];
    await this.scene.roundStart?.({ mode });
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
        await run(s.showWins(event.wins, this.board, this.money(event.totalWin)));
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
        await run(s.wake(event.count));
        break;
      }
      case 'headLand': {
        this.board.landHeads(event.heads);
        await run(s.landHeads(event.heads, this.board));
        break;
      }
      case 'headRegrow': {
        await run(s.regrow(event.from, event.mults, this.freeSpins.active));
        break;
      }
      case 'headsWaiting': {
        await run(s.setWaiting(event.mults));
        break;
      }
      case 'setWin': {
        if (!quiet) this.ui.setWin(this.money(event.amount));
        await run(s.spinWin?.(this.money(event.amount), event.winLevel));
        break;
      }
      case 'setTotalWin': {
        this.totalWin = event.amount;
        if (!quiet) this.ui.setTotalWin(this.money(event.amount));
        break;
      }
      case 'freeSpinTrigger': {
        const feature = event.positions.length >= 5 ? 'super' : 'bonus';
        this.freeSpins = { active: true, current: 0, total: event.totalFs, feature };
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
        await run(s.freeSpinEnd(this.money(event.amount), this.freeSpins.feature));
        this.freeSpins.active = false;
        break;
      }
      case 'wincap': {
        await run(s.wincap(this.money(event.amount)));
        break;
      }
      case 'finalWin': {
        this.totalWin = event.amount;
        if (!quiet) this.ui.setTotalWin(this.money(event.amount));
        await run(s.finalWin?.(this.money(event.amount), event.amount));
        break;
      }
      default:
        // unknown events are ignored so newer books never break the game
        break;
    }
  }
}
