// Game flow: connect (RGS, demo or replay), resume an open round, spin, buy, autoplay. One round at a time.

import { RGS, readParams, roundEvents, errorText, fetchReplay } from './rgs.js';
import { DemoRGS, MODE_COST } from './demo.js';
import { Player } from './player.js';
import { Scene } from './scene.js';
import { UI } from './ui.js';
import { MICRO, formatMoney } from './format.js';
import { sound } from './sound.js';
import { setLanguage } from './i18n.js';

const params = readParams();
const scene = new Scene();
const state = {
  busy: false,
  bet: MICRO,
  levels: [MICRO],
  ante: false,
  turbo: false,
  autoLeft: 0,
  balance: 0,
  currency: 'USD',
};

const ui = new UI({
  spin: () => {
    if (state.autoLeft > 0) stopAuto();
    else if (state.busy) scene.skip(); // Space during a round: a count-up or a feature card jumps to its end
    else spin('base');
  },
  betDown: () => changeBet(-1),
  betUp: () => changeBet(+1),
  toggleTurbo: () => setTurbo(!state.turbo),
  toggleAnte: () => {
    state.ante = !state.ante;
    ui.setAnte(state.ante);
    showBet();
  },
  buy: (mode) => spin(mode),
  toggleSound: () => {
    sound.setEnabled(!sound.enabled);
    ui.setSound(sound.enabled);
  },
  setSfx: (on) => {
    sound.setSfx(on);
    ui.setSettings({ sfx: on });
  },
  setMusic: (on) => {
    sound.setMusic(on);
    ui.setSettings({ music: on });
  },
  autoplay: (n) => startAuto(n),
  stopAuto: () => stopAuto(),
});

let rgs;
const player = new Player(scene, ui, { onEvent: (index) => rgs && rgs.event && rgs.live && rgs.event(index) });

function setTurbo(on) {
  state.turbo = on;
  scene.speed = on ? 0.4 : 1;
  ui.setTurbo(on, state.turboAllowed !== false);
  ui.setSettings({ turbo: on, turboAvailable: state.turboAllowed !== false });
}

function spinMode(mode) {
  return mode === 'base' && state.ante ? 'ante' : mode;
}

function showBet() {
  ui.setBet(state.bet * MODE_COST[spinMode('base')]);
  ui.setPrices(state.bet * MODE_COST.bonus, state.bet * MODE_COST.super);
  ui.setBuyBet(state.bet);
  ui.setBaseBet(state.bet);
  const i = state.levels.indexOf(state.bet);
  ui.setBetLimits(i <= 0, i >= state.levels.length - 1);
}

function changeBet(step) {
  if (state.busy) return;
  const i = state.levels.indexOf(state.bet);
  const next = state.levels[Math.max(0, Math.min(state.levels.length - 1, (i < 0 ? 0 : i) + step))];
  state.bet = next;
  showBet();
}

function setBalance(balance) {
  if (!balance) return;
  state.balance = balance.amount;
  state.currency = balance.currency || state.currency;
  ui.currency = scene.currency = state.currency;
  ui.setBalance(state.balance);
}

async function playRound(round, bet, mode) {
  const events = roundEvents(round);
  ui.setWin(0);
  await player.play(events, { bet, mode, startAt: 0 });
  if (round.active) {
    const end = await rgs.endRound();
    setBalance(end.balance);
  }
}

async function spin(mode) {
  if (state.busy) return; // never a second bet while a round is open
  const real = spinMode(mode);
  const cost = state.bet * MODE_COST[real];
  if (cost > state.balance) {
    ui.message(errorText('ERR_IPB'));
    stopAuto();
    return;
  }
  state.busy = true;
  ui.lock(true);
  if (mode === 'base') sound.play('s01'); // a bought feature has its own confirm sound (ui.js)
  const started = performance.now();
  try {
    const response = await rgs.play(state.bet, real.toUpperCase());
    setBalance(response.balance);
    await playRound(response.round, state.bet, real);
    // some jurisdictions set a minimum time per round
    const left = (state.minRound || 0) - (performance.now() - started);
    if (left > 0) await new Promise((r) => setTimeout(r, left));
  } catch (err) {
    ui.message(errorText(err.code));
    stopAuto();
  } finally {
    state.busy = false;
    ui.lock(false);
  }
  if (state.autoLeft > 0) {
    state.autoLeft -= 1;
    ui.setAuto(state.autoLeft);
    if (state.autoLeft > 0) setTimeout(() => spin('base'), 250);
  }
}

function startAuto(n) {
  if (state.busy) return;
  state.autoLeft = n;
  ui.setAuto(n);
  spin('base');
}

function stopAuto() {
  state.autoLeft = 0;
  ui.setAuto(0);
}

async function startReplay() {
  const replay = await fetchReplay(params);
  const mode = (params.mode || 'base').toLowerCase();
  const cost = replay.costMultiplier || MODE_COST[mode] || 1;
  const currency = params.currency || (params.social ? 'XSC' : 'USD');
  const bet = params.amount || MICRO; // default 1 USD / 1 SC
  ui.currency = scene.currency = currency;
  ui.setBet(bet * cost);
  ui.lock(true);
  const run = async () => {
    await player.play(replay.events, { bet, mode });
    ui.replayDone(run);
  };
  ui.showReplay(
    { mode: mode.toUpperCase(), bet: formatMoney(bet, currency), cost, spent: formatMoney(bet * cost, currency) },
    run,
  );
}

async function boot() {
  setLanguage(params.lang, params.social);
  sound.prepare(); // a touch while the game loads already unlocks audio
  ui.loading('LOADING');
  scene.onLayout = (layout) => ui.fit(layout);
  window.addEventListener('resize', () => { if (!scene.app) ui.fit(); });
  sound.init(); // music loads while the scene loads: it can already play on the start screen
  ui.progress(0);
  await scene.init(document.getElementById('game'), (k) => ui.progress(k));
  ui.progress(1);
  await new Promise((r) => setTimeout(r, 300)); // the full bar is seen for a moment
  // browsers start sound only after a touch: unless they already allow it, one tap here starts the music, which then
  // plays on the start screen and on into the game without a break
  if (!params.replay && !sound.running()) await ui.tapToContinue();
  ui.loaded();
  if (!params.replay) await ui.splash(); // start screen; its tap also lets the music start
  if (params.replay) {
    try {
      await startReplay();
    } catch (err) {
      ui.message(err.message || 'Replay not available.', 8);
    }
    return;
  }
  // the offline demo runs only on a local dev server; a launch without a session elsewhere shows the connection error
  const local = ['localhost', '127.0.0.1', ''].includes(location.hostname);
  rgs = params.sessionID && params.rgsUrl ? new RGS(params) : local ? new DemoRGS(params) : new RGS(params);
  try {
    const auth = await rgs.authenticate();
    setBalance(auth.balance);
    const config = auth.config || {};
    if (Array.isArray(config.betLevels) && config.betLevels.length) state.levels = config.betLevels.slice().sort((a, b) => a - b);
    state.bet = state.levels.includes(config.defaultBetLevel) ? config.defaultBetLevel : state.levels[0];
    const jurisdiction = config.jurisdiction || {};
    state.social = Boolean(jurisdiction.socialCasino || params.social);
    setLanguage(params.lang, state.social);
    state.turboAllowed = !jurisdiction.disabledTurbo;
    state.minRound = Number(jurisdiction.minimumRoundDuration) || 0;
    ui.setJurisdiction({ autoplay: !jurisdiction.disabledAutoplay, buy: !jurisdiction.disabledBuyFeature, space: !jurisdiction.disabledSpacebar });
    setTurbo(false);
    showBet();
    // an unfinished round is played out and ended first, at its own bet
    if (auth.round && auth.round.active) {
      state.busy = true;
      ui.lock(true);
      const mode = String(auth.round.mode || 'base').toLowerCase();
      if (auth.round.amount) {
        // the open round's bet stays selected for the next spins
        state.bet = auth.round.amount;
        if (!state.levels.includes(state.bet)) state.levels = [...state.levels, state.bet].sort((a, b) => a - b);
        showBet();
      }
      await playRound(auth.round, state.bet, mode);
      state.busy = false;
      ui.lock(false);
    }
  } catch (err) {
    // no RGS: the game stays locked with the error shown, it never plays on as if connected
    state.busy = true;
    ui.lock(true);
    ui.message(errorText(err.code), 0);
  }
}

boot();
