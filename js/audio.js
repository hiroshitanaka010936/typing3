/* TYPE FIGHTER: KEYBOARD CLASH - audio.js
 * Web Audio API による生成音(外部音源なし)。
 * - AudioContext はユーザー操作後に unlock() で開始する
 * - どの処理が失敗してもゲームを止めない(try/catchで握りつぶす)
 */

const clamp01 = (v) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.bgmGain = null;
    this.sfxGain = null;
    this.vol = { master: 0.8, bgm: 0.5, sfx: 0.8, mute: false };
    this.available = typeof window !== "undefined" &&
      !!(window.AudioContext || window.webkitAudioContext);
    this._bgmTimer = null;
    this._bgmStep = 0;
    this._bgmPlaying = false;
    this._unlocked = false;
    this._lastSfxAt = {};
  }

  /** ユーザー操作内で呼ぶ。複数回呼んでも安全。 */
  unlock() {
    if (!this.available) return false;
    try {
      if (!this.ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        this.ctx = new Ctor();
        this.master = this.ctx.createGain();
        this.bgmGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.bgmGain.connect(this.master);
        this.sfxGain.connect(this.master);
        this.master.connect(this.ctx.destination);
        this._applyVolumes();
      }
      if (this.ctx.state === "suspended") {
        const p = this.ctx.resume();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
      this._unlocked = true;
      return true;
    } catch (e) {
      this.available = false;
      return false;
    }
  }

  setVolumes(v) {
    if (v && typeof v === "object") {
      if ("master" in v) this.vol.master = clamp01(v.master);
      if ("bgm" in v) this.vol.bgm = clamp01(v.bgm);
      if ("sfx" in v) this.vol.sfx = clamp01(v.sfx);
      if ("mute" in v) this.vol.mute = !!v.mute;
    }
    this._applyVolumes();
  }

  _applyVolumes() {
    if (!this.ctx) return;
    try {
      const t = this.ctx.currentTime;
      const m = this.vol.mute ? 0 : this.vol.master;
      this.master.gain.setTargetAtTime(m, t, 0.02);
      this.bgmGain.gain.setTargetAtTime(this.vol.bgm * 0.35, t, 0.02);
      this.sfxGain.gain.setTargetAtTime(this.vol.sfx * 0.7, t, 0.02);
    } catch (e) { /* 無視 */ }
  }

  _ready() {
    return this.available && this.ctx && this.ctx.state !== "closed" && this._unlocked;
  }

  /** 単音を鳴らす。 */
  _tone({ freq = 440, dur = 0.1, type = "square", gain = 0.3, slideTo = null, delay = 0, dest = null }) {
    if (!this._ready()) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g);
      g.connect(dest || this.sfxGain);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    } catch (e) { /* 無視 */ }
  }

  /** ノイズバースト(打撃・被弾用)。 */
  _noise({ dur = 0.12, gain = 0.3, filter = 1800, delay = 0 }) {
    if (!this._ready()) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = filter;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(gain, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      src.connect(f); f.connect(g); g.connect(this.sfxGain);
      src.start(t0);
    } catch (e) { /* 無視 */ }
  }

  /** 効果音を鳴らす。同名の連続再生は軽く間引く。 */
  sfx(name) {
    if (!this._ready()) return;
    const now = performance.now();
    const minGap = name === "key" ? 25 : 40;
    if (this._lastSfxAt[name] && now - this._lastSfxAt[name] < minGap) return;
    this._lastSfxAt[name] = now;
    try {
      switch (name) {
        case "key":
          this._tone({ freq: 880, dur: 0.04, type: "square", gain: 0.12 });
          break;
        case "miss":
          this._tone({ freq: 160, dur: 0.14, type: "sawtooth", gain: 0.25, slideTo: 90 });
          break;
        case "attack":
          this._noise({ dur: 0.1, gain: 0.35, filter: 3000 });
          this._tone({ freq: 520, dur: 0.12, type: "sawtooth", gain: 0.25, slideTo: 200 });
          break;
        case "hit":
          this._noise({ dur: 0.18, gain: 0.5, filter: 900 });
          this._tone({ freq: 110, dur: 0.18, type: "square", gain: 0.3, slideTo: 60 });
          break;
        case "hurt":
          this._noise({ dur: 0.22, gain: 0.5, filter: 700 });
          this._tone({ freq: 200, dur: 0.25, type: "sawtooth", gain: 0.3, slideTo: 70 });
          break;
        case "combo":
          this._tone({ freq: 660, dur: 0.08, type: "triangle", gain: 0.25 });
          this._tone({ freq: 990, dur: 0.1, type: "triangle", gain: 0.25, delay: 0.07 });
          break;
        case "guard":
          this._tone({ freq: 1200, dur: 0.1, type: "triangle", gain: 0.25 });
          this._noise({ dur: 0.08, gain: 0.2, filter: 5000 });
          break;
        case "counter":
          this._tone({ freq: 700, dur: 0.1, type: "square", gain: 0.25 });
          this._tone({ freq: 1050, dur: 0.1, type: "square", gain: 0.25, delay: 0.08 });
          this._tone({ freq: 1400, dur: 0.16, type: "square", gain: 0.25, delay: 0.16 });
          break;
        case "warn":
          this._tone({ freq: 440, dur: 0.12, type: "square", gain: 0.2 });
          this._tone({ freq: 330, dur: 0.18, type: "square", gain: 0.2, delay: 0.14 });
          break;
        case "special":
          this._tone({ freq: 220, dur: 0.6, type: "sawtooth", gain: 0.3, slideTo: 880 });
          this._noise({ dur: 0.5, gain: 0.3, filter: 2500, delay: 0.1 });
          this._tone({ freq: 880, dur: 0.3, type: "square", gain: 0.25, delay: 0.5 });
          break;
        case "specialReady":
          [523, 659, 784, 1047].forEach((f, i) =>
            this._tone({ freq: f, dur: 0.12, type: "triangle", gain: 0.25, delay: i * 0.07 }));
          break;
        case "win":
          [523, 659, 784, 1047, 784, 1047].forEach((f, i) =>
            this._tone({ freq: f, dur: 0.18, type: "square", gain: 0.22, delay: i * 0.13 }));
          break;
        case "lose":
          [392, 330, 262, 196].forEach((f, i) =>
            this._tone({ freq: f, dur: 0.3, type: "sawtooth", gain: 0.25, delay: i * 0.22 }));
          break;
        case "ui":
          this._tone({ freq: 740, dur: 0.05, type: "triangle", gain: 0.18 });
          break;
        case "ok":
          this._tone({ freq: 600, dur: 0.07, type: "triangle", gain: 0.2 });
          this._tone({ freq: 900, dur: 0.09, type: "triangle", gain: 0.2, delay: 0.06 });
          break;
        case "countdown":
          this._tone({ freq: 500, dur: 0.12, type: "square", gain: 0.22 });
          break;
        case "go":
          this._tone({ freq: 1000, dur: 0.3, type: "square", gain: 0.28 });
          break;
        default:
          break;
      }
    } catch (e) { /* 無視 */ }
  }

  /* ---------- BGM(簡易シーケンサ) ---------- */
  startBgm(kind = "battle") {
    if (!this._ready() || this._bgmPlaying) return;
    this._bgmPlaying = true;
    this._bgmStep = 0;
    const patterns = {
      battle: { tempo: 150, bass: [110, 110, 131, 110, 147, 110, 131, 98], lead: [440, 0, 523, 0, 659, 523, 440, 0] },
      boss: { tempo: 170, bass: [98, 98, 117, 98, 131, 98, 117, 87], lead: [392, 466, 523, 466, 392, 466, 622, 523] },
      menu: { tempo: 110, bass: [131, 0, 165, 0, 196, 0, 165, 0], lead: [523, 0, 0, 659, 0, 0, 784, 0] }
    };
    const pat = patterns[kind] || patterns.battle;
    const stepMs = 60000 / pat.tempo / 2;
    const tick = () => {
      if (!this._bgmPlaying || !this._ready()) return;
      try {
        const i = this._bgmStep % pat.bass.length;
        const b = pat.bass[i];
        const l = pat.lead[i];
        if (b) this._tone({ freq: b, dur: stepMs / 1000 * 0.9, type: "triangle", gain: 0.5, dest: this.bgmGain });
        if (l) this._tone({ freq: l, dur: stepMs / 1000 * 0.6, type: "square", gain: 0.18, dest: this.bgmGain });
        if (i % 2 === 0) this._noiseBgm(0.03, 0.12);
        this._bgmStep++;
      } catch (e) { /* 無視 */ }
    };
    tick();
    this._bgmTimer = setInterval(tick, stepMs);
  }

  _noiseBgm(dur, gain) {
    if (!this._ready()) return;
    try {
      const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const f = this.ctx.createBiquadFilter();
      f.type = "highpass"; f.frequency.value = 6000;
      const g = this.ctx.createGain();
      g.gain.value = gain;
      src.connect(f); f.connect(g); g.connect(this.bgmGain);
      src.start();
    } catch (e) { /* 無視 */ }
  }

  stopBgm() {
    this._bgmPlaying = false;
    if (this._bgmTimer) {
      clearInterval(this._bgmTimer);
      this._bgmTimer = null;
    }
  }

  /** ページが非表示のとき音を止め、復帰時に再開する。 */
  suspend() {
    try {
      if (this.ctx && this.ctx.state === "running") {
        const p = this.ctx.suspend();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) { /* 無視 */ }
  }

  resume() {
    try {
      if (this.ctx && this.ctx.state === "suspended" && this._unlocked) {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {});
      }
    } catch (e) { /* 無視 */ }
  }
}