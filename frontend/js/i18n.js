// Every text the player reads, in one place. English is complete; the `lang` URL parameter picks another table when
// one exists (none yet), otherwise English. Social mode (stake.us: `social=true` or the jurisdiction flag) replaces
// the words a social casino may not show (bet -> play, buy -> play, bonus buy -> bonus, pays -> wins).

const EN = {
  balance: 'BALANCE',
  bet: 'BET',
  win: 'WIN',
  buyBonus: 'BUY BONUS',
  ante: 'ANTE',
  anteSub: '2x bet · more heads',
  bonus: 'BONUS',
  superBonus: 'SUPER BONUS',
  buy: 'BUY',
  confirmTitle: 'BUY {mode}?',
  confirmText: '{price} will be taken from your balance.',
  confirm: 'CONFIRM',
  cancel: 'CANCEL',
  autoplay: 'AUTOPLAY',
  replayTitle: 'BET REPLAY',
  replayMode: 'Mode: {mode}',
  replayBet: 'Bet: {bet}',
  replaySpent: 'Cost: {cost}',
  replayStart: 'START REPLAY',
  rules: 'RULES',
  settings: 'SETTINGS',
  close: 'CLOSE',
  sfx: 'SOUND EFFECTS',
  music: 'MUSIC',
  turbo: 'TURBO SPIN',
  on: 'ON',
  off: 'OFF',
  ERR_IPB: 'Insufficient balance.',
  ERR_IS: 'Your session has expired. Please reload the game.',
  ERR_ATE: 'Your session has expired. Please reload the game.',
  ERR_GLE: 'Gambling limit reached.',
  ERR_LOC: 'The game is not available in your location.',
  ERR_VAL: 'The request was not accepted. Please try again.',
  ERR_MAINTENANCE: 'The game is under maintenance. Please try again later.',
  ERR_OTHER: 'Connection problem. Please try again.',
};

const SOCIAL = {
  bet: 'PLAY',
  buyBonus: 'BONUS',
  anteSub: '2x play · more heads',
  buy: 'PLAY',
  confirmTitle: 'PLAY {mode}?',
  confirmText: '{price} will be taken from your balance.',
  replayTitle: 'REPLAY',
  replayBet: 'Play: {bet}',
  ERR_GLE: 'Play limit reached.',
};

const TABLES = { en: EN };

const state = { table: EN, social: false };

export function setLanguage(lang, social) {
  state.table = TABLES[String(lang || 'en').slice(0, 2).toLowerCase()] || EN;
  state.social = Boolean(social);
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
}

export function isSocial() {
  return state.social;
}

/** Text by key, with {name} placeholders filled from `values`. */
export function t(key, values = {}) {
  const text = (state.social && SOCIAL[key]) || state.table[key] || EN[key] || key;
  return text.replace(/\{(\w+)\}/g, (_, name) => (values[name] !== undefined ? values[name] : ''));
}
