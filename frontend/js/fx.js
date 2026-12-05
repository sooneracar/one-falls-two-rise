// Effects toolkit: round timing, pooled particles, light flashes, screen shake and count-ups.
// Everything is drawn with the approved fx sprites (assets/img/fx). Glow sprites use additive blending, so they add
// light to what is behind them instead of covering it.
//
// Time: round animations are made with A.to / A.fromTo / A.timeline / A.call, which scale every duration by
// clock.k (1 = normal, 0.4 = turbo, less while the player hurries the round). The speed is applied when an animation
// is created, so changing it never disturbs animations already running. Ambient life uses plain GSAP / real time.

import { Sprite } from '../vendor/pixi.esm.js';

const gsap = window.gsap;

export const clock = { k: 1 };

function scaled(vars) {
  const v = { ...vars };
  v.duration = (v.duration ?? 0.5) * clock.k;
  if (v.delay) v.delay *= clock.k;
  if (v.repeatDelay) v.repeatDelay *= clock.k;
  return v;
}

/** GSAP with round timing. */
export const A = {
  to: (target, vars) => gsap.to(target, scaled(vars)),
  fromTo: (target, from, vars) => gsap.fromTo(target, from, scaled(vars)),
  timeline(vars = {}) {
    const tl = gsap.timeline({ ...vars, delay: (vars.delay || 0) * clock.k });
    tl.timeScale(1 / clock.k);
    return tl;
  },
  call: (seconds, fn) => gsap.delayedCall(seconds * clock.k, fn),
};

export const rand = (a, b) => a + Math.random() * (b - a);
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
const range = (v) => (Array.isArray(v) ? rand(v[0], v[1]) : v);

/** Promise that resolves after `seconds` of round time. */
export function wait(seconds) {
  return new Promise((resolve) => {
    if (seconds <= 0) resolve();
    else A.call(seconds, resolve);
  });
}

/** Grey tint (0..1 brightness) as a Pixi colour number. */
export function grey(v) {
  const c = Math.max(0, Math.min(255, Math.round(v * 255)));
  return (c << 16) | (c << 8) | c;
}

/**
 * Pooled sprite particles, updated on the Pixi ticker.
 *   spawn(texture, {x, y, w, h, count, angle, speed, life, size, endScale, gravity, drag, spin, alpha, fadeIn,
 *                   blend, tint, delay, rotation, ambient, sway})
 * Ranges are [min, max]. `size` is the start width in design pixels; `angle` is the direction of travel in radians
 * (0 = right, -PI/2 = up); `w`/`h` spread the start positions over a box centred on x, y.
 */
export class Particles {
  constructor(layer, ticker) {
    this.layer = layer;
    this.pool = [];
    this.live = [];
    ticker.add((t) => this.update(t));
  }

  spawn(texture, o = {}) {
    const count = o.count ?? 1;
    for (let i = 0; i < count; i += 1) {
      const p = this.pool.pop() || new Sprite();
      p.texture = texture;
      p.anchor.set(0.5);
      p.blendMode = o.blend || 'add';
      p.tint = Array.isArray(o.tint) ? pick(o.tint) : (o.tint ?? 0xffffff);
      p.x = o.x + (o.w ? rand(-o.w / 2, o.w / 2) : 0);
      p.y = o.y + (o.h ? rand(-o.h / 2, o.h / 2) : 0);
      const angle = range(o.angle ?? [0, Math.PI * 2]);
      const speed = range(o.speed ?? [60, 160]);
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.life = range(o.life ?? [0.5, 0.9]);
      p.age = -range(o.delay ?? 0);
      p.base = range(o.size ?? 40) / texture.width;
      p.endScale = o.endScale ?? 0.3;
      p.gravity = o.gravity ?? 0;
      p.drag = o.drag ?? 0;
      p.spin = range(o.spin ?? 0);
      p.rotation = range(o.rotation ?? [0, Math.PI * 2]);
      p.alpha0 = o.alpha ?? 1;
      p.fadeIn = o.fadeIn ?? 0.1;
      p.ambient = Boolean(o.ambient);
      p.sway = o.sway ?? 0;
      p.swayPhase = rand(0, Math.PI * 2);
      p.alpha = 0;
      p.scale.set(p.base);
      p.visible = p.age >= 0;
      this.layer.addChild(p);
      this.live.push(p);
    }
  }

  update(ticker) {
    const real = Math.min(ticker.deltaMS, 50) / 1000;
    const round = real / clock.k;
    for (let i = this.live.length - 1; i >= 0; i -= 1) {
      const p = this.live[i];
      const dt = p.ambient ? real : round;
      p.age += dt;
      if (p.age < 0) continue;
      p.visible = true;
      const k = p.age / p.life;
      if (k >= 1) {
        this.live.splice(i, 1);
        p.removeFromParent();
        this.pool.push(p);
        continue;
      }
      if (p.drag) {
        const d = Math.max(0, 1 - p.drag * dt);
        p.vx *= d;
        p.vy *= d;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt + (p.sway ? Math.sin(p.age * 2.2 + p.swayPhase) * p.sway * dt : 0);
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;
      const fade = k < p.fadeIn ? k / p.fadeIn : 1 - (k - p.fadeIn) / (1 - p.fadeIn);
      p.alpha = p.alpha0 * Math.max(0, fade);
      p.scale.set(p.base * (1 + (p.endScale - 1) * k));
    }
  }

  clear() {
    for (const p of this.live) {
      p.removeFromParent();
      this.pool.push(p);
    }
    this.live.length = 0;
  }
}

/** Screen shake of a container around its resting position; overlapping shakes keep the strongest. */
export class Shaker {
  constructor(target, ticker) {
    this.target = target;
    this.amp = 0;
    this.time = 0;
    this.duration = 0;
    this.home = { x: target.x, y: target.y };
    ticker.add((t) => this.update(t));
  }

  setHome(x, y) {
    this.home = { x, y };
    if (this.time >= this.duration) this.target.position.set(x, y);
  }

  shake(amp, duration) {
    const left = this.duration - this.time;
    const current = left > 0 ? this.amp * (left / this.duration) : 0;
    if (amp < current) return;
    this.amp = amp;
    this.duration = duration;
    this.time = 0;
  }

  update(ticker) {
    if (this.time >= this.duration) return;
    this.time += Math.min(ticker.deltaMS, 50) / 1000 / clock.k;
    const k = Math.max(0, 1 - this.time / this.duration);
    const a = this.amp * k * k;
    const s = this.target.scale.x || 1;
    if (k <= 0) this.target.position.set(this.home.x, this.home.y);
    else this.target.position.set(this.home.x + rand(-a, a) * s, this.home.y + rand(-a, a) * s);
  }
}

/**
 * Count a number from `from` to `to` over `duration` round seconds. Returns {promise, finish()}: finish() jumps to
 * the end (used when the player taps to skip).
 */
export function countUp(from, to, duration, onUpdate, ease = 'power1.out') {
  const box = { v: from };
  let tween;
  const promise = new Promise((resolve) => {
    tween = A.to(box, {
      v: to,
      duration,
      ease,
      onUpdate: () => onUpdate(box.v),
      onComplete: () => {
        onUpdate(to);
        resolve();
      },
    });
  });
  return {
    promise,
    finish() {
      if (tween.progress() < 1) tween.progress(1);
    },
  };
}
