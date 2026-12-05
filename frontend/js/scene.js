// PixiJS 8 scene: background, logo, the creature's eyes, the 6x5 board in its gold frame, symbols, heads with their
// multiplier tags, waiting heads, free-spin counter and banners. Every animation is a GSAP tween and returns a Promise;
// `speed` < 1 (turbo) shortens all of them. Raster art only (OFTR_assets_v1); Pixi Graphics is used for masks only.

import { Application, Assets, Container, Graphics, NineSliceSprite, Sprite, Text } from '../vendor/pixi.esm.js';
import { REELS, ROWS, HEAD, SCATTER } from './board.js';
import { currentLayout } from './layout.js';
import { formatMoney, formatMult } from './format.js';

const gsap = window.gsap;

const IMG = 'assets/img/';
const SYMBOL_FILES = {
  H1: 'symbols/h1_sword.webp',
  H2: 'symbols/h2_egg.webp',
  H3: 'symbols/h3_ruby.webp',
  H4: 'symbols/h4_chalice.webp',
  L1: 'symbols/l1_fang.webp',
  L2: 'symbols/l2_claw.webp',
  L3: 'symbols/l3_scale.webp',
  L4: 'symbols/l4_horn.webp',
  W: 'symbols/wild.webp',
  S: 'symbols/scatter.webp',
};
const OTHER_FILES = [
  'scene/bg_desktop.webp', 'scene/bg_desktop_bonus.webp', 'scene/bg_phone.webp', 'scene/bg_phone_bonus.webp',
  'scene/cell.webp', 'scene/frame.webp', 'creature/eyes.webp', 'creature/head_strike.webp', 'ui/logo.webp',
  'ui/tag_gold.webp', 'ui/ribbon_gold.webp', 'fx/gold_slash.webp', 'fx/p3_dust.webp', 'fx/p5_sparks.webp',
  'fx/p8_bloom.webp', 'bonus/bonus_intro.webp', 'bonus/super_intro.webp', 'bonus/bonus_end_panel.webp',
  'bonus/win_banner.webp',
];

const GOLD_TEXT = {
  fontFamily: 'Georgia, "Times New Roman", serif',
  fontWeight: '700',
  fill: '#ffe6a3',
  stroke: { color: '#3b2304', width: 6 },
  dropShadow: { color: '#000000', alpha: 0.75, blur: 6, distance: 3, angle: Math.PI / 2 },
};

export class Scene {
  constructor() {
    this.speed = 1;
    this.currency = 'USD';
    this.inFreeSpins = false;
  }

  async init(parent) {
    this.app = new Application();
    await this.app.init({
      resizeTo: window,
      backgroundAlpha: 0,
      antialias: true,
      autoDensity: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
    });
    parent.appendChild(this.app.canvas);
    const files = [...Object.values(SYMBOL_FILES), ...OTHER_FILES];
    const loaded = await Assets.load(files.map((f) => IMG + f));
    this.tex = {};
    for (const f of files) this.tex[f] = loaded[IMG + f];

    this.bg = new Sprite();
    this.game = new Container();
    this.app.stage.addChild(this.bg, this.game);
    this.layout = null;
    this.applyLayout(currentLayout());
    window.addEventListener('resize', () => this.applyLayout(currentLayout()));
  }

  t(file) {
    return this.tex[file];
  }

  // ---------------------------------------------------------------- layout

  applyLayout(layout) {
    const rebuild = !this.layout || this.layout.orientation !== layout.orientation || this.layout.frame.h !== layout.frame.h;
    this.layout = layout;
    this.updateBackground();
    this.game.scale.set(layout.scale);
    this.game.position.set(layout.offsetX, layout.offsetY);
    if (rebuild) this.build();
  }

  updateBackground() {
    const portrait = this.layout.orientation === 'portrait';
    const name = `scene/bg_${portrait ? 'phone' : 'desktop'}${this.inFreeSpins ? '_bonus' : ''}.webp`;
    this.bg.texture = this.t(name);
    const { width, height } = this.layout;
    const s = Math.max(width / this.bg.texture.width, height / this.bg.texture.height);
    this.bg.scale.set(s);
    this.bg.position.set((width - this.bg.texture.width * s) / 2, (height - this.bg.texture.height * s) / 2);
  }

  build() {
    const keep = this.boardState; // symbols to redraw after an orientation change
    this.game.removeChildren();
    const f = this.layout.frame;
    const b = f.board;
    this.cell = b.cell;
    this.gridX = b.x;
    this.gridY = b.y;
    this.gridW = b.cell * REELS;
    this.gridH = b.cell * ROWS;

    const logo = new Sprite(this.t('ui/logo.webp'));
    logo.scale.set(f.logo.w / logo.texture.width);
    logo.position.set(f.logo.x, f.logo.y);
    this.logo = logo;

    this.eyes = new Sprite(this.t('creature/eyes.webp'));
    this.eyes.anchor.set(0.5);
    this.eyesScale = f.eyes.w / this.eyes.texture.width;
    this.eyes.scale.set(this.eyesScale);
    this.eyes.position.set(f.eyes.cx, f.eyes.cy);
    this.eyes.alpha = 0.85;

    // frame: 9-slice, window edge 126 px inside the texture, drawn so the window sits 36 px around the grid
    const pad = 36;
    const k = pad / 126;
    const frame = new NineSliceSprite({ texture: this.t('scene/frame.webp'), leftWidth: 170, topHeight: 170, rightWidth: 170, bottomHeight: 170 });
    frame.width = (this.gridW + 2 * pad) / k;
    frame.height = (this.gridH + 2 * pad) / k;
    frame.scale.set(k);
    frame.position.set(this.gridX - pad, this.gridY - pad);

    const tiles = new Container();
    for (let r = 0; r < REELS; r += 1) {
      for (let row = 0; row < ROWS; row += 1) {
        const tile = new Sprite(this.t('scene/cell.webp'));
        tile.width = this.cell - 2;
        tile.height = this.cell - 2;
        tile.position.set(this.gridX + r * this.cell + 1, this.gridY + row * this.cell + 1);
        tile.alpha = 0.9;
        tiles.addChild(tile);
      }
    }

    this.symbols = new Container();
    const mask = new Graphics().rect(this.gridX, this.gridY, this.gridW, this.gridH).fill(0xffffff);
    this.symbols.mask = mask;

    this.fx = new Container();
    this.waiting = new Container();
    this.counter = this.makeCounter(f.counter);
    this.overlay = new Container();

    this.game.addChild(logo, this.eyes, tiles, this.symbols, mask, frame, this.fx, this.waiting, this.counter, this.overlay);
    this.cells = Array.from({ length: REELS }, () => Array(ROWS).fill(null));
    this.counter.visible = this.inFreeSpins;
    this.logo.visible = !(this.inFreeSpins && f.counter.hidesLogo);
    if (keep) this.drawBoard(keep, false);
    else this.drawIdle();
    if (this.waitingMults) this.drawWaiting(this.waitingMults);
  }

  makeCounter(spec) {
    const c = new Container();
    const ribbon = new Sprite(this.t('ui/ribbon_gold.webp'));
    ribbon.anchor.set(0.5);
    ribbon.scale.set(spec.w / ribbon.texture.width);
    const text = new Text({ text: 'FREE SPINS', style: { ...GOLD_TEXT, fontSize: 40, fill: '#2a1700', stroke: { color: '#ffe9b0', width: 2 }, dropShadow: false } });
    text.anchor.set(0.5);
    c.addChild(ribbon, text);
    c.position.set(spec.cx, spec.cy);
    c.label = text;
    return c;
  }

  // ---------------------------------------------------------------- helpers

  pos(reel, row) {
    return { x: this.gridX + (reel + 0.5) * this.cell, y: this.gridY + (row + 0.5) * this.cell };
  }

  tween(target, vars) {
    return new Promise((resolve) => {
      gsap.to(target, { ...vars, duration: (vars.duration ?? 0.3) * this.speed, onComplete: resolve });
    });
  }

  wait(seconds) {
    return new Promise((resolve) => setTimeout(resolve, seconds * 1000 * this.speed));
  }

  makeSymbol(cell) {
    const c = new Container();
    const sprite = new Sprite(this.t(SYMBOL_FILES[cell.name]));
    sprite.anchor.set(0.5);
    const size = this.cell * (cell.name === HEAD || cell.name === SCATTER ? 0.92 : 0.84);
    sprite.scale.set(size / sprite.texture.width);
    c.addChild(sprite);
    if (cell.name === HEAD) c.addChild(this.makeTag(cell.mult, this.cell));
    c.symbolName = cell.name;
    return c;
  }

  makeTag(mult, cellSize) {
    const tag = new Container();
    const plate = new Sprite(this.t('ui/tag_gold.webp'));
    plate.anchor.set(0.5);
    plate.scale.set((cellSize * 0.62) / plate.texture.width);
    const text = new Text({ text: formatMult(mult), style: { ...GOLD_TEXT, fontSize: cellSize * 0.24, fill: '#2a1700', stroke: { color: '#fff1c2', width: 2 }, dropShadow: false } });
    text.anchor.set(0.5);
    tag.addChild(plate, text);
    tag.position.set(0, cellSize * 0.33);
    return tag;
  }

  place(reel, row, cell) {
    const old = this.cells[reel][row];
    if (old) old.destroy({ children: true });
    const s = this.makeSymbol(cell);
    const p = this.pos(reel, row);
    s.position.set(p.x, p.y);
    this.symbols.addChild(s);
    this.cells[reel][row] = s;
    return s;
  }

  drawBoard(board, animate) {
    this.boardState = board;
    const drops = [];
    for (let r = 0; r < REELS; r += 1) {
      for (let row = 0; row < ROWS; row += 1) {
        const s = this.place(r, row, board.get(r, row));
        if (animate) {
          const y = s.y;
          s.y = y - this.gridH - this.cell;
          drops.push(this.tween(s, { y, duration: 0.32, delay: (r * 0.05 + (ROWS - row) * 0.015) * this.speed, ease: 'power2.out' }));
        }
      }
    }
    return Promise.all(drops);
  }

  floatText(text, x, y, size = 64, hold = 0.5) {
    const label = new Text({ text, style: { ...GOLD_TEXT, fontSize: size } });
    label.anchor.set(0.5);
    label.position.set(x, y);
    label.scale.set(0.6);
    this.overlay.addChild(label);
    return this.tween(label.scale, { x: 1, y: 1, duration: 0.18, ease: 'back.out(2)' })
      .then(() => this.wait(hold))
      .then(() => this.tween(label, { alpha: 0, y: y - 30, duration: 0.25 }))
      .then(() => label.destroy());
  }

  // ---------------------------------------------------------------- round events

  async roundStart() {}

  async roundEnd() {}

  async reveal(board, { freeSpin }) {
    if (freeSpin !== this.inFreeSpins) this.setFreeSpinLook(freeSpin);
    await this.drawBoard(board, true);
  }

  async showWins(wins, board, amountMicro) {
    const cells = new Map();
    for (const w of wins) for (const p of w.positions) cells.set(`${p.reel},${p.row - 1}`, [p.reel, p.row - 1]);
    const pulses = [];
    for (const [reel, row] of cells.values()) {
      const s = this.cells[reel][row];
      if (!s) continue;
      pulses.push(this.tween(s.scale, { x: 1.14, y: 1.14, duration: 0.16, yoyo: true, repeat: 3, ease: 'sine.inOut' }));
    }
    const c = this.pos(2.5, 2);
    await Promise.all([...pulses, this.floatText(formatMoney(amountMicro, this.currency), c.x, c.y, 72, 0.35)]);
  }

  async cutHeads(heads) {
    const slashes = heads.map((h) => {
      const p = this.pos(h.reel, h.row - 1);
      const slash = new Sprite(this.t('fx/gold_slash.webp'));
      slash.anchor.set(0.5);
      slash.scale.set((this.cell * 1.5) / slash.texture.width);
      slash.position.set(p.x, p.y);
      slash.rotation = -0.5;
      slash.alpha = 0;
      this.fx.addChild(slash);
      return this.tween(slash, { alpha: 1, duration: 0.08 })
        .then(() => this.tween(slash, { alpha: 0, rotation: -0.2, duration: 0.25 }))
        .then(() => slash.destroy());
    });
    await Promise.all(slashes);
  }

  async tumble(moves, board) {
    // 1) explode
    const pops = [];
    for (const m of moves) {
      for (const row of m.removed) {
        const s = this.cells[m.reel][row];
        if (!s) continue;
        const p = this.pos(m.reel, row);
        const dust = new Sprite(this.t('fx/p3_dust.webp'));
        dust.anchor.set(0.5);
        dust.scale.set((this.cell * 0.8) / dust.texture.width);
        dust.position.set(p.x, p.y);
        this.fx.addChild(dust);
        pops.push(this.tween(dust, { alpha: 0, duration: 0.35 }).then(() => dust.destroy()));
        pops.push(this.tween(s, { alpha: 0, duration: 0.18 }).then(() => s.destroy({ children: true })));
        this.cells[m.reel][row] = null;
      }
    }
    await Promise.all(pops);
    // 2) fall and refill
    const anims = [];
    for (const m of moves) {
      const column = this.cells[m.reel];
      const moved = column.slice();
      for (const f of m.falls) {
        const s = column[f.from];
        moved[f.to] = s;
        if (moved[f.from] === s) moved[f.from] = null;
      }
      for (const f of m.falls) {
        const s = column[f.from];
        if (!s) continue;
        const p = this.pos(m.reel, f.to);
        anims.push(this.tween(s, { y: p.y, duration: 0.24, ease: 'power2.in' }));
      }
      for (const e of m.enters) {
        const s = this.makeSymbol(board.get(m.reel, e.row));
        const p = this.pos(m.reel, e.row);
        s.position.set(p.x, this.gridY + (e.slot + 0.5) * this.cell);
        this.symbols.addChild(s);
        moved[e.row] = s;
        anims.push(this.tween(s, { y: p.y, duration: 0.28, ease: 'power2.in' }));
      }
      this.cells[m.reel] = moved;
    }
    await Promise.all(anims);
    this.boardState = board;
  }

  async wake(count) {
    await this.tween(this.eyes, { alpha: 1, duration: 0.12 });
    await this.tween(this.eyes.scale, { x: this.eyesScale * 1.08, y: this.eyesScale * 1.08, duration: 0.14, yoyo: true, repeat: 1 });
    this.eyes.alpha = 0.85;
  }

  async landHeads(heads, board) {
    const strikes = heads.map((h, i) => {
      const p = this.pos(h.reel, h.row - 1);
      const strike = new Sprite(this.t('creature/head_strike.webp'));
      strike.anchor.set(0.5, 0.75);
      strike.scale.set((this.cell * 1.05) / strike.texture.width);
      strike.position.set(this.eyes.x, this.eyes.y);
      strike.alpha = 0;
      this.fx.addChild(strike);
      return this.wait(i * 0.08)
        .then(() => this.tween(strike, { alpha: 1, x: p.x, y: p.y, duration: 0.3, ease: 'power3.in' }))
        .then(() => {
          this.place(h.reel, h.row - 1, board.get(h.reel, h.row - 1));
          return this.tween(strike, { alpha: 0, duration: 0.12 });
        })
        .then(() => strike.destroy());
    });
    await Promise.all(strikes);
    this.boardState = board;
  }

  async regrow(from, mults) {
    const text = mults.map(formatMult).join('  ');
    // above the eyes, so it never covers the waiting heads under them
    await this.floatText(`+ ${text}`, this.eyes.x, this.eyes.y - 80, 54, 0.4);
  }

  clearWaiting() {
    this.waitingMults = [];
    const tags = this.waiting;
    gsap.to(tags, { alpha: 0, duration: 0.2 * this.speed, onComplete: () => { tags.removeChildren(); tags.alpha = 1; } });
  }

  async showBaseBoard(board) {
    await this.drawBoard(board, true);
  }

  drawWaiting(mults) {
    this.waitingMults = mults;
    this.waiting.removeChildren();
    const spec = this.layout.frame.waiting;
    const start = spec.cx - ((mults.length - 1) * spec.gap) / 2;
    mults.forEach((m, i) => {
      const tag = this.makeTag(m, 300 * spec.scale * 1.6);
      tag.position.set(start + i * spec.gap, spec.y);
      this.waiting.addChild(tag);
    });
  }

  async setWaiting(mults) {
    this.drawWaiting(mults);
    this.waiting.alpha = 0;
    await this.tween(this.waiting, { alpha: 1, duration: 0.2 });
  }

  setFreeSpinLook(on) {
    this.inFreeSpins = on;
    this.updateBackground();
    this.counter.visible = on;
    this.logo.visible = !(on && this.layout.frame.counter.hidesLogo);
    if (!on) this.drawWaiting([]);
  }

  /** Board shown before the first spin: no symbol on both of the first two reels, so it pays nothing. */
  drawIdle() {
    const idle = [
      ['H1', 'L2', 'H3', 'L4', 'H1'],
      ['H2', 'L3', 'H4', 'L1', 'H2'],
      ['L1', 'H3', 'L2', 'H1', 'L4'],
      ['H4', 'L4', 'S', 'L3', 'H2'],
      ['L2', 'H1', 'L1', 'H4', 'L3'],
      ['H3', 'L1', 'H2', 'L2', 'H4'],
    ];
    for (let r = 0; r < REELS; r += 1) for (let row = 0; row < ROWS; row += 1) this.place(r, row, { name: idle[r][row] });
  }

  async freeSpinTrigger(positions, feature, total) {
    const pulses = positions.map((p) => {
      const s = this.cells[p.reel][p.row - 1];
      return s ? this.tween(s.scale, { x: 1.25, y: 1.25, duration: 0.2, yoyo: true, repeat: 3 }) : null;
    });
    await Promise.all(pulses);
    await this.splash(feature === 'super' ? 'bonus/super_intro.webp' : 'bonus/bonus_intro.webp', feature === 'super' ? 'SUPER BONUS' : 'BONUS', `${total} FREE SPINS`);
    this.setFreeSpinLook(true);
    this.counter.label.text = `FREE SPINS 0 / ${total}`;
  }

  async splash(file, title, line) {
    const f = this.layout.frame.banner;
    const c = new Container();
    const img = new Sprite(this.t(file));
    img.anchor.set(0.5);
    img.scale.set(Math.min(f.w * 0.62, 640) / img.texture.width);
    const t1 = new Text({ text: title, style: { ...GOLD_TEXT, fontSize: 96 } });
    t1.anchor.set(0.5);
    t1.position.set(0, -img.height * 0.32);
    const t2 = new Text({ text: line, style: { ...GOLD_TEXT, fontSize: 64 } });
    t2.anchor.set(0.5);
    t2.position.set(0, img.height * 0.36);
    c.addChild(img, t1, t2);
    c.position.set(f.cx, f.cy);
    c.scale.set(0.5);
    c.alpha = 0;
    this.overlay.addChild(c);
    await this.tween(c, { alpha: 1, duration: 0.2 });
    await this.tween(c.scale, { x: 1, y: 1, duration: 0.35, ease: 'back.out(1.6)' });
    await this.wait(1.2);
    await this.tween(c, { alpha: 0, duration: 0.25 });
    c.destroy({ children: true });
  }

  async freeSpinCounter(current, total) {
    this.counter.visible = true;
    this.counter.label.text = `FREE SPINS ${current} / ${total}`;
  }

  async retrigger(added, total) {
    this.counter.label.text = this.counter.label.text.replace(/\/ \d+/, `/ ${total}`);
    const c = this.layout.frame.counter;
    await this.floatText(`+${added} FREE SPINS`, c.cx, c.cy + 90, 56, 0.5);
  }

  async banner(file, title, amountText, hold = 1.4) {
    const f = this.layout.frame.banner;
    const c = new Container();
    const plate = new Sprite(this.t(file));
    plate.anchor.set(0.5);
    plate.scale.set(f.w / plate.texture.width);
    const t1 = new Text({ text: title, style: { ...GOLD_TEXT, fontSize: 84 } });
    t1.anchor.set(0.5);
    t1.position.set(0, -plate.height * 0.1);
    const t2 = new Text({ text: amountText, style: { ...GOLD_TEXT, fontSize: 76, fill: '#ffffff' } });
    t2.anchor.set(0.5);
    t2.position.set(0, plate.height * 0.12);
    c.addChild(plate, t1, t2);
    c.position.set(f.cx, f.cy);
    c.scale.set(0.6);
    c.alpha = 0;
    this.overlay.addChild(c);
    await this.tween(c, { alpha: 1, duration: 0.15 });
    await this.tween(c.scale, { x: 1, y: 1, duration: 0.3, ease: 'back.out(1.8)' });
    await this.wait(hold);
    await this.tween(c, { alpha: 0, duration: 0.25 });
    c.destroy({ children: true });
  }

  async freeSpinEnd(amountMicro, feature) {
    await this.banner('bonus/bonus_end_panel.webp', feature === 'super' ? 'SUPER BONUS WIN' : 'BONUS WIN', formatMoney(amountMicro, this.currency), 1.8);
    this.setFreeSpinLook(false);
  }

  async wincap(amountMicro) {
    await this.banner('bonus/win_banner.webp', 'MAX WIN 50,000x', formatMoney(amountMicro, this.currency), 2.2);
  }

  async finalWin(amountMicro, timesCost, hundredths) {
    // celebration tiers against what the round cost (a bought feature costs 200x / 400x the bet), never on a loss;
    // the max win has its own banner (Phase 3 adds count-up)
    if (hundredths >= 5_000_000 || timesCost < 20) return;
    await this.banner('bonus/win_banner.webp', timesCost >= 100 ? 'MEGA WIN' : 'BIG WIN', formatMoney(amountMicro, this.currency), 1.2);
  }
}
