// PixiJS 8 scene: background, mist and embers, logo, the creature (creature.js), the 6x5 board in its gold frame,
// symbols, heads with their multiplier tags, free-spin counter, banners and celebrations. The book events drive
// everything (player.js); every round method returns a Promise that resolves when its animation is done.
//
// Timing: durations are written for normal speed and scaled by fx.js (clock.k) when an animation is created: turbo,
// and "hurry" (a tap on the game, or Space, during a round) make the rest of the round faster. Ambient life (mist,
// embers, eye glow) runs on real time. A tap during a count-up or a feature card jumps to its end.
// Raster art only (OFTR_assets_v1); Pixi Graphics is used for masks only.

import { Application, Assets, Container, FillGradient, Graphics, NineSliceSprite, Sprite, Text } from '../vendor/pixi.esm.js';
import { REELS, ROWS, HEAD, SCATTER } from './board.js';
import { currentLayout } from './layout.js';
import { formatMoney, formatMult } from './format.js';
import { A, Particles, Shaker, clock, countUp, grey, rand, wait } from './fx.js';
import { Creature } from './creature.js';
import { sound, multRate } from './sound.js';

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
  'scene/cell.webp', 'scene/frame.webp', 'creature/eyes.webp', 'creature/head_strike.webp', 'creature/neck_rope.webp',
  'ui/logo.webp', 'ui/tag_gold.webp', 'ui/ribbon_gold.webp',
  'fx/gold_slash.webp', 'fx/glass_crack.webp', 'fx/mist.webp', 'fx/p1_orb.webp', 'fx/p2_star.webp', 'fx/p3_dust.webp',
  'fx/p4_ember.webp', 'fx/p5_sparks.webp', 'fx/p6_smoke.webp', 'fx/p7_swirl.webp', 'fx/p8_bloom.webp',
  'bonus/bonus_intro.webp', 'bonus/super_intro.webp', 'bonus/bonus_end_panel.webp', 'bonus/win_banner.webp',
];

// glow colour behind each symbol when it wins
const GLOW = { H1: 0xffc95a, H2: 0xffc95a, H3: 0xffb050, H4: 0xffc95a, L1: 0xffd27a, L2: 0xffd27a, L3: 0xffd27a, L4: 0xffd27a, W: 0xffc040, S: 0x7dffa8 };
// big-win tiers, in multiples of what the round cost (never shown for a round that lost money)
const TIERS = [
  { min: 20, title: 'BIG WIN', seconds: 2.2 },
  { min: 100, title: 'MEGA WIN', seconds: 1.8 },
  { min: 500, title: 'EPIC WIN', seconds: 1.8 },
];
const SERIF = 'Georgia, "Times New Roman", serif';
// normal speed: every round animation 1.3x its written duration (owner's note: the game flowed too fast); turbo 0.4x
const PACE = 1.3;

let goldFill = null;
function gold() {
  if (!goldFill) {
    goldFill = new FillGradient({
      type: 'linear',
      start: { x: 0, y: 0 },
      end: { x: 0, y: 1 },
      textureSpace: 'local',
      colorStops: [
        { offset: 0, color: '#fffbe6' },
        { offset: 0.42, color: '#ffe08a' },
        { offset: 0.6, color: '#f4b93c' },
        { offset: 1, color: '#b8741a' },
      ],
    });
  }
  return goldFill;
}

function goldStyle(size, extra = {}) {
  return {
    fontFamily: SERIF,
    fontWeight: '700',
    fontSize: size,
    fill: gold(),
    stroke: { color: '#2e1a02', width: Math.max(4, Math.round(size * 0.09)), join: 'round' },
    dropShadow: { color: '#000000', alpha: 0.8, blur: Math.round(size * 0.1), distance: Math.round(size * 0.05), angle: Math.PI / 2 },
    letterSpacing: Math.round(size * 0.02),
    ...extra,
  };
}

export class Scene {
  constructor() {
    this._speed = 1;
    this.hurried = false;
    this.roundRunning = false;
    this.currency = 'USD';
    this.inFreeSpins = false;
    this.feature = null;
    this.cost = 0;
    this.dimLevel = { v: 1 };
    this.onSkip = null;
    this.fountains = [];
    this.emberClock = 0;
    this.time = 0;
  }

  get speed() {
    return this._speed;
  }

  /** 1 = normal (PACE), 0.4 = turbo (main.js). */
  set speed(v) {
    this._speed = v;
    this.applySpeed();
  }

  applySpeed() {
    clock.k = this._speed * (this._speed >= 1 ? PACE : 1) * (this.hurried ? 0.35 : 1);
  }

  /** A tap on the game (or Space) during a round: skip the count-up on screen, or play the rest of the round faster. */
  hurry() {
    if (this.onSkip) {
      const skip = this.onSkip;
      this.onSkip = null;
      skip();
      return;
    }
    if (this.roundRunning && !this.hurried) {
      this.hurried = true;
      this.applySpeed();
    }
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
    this.bgBonus = new Sprite();
    this.bgBonus.alpha = 0;
    this.game = new Container();
    this.app.stage.addChild(this.bg, this.bgBonus, this.game);
    this.app.stage.eventMode = 'static';
    this.app.stage.hitArea = this.app.screen;
    this.app.stage.on('pointerdown', () => this.hurry());

    // layers, bottom to top (kept for the whole session; build() refills them)
    this.world = new Container(); // dimmed while the creature is awake or a celebration is on
    this.ambientLayer = new Container();
    this.logoLayer = new Container();
    this.tileLayer = new Container();
    this.symbolLayer = new Container();
    this.decalLayer = new Container();
    this.frameLayer = new Container();
    this.world.addChild(this.ambientLayer, this.logoLayer, this.tileLayer, this.symbolLayer, this.decalLayer, this.frameLayer);
    this.trayLayer = new Container();
    this.counterLayer = new Container();
    this.neckLayer = new Container();
    this.eyesLayer = new Container();
    this.headLayer = new Container();
    this.fxLayer = new Container();
    this.labelLayer = new Container();
    this.overlay = new Container();
    this.game.addChild(this.world, this.trayLayer, this.counterLayer, this.neckLayer, this.eyesLayer, this.headLayer, this.fxLayer, this.labelLayer, this.overlay);

    const ticker = this.app.ticker;
    this.particles = new Particles(this.fxLayer, ticker);
    this.ambient = new Particles(this.ambientLayer, ticker);
    this.shaker = new Shaker(this.game, ticker);
    this.creature = new Creature(this);
    ticker.add((t) => this.tick(Math.min(t.deltaMS, 50) / 1000));

    this.layout = null;
    this.applyLayout(currentLayout());
    window.addEventListener('resize', () => this.applyLayout(currentLayout()));
    // the first board is simply there when the game opens (no drop), fading in with the scene
    this.drawBoard(this.idleBoard());
    this.symbolLayer.alpha = 0;
    gsap.to(this.symbolLayer, { alpha: 1, duration: 0.5 });
  }

  t(file) {
    return this.tex[file];
  }

  // ---------------------------------------------------------------- layout

  /**
   * Window size changes. A new frame (portrait / landscape) is built only between rounds: during a round the current
   * frame is fitted to the new window and the HTML UI follows it (onLayout), so canvas and buttons never disagree.
   */
  applyLayout(layout) {
    const changed = !this.layout || this.layout.orientation !== layout.orientation || this.layout.frame.h !== layout.frame.h;
    if (changed && this.roundRunning) {
      this.pendingLayout = layout;
      const f = this.layout.frame;
      const scale = Math.min(layout.width / f.w, layout.height / f.h);
      const fitted = { ...this.layout, scale, small: scale < 0.42, width: layout.width, height: layout.height, offsetX: (layout.width - f.w * scale) / 2, offsetY: (layout.height - f.h * scale) / 2 };
      this.fitBackground(layout);
      this.game.scale.set(scale);
      this.shaker.setHome(fitted.offsetX, fitted.offsetY);
      this.onLayout?.(fitted);
      return;
    }
    this.pendingLayout = null;
    this.layout = layout;
    this.fitBackground(layout);
    this.game.scale.set(layout.scale);
    this.shaker.setHome(layout.offsetX, layout.offsetY);
    if (changed) this.build();
    this.onLayout?.(layout);
  }

  fitBackground(layout) {
    const portrait = layout.orientation === 'portrait';
    const base = `scene/bg_${portrait ? 'phone' : 'desktop'}`;
    for (const [sprite, file] of [[this.bg, `${base}.webp`], [this.bgBonus, `${base}_bonus.webp`]]) {
      sprite.texture = this.t(file);
      const s = Math.max(layout.width / sprite.texture.width, layout.height / sprite.texture.height);
      sprite.scale.set(s);
      sprite.position.set((layout.width - sprite.texture.width * s) / 2, (layout.height - sprite.texture.height * s) / 2);
    }
  }

  build() {
    const keep = this.boardState; // symbols to redraw after an orientation change
    this.creature.finishAll();
    this.particles.clear();
    this.ambient.clear();
    for (const layer of [this.ambientLayer, this.logoLayer, this.tileLayer, this.symbolLayer, this.decalLayer, this.frameLayer, this.trayLayer, this.counterLayer, this.neckLayer, this.eyesLayer, this.headLayer, this.labelLayer, this.overlay]) {
      for (const child of layer.removeChildren()) {
        purge(child);
        child.destroy({ children: true });
      }
    }
    const f = this.layout.frame;
    const b = f.board;
    this.cell = b.cell;
    this.gridX = b.x;
    this.gridY = b.y;
    this.gridW = b.cell * REELS;
    this.gridH = b.cell * ROWS;

    // mist drifting behind the board
    this.mists = [
      { x: this.gridX - this.cell * 0.4, y: this.gridY + this.gridH * 0.78, w: this.gridW * 0.95, a: 0.3, speed: 0.07, amp: 50 },
      { x: this.gridX + this.gridW + this.cell * 0.4, y: this.gridY + this.gridH * 0.25, w: this.gridW * 0.85, a: 0.26, speed: 0.05, amp: 60 },
      { x: this.gridX + this.gridW * 0.5, y: this.gridY + this.gridH + this.cell * 0.5, w: this.gridW * 1.2, a: 0.22, speed: 0.04, amp: 70 },
    ].map((m) => {
      const s = new Sprite(this.t('fx/mist.webp'));
      s.anchor.set(0.5);
      s.scale.set(m.w / s.texture.width);
      s.position.set(m.x, m.y);
      s.alpha = m.a;
      s.home = m;
      this.ambientLayer.addChild(s);
      return s;
    });

    const logo = new Sprite(this.t('ui/logo.webp'));
    logo.scale.set(f.logo.w / logo.texture.width);
    logo.position.set(f.logo.x, f.logo.y);
    this.logo = logo;
    this.logoLayer.addChild(logo);

    for (let r = 0; r < REELS; r += 1) {
      for (let row = 0; row < ROWS; row += 1) {
        const tile = new Sprite(this.t('scene/cell.webp'));
        tile.width = this.cell - 2;
        tile.height = this.cell - 2;
        tile.position.set(this.gridX + r * this.cell + 1, this.gridY + row * this.cell + 1);
        tile.alpha = 0.9;
        this.tileLayer.addChild(tile);
      }
    }
    const mask = new Graphics().rect(this.gridX, this.gridY, this.gridW, this.gridH).fill(0xffffff);
    this.tileLayer.addChild(mask);
    this.symbolLayer.mask = mask;

    // frame: 9-slice, window edge 126 px inside the texture, drawn so the window sits 36 px around the grid
    const pad = 36;
    const k = pad / 126;
    const frame = new NineSliceSprite({ texture: this.t('scene/frame.webp'), leftWidth: 170, topHeight: 170, rightWidth: 170, bottomHeight: 170 });
    frame.width = (this.gridW + 2 * pad) / k;
    frame.height = (this.gridH + 2 * pad) / k;
    frame.scale.set(k);
    frame.position.set(this.gridX - pad, this.gridY - pad);
    this.frameLayer.addChild(frame);

    this.counter = this.makeCounter(f.counter);
    this.counterLayer.addChild(this.counter);
    this.counter.visible = this.inFreeSpins;
    this.logo.visible = !(this.inFreeSpins && f.counter.hidesLogo);
    this.bgBonus.alpha = this.inFreeSpins ? 1 : 0;

    this.creature.build({ eyesLayer: this.eyesLayer, neckLayer: this.neckLayer, headLayer: this.headLayer, trayLayer: this.trayLayer, frame: f });

    this.cells = Array.from({ length: REELS }, () => Array(ROWS).fill(null));
    if (keep) this.drawBoard(keep);
  }

  makeCounter(spec) {
    const c = new Container();
    const ribbon = new Sprite(this.t('ui/ribbon_gold.webp'));
    ribbon.anchor.set(0.5);
    ribbon.scale.set(spec.w / ribbon.texture.width);
    const text = new Text({ text: 'FREE SPINS', style: { fontFamily: SERIF, fontWeight: '700', fontSize: 40, fill: '#2a1700', stroke: { color: '#ffe9b0', width: 2 } } });
    text.anchor.set(0.5);
    c.addChild(ribbon, text);
    c.position.set(spec.cx, spec.cy);
    c.label = text;
    return c;
  }

  // ---------------------------------------------------------------- ambient

  tick(dt) {
    this.time += dt;
    this.creature.tick(dt);
    // heads and Scatters on the board glow softly while nothing else lights them
    const pulse = 0.22 + 0.14 * Math.sin(this.time * 3.2);
    if (this.cells) {
      for (const col of this.cells) {
        for (const s of col) {
          if (s && !s.lit && !s.destroyed && (s.symbolName === HEAD || s.symbolName === SCATTER)) s.glow.alpha = pulse;
        }
      }
    }
    if (this.mists) {
      for (const [i, m] of this.mists.entries()) {
        if (m.destroyed) continue;
        m.x = m.home.x + Math.sin(this.time * m.home.speed * 6 + i * 2) * m.home.amp;
        m.alpha = m.home.a * (0.8 + 0.2 * Math.sin(this.time * 0.4 + i));
      }
    }
    // embers rising from the bottom of the frame
    this.emberClock -= dt;
    if (this.emberClock <= 0 && this.layout) {
      this.emberClock = rand(0.25, 0.5);
      const f = this.layout.frame;
      this.ambient.spawn(this.t('fx/p4_ember.webp'), {
        x: rand(0, f.w), y: f.h * rand(0.75, 1.0), angle: [-Math.PI * 0.6, -Math.PI * 0.4], speed: [25, 70],
        life: [5, 8], size: [10, 22], endScale: 0.4, alpha: 0.65, sway: 22, ambient: true, fadeIn: 0.2, tint: [0xffa040, 0xffc060, 0xff8a30],
      });
    }
    // celebration fountains
    for (let i = this.fountains.length - 1; i >= 0; i -= 1) {
      const fo = this.fountains[i];
      fo.clock -= dt;
      while (fo.clock <= 0) {
        fo.clock += 1 / fo.rate;
        const tex = this.t(['fx/p2_star.webp', 'fx/p1_orb.webp', 'fx/p5_sparks.webp'][Math.floor(Math.random() * 3)]);
        this.particles.spawn(tex, {
          x: fo.x, y: fo.y, w: fo.w, angle: [-Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55], speed: [fo.power * 0.6, fo.power],
          life: [1.2, 1.9], size: [26, 58], gravity: 950, endScale: 0.5, ambient: true, spin: [-4, 4], tint: [0xffffff, 0xffd36b, 0xffb040],
        });
      }
    }
  }

  fountain(x, y, w, rate, power) {
    const fo = { x, y, w, rate, power, clock: 0 };
    this.fountains.push(fo);
    return fo;
  }

  stopFountain(fo) {
    const i = this.fountains.indexOf(fo);
    if (i >= 0) this.fountains.splice(i, 1);
  }

  /** Brightness of the world (background, board, logo); the creature, tags and banners stay bright. */
  dim(level, duration = 0.3) {
    A.to(this.dimLevel, {
      v: level,
      duration,
      overwrite: true,
      onUpdate: () => {
        const c = grey(this.dimLevel.v);
        this.world.tint = c;
        this.bg.tint = c;
        this.bgBonus.tint = c;
      },
    });
  }

  /** Additive light burst. */
  flash(x, y, size, tint = 0xffffff, duration = 0.3, layer = this.fxLayer) {
    const s = new Sprite(this.t('fx/p8_bloom.webp'));
    s.anchor.set(0.5);
    s.blendMode = 'add';
    s.tint = tint;
    s.position.set(x, y);
    const k = size / s.texture.width;
    s.scale.set(k * 0.6);
    layer.addChild(s);
    A.timeline({ onComplete: () => s.destroy() })
      .to(s.scale, { x: k * 1.15, y: k * 1.15, duration, ease: 'power2.out' }, 0)
      .to(s, { alpha: 0, duration, ease: 'power1.in' }, 0);
  }

  /** A wait that a tap can cut short. */
  skippable(seconds) {
    return new Promise((resolve) => {
      const call = A.call(seconds, () => {
        if (this.onSkip === skip) this.onSkip = null;
        resolve();
      });
      const skip = () => {
        call.kill();
        resolve();
      };
      this.onSkip = skip;
    });
  }

  // ---------------------------------------------------------------- helpers

  pos(reel, row) {
    return { x: this.gridX + (reel + 0.5) * this.cell, y: this.gridY + (row + 0.5) * this.cell };
  }

  text(str, size, extra) {
    const t = new Text({ text: str, style: goldStyle(size, extra) });
    t.anchor.set(0.5);
    return t;
  }

  /** A label showing money; updates at most 30 times a second while counting. */
  setMoney(label, micro, force) {
    const now = performance.now();
    if (!force && label.lastSet && now - label.lastSet < 33) return;
    label.lastSet = now;
    const text = formatMoney(micro, this.currency);
    if (label.text !== text) label.text = text;
  }

  makeSymbol(cell) {
    const c = new Container();
    const glow = new Sprite(this.t('fx/p8_bloom.webp'));
    glow.anchor.set(0.5);
    glow.blendMode = 'add';
    glow.tint = GLOW[cell.name] ?? 0xffd36b;
    glow.scale.set((this.cell * 1.3) / glow.texture.width);
    glow.alpha = 0;
    const tex = this.t(SYMBOL_FILES[cell.name]);
    const size = this.cell * (cell.name === HEAD || cell.name === SCATTER ? 0.92 : 0.84);
    const art = new Sprite(tex);
    art.anchor.set(0.5);
    art.scale.set(size / tex.width);
    const flash = new Sprite(tex); // additive copy: lights the symbol up in its own shape
    flash.anchor.set(0.5);
    flash.scale.copyFrom(art.scale);
    flash.blendMode = 'add';
    flash.alpha = 0;
    c.addChild(glow, art, flash);
    c.glow = glow;
    c.art = art;
    c.flash = flash;
    c.dimV = 1;
    if (cell.name === HEAD) {
      c.mult = cell.mult;
      c.tag = this.makeTag(cell.mult, this.cell);
      c.addChild(c.tag);
    }
    c.symbolName = cell.name;
    return c;
  }

  makeTag(mult, cellSize) {
    const tag = new Container();
    const plate = new Sprite(this.t('ui/tag_gold.webp'));
    plate.anchor.set(0.5);
    plate.scale.set((cellSize * 0.62) / plate.texture.width);
    const text = new Text({ text: formatMult(mult), style: { fontFamily: SERIF, fontWeight: '700', fontSize: cellSize * 0.24, fill: '#2a1700', stroke: { color: '#fff1c2', width: 2 } } });
    text.anchor.set(0.5);
    tag.addChild(plate, text);
    tag.position.set(0, cellSize * 0.33);
    return tag;
  }

  /** Puts a new symbol view in a cell (the caller removes what was there). */
  place(reel, row, cell) {
    const s = this.makeSymbol(cell);
    const p = this.pos(reel, row);
    s.position.set(p.x, p.y);
    this.symbolLayer.addChild(s);
    this.cells[reel][row] = s;
    return s;
  }

  remove(s) {
    if (!s || s.destroyed) return;
    purge(s);
    s.destroy({ children: true });
  }

  /** Static board (after a layout change). */
  drawBoard(board) {
    this.boardState = board;
    for (let r = 0; r < REELS; r += 1) {
      for (let row = 0; row < ROWS; row += 1) {
        this.remove(this.cells[r][row]);
        this.place(r, row, board.get(r, row));
      }
    }
  }

  setDim(s, v, duration = 0.18) {
    A.to(s, { dimV: v, duration, overwrite: 'auto', onUpdate: () => { s.tint = grey(s.dimV); } });
  }

  undimAll(duration = 0.2) {
    for (const col of this.cells) for (const s of col) if (s && s.dimV !== 1) this.setDim(s, 1, duration);
  }

  /** Drop to a cell: gravity fall, squash on landing, a small elastic settle. */
  fall(s, toY, delay, duration, onLand) {
    return new Promise((resolve) => {
      A.timeline({ delay })
        .to(s, { y: toY, duration, ease: 'power2.in' })
        .add(() => onLand && onLand(s))
        .to(s.scale, { x: 1.1, y: 0.86, duration: 0.06, ease: 'power1.out' })
        .to(s, { y: toY + this.cell * 0.035, duration: 0.06, ease: 'power1.out' }, '<')
        .add(resolve) // the next step may start while the symbol settles
        .to(s.scale, { x: 1, y: 1, duration: 0.32, ease: 'elastic.out(1, 0.45)' })
        .to(s, { y: toY, duration: 0.32, ease: 'elastic.out(1, 0.45)' }, '<');
    });
  }

  landed(s, columnSound) {
    if (columnSound) sound.play('s02');
    if (s.symbolName !== SCATTER) return;
    this.scattersLanded = (this.scattersLanded || 0) + 1;
    sound.play('s05', { rate: [1, 1.1225, 1.2599][Math.min(2, this.scattersLanded - 1)] });
    s.lit = true;
    A.fromTo(s.flash, { alpha: 0.9 }, { alpha: 0, duration: 0.45, ease: 'power2.out' });
    A.fromTo(s.glow, { alpha: 0.9 }, { alpha: 0.25, duration: 0.6, onComplete: () => { s.lit = false; } });
    this.particles.spawn(this.t('fx/p2_star.webp'), { x: s.x, y: s.y, count: 5, speed: [80, 200], life: [0.35, 0.6], size: [this.cell * 0.18, this.cell * 0.3], endScale: 0.1, tint: [0xffffff, 0xb6ffcf] });
  }

  // ---------------------------------------------------------------- board drops

  /**
   * New board: column by column the old symbols fall away and the new ones drop in. Reels marked in `anticipation`
   * wait longer, with a glow running up the column, while a feature could still trigger.
   */
  async dropBoard(board, anticipation = []) {
    this.boardState = board;
    this.scattersLanded = 0;
    const old = this.cells;
    this.cells = Array.from({ length: REELS }, () => Array(ROWS).fill(null));
    const jobs = [];
    let held = 0;
    let firstHold = -1;
    for (let r = 0; r < REELS; r += 1) {
      if (anticipation && anticipation[r] > 0) {
        if (firstHold < 0) firstHold = r * 0.06 + 0.25;
        held += 1;
        // the column stays empty and glows from the first waiting reel until its own symbols drop
        jobs.push(this.anticipate(r, firstHold, r * 0.06 + held * 0.75 - firstHold, held === 1));
      }
      const start = r * 0.06 + held * 0.75;
      // the old symbols always leave on the normal schedule, so a waiting column is empty, never stale
      for (let row = 0; row < ROWS; row += 1) {
        const s = old[r][row];
        if (!s || s.destroyed) continue;
        A.to(s, { y: s.y + this.gridH + this.cell, duration: 0.24, delay: Math.max(0, r * 0.06 - 0.08) + (ROWS - 1 - row) * 0.02, ease: 'power2.in', onComplete: () => this.remove(s) });
      }
      for (let row = 0; row < ROWS; row += 1) {
        const s = this.place(r, row, board.get(r, row));
        const y = s.y;
        s.y = y - this.gridH - this.cell * 0.6;
        // one landing sound per column, when its bottom symbol lands first
        jobs.push(this.fall(s, y, start + 0.08 + (ROWS - 1 - row) * 0.03, 0.3, (v) => this.landed(v, row === ROWS - 1)));
      }
    }
    let waiting = null;
    if (firstHold >= 0) wait(firstHold).then(() => { waiting = sound.loop('s06_scatter_anticipation_loop'); });
    await Promise.all(jobs);
    if (waiting) waiting.stop(0.15);
  }

  async anticipate(reel, at, hold, first) {
    await wait(at);
    const x = this.gridX + (reel + 0.5) * this.cell;
    const cy = this.gridY + this.gridH / 2;
    const glow = new Sprite(this.t('fx/p8_bloom.webp'));
    glow.anchor.set(0.5);
    glow.blendMode = 'add';
    glow.tint = 0x7dffa8;
    glow.position.set(x, cy);
    glow.scale.set((this.cell * 1.9) / glow.texture.width, (this.gridH * 1.35) / glow.texture.height);
    glow.alpha = 0;
    this.tileLayer.addChild(glow);
    A.timeline({ onComplete: () => glow.destroy() })
      .to(glow, { alpha: 0.95, duration: 0.18 })
      .to(glow, { alpha: 0.55, duration: 0.22, yoyo: true, repeat: Math.max(1, Math.round(hold / 0.22) - 1), ease: 'sine.inOut' })
      .to(glow, { alpha: 0, duration: 0.35 }, hold + 0.25);
    if (first) {
      // Scatters already on the board pulse while the last reels are awaited
      for (const col of this.cells.slice(0, reel)) {
        for (const s of col) {
          if (s && s.symbolName === SCATTER) A.to(s.scale, { x: 1.14, y: 1.14, duration: 0.22, yoyo: true, repeat: 3, ease: 'sine.inOut' });
        }
      }
    }
    const embers = Math.max(4, Math.round(hold / 0.15));
    for (let i = 0; i < embers; i += 1) {
      this.particles.spawn(this.t('fx/p4_ember.webp'), { x, y: this.gridY + this.gridH, w: this.cell * 0.8, count: 1, delay: i * 0.15, angle: [-Math.PI / 2 - 0.15, -Math.PI / 2 + 0.15], speed: [380, 560], life: [0.7, 0.9], size: [16, 30], endScale: 0.3, tint: 0x9dffc0 });
    }
    this.shaker.shake(2.5, hold);
  }

  /** Board shown before the first spin: no symbol on both of the first two reels, so it pays nothing. */
  idleBoard() {
    const idle = [
      ['H1', 'L2', 'H3', 'L4', 'H1'],
      ['H2', 'L3', 'H4', 'L1', 'H2'],
      ['L1', 'H3', 'L2', 'H1', 'L4'],
      ['H4', 'L4', 'S', 'L3', 'H2'],
      ['L2', 'H1', 'L1', 'H4', 'L3'],
      ['H3', 'L1', 'H2', 'L2', 'H4'],
    ];
    return { get: (r, row) => ({ name: idle[r][row] }) };
  }

  // ---------------------------------------------------------------- round events

  async roundStart({ cost } = {}) {
    this.roundRunning = true;
    this.cost = cost || 0;
    this.hurried = false;
    this.applySpeed();
  }

  async roundEnd() {
    this.roundRunning = false;
    this.onSkip = null;
    this.hurried = false;
    this.applySpeed();
    if (this.dimLevel.v !== 1) this.dim(1, 0.3);
    if (this.pendingLayout) {
      await Promise.all([...this.creature.flights]);
      const layout = this.pendingLayout;
      this.pendingLayout = null;
      this.layout = null;
      this.applyLayout(layout);
    }
  }

  async reveal(board, { freeSpin, anticipation }) {
    if (freeSpin !== this.inFreeSpins) this.setFreeSpinLook(freeSpin, 0.5);
    await this.dropBoard(board, anticipation);
  }

  async showWins(wins, board, amountMicro, baseMicro = amountMicro) {
    const winners = new Map();
    for (const w of wins) for (const p of w.positions) winners.set(`${p.reel},${p.row - 1}`, [p.reel, p.row - 1]);
    const heads = [];
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let r = 0; r < REELS; r += 1) {
      for (let row = 0; row < ROWS; row += 1) {
        const s = this.cells[r][row];
        if (!s) continue;
        if (!winners.has(`${r},${row}`)) {
          this.setDim(s, 0.36);
          continue;
        }
        minX = Math.min(minX, s.x);
        maxX = Math.max(maxX, s.x);
        minY = Math.min(minY, s.y);
        maxY = Math.max(maxY, s.y);
        s.parent.addChild(s); // winners on top of their neighbours
        s.lit = true;
        A.to(s.scale, { x: 1.12, y: 1.12, duration: 0.2, ease: 'back.out(3)', overwrite: 'auto' });
        A.to(s.glow, { alpha: 0.6, duration: 0.2, overwrite: 'auto' });
        A.fromTo(s.flash, { alpha: 0.55 }, { alpha: 0, duration: 0.5, ease: 'power2.out' });
        this.particles.spawn(this.t('fx/p2_star.webp'), { x: s.x, y: s.y, w: this.cell * 0.7, h: this.cell * 0.7, count: 1, delay: [0, 0.3], speed: [5, 20], life: [0.45, 0.7], size: [this.cell * 0.22, this.cell * 0.34], endScale: 0.2, spin: [-1.5, 1.5] });
        if (s.symbolName === HEAD) heads.push(s);
      }
    }
    if (minX === Infinity) return;
    sound.play('s03');
    const size = Math.round(this.cell * 0.56);
    const x = Math.max(this.gridX + this.cell * 1.2, Math.min(this.gridX + this.gridW - this.cell * 1.2, (minX + maxX) / 2));
    const y = (minY + maxY) / 2;
    const label = this.text(formatMoney(baseMicro, this.currency), size);
    label.position.set(x, y);
    label.scale.set(0.4);
    this.labelLayer.addChild(label);
    A.to(label.scale, { x: 1, y: 1, duration: 0.3, ease: 'back.out(2.2)' });
    await wait(0.32);
    if (heads.length && amountMicro > baseMicro) {
      // the heads' multipliers fly into the win
      heads.forEach((h, i) => {
        const tag = h.tag;
        if (!tag) return;
        A.fromTo(tag.scale, { x: 1, y: 1 }, { x: 1.35, y: 1.35, duration: 0.14, yoyo: true, repeat: 1, delay: i * 0.06 });
        const orb = new Sprite(this.t('fx/p1_orb.webp'));
        orb.anchor.set(0.5);
        orb.blendMode = 'add';
        orb.scale.set((this.cell * 0.42) / orb.texture.width);
        orb.position.set(h.x + tag.x, h.y + tag.y * h.scale.y);
        this.labelLayer.addChildAt(orb, 0);
        A.to(orb, { x, y, duration: 0.26, delay: 0.06 + i * 0.05, ease: 'power2.in', onComplete: () => orb.destroy() });
      });
      await wait(0.32 + heads.length * 0.05);
      sound.play('s13', { rate: multRate(Math.max(...heads.map((h) => h.mult || 2))) });
      this.flash(x, y, this.cell * 3, 0xffd36b, 0.35, this.labelLayer);
      this.shaker.shake(4, 0.2);
      const counter = countUp(baseMicro, amountMicro, 0.3, (v) => this.setMoney(label, v));
      A.fromTo(label.scale, { x: 1.35, y: 1.35 }, { x: 1, y: 1, duration: 0.4, ease: 'back.out(2)' });
      await counter.promise;
      this.setMoney(label, amountMicro, true);
      await wait(0.25);
    } else {
      await wait(0.3);
    }
    A.to(label, { y: y - this.cell * 0.4, alpha: 0, duration: 0.35, delay: 0.1, ease: 'power1.in', onComplete: () => label.destroy() });
  }

  async cutHeads(heads) {
    const items = heads.map((h) => {
      const row = h.row - 1;
      const view = this.cells[h.reel][row];
      this.cells[h.reel][row] = null;
      if (view) purge(view);
      const p = this.pos(h.reel, row);
      return { view, x: p.x, y: p.y, mult: h.mult };
    });
    await this.creature.cut(items);
  }

  explode(s) {
    const { x, y } = s;
    const tint = GLOW[s.symbolName] ?? 0xffd36b;
    purge(s);
    return new Promise((resolve) => {
      A.timeline({ onComplete: () => { this.remove(s); resolve(); } })
        .to(s.flash, { alpha: 1, duration: 0.07 })
        .to(s.scale, { x: 1.3, y: 1.3, duration: 0.09, ease: 'power2.out' }, 0)
        .add(() => {
          const c = this.cell;
          this.particles.spawn(this.t('fx/p6_smoke.webp'), { x, y, count: 1, speed: [5, 20], life: [0.45, 0.6], size: [c * 0.8, c], endScale: 1.7, alpha: 0.5, blend: 'normal', tint: 0xd8b07a });
          this.particles.spawn(this.t('fx/p5_sparks.webp'), { x, y, count: 2, speed: [20, 60], life: [0.25, 0.4], size: [c * 0.55, c * 0.8], endScale: 1.2, tint });
          this.particles.spawn(this.t('fx/p2_star.webp'), { x, y, count: 3, speed: [140, 300], life: [0.4, 0.65], size: [c * 0.16, c * 0.26], gravity: 420, endScale: 0.2, tint: [0xffffff, tint] });
        }, 0.07)
        .to(s.scale, { x: 0.15, y: 0.15, duration: 0.17, ease: 'back.in(2)' }, 0.09)
        .to(s, { rotation: rand(-0.7, 0.7), duration: 0.26 }, 0)
        .to(s, { alpha: 0, duration: 0.1 }, 0.16);
    });
  }

  async tumble(moves, board) {
    this.undimAll(0.15);
    // 1) the winning symbols burst
    sound.play('s04');
    const pops = [];
    for (const m of moves) {
      for (const row of m.removed) {
        const s = this.cells[m.reel][row];
        this.cells[m.reel][row] = null;
        if (s && !s.destroyed) pops.push(this.explode(s));
      }
    }
    await Promise.all(pops);
    // 2) the rest falls with gravity, new symbols drop in from above (heads stay in their cells)
    const jobs = [];
    this.scattersLanded = this.cells.flat().filter((v) => v && v.symbolName === SCATTER).length; // pitch of a new one
    for (const m of moves) {
      const column = this.cells[m.reel];
      const moved = column.slice();
      for (const f of m.falls) {
        const s = column[f.from];
        moved[f.to] = s;
        if (moved[f.from] === s) moved[f.from] = null;
      }
      const col = m.reel * 0.025;
      let sounded = false; // one landing sound per column; a Scatter that only moves down is not a new Scatter
      const landMoved = () => {
        if (!sounded) sound.play('s02');
        sounded = true;
      };
      const landNew = (v) => {
        this.landed(v, !sounded);
        sounded = true;
      };
      for (const f of m.falls) {
        const s = column[f.from];
        if (!s) continue;
        const p = this.pos(m.reel, f.to);
        jobs.push(this.fall(s, p.y, col + (ROWS - 1 - f.to) * 0.02, 0.1 + 0.15 * Math.sqrt(f.to - f.from), landMoved));
      }
      for (const e of m.enters) {
        const s = this.makeSymbol(board.get(m.reel, e.row));
        const p = this.pos(m.reel, e.row);
        s.position.set(p.x, this.gridY + (e.slot + 0.5) * this.cell);
        this.symbolLayer.addChild(s);
        moved[e.row] = s;
        jobs.push(this.fall(s, p.y, col + 0.06 + (ROWS - 1 - e.row) * 0.02, 0.1 + 0.15 * Math.sqrt(e.row - e.slot), landNew));
      }
      this.cells[m.reel] = moved;
    }
    await Promise.all(jobs);
    this.boardState = board;
  }

  /** A head hits its cell: shake, cracked glass, sparks and dust, the neighbours jolt. */
  impact(x, y) {
    sound.play('s09');
    const c = this.cell;
    const crack = new Sprite(this.t('fx/glass_crack.webp'));
    crack.anchor.set(0.5);
    crack.position.set(x, y);
    crack.rotation = rand(0, Math.PI * 2);
    crack.scale.set((c * 1.8) / crack.texture.width);
    crack.alpha = 0.85;
    this.decalLayer.addChild(crack);
    A.to(crack, { alpha: 0, duration: 0.7, delay: 0.25, ease: 'power1.in', onComplete: () => crack.destroy() });
    this.flash(x, y, c * 2.6, 0xffd27a, 0.32);
    this.particles.spawn(this.t('fx/p5_sparks.webp'), { x, y, count: 3, speed: [10, 40], life: [0.25, 0.4], size: [c * 0.7, c], endScale: 1.4, tint: 0xffd27a });
    this.particles.spawn(this.t('fx/p2_star.webp'), { x, y, count: 7, speed: [220, 460], life: [0.4, 0.7], size: [c * 0.16, c * 0.28], gravity: 600, drag: 1, endScale: 0.2 });
    this.particles.spawn(this.t('fx/p6_smoke.webp'), { x, y: y + c * 0.25, count: 5, angle: [-Math.PI, 0], speed: [60, 150], life: [0.6, 0.9], size: [c * 0.5, c * 0.8], drag: 2, endScale: 1.9, alpha: 0.5, blend: 'normal', tint: 0xc9a46a });
    this.shaker.shake(10, 0.38);
    // neighbours jolt away from the hit and settle back
    for (let r = 0; r < REELS; r += 1) {
      for (let row = 0; row < ROWS; row += 1) {
        const s = this.cells[r][row];
        if (!s) continue;
        const home = this.pos(r, row);
        const dx = home.x - x;
        const dy = home.y - y;
        const dist = Math.hypot(dx, dy) / c;
        if (dist < 0.5 || dist > 2.4) continue;
        const push = c * 0.09 * (1 - dist / 2.6);
        A.timeline()
          .to(s, { x: home.x + (dx / (dist * c)) * push, y: home.y + (dy / (dist * c)) * push, duration: 0.07, ease: 'power2.out' })
          .to(s, { x: home.x, y: home.y, duration: 0.55, ease: 'elastic.out(1, 0.35)' });
      }
    }
  }

  async wake() {
    this.awake = true;
    await this.creature.wake();
  }

  async landHeads(heads, board, { fromTray } = {}) {
    const targets = heads.map((h) => {
      const row = h.row - 1;
      const p = this.pos(h.reel, row);
      return {
        x: p.x,
        y: p.y,
        mult: h.mult,
        land: () => {
          const old = this.cells[h.reel][row];
          if (old) {
            purge(old);
            A.to(old.scale, { x: 0.2, y: 0.2, duration: 0.12, ease: 'power2.in', onComplete: () => this.remove(old) });
          }
          return this.place(h.reel, row, board.get(h.reel, row));
        },
      };
    });
    await this.creature.strike(targets, { fromTray });
    this.boardState = board;
    if (this.awake) {
      this.awake = false;
      this.creature.calm();
      this.dim(1, 0.45);
    }
  }

  async regrow(from, mults) {
    await this.creature.regrow(from, mults);
  }

  /** End of a free spin (or start of the super bonus): the heads that wait in the creature. */
  async setWaiting(mults, { start } = {}) {
    if (start) {
      const f = this.layout.frame.banner;
      await this.creature.arrive(mults, { x: f.cx, y: f.cy });
      return;
    }
    const survivors = [];
    for (let r = 0; r < REELS; r += 1) {
      for (let row = 0; row < ROWS; row += 1) {
        const s = this.cells[r][row];
        if (s && s.symbolName === HEAD && s.tag) survivors.push({ x: s.x, y: s.y, mult: this.boardState.get(r, row).mult, view: s });
      }
    }
    await this.creature.setWaiting(mults, survivors);
  }

  setFreeSpinLook(on, fade = 0) {
    this.inFreeSpins = on;
    const hides = this.layout.frame.counter.hidesLogo;
    A.to(this.bgBonus, { alpha: on ? 1 : 0, duration: fade });
    this.counter.visible = true;
    A.to(this.counter, { alpha: on ? 1 : 0, duration: fade, onComplete: () => { this.counter.visible = on; } });
    this.logo.visible = true;
    A.to(this.logo, { alpha: on && hides ? 0 : 1, duration: fade, onComplete: () => { this.logo.visible = !(on && hides); } });
    if (!on) this.creature.clearTray();
  }

  /** After a feature: the board of the spin that triggered it comes back in place (a crossfade, no drop). */
  async showBaseBoard(board) {
    this.boardState = board;
    const old = this.cells;
    this.cells = Array.from({ length: REELS }, () => Array(ROWS).fill(null));
    for (const col of old) {
      for (const s of col) {
        if (!s || s.destroyed) continue;
        purge(s);
        A.to(s, { alpha: 0, duration: 0.3, onComplete: () => this.remove(s) });
      }
    }
    for (let r = 0; r < REELS; r += 1) {
      for (let row = 0; row < ROWS; row += 1) {
        const s = this.place(r, row, board.get(r, row));
        s.alpha = 0;
        s.scale.set(0.92);
        A.to(s, { alpha: 1, duration: 0.4, delay: 0.15 });
        A.to(s.scale, { x: 1, y: 1, duration: 0.4, delay: 0.15, ease: 'power2.out' });
      }
    }
    await wait(0.55);
  }

  // ---------------------------------------------------------------- features

  async freeSpinTrigger(positions, feature, total) {
    this.feature = feature;
    sound.play(feature === 'super' ? 's16' : 's14');
    sound.load('m2_bonus_loop'); // the bonus music decodes while the Scatters celebrate
    const scatters = positions.map((p) => this.cells[p.reel][p.row - 1]).filter(Boolean);
    for (const s of scatters) s.lit = true;
    for (const col of this.cells) for (const s of col) if (s && !scatters.includes(s)) this.setDim(s, 0.3, 0.25);
    scatters.forEach((s, i) => {
      const swirl = new Sprite(this.t('fx/p7_swirl.webp'));
      swirl.anchor.set(0.5);
      swirl.blendMode = 'add';
      swirl.tint = 0xa8ffc8;
      swirl.position.set(s.x, s.y);
      const k = (this.cell * 2) / swirl.texture.width;
      swirl.scale.set(0);
      this.decalLayer.addChild(swirl);
      A.timeline({ delay: i * 0.12, onComplete: () => swirl.destroy() })
        .to(swirl.scale, { x: k, y: k, duration: 0.35, ease: 'back.out(2)' })
        .to(swirl, { rotation: Math.PI * 3, duration: 1.3, ease: 'none' }, 0)
        .to(swirl, { alpha: 0, duration: 0.3 }, 1.0);
      A.timeline({ delay: i * 0.12 })
        .add(() => {
          this.flash(s.x, s.y, this.cell * 2, 0x9dffc0, 0.35);
          this.particles.spawn(this.t('fx/p2_star.webp'), { x: s.x, y: s.y, count: 6, speed: [120, 260], life: [0.4, 0.7], size: [this.cell * 0.18, this.cell * 0.3], endScale: 0.1, tint: [0xffffff, 0xb6ffcf] });
        })
        .to(s.glow, { alpha: 1, duration: 0.2 }, 0)
        .to(s.scale, { x: 1.3, y: 1.3, duration: 0.25, ease: 'back.out(3)' }, 0)
        .to(s.scale, { x: 1.18, y: 1.18, duration: 0.3, yoyo: true, repeat: 2, ease: 'sine.inOut' });
    });
    await wait(1.1 + scatters.length * 0.12);
    this.counter.label.text = `FREE SPINS 0 / ${total}`; // not the last feature's count while it fades in
    const f = this.layout.frame;
    this.flash(f.w / 2, f.h / 2, Math.max(f.w, f.h) * 1.4, 0xfff2c0, 0.55);
    this.shaker.shake(12, 0.5);
    this.setFreeSpinLook(true, 0.8);
    this.undimAll(0.4);
    for (const s of scatters) {
      A.to(s.scale, { x: 1, y: 1, duration: 0.3, overwrite: true });
      A.to(s.glow, { alpha: 0.2, duration: 0.4, onComplete: () => { s.lit = false; } });
    }
    await this.introCard(feature, total);
    this.counter.label.text = `FREE SPINS 0 / ${total}`;
  }

  async introCard(feature, total) {
    const f = this.layout.frame.banner;
    this.dim(0.5, 0.3);
    const c = new Container();
    c.position.set(f.cx, f.cy);
    const w = Math.min(f.w * 0.62, 640);
    const swirl = new Sprite(this.t('fx/p7_swirl.webp'));
    swirl.anchor.set(0.5);
    swirl.blendMode = 'add';
    swirl.scale.set((w * 1.9) / swirl.texture.width);
    swirl.alpha = 0.55;
    const bloom = new Sprite(this.t('fx/p8_bloom.webp'));
    bloom.anchor.set(0.5);
    bloom.blendMode = 'add';
    bloom.tint = feature === 'super' ? 0xffb050 : 0x9dffc0;
    bloom.scale.set((w * 2.2) / bloom.texture.width);
    bloom.alpha = 0.7;
    const img = new Sprite(this.t(feature === 'super' ? 'bonus/super_intro.webp' : 'bonus/bonus_intro.webp'));
    img.anchor.set(0.5);
    img.scale.set(w / img.texture.width);
    const title = this.text(feature === 'super' ? 'SUPER BONUS' : 'BONUS', 96);
    title.position.set(0, -img.height * 0.32);
    const line = this.text(`0 FREE SPINS`, 64);
    line.position.set(0, img.height * 0.36);
    c.addChild(swirl, bloom, img, title, line);
    c.scale.set(0.2);
    c.rotation = -0.25;
    c.alpha = 0;
    this.overlay.addChild(c);
    const spin = A.to(swirl, { rotation: Math.PI * 2, duration: 6, repeat: -1, ease: 'none' });
    sound.play('s15');
    sound.music('m2_bonus_loop', 1.2);
    await new Promise((resolve) => {
      A.timeline({ onComplete: resolve })
        .to(c, { alpha: 1, duration: 0.2 })
        .to(c.scale, { x: 1, y: 1, duration: 0.55, ease: 'back.out(1.6)' }, 0)
        .to(c, { rotation: 0, duration: 0.55, ease: 'back.out(1.6)' }, 0);
    });
    this.shaker.shake(6, 0.3);
    let shown = 0;
    const counter = countUp(0, total, 0.5, (v) => {
      const n = Math.round(v);
      if (n === shown) return;
      shown = n;
      line.text = `${n} FREE SPINS`;
      line.scale.set(1.15);
      A.to(line.scale, { x: 1, y: 1, duration: 0.15 });
    }, 'none');
    this.onSkip = () => counter.finish();
    await counter.promise;
    line.text = `${total} FREE SPINS`;
    const sparkle = A.to({}, {
      duration: 0.12,
      repeat: -1,
      onRepeat: () => this.particles.spawn(this.t('fx/p2_star.webp'), { x: f.cx, y: f.cy, w: w * 1.1, h: img.height * 1.1, count: 1, speed: [5, 30], life: [0.5, 0.8], size: [22, 44], endScale: 0.1 }),
    });
    await this.skippable(1.5);
    sparkle.kill();
    await new Promise((resolve) => {
      A.timeline({ onComplete: resolve })
        .to(c.scale, { x: 1.15, y: 1.15, duration: 0.3, ease: 'power2.in' })
        .to(c, { alpha: 0, duration: 0.3, ease: 'power2.in' }, 0);
    });
    spin.kill();
    c.destroy({ children: true });
    this.dim(1, 0.35);
  }

  async freeSpinCounter(current, total) {
    const c = this.counter;
    if (!c.visible || c.alpha < 1) {
      c.visible = true;
      A.to(c, { alpha: 1, duration: 0.2 });
    }
    c.label.text = `FREE SPINS ${current} / ${total}`;
    A.fromTo(c.scale, { x: 1.12, y: 1.12 }, { x: 1, y: 1, duration: 0.35, ease: 'back.out(2)' });
    this.particles.spawn(this.t('fx/p2_star.webp'), { x: c.x, y: c.y, w: this.layout.frame.counter.w * 0.7, count: 3, speed: [20, 60], life: [0.35, 0.55], size: [16, 30], endScale: 0.1 });
  }

  async retrigger(added, total) {
    sound.play('s17');
    const c = this.counter;
    c.label.text = c.label.text.replace(/\/ \d+/, `/ ${total}`);
    this.flash(c.x, c.y, this.layout.frame.counter.w * 1.3, 0xffd36b, 0.4);
    A.fromTo(c.scale, { x: 1.3, y: 1.3 }, { x: 1, y: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' });
    const below = c.y + c.children[0].height * 0.5 + 44; // under the ribbon
    const text = this.text(`+${added} FREE SPINS`, 60);
    text.position.set(c.x, below);
    text.scale.set(0.3);
    this.labelLayer.addChild(text);
    this.particles.spawn(this.t('fx/p2_star.webp'), { x: c.x, y: below, count: 10, speed: [120, 300], life: [0.4, 0.75], size: [20, 40], endScale: 0.1 });
    await new Promise((resolve) => {
      A.timeline({ onComplete: resolve })
        .to(text.scale, { x: 1, y: 1, duration: 0.35, ease: 'back.out(2.5)' })
        .to(text, { y: below + 30, alpha: 0, duration: 0.35, ease: 'power1.in' }, 0.95);
    });
    text.destroy();
  }

  /**
   * A count-up panel: plate, title, amount counting up from 0, a fountain of sparks. Big-win tiers (against what the
   * round cost) are climbed during the count: in the title for a big win (tierTitle), on a line under the amount for
   * the bonus total. A tap jumps to the end. Used for big wins, the bonus total and the max win.
   */
  async countPanel({ file, title = '', amountMicro, timesCost = 0, plateWidth, drop = false, minSeconds = 1.2, sub = '', tierTitle = false, maxWin = false }) {
    const f = this.layout.frame.banner;
    const tiers = maxWin ? [] : TIERS.filter((t) => timesCost >= t.min);
    const strong = maxWin || tiers.length > 0;
    this.dim(0.4, 0.3);
    const c = new Container();
    c.position.set(f.cx, f.cy);
    const swirl = new Sprite(this.t('fx/p7_swirl.webp'));
    swirl.anchor.set(0.5);
    swirl.blendMode = 'add';
    swirl.scale.set((plateWidth * 1.4) / swirl.texture.width);
    swirl.alpha = strong ? 0.6 : 0.25;
    const bloom = new Sprite(this.t('fx/p8_bloom.webp'));
    bloom.anchor.set(0.5);
    bloom.blendMode = 'add';
    bloom.tint = 0xffc860;
    bloom.scale.set((plateWidth * 1.5) / bloom.texture.width);
    bloom.alpha = strong ? 0.75 : 0.35;
    const plate = new Sprite(this.t(file));
    plate.anchor.set(0.5);
    plate.scale.set(plateWidth / plate.texture.width);
    // three lines fit in the end panel's window; the banner's sub line (max win) goes under the banner
    const tierLine = tiers.length && !tierTitle;
    const rows = tierLine ? [-0.16, 0.04, 0.22] : [-0.12, 0.12, 0.62];
    const head = this.text(title || (tierTitle && tiers.length ? tiers[0].title : ''), 84);
    head.position.set(0, plate.height * rows[0]);
    const amount = this.text(formatMoney(0, this.currency), 88);
    amount.position.set(0, plate.height * rows[1]);
    c.addChild(swirl, bloom, plate, head, amount);
    let line = null;
    if (sub || tierLine) {
      line = this.text(sub, sub ? 64 : 52);
      line.position.set(0, plate.height * rows[2]);
      line.alpha = sub ? 1 : 0;
      c.addChild(line);
    }
    const tierLabel = tierTitle ? head : line;
    this.overlay.addChild(c);
    const spin = A.to(swirl, { rotation: Math.PI * 2, duration: 8, repeat: -1, ease: 'none' });
    if (drop) sound.play('s18'); // the feature's end panel
    if (maxWin) sound.play('s23');
    if (maxWin || (tierTitle && tiers.length)) sound.sting();
    c.alpha = 0;
    await new Promise((resolve) => {
      const tl = A.timeline({ onComplete: resolve }).to(c, { alpha: 1, duration: 0.15 });
      if (drop) {
        c.y = f.cy - 520;
        tl.to(c, { y: f.cy, duration: 0.55, ease: 'back.out(1.3)' }, 0);
      } else {
        c.scale.set(0.3);
        tl.to(c.scale, { x: 1, y: 1, duration: 0.45, ease: 'back.out(1.8)' }, 0);
      }
    });
    this.shaker.shake(6, 0.3);

    // count up, tier by tier
    const cost = this.cost || 1;
    const segments = [];
    if (tiers.length) {
      let from = 0;
      tiers.forEach((t, i) => {
        const next = tiers[i + 1];
        const to = next ? Math.min(amountMicro, next.min * cost) : amountMicro;
        segments.push({ from, to, seconds: t.seconds, tier: t, index: i });
        from = to;
      });
    } else {
      const seconds = Math.min(4, minSeconds + 0.5 * Math.log10(1 + Math.max(0, timesCost)));
      segments.push({ from: 0, to: amountMicro, seconds, tier: null, index: -1 });
    }
    const fountains = [];
    const spout = { x: f.cx, y: f.cy + plate.height * 0.7, w: plate.width * 0.5 };
    if (maxWin) fountains.push(this.fountain(spout.x, spout.y, spout.w, 40, 1250));
    else if (!tiers.length && timesCost >= 1) fountains.push(this.fountain(spout.x, spout.y, spout.w * 0.8, 8, 760));
    let skipped = false;
    let current = null;
    const counting = sound.loop('s20_win_counter_loop');
    this.onSkip = () => {
      skipped = true;
      if (current) current.finish();
    };
    for (const seg of segments) {
      if (seg.tier) {
        if (!skipped) sound.play(['s21', 's22', 's23'][seg.index]);
        if (seg.index > 0 || !tierTitle) this.showTier(tierLabel, seg.tier.title, seg.index > 0 && !skipped);
        fountains.push(this.fountain(spout.x, spout.y, spout.w, 14 + seg.index * 14, 900 + seg.index * 180));
      }
      if (skipped) continue;
      current = countUp(seg.from, seg.to, seg.seconds, (v) => this.setMoney(amount, v), seg.tier ? 'none' : 'power1.out');
      await current.promise;
    }
    if (counting) counting.stop(0.1);
    if (skipped && tiers.length) sound.play(['s21', 's22', 's23'][tiers.length - 1]); // straight to the top tier
    current = null;
    this.onSkip = null;
    this.setMoney(amount, amountMicro, true);
    A.fromTo(amount.scale, { x: 1.25, y: 1.25 }, { x: 1, y: 1, duration: 0.45, ease: 'back.out(2.2)' });
    this.flash(f.cx, f.cy + amount.y, plateWidth * 0.9, 0xffe7a0, 0.4, this.overlay);
    await this.skippable(skipped ? 0.9 : maxWin ? 2 : 1.4);
    for (const fo of fountains) this.stopFountain(fo);
    await new Promise((resolve) => {
      A.timeline({ onComplete: resolve })
        .to(c, { alpha: 0, duration: 0.3, ease: 'power1.in' })
        .to(c.scale, { x: 0.9, y: 0.9, duration: 0.3, ease: 'power1.in' }, 0);
    });
    spin.kill();
    c.destroy({ children: true });
    this.dim(1, 0.35);
  }

  showTier(label, title, punch) {
    if (!label) return;
    label.text = title;
    label.alpha = 1;
    label.scale.set(punch ? 1.6 : 0.4);
    A.to(label.scale, { x: 1, y: 1, duration: 0.45, ease: 'back.out(2.5)' });
    const f = this.layout.frame.banner;
    const g = this.game.toLocal(label.parent.toGlobal(label.position));
    this.flash(g.x, g.y, f.w * 0.6, 0xffd36b, 0.4, this.overlay);
    if (punch) this.shaker.shake(9, 0.35);
    this.particles.spawn(this.t('fx/p2_star.webp'), { x: g.x, y: g.y, w: f.w * 0.4, count: 10, speed: [150, 380], life: [0.45, 0.8], size: [24, 48], endScale: 0.1 });
  }

  async freeSpinEnd(amountMicro, feature, timesCost = 0) {
    await this.countPanel({
      file: 'bonus/bonus_end_panel.webp',
      title: feature === 'super' ? 'SUPER BONUS WIN' : 'BONUS WIN',
      amountMicro,
      timesCost,
      plateWidth: this.layout.frame.banner.w * 0.95,
      drop: true,
      minSeconds: 1.2,
    });
    sound.music('m1_base_loop', 1.5);
    this.setFreeSpinLook(false, 0.7);
  }

  async wincap(amountMicro) {
    await this.countPanel({
      file: 'bonus/win_banner.webp',
      title: 'MAX WIN',
      sub: '50,000x',
      amountMicro,
      plateWidth: this.layout.frame.banner.w,
      minSeconds: 2.5,
      maxWin: true,
    });
  }

  async finalWin(amountMicro, timesCost, hundredths) {
    // celebration tiers against what the round cost (a bought feature costs 200x / 400x the bet), never on a loss;
    // the max win has its own banner
    if (hundredths >= 5_000_000 || timesCost < TIERS[0].min) return;
    await this.countPanel({
      file: 'bonus/win_banner.webp',
      amountMicro,
      timesCost,
      plateWidth: this.layout.frame.banner.w,
      tierTitle: true,
    });
  }
}

/** Stops every tween on a view and its children (before it is removed). */
function purge(view) {
  if (!view) return;
  gsap.killTweensOf(view);
  if (view.scale) gsap.killTweensOf(view.scale);
  if (view.children) for (const child of view.children) purge(child);
}
