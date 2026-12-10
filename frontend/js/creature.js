// The creature: its eyes in the dark above the board, the heads that strike down on a neck, the cut, and the row of
// multiplier tags kept in the creature (cut heads, regrown heads, heads waiting for the next free spin).
// Art: creature/eyes, creature/head_strike, creature/neck_rope (from neck_texture, tools/make_neck_rope.py),
// symbols/wild, ui/tag_gold and the fx sprites. Pixi Graphics is used only as masks (the two halves of a cut head).

import { Container, Graphics, Mesh, MeshGeometry, Sprite } from '../vendor/pixi.esm.js';
import { A, rand, wait } from './fx.js';
import { sound, multRate } from './sound.js';

const gsap = window.gsap;

const N = 36; // points along a neck
const EYE_X = 349; // eye centres in eyes.webp: x = 800 ± 349, y = 447 (texture pixels, centre 800 x 446.5)
const ROPE_ASPECT = 1024 / 336; // length / width of one repeat of neck_rope.webp, as drawn originally
const SLASH_ANGLE = -0.48; // direction of the stroke in fx/gold_slash.webp

function cubic(a, b, c, d, t) {
  const u = 1 - t;
  const w0 = u * u * u;
  const w1 = 3 * u * u * t;
  const w2 = 3 * u * t * t;
  const w3 = t * t * t;
  return { x: w0 * a.x + w1 * b.x + w2 * c.x + w3 * d.x, y: w0 * a.y + w1 * b.y + w2 * c.y + w3 * d.y };
}

/** A tapered strip with the neck texture repeating along it, drawn along part of a path (t0..t1). */
export class Neck {
  constructor(texture, layer) {
    this.positions = new Float32Array(N * 4);
    this.uvs = new Float32Array(N * 4);
    const indices = new Uint32Array((N - 1) * 6);
    for (let i = 0; i < N - 1; i += 1) indices.set([i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3], i * 6);
    this.geometry = new MeshGeometry({ positions: this.positions, uvs: this.uvs, indices });
    this.geometry.batchMode = 'no-batch'; // drawn on its own so the texture repeats along the whole neck
    this.shadow = new Mesh({ geometry: this.geometry, texture });
    this.shadow.tint = 0x000000;
    this.shadow.alpha = 0.3;
    this.mesh = new Mesh({ geometry: this.geometry, texture });
    this.view = new Container();
    this.view.addChild(this.shadow, this.mesh);
    layer.addChild(this.view);
    this.pts = Array.from({ length: N }, () => ({ x: 0, y: 0 }));
    this.len = new Float32Array(N);
    this.u = new Float32Array(N);
  }

  draw(path, t0, t1, w0, w1, shadow) {
    const { pts, len, u, positions, uvs } = this;
    for (let i = 0; i < N; i += 1) {
      const p = path(t0 + ((t1 - t0) * i) / (N - 1));
      pts[i].x = p.x;
      pts[i].y = p.y;
      len[i] = i ? len[i - 1] + Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y) : 0;
    }
    const total = len[N - 1] || 1;
    const width = (i) => w0 + (w1 - w0) * (len[i] / total) ** 0.85;
    // texture position measured from the head end: the scales travel with the head instead of sliding
    u[N - 1] = 0;
    for (let i = N - 2; i >= 0; i -= 1) u[i] = u[i + 1] + (len[i + 1] - len[i]) / (((width(i) + width(i + 1)) / 2) * ROPE_ASPECT);
    for (let i = 0; i < N; i += 1) {
      const a = pts[Math.max(0, i - 1)];
      const b = pts[Math.min(N - 1, i + 1)];
      let tx = b.x - a.x;
      let ty = b.y - a.y;
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      const hw = width(i) / 2;
      positions[i * 4] = pts[i].x - ty * hw;
      positions[i * 4 + 1] = pts[i].y + tx * hw;
      positions[i * 4 + 2] = pts[i].x + ty * hw;
      positions[i * 4 + 3] = pts[i].y - tx * hw;
      uvs[i * 4] = u[i];
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u[i];
      uvs[i * 4 + 3] = 1;
    }
    this.geometry.getBuffer('aPosition').update();
    this.geometry.getBuffer('aUV').update();
    this.shadow.position.set(shadow, shadow * 1.4);
  }

  destroy() {
    this.view.destroy({ children: true });
    this.geometry.destroy();
  }
}

export class Creature {
  constructor(scene) {
    this.scene = scene;
    this.tray = []; // tags kept in the creature, left to right: {mult, view, inner}
    this.time = 0;
    this.flare = 0; // extra eye glow while awake (0..1)
    this.look = 0; // eyes drift towards a strike (design px)
    this.running = new Set(); // animations that finish in the background (necks pulling back)
    this.flights = new Set(); // tags flying up into the creature
  }

  /** Ends background animations at once (before the scene is rebuilt). */
  finishAll() {
    for (const tl of [...this.running]) tl.progress(1);
    this.running.clear();
  }

  t(file) {
    return this.scene.t(file);
  }

  /** Builds the eyes in `eyesLayer`; necks and heads are drawn in `neckLayer` and `headLayer`, tags in `trayLayer`. */
  build({ eyesLayer, neckLayer, headLayer, trayLayer, frame }) {
    this.neckLayer = neckLayer;
    this.headLayer = headLayer;
    this.trayLayer = trayLayer;
    this.frame = frame;
    const rope = this.t('creature/neck_rope.webp');
    if (rope.source.style.addressMode !== 'repeat') {
      rope.source.style.addressMode = 'repeat';
      rope.source.style.mipmapFilter = 'linear';
      rope.source.autoGenerateMipmaps = true;
      rope.source.style.update?.();
      rope.source.updateMipmaps?.();
    }
    this.ropeTexture = rope;

    const spec = frame.eyes;
    this.eyesScale = spec.w / 1600;
    this.eyesHome = { x: spec.cx, y: spec.cy };
    this.eyes = new Container();
    this.eyes.position.set(spec.cx, spec.cy);
    // mist behind the eyes hides where the necks come out of the dark
    this.rootMist = new Sprite(this.t('fx/mist.webp'));
    this.rootMist.anchor.set(0.5);
    this.rootMist.scale.set((spec.w * 0.9) / this.rootMist.texture.width);
    this.rootMist.position.set(0, spec.w * 0.06);
    this.rootMist.alpha = 0.55;
    const art = new Sprite(this.t('creature/eyes.webp'));
    art.anchor.set(0.5);
    art.scale.set(this.eyesScale);
    this.blooms = [-1, 1].map((side) => {
      const b = new Sprite(this.t('fx/p8_bloom.webp'));
      b.anchor.set(0.5);
      b.blendMode = 'add';
      b.tint = 0xffb03a;
      b.baseScale = (290 * this.eyesScale * 1.9) / b.texture.width;
      b.scale.set(b.baseScale);
      b.position.set(side * EYE_X * this.eyesScale, 0);
      b.alpha = 0.3;
      return b;
    });
    this.eyes.addChild(this.rootMist, art, ...this.blooms);
    if (gsap) gsap.to(art, { y: -4, alpha: 0.92, duration: 2.1, repeat: -1, yoyo: true, ease: 'sine.inOut' });
    eyesLayer.addChild(this.eyes);
    this.nextBlink = rand(3, 6);
    this.drawTray(this.tray.map((t) => t.mult));
  }

  /** Ambient life, called every frame with real seconds: glow, blinks, mist, tags bobbing. */
  tick(dt) {
    if (!this.eyes || this.eyes.destroyed) return;
    this.time += dt;
    const pulse = 0.3 + 0.1 * Math.sin(this.time * 1.9);
    for (const b of this.blooms) b.alpha = Math.min(1, pulse + this.flare);
    this.rootMist.x = Math.sin(this.time * 0.35) * 14;
    this.rootMist.alpha = 0.5 + 0.08 * Math.sin(this.time * 0.6);
    this.eyes.x = this.eyesHome.x + this.look;
    this.nextBlink -= dt;
    if (this.nextBlink <= 0 && !this.busy) {
      this.nextBlink = rand(4, 7);
      gsap.timeline() // ambient: real time
        .to(this.eyes.scale, { y: 0.12, duration: 0.07, ease: 'power2.in' })
        .to(this.eyes.scale, { y: 1, duration: 0.14, ease: 'power2.out' });
    }
    this.tray.forEach((tag, i) => {
      tag.inner.y = Math.sin(this.time * 1.7 + i * 1.3) * 4;
    });
  }

  // ------------------------------------------------------------------ wake

  async wake() {
    const sc = this.scene;
    this.busy = true;
    sound.play('s08');
    sc.dim(0.45, 0.3);
    const tl = A.timeline();
    tl.to(this.eyes.scale, { y: 0.1, duration: 0.1, ease: 'power2.in' })
      .to(this.eyes.scale, { x: 1.08, y: 1.2, duration: 0.16, ease: 'power3.out' })
      .to(this.eyes.scale, { x: 1, y: 1, duration: 0.5, ease: 'elastic.out(1, 0.4)' })
      .to(this, { flare: 0.75, duration: 0.14 }, 0.1)
      .to(this.blooms.map((b) => b.scale), { x: (i) => this.blooms[i].baseScale * 2.2, y: (i) => this.blooms[i].baseScale * 2.2, duration: 0.18, ease: 'power2.out' }, 0.1)
      .to(this.blooms.map((b) => b.scale), { x: (i) => this.blooms[i].baseScale * 1.25, y: (i) => this.blooms[i].baseScale * 1.25, duration: 0.5 }, 0.3)
      .add(() => {
        sc.shaker.shake(8, 0.45);
        for (const b of this.blooms) {
          const p = this.eyes.toGlobal(b.position);
          const g = sc.game.toLocal(p);
          sc.particles.spawn(this.t('fx/p4_ember.webp'), { x: g.x, y: g.y, count: 9, angle: [-Math.PI * 0.95, -Math.PI * 0.05], speed: [140, 320], life: [0.6, 1.1], size: [18, 34], gravity: 260, drag: 1.2, endScale: 0.2, tint: 0xffa040 });
          sc.flash(g.x, g.y, 260 * this.eyesScale * 2, 0xffc060, 0.35);
        }
      }, 0.12);
    await wait(0.62);
  }

  /** Back to sleep after the heads landed. */
  calm() {
    A.to(this, { flare: 0, duration: 0.6 });
    A.to(this.blooms.map((b) => b.scale), { x: (i) => this.blooms[i].baseScale, y: (i) => this.blooms[i].baseScale, duration: 0.6 });
    this.busy = false;
  }

  // ------------------------------------------------------------------ strike

  /** Where a neck comes out of the dark for a strike at x: between the eyes, a little towards the target. */
  rootFor(x) {
    const spec = this.frame.eyes;
    return { x: spec.cx + Math.max(-1, Math.min(1, (x - spec.cx) / 600)) * spec.w * 0.12, y: spec.cy + spec.w * 0.07 };
  }

  /**
   * Heads strike from the creature onto their cells. targets: [{x, y, mult, land()}]; land() puts the Head Wild into
   * the cell and returns its view. fromTray: the heads are the tags waiting in the creature (they leave the row).
   */
  async strike(targets, { fromTray }) {
    this.busy = true;
    const jobs = targets.map((target, i) => wait(i * 0.28).then(() => this.strikeOne(target, fromTray)));
    await Promise.all(jobs);
    A.to(this, { look: 0, duration: 0.4 });
    this.busy = false;
  }

  async strikeOne(target, fromTray) {
    const sc = this.scene;
    const cell = sc.cell;
    const O = this.rootFor(target.x);
    const T = { x: target.x, y: target.y };
    const d = Math.hypot(T.x - O.x, T.y - O.y);
    const side = T.x >= O.x ? 1 : -1;
    const C1 = { x: O.x - side * d * 0.3, y: O.y + d * 0.1 }; // swings out first...
    const C2 = { x: T.x + side * d * 0.1, y: T.y - d * 0.6 }; // ...then comes down onto the cell
    const path = (t) => cubic(O, C1, C2, T, t);

    if (fromTray) this.takeFromTray(target.mult, O);
    A.to(this, { look: Math.max(-12, Math.min(12, (T.x - O.x) / 25)), duration: 0.3 });

    const tex = this.t('creature/head_strike.webp');
    const k = (cell * 1.1) / tex.height; // head height at the cell = 1.1 cells
    const shadow = new Sprite(tex);
    const head = new Sprite(tex);
    for (const s of [shadow, head]) {
      s.anchor.set(0.5, 0.45);
      s.alpha = 0;
    }
    shadow.tint = 0x000000;
    const neck = new Neck(this.ropeTexture, this.neckLayer);
    this.headLayer.addChild(shadow, head);
    const neckEnd = tex.width * k * 0.78; // neck width at the head when the head is at full size
    const neckRoot = cell * 0.36;

    const st = { grow: 0, p: 0, back: 1, fade: 1, alpha: 0 };
    const render = () => {
      const pos = path(st.p);
      const lift = -24 * st.grow * (1 - st.p);
      const s = (0.25 + 0.23 * st.grow) * (1 - st.p) + st.p + 0.45 * Math.sin(Math.PI * st.p);
      const ahead = path(Math.min(1, st.p + 0.02));
      const angle = Math.atan2(ahead.y - pos.y, ahead.x - pos.x) - Math.PI / 2;
      const tilt = Math.max(-0.5, Math.min(0.5, angle * 0.35)) - 0.15 * side * st.grow * (1 - st.p);
      head.position.set(pos.x, pos.y + lift);
      head.scale.set(k * s * st.fade);
      head.rotation = tilt;
      head.alpha = st.alpha;
      shadow.position.set(pos.x + 10 * s, pos.y + lift + 16 * s);
      shadow.scale.copyFrom(head.scale);
      shadow.rotation = tilt;
      shadow.alpha = st.alpha * 0.4;
      const reach = st.p * st.back;
      neck.draw(path, 0, reach, neckRoot, neckRoot + (neckEnd * s * st.fade - neckRoot) * st.back, 9 + 9 * s);
      neck.view.alpha = Math.min(1, st.alpha * 1.4) * Math.min(1, st.back * 3);
    };
    render();

    const tl = A.timeline({ onUpdate: render });
    tl.to(st, { grow: 1, alpha: 1, duration: 0.32, ease: 'sine.out' }) // comes out of the dark, rears up
      .to(st, { p: 1, duration: 0.38, ease: 'power3.in' }, '+=0.08'); // a breath, then the lunge
    await new Promise((resolve) => tl.eventCallback('onComplete', resolve));

    // impact
    sc.impact(T.x, T.y);
    const coin = target.land();
    if (coin) {
      coin.scale.set(1.28);
      A.to(coin.scale, { x: 1, y: 1, duration: 0.4, ease: 'back.out(2.2)' });
      if (coin.tag) {
        coin.tag.scale.set(0);
        A.to(coin.tag.scale, { x: 1, y: 1, duration: 0.35, delay: 0.1, ease: 'back.out(3)' });
      }
    }
    const out = A.timeline({
      onUpdate: render,
      onComplete: () => {
        this.running.delete(out);
        neck.destroy();
        head.destroy();
        shadow.destroy();
      },
    });
    out.to(st, { fade: 0.78, alpha: 0, duration: 0.18, ease: 'power1.in' }) // the head sinks into the medallion
      .to(st, { back: 0, duration: 0.5, ease: 'power2.inOut' }, 0.08); // the neck pulls back into the dark
    this.running.add(out);
    await wait(0.22); // the round goes on while the neck pulls back
  }

  // ------------------------------------------------------------------ cut

  /** Cut heads: a gold slash, the medallion splits in two, its tag flies up into the creature. items: [{view, x, y, mult}] */
  async cut(items) {
    const jobs = items.map((item, i) => wait(i * 0.12).then(() => this.cutOne(item)));
    await Promise.all(jobs);
  }

  async cutOne({ view, x, y, mult }) {
    const sc = this.scene;
    const cell = sc.cell;
    const layer = sc.fxLayer;
    const angle = SLASH_ANGLE + rand(-0.12, 0.12);
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const nx = dy; // normal pointing up-left of the cut
    const ny = -dx;

    sound.play('s10');
    const slash = new Sprite(this.t('fx/gold_slash.webp'));
    slash.anchor.set(0.5);
    slash.blendMode = 'add';
    slash.rotation = angle - SLASH_ANGLE;
    const ks = (cell * 2) / slash.texture.width;
    slash.scale.set(ks * 0.3, ks);
    slash.position.set(x - dx * cell * 0.35, y - dy * cell * 0.35);
    slash.alpha = 0;
    layer.addChild(slash);
    A.timeline({ onComplete: () => slash.destroy() })
      .to(slash, { alpha: 1, duration: 0.04 })
      .to(slash.scale, { x: ks, duration: 0.1, ease: 'power3.out' }, 0)
      .to(slash, { x, y, duration: 0.1, ease: 'power3.out' }, 0)
      .to(slash, { alpha: 0, duration: 0.3, ease: 'power1.in' }, 0.12);
    await wait(0.06);

    // split the medallion along the stroke
    const art = view && view.art;
    let tagPos = { x, y: y + cell * 0.33 };
    if (view && view.tag) {
      tagPos = { x: x + view.tag.x * view.scale.x, y: y + view.tag.y * view.scale.y };
      view.tag.visible = false;
    }
    if (art) {
      const R = cell;
      for (const dir of [1, -1]) {
        const half = new Container();
        half.position.set(x, y);
        const piece = new Sprite(art.texture);
        piece.anchor.set(0.5);
        piece.scale.set(art.scale.x * view.scale.x, art.scale.y * view.scale.y);
        const mask = new Graphics()
          .poly([-dx * R, -dy * R, dx * R, dy * R, dx * R + nx * R * dir, dy * R + ny * R * dir, -dx * R + nx * R * dir, -dy * R + ny * R * dir])
          .fill(0xffffff);
        half.addChild(piece, mask);
        piece.mask = mask;
        sc.fxLayer.addChild(half);
        if (dir === 1) A.call(0.2, () => sound.play('s11')); // the halves crumble into gold dust
        A.timeline({ onComplete: () => half.destroy({ children: true }) })
          .to(half, { x: x + nx * dir * cell * 0.32, duration: 0.55, ease: 'power2.out' }, 0)
          .to(half, { y: y + ny * dir * cell * 0.32, duration: 0.18, ease: 'power2.out' }, 0)
          .to(half, { y: y + cell * 0.95, duration: 0.42, ease: 'power2.in' }, 0.18)
          .to(half, { rotation: dir * 0.55, duration: 0.6, ease: 'power1.out' }, 0)
          .to(half, { alpha: 0, duration: 0.25 }, 0.38);
      }
      view.visible = false;
    }
    sc.flash(x, y, cell * 1.5, 0xffd27a, 0.28);
    for (let i = 0; i < 5; i += 1) {
      const t = (i / 4 - 0.5) * cell * 0.9;
      sc.particles.spawn(this.t('fx/p5_sparks.webp'), { x: x + dx * t, y: y + dy * t, count: 1, angle: [Math.atan2(ny, nx) - 0.5, Math.atan2(ny, nx) + 0.5], speed: [80, 200], life: [0.3, 0.5], size: [cell * 0.35, cell * 0.55], endScale: 0.4, tint: 0xffd27a });
      sc.particles.spawn(this.t('fx/p2_star.webp'), { x: x + dx * t, y: y + dy * t, count: 1, angle: [Math.atan2(-ny, -nx) - 0.5, Math.atan2(-ny, -nx) + 0.5], speed: [60, 160], life: [0.35, 0.6], size: [cell * 0.2, cell * 0.32], endScale: 0.1 });
    }
    sc.shaker.shake(4, 0.2);
    if (view) view.destroy({ children: true });

    // the tag of the cut head flies up into the creature while the board tumbles
    const flight = this.flyToTray(mult, tagPos, sc.cell * 0.62);
    this.flights.add(flight);
    flight.then(() => this.flights.delete(flight));
    await wait(0.3);
  }

  // ------------------------------------------------------------------ tags kept in the creature

  makeTrayTag(mult) {
    const view = new Container();
    const inner = new Container();
    const plate = this.scene.makeTag(mult, this.traySize());
    plate.position.set(0, 0);
    inner.addChild(plate);
    view.addChild(inner);
    this.trayLayer.addChild(view);
    return { mult, view, inner };
  }

  traySize() {
    return 300 * this.frame.waiting.scale * 1.6; // the tag plate is 0.62 of this wide
  }

  slot(i, n) {
    const spec = this.frame.waiting;
    return { x: spec.cx + (i - (n - 1) / 2) * spec.gap, y: spec.y };
  }

  layoutTray(duration = 0.3) {
    const n = this.tray.length;
    this.tray.forEach((tag, i) => {
      if (tag.flying) return; // a tag still flying in goes to its slot when it lands
      const s = this.slot(i, n);
      if (duration > 0) A.to(tag.view, { x: s.x, y: s.y, duration, ease: 'power2.out', overwrite: 'auto' });
      else tag.view.position.set(s.x, s.y);
    });
  }

  /** Redraws the row without animation (after a layout change). */
  drawTray(mults) {
    for (const tag of this.tray) if (!tag.view.destroyed) tag.view.destroy({ children: true });
    this.tray = mults.map((m) => this.makeTrayTag(m));
    this.layoutTray(0);
  }

  async flyToTray(mult, from, fromWidth) {
    const sc = this.scene;
    const tag = this.makeTrayTag(mult);
    tag.flying = true;
    this.tray.push(tag);
    const n = this.tray.length;
    const to = this.slot(n - 1, n);
    this.layoutTray(0.35);
    const startScale = fromWidth / (this.traySize() * 0.62);
    tag.view.position.set(from.x, from.y);
    tag.view.scale.set(startScale);
    const trail = new Sprite(this.t('fx/p8_bloom.webp'));
    trail.anchor.set(0.5);
    trail.blendMode = 'add';
    trail.tint = 0xffc45a;
    trail.scale.set((this.traySize() * 1.2) / trail.texture.width);
    tag.inner.addChildAt(trail, 0);
    const mid = { x: (from.x + to.x) / 2 + (from.x < to.x ? -60 : 60), y: Math.min(from.y, to.y) - 120 };
    const st = { t: 0 };
    await new Promise((resolve) => {
      A.timeline({ onComplete: resolve })
        .to(tag.view.scale, { x: startScale * 1.25, y: startScale * 1.25, duration: 0.12, ease: 'back.out(3)' })
        .to(st, {
          t: 1,
          duration: 0.48,
          ease: 'power2.inOut',
          onUpdate: () => {
            const u = 1 - st.t;
            tag.view.x = u * u * from.x + 2 * u * st.t * mid.x + st.t * st.t * to.x;
            tag.view.y = u * u * from.y + 2 * u * st.t * mid.y + st.t * st.t * to.y;
          },
        })
        .to(tag.view.scale, { x: 1, y: 1, duration: 0.48, ease: 'power2.inOut' }, '<');
    });
    tag.flying = false;
    A.to(trail, { alpha: 0, duration: 0.3, onComplete: () => trail.destroy() });
    tag.view.scale.set(1.25);
    A.to(tag.view.scale, { x: 1, y: 1, duration: 0.3, ease: 'back.out(2.5)' });
    sc.particles.spawn(this.t('fx/p2_star.webp'), { x: to.x, y: to.y, count: 4, speed: [40, 110], life: [0.3, 0.55], size: [18, 30], endScale: 0.1 });
    this.layoutTray(0.25);
  }

  takeFromTray(mult, to) {
    const i = Math.max(0, this.tray.findIndex((t) => t.mult === mult));
    const tag = this.tray[i];
    if (!tag) return;
    this.tray.splice(i, 1);
    gsap.killTweensOf(tag.view);
    A.timeline({ onComplete: () => tag.view.destroy({ children: true }) })
      .to(tag.view.scale, { x: 1.3, y: 1.3, duration: 0.1 })
      .to(tag.view, { x: to.x, y: to.y, alpha: 0, duration: 0.22, ease: 'power2.in' })
      .to(tag.view.scale, { x: 0.4, y: 0.4, duration: 0.22, ease: 'power2.in' }, '<');
    this.layoutTray(0.3);
  }

  /**
   * Regrowth: each cut tag in the row doubles (two tags, or one at the 3-head limit) in a swirl.
   * from: cut heads [{mult}], mults: the new multipliers in the same order.
   */
  async regrow(from, mults) {
    const sc = this.scene;
    await Promise.all([...this.flights]);
    if (this.tray.length !== from.length || this.tray.some((t, i) => t.mult !== from[i].mult)) this.drawTray(from.map((h) => h.mult));
    // how many new heads each cut head gives: two while there is room for the rest, else one (same order as the math)
    const counts = [];
    let left = mults.length;
    from.forEach((_, i) => {
      const rest = from.length - i - 1;
      const c = left - 2 >= rest ? 2 : 1;
      counts.push(c);
      left -= c;
    });
    sound.play('s12');
    const old = this.tray;
    const next = [];
    let j = 0;
    old.forEach((tag, i) => {
      const s = tag.view.position;
      // swirl and flash at the tag
      const swirl = new Sprite(this.t('fx/p7_swirl.webp'));
      swirl.anchor.set(0.5);
      swirl.blendMode = 'add';
      swirl.position.set(s.x, s.y);
      const sw = (this.traySize() * 1.5) / swirl.texture.width;
      swirl.scale.set(sw * 0.2);
      swirl.alpha = 0;
      sc.fxLayer.addChild(swirl);
      A.timeline({ onComplete: () => swirl.destroy() })
        .to(swirl, { alpha: 1, duration: 0.15 })
        .to(swirl.scale, { x: sw, y: sw, duration: 0.5, ease: 'power2.out' }, 0)
        .to(swirl, { rotation: Math.PI * 2.2, duration: 0.8, ease: 'power1.out' }, 0)
        .to(swirl, { alpha: 0, duration: 0.3 }, 0.5);
      A.timeline()
        .to(tag.view.scale, { x: 1.35, y: 1.35, duration: 0.22, ease: 'back.out(2)' })
        .to(tag.view.scale, { x: 1, y: 1, duration: 0.3, ease: 'power2.out' }, 0.42);
      const grown = mults[Math.min(mults.length - 1, j)]; // the first new multiplier of this tag
      A.call(0.22, () => sc.flash(s.x, s.y, this.traySize() * 1.4, 0xffd36b, 0.3));
      A.call(0.22 + i * 0.08, () => sound.play('s13', { rate: multRate(grown) })); // one ping per tag, not a stack
      for (let c = 0; c < counts[i]; c += 1) {
        const m = mults[j];
        j += 1;
        const born = this.makeTrayTag(m);
        born.view.position.set(s.x, s.y);
        born.view.alpha = 0;
        born.view.scale.set(1.35);
        next.push(born);
      }
    });
    await wait(0.22);
    for (const tag of old) tag.view.destroy({ children: true });
    for (const tag of next) {
      tag.view.alpha = 1;
      A.to(tag.view.scale, { x: 1, y: 1, duration: 0.35, ease: 'back.out(2)' });
    }
    this.tray = next;
    this.layoutTray(0.38);
    await wait(0.55);
  }

  /**
   * End of a free spin: every head waits in the creature. Heads still on the board send their tag up, then the row
   * shows `mults` (highest first). survivors: [{x, y, mult, view}]
   */
  async setWaiting(mults, survivors) {
    await Promise.all([...this.flights]);
    const flights = survivors.map((s, i) => wait(i * 0.1).then(() => {
      if (s.view && s.view.tag) {
        A.to(s.view.tag, { alpha: 0.35, duration: 0.2 });
        return this.flyToTray(s.mult, { x: s.x + s.view.tag.x, y: s.y + s.view.tag.y }, this.scene.cell * 0.62);
      }
      return this.flyToTray(s.mult, { x: s.x, y: s.y }, this.scene.cell * 0.62);
    }));
    await Promise.all(flights);
    // put the row in the given order, reusing tags with the same multiplier
    const pool = this.tray.slice();
    const next = mults.map((m) => {
      const i = pool.findIndex((t) => t.mult === m);
      if (i >= 0) return pool.splice(i, 1)[0];
      const tag = this.makeTrayTag(m);
      tag.view.position.set(this.frame.waiting.cx, this.frame.waiting.y);
      tag.view.scale.set(0);
      A.to(tag.view.scale, { x: 1, y: 1, duration: 0.3, ease: 'back.out(2)' });
      return tag;
    });
    for (const extra of pool) A.to(extra.view, { alpha: 0, duration: 0.2, onComplete: () => extra.view.destroy({ children: true }) });
    this.tray = next;
    this.layoutTray(0.3);
    await wait(0.3);
  }

  /** Super bonus: its three x4 heads fly from the intro card into the creature. */
  async arrive(mults, from) {
    for (let i = 0; i < mults.length; i += 1) {
      this.flyToTray(mults[i], { x: from.x + (i - (mults.length - 1) / 2) * 90, y: from.y }, this.traySize() * 0.62);
      await wait(0.12);
    }
    await wait(0.6);
  }

  clearTray(duration = 0.25) {
    for (const tag of this.tray) A.to(tag.view, { alpha: 0, duration, onComplete: () => tag.view.destroy({ children: true }) });
    this.tray = [];
  }
}
