// HTML UI: balance, bet, win, spin, bet buttons, turbo, autoplay, buy panel, ante, replay panel, messages.
// The #ui-stage box is scaled with the scene's transform (layout.js).

import { formatMoney } from './format.js';
import { currentLayout } from './layout.js';

const $ = (id) => document.getElementById(id);

export class UI {
  constructor(actions) {
    this.actions = actions; // {spin, betDown, betUp, toggleTurbo, toggleAnte, openBuy, buy(mode), autoplay(n), stopAuto}
    this.currency = 'USD';
    this.stage = $('ui-stage');
    // images used as CSS backgrounds load when first shown: fetch them now, so the buy panel never opens blank
    for (const f of ['bonus/buy_card_bonus', 'bonus/buy_card_super', 'bonus/bonus_end_panel', 'ui/plate_info', 'ui/plate_wide_thin']) {
      new Image().src = `assets/img/${f}.webp`;
    }
    this.fit();
    window.addEventListener('resize', () => this.fit());

    $('btn-spin').addEventListener('click', () => actions.spin());
    $('btn-minus').addEventListener('click', () => actions.betDown());
    $('btn-plus').addEventListener('click', () => actions.betUp());
    $('btn-turbo').addEventListener('click', () => actions.toggleTurbo());
    $('btn-ante').addEventListener('click', () => actions.toggleAnte());
    $('btn-buy').addEventListener('click', () => this.showBuy(true));
    $('buy-close').addEventListener('click', () => this.showBuy(false));
    $('btn-menu').addEventListener('click', () => this.message('Rules and settings arrive in a later build.'));
    for (const button of document.querySelectorAll('.card-buy[data-mode]')) {
      button.addEventListener('click', () => {
        this.showBuy(false);
        actions.buy(button.dataset.mode);
      });
    }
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
      if (e.code === 'Space' && !e.repeat && $('buy-panel').hidden && $('replay-panel').hidden) {
        e.preventDefault();
        actions.spin();
      }
    });
  }

  fit() {
    const layout = currentLayout();
    this.stage.className = layout.orientation + (layout.small ? ' small' : '');
    this.stage.style.height = `${layout.frame.h}px`;
    this.stage.style.setProperty('--ui-shift', `${layout.uiShift}px`);
    this.stage.style.setProperty('--board-shift', `${layout.boardShift}px`);
    this.stage.style.transform = `translate(${layout.offsetX}px, ${layout.offsetY}px) scale(${layout.scale})`;
  }

  setBalance(micro) {
    $('val-balance').textContent = formatMoney(micro, this.currency);
  }

  setBet(micro) {
    $('val-bet').textContent = formatMoney(micro, this.currency);
  }

  setWin(micro) {
    $('val-win').textContent = micro > 0 ? formatMoney(micro, this.currency) : '-';
  }

  setTotalWin(micro) {
    this.setWin(micro);
  }

  setPrices(bonusMicro, superMicro) {
    $('price-bonus').textContent = formatMoney(bonusMicro, this.currency);
    $('price-super').textContent = formatMoney(superMicro, this.currency);
  }

  setTurbo(on, available = true) {
    $('btn-turbo').setAttribute('aria-pressed', String(on));
    $('btn-turbo').hidden = !available;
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
    for (const id of ['btn-minus', 'btn-plus', 'btn-buy', 'btn-ante']) $(id).disabled = busy;
    $('btn-spin').disabled = busy && !this.autoRunning;
  }

  showBuy(show) {
    $('buy-panel').hidden = !show;
  }

  showReplay({ mode, bet, cost, spent }, onStart) {
    $('replay-mode').textContent = `Mode: ${mode}`;
    $('replay-bet').textContent = `Base bet: ${bet} · cost x${cost}`;
    $('replay-spent').textContent = `Spent: ${spent}`;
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
    this.toastTimer = setTimeout(() => { toast.hidden = true; }, seconds * 1000);
  }

  loading(text) {
    $('load-text').textContent = text;
  }

  loaded() {
    $('loading').classList.add('done');
  }
}
