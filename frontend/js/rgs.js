// Stake Engine RGS client (official spec: math-sdk/docs/rgs_docs/RGS.md) and bet replay.
// Same shape as the Aether Dial adapter (authenticate / play / end-round / replay) but with the real response formats:
// balance is {amount (millionths), currency}, the round's book events are in round.state.

export class RGSError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

/** Plain-language text for RGS error codes (Phase 5 translates it). */
export function errorText(code) {
  return {
    ERR_IPB: 'Insufficient balance.',
    ERR_IS: 'Your session has expired. Please reload the game.',
    ERR_ATE: 'Your session has expired. Please reload the game.',
    ERR_GLE: 'Gambling limit reached.',
    ERR_LOC: 'The game is not available in your location.',
    ERR_VAL: 'The request was not accepted. Please try again.',
    ERR_MAINTENANCE: 'The game is under maintenance. Please try again later.',
  }[code] || 'Connection problem. Please try again.';
}

function normaliseUrl(url) {
  if (!url) return null;
  const trimmed = url.replace(/\/+$/, '');
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export function readParams(search = window.location.search) {
  const p = new URLSearchParams(search);
  const flag = (name) => ['true', '1'].includes((p.get(name) || '').toLowerCase());
  return {
    sessionID: p.get('sessionID'),
    rgsUrl: normaliseUrl(p.get('rgs_url')),
    lang: p.get('lang') || 'en',
    device: p.get('device') || null,
    currency: p.get('currency') || null,
    social: flag('social'),
    replay: flag('replay'),
    game: p.get('game'),
    version: p.get('version'),
    mode: p.get('mode'),
    event: p.get('event'),
    amount: p.get('amount') ? Number(p.get('amount')) : null,
    demoForce: p.get('demo_force'),
  };
}

/** The book events of a round, wherever the response keeps them. */
export function roundEvents(round) {
  if (!round) return [];
  const state = round.state ?? round.events ?? round.book;
  if (Array.isArray(state)) return state;
  if (state && Array.isArray(state.events)) return state.events;
  return [];
}

export class RGS {
  constructor(params) {
    this.params = params;
    this.sessionID = params.sessionID;
    this.url = params.rgsUrl;
  }

  get live() {
    return Boolean(this.sessionID && this.url);
  }

  async post(path, body) {
    let response;
    try {
      response = await fetch(`${this.url}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (err) {
      throw new RGSError('ERR_NET', String(err));
    }
    let data = null;
    try {
      data = await response.json();
    } catch (err) {
      data = null;
    }
    if (!response.ok) {
      const code = (data && (data.error || data.code)) || (response.status >= 500 ? 'ERR_GEN' : 'ERR_VAL');
      throw new RGSError(code, data && data.message);
    }
    return data;
  }

  authenticate() {
    return this.post('/wallet/authenticate', { sessionID: this.sessionID, language: this.params.lang });
  }

  balance() {
    return this.post('/wallet/balance', { sessionID: this.sessionID });
  }

  /** amount = base bet in millionths; the RGS debits base bet x mode cost. */
  play(amount, mode) {
    return this.post('/wallet/play', { sessionID: this.sessionID, amount, mode });
  }

  endRound() {
    return this.post('/wallet/end-round', { sessionID: this.sessionID });
  }

  /** Save how far the round has been shown (resume after a disconnect). */
  event(index) {
    return this.post('/bet/event', { sessionID: this.sessionID, event: String(index) }).catch(() => null);
  }
}

/** Replay of a finished round: read-only, never calls the wallet. */
export async function fetchReplay(params) {
  const { rgsUrl, game, version, mode, event } = params;
  if (!rgsUrl || !game || !version || !mode || !event) throw new RGSError('ERR_VAL', 'Replay link is incomplete.');
  const path = [game, version, mode, event].map(encodeURIComponent).join('/');
  const response = await fetch(`${rgsUrl}/bet/replay/${path}`);
  if (!response.ok) throw new RGSError(response.status >= 500 ? 'ERR_GEN' : 'ERR_VAL', 'Replay not found.');
  const data = await response.json();
  const round = data.round || data;
  return {
    events: roundEvents(round),
    payoutMultiplier: round.payoutMultiplier ?? data.payoutMultiplier ?? null,
    costMultiplier: round.costMultiplier ?? data.costMultiplier ?? null,
  };
}
