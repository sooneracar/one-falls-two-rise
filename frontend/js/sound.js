// Sound and music with Web Audio: the approved sets in assets/audio (music = OFTR_music_v1, sfx = OFTR_sfx_v2),
// as delivered, with their manifests. Levels are pre-balanced in the sets, so every bus stays at 1.0.
//
// - Loops (music, anticipation, win counter, cave ambience) play only between their manifest loop points.
// - Opus/WebM where the browser decodes it, MP3 otherwise (tried per file).
// - The base music and the ambience start as soon as the game opens, rising gently from silence (owner's note).
//   Browsers allow that only when the page that opened the game passed on the player's click; otherwise they start
//   with the player's first touch, with the same fade-in.
// - A limiter on the master output keeps stacked sounds from clipping.
// - A one-shot that is not decoded yet, or asked for while muted or hidden, is skipped (never played late).

const BASE = 'assets/audio/';
const JITTER = { s02: 0.03, s04: 0.03, s07: 0.03 }; // playback rate varies by +-3 % (sound set notes)
const AMBIENCE = 0.35; // cave ambience level (about -9 dB), so the music leads

function canOpus() {
  try {
    return new Audio().canPlayType('audio/webm; codecs="opus"') !== '';
  } catch {
    return false;
  }
}

async function fetchJson(url) {
  try {
    const r = await fetch(url);
    return r.ok ? r.json() : null;
  } catch {
    return null;
  }
}

class Sound {
  constructor() {
    this.enabled = true;
    this.started = false;
    this.entries = {}; // name -> manifest entry with its folder
    this.codes = {}; // code (s02) -> names of its variants
    this.decoding = new Map(); // name -> Promise<AudioBuffer | null>
    this.decoded = new Map(); // name -> AudioBuffer
    this.last = {}; // code -> last variant played
    this.track = null; // music playing: {name, loop}
    this.wanted = 'm1_base_loop'; // music the game is in
    this.log = null; // test hook: an array gets [ms, name] for every sound played
  }

  /** At page start: the audio context and the first-touch listener (a touch during loading must count). */
  prepare() {
    if (this.ctx !== undefined) return;
    this.ctx = null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC({ latencyHint: 'interactive' });
    } catch {
      this.ctx = null;
      return;
    }
    const c = this.ctx;
    // limiter: only the loudest peaks of stacked sounds are held under 0 dBFS (gain 0.89 offsets its makeup gain)
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = -2;
    this.limiter.knee.value = 2;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.25;
    this.limiter.connect(c.destination);
    this.master = c.createGain();
    this.master.gain.value = 0.89;
    this.master.connect(this.limiter);
    this.musicBus = c.createGain();
    this.musicBus.connect(this.master);
    this.sfxBus = c.createGain();
    this.sfxBus.connect(this.master);
    this.format = canOpus() ? 'webm' : 'mp3';
    const unlock = () => this.unlock();
    for (const type of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(type, unlock, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.apply());
    // the browser may let audio run without a touch: then the music starts as soon as the game is open
    c.addEventListener?.('statechange', () => {
      if (c.state === 'running' && !this.started && this.enabled && !document.hidden) {
        this.started = true;
        this.startBed();
      }
    });
    if (!document.hidden) c.resume?.().catch(() => {});
  }

  /** After the scene: manifests and buffers load in the background. */
  async init() {
    this.prepare();
    if (!this.ctx) return;
    const [sfx, music] = await Promise.all([fetchJson(`${BASE}sfx/manifest.json`), fetchJson(`${BASE}music/manifest.json`)]);
    for (const [name, e] of Object.entries(sfx || {})) this.add(name, e, 'sfx');
    for (const [name, e] of Object.entries(music || {})) this.add(name, e, 'music');
    // the base music and the ambience first, then the effects; the bonus music and the win sting when first needed
    this.load('m1_base_loop').then(() => this.load('m3_win_sting'));
    this.load('s24_cave_ambience_loop');
    for (const [name, e] of Object.entries(this.entries)) if (e.dir === 'sfx') this.load(name);
    if (!this.started && this.ctx.state === 'running' && this.enabled && !document.hidden) this.started = true;
    this.startBed(); // audio may already run (allowed, or the player touched the page while it loaded)
  }

  add(name, entry, dir) {
    this.entries[name] = { ...entry, dir };
    const code = entry.code || name;
    (this.codes[code] = this.codes[code] || []).push(name);
  }

  /** First touch: audio may start. Later touches resume a context the browser suspended. */
  unlock() {
    if (!this.ctx) return;
    if (!this.started) {
      this.started = true;
      this.startBed();
    }
    this.apply();
  }

  /** Ambience and music, once audio may play and the manifests are in: both rise gently from silence. */
  startBed() {
    if (!this.started || this.bed || !this.entries.s24_cave_ambience_loop) return;
    this.bed = true;
    this.load('s24_cave_ambience_loop').then(() => {
      // the cave stays a quiet bed under the music (owner's note: the cave was louder than the music)
      if (!this.ambience) this.ambience = this.startLoop('s24_cave_ambience_loop', this.sfxBus, 3, AMBIENCE);
    });
    this.music(this.wanted, 3);
  }

  /** Muted or hidden: the whole context sleeps (loops pause and continue where they were). */
  apply() {
    if (!this.ctx) return;
    if (this.enabled && !document.hidden) this.ctx.resume?.().catch(() => {});
    else this.ctx.suspend?.();
  }

  setEnabled(on) {
    this.enabled = on;
    this.apply();
  }

  /** Settings: effects (with the ambience) and music on their own. */
  setSfx(on) {
    this.sfxOn = on;
    if (this.sfxBus) this.sfxBus.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.musicBus) this.musicBus.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.05);
  }

  /** Audio already allowed to play (no touch needed). */
  running() {
    return Boolean(this.ctx && this.ctx.state === 'running');
  }

  audible() {
    return Boolean(this.ctx && this.enabled && this.started && !document.hidden && this.ctx.state === 'running');
  }

  load(name) {
    if (!this.decoding.has(name)) this.decoding.set(name, this.decode(name));
    return this.decoding.get(name);
  }

  async decode(name) {
    const e = this.entries[name];
    if (!e || !this.ctx) return null;
    for (const ext of this.format === 'webm' ? ['webm', 'mp3'] : ['mp3']) {
      try {
        const r = await fetch(`${BASE}${e.dir}/${ext}/${name}.${ext}`);
        if (!r.ok) continue;
        const data = await r.arrayBuffer();
        // callback form: older Safari has no promise version
        const buffer = await new Promise((resolve, reject) => this.ctx.decodeAudioData(data, resolve, reject));
        this.decoded.set(name, buffer);
        return buffer;
      } catch {
        // try the next format
      }
    }
    return null;
  }

  pick(code) {
    const names = this.codes[code];
    if (!names) return null;
    if (names.length === 1) return names[0];
    let name;
    do name = names[Math.floor(Math.random() * names.length)];
    while (name === this.last[code]);
    this.last[code] = name;
    return name;
  }

  /** One-shot effect by code (s05) or name: a random variant, never the same twice in a row. */
  play(code, { rate = 1, volume = 1, delay = 0, bus } = {}) {
    if (!this.audible()) return;
    const name = this.entries[code] ? code : this.pick(code);
    const buffer = name && this.decoded.get(name);
    if (!buffer) {
      if (name) this.load(name);
      return;
    }
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = buffer;
    const jitter = JITTER[this.entries[name].code] || 0;
    src.playbackRate.value = rate * (1 + jitter * (Math.random() * 2 - 1));
    let out = src;
    if (volume !== 1) {
      out = c.createGain();
      out.gain.value = volume;
      src.connect(out);
    }
    out.connect(bus || this.sfxBus);
    src.start(c.currentTime + delay);
    if (this.log) this.log.push([Math.round(performance.now()), name]);
  }

  /** Loop between the manifest loop points, with a fade-in. Returns {stop(fade)} or null if not loaded yet. */
  startLoop(name, bus, fadeIn = 0.05, volume = 1) {
    const buffer = this.decoded.get(name);
    if (!buffer || !this.ctx) {
      this.load(name);
      return null;
    }
    const e = this.entries[name];
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.loopStart = e.loop_start_s ?? 0;
    src.loopEnd = e.loop_end_s ?? buffer.duration;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0, c.currentTime);
    gain.gain.linearRampToValueAtTime(volume, c.currentTime + fadeIn);
    src.connect(gain);
    gain.connect(bus || this.sfxBus);
    src.start(c.currentTime, src.loopStart);
    if (this.log) this.log.push([Math.round(performance.now()), `${name} (loop)`]);
    let stopped = false;
    return {
      stop: (fade = 0.15) => {
        if (stopped) return;
        stopped = true;
        const t = c.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(gain.gain.value, t);
        gain.gain.linearRampToValueAtTime(0, t + fade);
        src.stop(t + fade + 0.02);
      },
    };
  }

  /** Effect loop (anticipation, win counter): only while it is audible. */
  loop(name) {
    if (!this.audible()) return null;
    return this.startLoop(name, this.sfxBus, 0.05);
  }

  /** Music for the part of the game we are in: crossfades to `name` (loads it first if needed). */
  async music(name, fade = 1) {
    this.wanted = name;
    if (!this.ctx || !this.started || !this.entries[name]) return;
    if (this.track && this.track.name === name) return;
    await this.load(name);
    if (this.wanted !== name || (this.track && this.track.name === name)) return;
    const old = this.track;
    this.track = { name, loop: this.startLoop(name, this.musicBus, fade) };
    if (old && old.loop) old.loop.stop(fade);
  }

  /** Lowers the music (a win sting on top), then brings it back. */
  duck(level, seconds) {
    if (!this.ctx) return;
    if (this.musicOn === false) return;
    const g = this.musicBus.gain;
    const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(level, t + 0.3);
    g.setValueAtTime(level, t + 0.3 + seconds);
    g.linearRampToValueAtTime(1, t + 1.3 + seconds);
  }

  /** The win sting (music set), on top of the ducked music. */
  sting() {
    if (!this.audible() || this.musicOn === false) return;
    if (!this.decoded.get('m3_win_sting')) {
      this.load('m3_win_sting');
      return;
    }
    this.duck(0.25, 9);
    this.play('m3_win_sting', { bus: this.master });
  }
}

export const sound = new Sound();

/** Playback rate for the doubling sound of a multiplier (sound set notes): 2^(k/12), k = log2(mult) - 1, max 7. */
export function multRate(mult) {
  const k = Math.min(7, Math.max(0, Math.log2(Math.max(2, mult)) - 1));
  return 2 ** (k / 12);
}
