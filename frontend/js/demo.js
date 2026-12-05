// Demo mode: no RGS. Plays books exported from the published math (frontend/demo/books_<mode>.json.gz), drawn with the
// lookup-table weights, so a demo session behaves like the real game. Same interface as RGS in rgs.js.

import { MICRO, winAmount } from './format.js';

export const MODE_COST = { base: 1, ante: 2, bonus: 200, super: 400 };

const DEMO_LEVELS = [0.1, 0.2, 0.4, 0.6, 0.8, 1, 2, 4, 6, 8, 10, 20, 40, 60, 80, 100].map((v) => Math.round(v * MICRO));

/** demo/index.json says how the books are stored: "gz" in the repository, "json" in test builds. */
async function loadBooks(base, mode) {
  const index = await fetch(`${base}index.json`).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  if (index.format === 'json') {
    const plain = await fetch(`${base}books_${mode}.json`);
    if (!plain.ok) throw new Error(`demo books missing for ${mode}`);
    return plain.json();
  }
  const response = await fetch(`${base}books_${mode}.json.gz`);
  if (!response.ok) throw new Error(`demo books missing for ${mode}`);
  if (typeof DecompressionStream === 'undefined') throw new Error('This browser cannot open the demo books.');
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(stream).text());
}

export class DemoRGS {
  constructor(params, baseUrl = 'demo/') {
    this.params = params;
    this.baseUrl = baseUrl;
    this.live = false;
    this.balanceMicro = 1000 * MICRO;
    this.currency = params.currency || 'USD';
    this.books = {};
    this.openRound = null;
  }

  async books_(mode) {
    if (!this.books[mode]) this.books[mode] = await loadBooks(this.baseUrl, mode);
    return this.books[mode];
  }

  wallet() {
    return { amount: this.balanceMicro, currency: this.currency };
  }

  async authenticate() {
    return {
      balance: this.wallet(),
      config: {
        minBet: DEMO_LEVELS[0],
        maxBet: DEMO_LEVELS[DEMO_LEVELS.length - 1],
        stepBet: 100000,
        defaultBetLevel: MICRO,
        betLevels: DEMO_LEVELS,
        jurisdiction: { socialCasino: this.params.social, disabledTurbo: false },
      },
      round: null,
    };
  }

  async balance() {
    return { balance: this.wallet() };
  }

  async play(amount, mode) {
    if (this.openRound) throw Object.assign(new Error('round open'), { code: 'ERR_VAL' });
    const key = mode.toLowerCase();
    const cost = Math.round(amount * MODE_COST[key]);
    if (cost > this.balanceMicro) throw Object.assign(new Error('balance'), { code: 'ERR_IPB' });
    const data = await this.books_(key);
    let pool = data.random;
    const force = this.params.demoForce;
    if (force && data.special && data.special[force] && data.special[force].length) pool = data.special[force];
    const book = pool[Math.floor(Math.random() * pool.length)];
    this.balanceMicro -= cost;
    const payout = winAmount(amount, book.payoutMultiplier);
    const round = {
      betID: `demo-${Date.now()}`,
      amount,
      mode: key.toUpperCase(),
      payoutMultiplier: book.payoutMultiplier,
      payout,
      active: payout > 0,
      state: book.events,
    };
    this.openRound = round.active ? round : null;
    return { balance: this.wallet(), round };
  }

  async endRound() {
    if (this.openRound) {
      this.balanceMicro += this.openRound.payout;
      this.openRound = null;
    }
    return { balance: this.wallet() };
  }

  async event() {
    return null;
  }
}
