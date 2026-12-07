/** Procedural SFX via Web Audio API — no external files required */

export class AudioBus {
  constructor() {
    this.enabled = true;
    this.ctx = null;
    this.master = null;
    this._countdownRate = 1;
  }

  async unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.45;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? 0.45 : 0;
  }

  _t() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  _osc(type, freq, dur, gain = 0.2, slideTo = null) {
    if (!this.enabled || !this.ctx) return;
    const t = this._t();
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo != null) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  _noise(dur, gain = 0.15, filterFreq = 1800) {
    if (!this.enabled || !this.ctx) return;
    const t = this._t();
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t);
    src.stop(t + dur);
  }

  quack() {
    this._osc('sawtooth', 420, 0.12, 0.12, 180);
    this._osc('square', 280, 0.18, 0.08, 120);
    this._noise(0.08, 0.06, 900);
  }

  hit() {
    this._noise(0.1, 0.18, 2400);
    this._osc('triangle', 660, 0.08, 0.1, 220);
  }

  miss() {
    this._osc('sine', 180, 0.15, 0.06, 80);
  }

  fake() {
    this._osc('sawtooth', 160, 0.25, 0.14, 60);
    this._noise(0.2, 0.1, 400);
  }

  combo(tier) {
    const base = 440 + tier * 80;
    this._osc('square', base, 0.1, 0.1);
    this._osc('sine', base * 1.5, 0.18, 0.08);
  }

  event() {
    this._osc('triangle', 520, 0.2, 0.12, 780);
    this._osc('sine', 780, 0.25, 0.1, 1040);
  }

  countdown() {
    this._osc('square', 880 * this._countdownRate, 0.12, 0.12);
  }

  setCountdownUrgency(u) {
    this._countdownRate = 1 + u * 0.5;
  }

  victory() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this._osc('triangle', f, 0.22, 0.1), i * 90);
    });
  }

  ui() {
    this._osc('sine', 640, 0.06, 0.08);
  }
}
