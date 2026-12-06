// HTML UI: balance, bet, win, spin, bet buttons, turbo, autoplay, buy panel, ante, replay panel, messages.
// The #ui-stage box is scaled with the scene's transform (layout.js).

import { formatMoney } from './format.js';
import { currentLayout } from './layout.js';
import { sound } from './sound.js';
import { t, isSocial } from './i18n.js';
import { rulesHtml } from './rules.js';

const $ = (id) => document.getElementById(id);
const gsap = window.gsap;

/** Counts a money field up to its new value (a drop, like a bet taken from the balance, is shown at once). */
function countField(el, box, micro, currency, emptyText) {
  gsap.killTweensOf(box);
  const show = (v) => {
    el.textContent = v > 0 || !emptyText ? formatMoney(Math.round(v), currency) : emptyText;
  };
  if (micro <= box.v || box.v < 0) {
    box.v = micro;
    show(micro);
    return;
  }
  const duration = Math.min(1.2, 0.35 + 0.12 * Math.log10(1 + (micro - box.v) / 10000));
  gsap.to(box, { v: micro, duration, ease: 'power1.out', onUpdate: () => show(box.v), onComplete: () => show(micro) });
  el.classList.remove('bump');
  void el.offsetWidth; // restart the CSS animation
  el.classList.add('bump');
}

export class UI {
  constructor(actions) {
    this.actions = actions; // {spin, betDown, betUp, toggleTurbo, toggleAnte, openBuy, buy(mode), autoplay(n), stopAuto}
    this.currency = 'USD';
    this.stage = $('ui-stage');
    this.winBox = { v: 0 };
    this.balanceBox = { v: -1 };
    // images used as CSS backgrounds load when first shown: fetch them now, so the buy panel never opens blank
    for (const f of ['bonus/buy_card_bonus', 'bonus/buy_card_super', 'bonus/bonus_end_panel', 'ui/plate_info', 'ui/plate_wide_thin', 'ui/btn_sound_off']) {
      new Image().src = `assets/img/${f}.webp`;
    }
    this.fit(); // later fits come from the scene (main.js), which keeps the frame of a round until it ends

    // button sounds: a click, the buy cards their confirm sound; the spin sound comes with the spin (main.js)
    this.stage.addEventListener('click', (e) => {
      const button = e.target.closest('button');
      if (!button || button.disabled || button.id === 'btn-spin') return;
      sound.play(button.id === 'confirm-yes' ? 's19' : 's07');
    }, true);
    $('btn-sound').addEventListener('click', () => actions.toggleSound());
    $('btn-spin').addEventListener('click', () => actions.spin());
    $('btn-minus').addEventListener('click', () => actions.betDown());
    $('btn-plus').addEventListener('click', () => actions.betUp());
    $('btn-turbo').addEventListener('click', () => actions.toggleTurbo());
    $('btn-ante').addEventListener('click', () => actions.toggleAnte());
    $('btn-buy').addEventListener('click', () => this.showBuy(true));
    $('buy-minus').addEventListener('click', () => actions.betDown());
    $('buy-plus').addEventListener('click', () => actions.betUp());
    $('buy-close').addEventListener('click', () => this.showBuy(false));
    $('btn-menu').addEventListener('click', () => this.showInfo(true));
    $('info-close').addEventListener('click', () => this.showInfo(false));
    $('tab-rules').addEventListener('click', () => this.infoTab('rules'));
    $('tab-settings').addEventListener('click', () => this.infoTab('settings'));
    $('set-sfx').addEventListener('click', () => actions.setSfx(!this.pressed('set-sfx')));
    $('set-music').addEventListener('click', () => actions.setMusic(!this.pressed('set-music')));
    $('set-turbo').addEventListener('click', () => actions.toggleTurbo());
    // buying a feature always asks for confirmation (it costs 200x / 400x the bet)
    for (const button of document.querySelectorAll('.card-buy[data-mode]')) {
      button.addEventListener('click', () => this.confirmBuy(button.dataset.mode));
    }
    $('confirm-no').addEventListener('click', () => this.confirmBuy(null));
    $('confirm-yes').addEventListener('click', () => {
      const mode = this.pendingBuy;
      this.confirmBuy(null);
      this.showBuy(false);
      if (mode) actions.buy(mode);
    });
    $('btn-auto').addEventListener('click', () => {
      if (this.autoRunning) actions.stopAuto();
      else $('auto-menu').hidden = !$('auto-menu').hidden;
    });
    for (const button of document.querySelectorAll('#auto-menu button')) {
      button.addEventListener('click', () => {
        $('auto-menu').hidden = true;
        actions.autoplay(Number(button.dataset.n));
      });
    }
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' && !e.repeat && !this.spaceOff && $('buy-panel').hidden && $('replay-panel').hidden && $('info-panel').hidden && $('splash').hidden) {
        e.preventDefault();
        actions.spin();
      }
    });
  }

  fit(layout = currentLayout()) {
    this.stage.className = layout.orientation + (layout.small ? ' small' : '');
    this.stage.style.height = `${layout.frame.h}px`;
    this.stage.style.setProperty('--ui-shift', `${layout.uiShift}px`);
    this.stage.style.setProperty('--board-shift', `${layout.boardShift}px`);
    this.stage.style.transform = `translate(${layout.offsetX}px, ${layout.offsetY}px) scale(${layout.scale})`;
  }

  setBalance(micro) {
    countField($('val-balance'), this.balanceBox, micro, this.currency, '');
  }

  setBet(micro) {
    $('val-bet').textContent = formatMoney(micro, this.currency);
  }

  /** The base bet (rules values follow it). */
  setBaseBet(micro) {
    this.bet = micro;
  }

  setWin(micro) {
    countField($('val-win'), this.winBox, micro, this.currency, '-');
  }

  setTotalWin(micro) {
    this.setWin(micro);
  }

  /** Greys out the bet buttons at the lowest and highest bet level (main bar and buy panel). */
  setBetLimits(atMin, atMax) {
    this.betAtMin = atMin;
    this.betAtMax = atMax;
    $('buy-minus').disabled = atMin;
    $('buy-plus').disabled = atMax;
    if (!this.busy) {
      $('btn-minus').disabled = atMin;
      $('btn-plus').disabled = atMax;
    }
  }

  setBuyBet(micro) {
    $('buy-bet').textContent = formatMoney(micro, this.currency);
  }

  setPrices(bonusMicro, superMicro) {
    $('price-bonus').textContent = formatMoney(bonusMicro, this.currency);
    $('price-super').textContent = formatMoney(superMicro, this.currency);
  }

  setTurbo(on, available = true) {
    $('btn-turbo').setAttribute('aria-pressed', String(on));
    $('btn-turbo').hidden = !available;
  }

  setSound(on) {
    $('btn-sound').classList.toggle('muted', !on);
    $('btn-sound').setAttribute('aria-label', on ? 'Sound off' : 'Sound on');
  }

  setAnte(on) {
    $('btn-ante').setAttribute('aria-pressed', String(on));
  }

  setAuto(left) {
    this.autoRunning = left > 0;
    $('auto-left').textContent = left > 0 ? String(left) : '';
    $('btn-spin').classList.toggle('auto-on', left > 0);
  }

  lock(busy) {
    this.busy = busy;
    for (const id of ['btn-buy', 'btn-ante']) $(id).disabled = busy;
    $('btn-minus').disabled = busy || this.betAtMin;
    $('btn-plus').disabled = busy || this.betAtMax;
    $('btn-spin').disabled = busy && !this.autoRunning;
    document.body.classList.toggle('round-running', busy);
  }

  showBuy(show) {
    $('buy-panel').hidden = !show;
    if (!show) this.confirmBuy(null);
  }

  /** Second step of a buy: the price and CONFIRM / CANCEL (mode null closes it). */
  confirmBuy(mode) {
    this.pendingBuy = mode;
    $('buy-confirm').hidden = !mode;
    document.querySelector('#buy-panel .buy-wrap').hidden = Boolean(mode);
    if (!mode) return;
    const name = t(mode === 'super' ? 'superBonus' : 'bonus');
    $('confirm-title').textContent = t('confirmTitle', { mode: name });
    $('confirm-text').textContent = t('confirmText', { price: $(`price-${mode}`).textContent });
  }

  pressed(id) {
    return $(id).getAttribute('aria-pressed') === 'true';
  }

  setSettings({ sfx, music, turbo, turboAvailable }) {
    if (sfx !== undefined) $('set-sfx').setAttribute('aria-pressed', String(sfx));
    if (music !== undefined) $('set-music').setAttribute('aria-pressed', String(music));
    if (turbo !== undefined) $('set-turbo').setAttribute('aria-pressed', String(turbo));
    if (turboAvailable !== undefined) $('row-turbo').hidden = !turboAvailable;
  }

  /** Rules (values for the current bet) and settings. */
  showInfo(show) {
    $('info-panel').hidden = !show;
    if (show) {
      $('info-rules').innerHTML = rulesHtml({ bet: this.bet || 1000000, currency: this.currency, social: isSocial() });
      this.infoTab('rules');
    }
  }

  infoTab(name) {
    $('info-rules').hidden = name !== 'rules';
    $('info-settings').hidden = name !== 'settings';
    $('tab-rules').classList.toggle('on', name === 'rules');
    $('tab-settings').classList.toggle('on', name === 'settings');
    if (name === 'rules') $('info-rules').scrollTop = 0;
  }

  /** Features the jurisdiction turns off. */
  setJurisdiction({ autoplay = true, buy = true, space = true }) {
    $('btn-auto').hidden = !autoplay;
    $('btn-buy').hidden = !buy;
    this.spaceOff = !space;
  }

  showReplay({ mode, bet, cost, spent }, onStart) {
    $('replay-mode').textContent = t('replayMode', { mode });
    $('replay-bet').textContent = `${t('replayBet', { bet })} · x${cost}`;
    $('replay-spent').textContent = t('replaySpent', { cost: spent });
    $('replay-panel').hidden = false;
    $('replay-start').onclick = () => {
      $('replay-panel').hidden = true;
      onStart();
    };
  }

  replayDone(onAgain) {
    $('replay-start').textContent = 'PLAY AGAIN';
    $('replay-panel').hidden = false;
    $('replay-start').onclick = () => {
      $('replay-panel').hidden = true;
      onAgain();
    };
  }

  message(text, seconds = 3) {
    const toast = $('toast');
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(this.toastTimer);
    if (seconds > 0) this.toastTimer = setTimeout(() => { toast.hidden = true; }, seconds * 1000); // 0 keeps it shown
  }

  loading(text) {
    $('load-text').textContent = text;
  }

  /** Loading done: TAP TO CONTINUE on the loading screen. That touch lets the browser play sound, so the music is
   *  already on when the start screen opens. */
  tapToContinue() {
    return new Promise((resolve) => {
      const el = $('loading');
      $('load-text').textContent = t('tapGo');
      el.classList.add('tap');
      const go = (e) => {
        if (e.type === 'keydown' && e.code !== 'Space' && e.code !== 'Enter') return;
        e.preventDefault?.();
        el.removeEventListener('pointerdown', go);
        window.removeEventListener('keydown', go, true);
        el.classList.remove('tap');
        resolve();
      };
      el.addEventListener('pointerdown', go);
      window.addEventListener('keydown', go, true);
    });
  }

  /** Loading bar, 0..1. */
  progress(k) {
    const pct = Math.round(Math.max(0, Math.min(1, k)) * 100);
    $('load-fill').style.clipPath = `inset(0 ${100 - pct}% 0 0)`;
    $('load-text').textContent = `LOADING ${pct}%`;
  }

  /** Start screen: the game's three ideas and a start button; resolves when the player starts. */
  splash() {
    return new Promise((resolve) => {
      $('splash').hidden = false;
      const go = () => {
        window.removeEventListener('keydown', key, true);
        $('splash').classList.add('leaving');
        setTimeout(() => {
          $('splash').hidden = true;
          $('splash').classList.remove('leaving');
        }, 350);
        resolve();
      };
      const key = (e) => {
        if (e.code === 'Space' || e.code === 'Enter') {
          e.preventDefault();
          e.stopImmediatePropagation();
          go();
        }
      };
      window.addEventListener('keydown', key, true);
      $('splash-go').onclick = go;
    });
  }

  loaded() {
    $('loading').classList.add('done');
  }
}
