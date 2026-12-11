// Tiny synthesized sound effects (no audio files needed).
export class Sfx {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.last = {};
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.45;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  ok(name, gap = 0.04) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return false;
    const t = this.ctx.currentTime;
    if (this.last[name] && t - this.last[name] < gap) return false;
    this.last[name] = t;
    return true;
  }

  env(gain, t, a, peak, dur) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(peak, t + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  noise(dur, type, f0, f1, peak, q = 1) {
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = c.createBiquadFilter();
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    this.env(g, t, 0.005, peak, dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  tone(dur, type, f0, f1, peak) {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    this.env(g, t, 0.005, peak, dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  hit(heavy) {
    if (!this.ok('hit', 0.03)) return;
    this.noise(heavy ? 0.3 : 0.12, 'lowpass', heavy ? 2500 : 1800, 200, heavy ? 0.9 : 0.6);
    this.tone(heavy ? 0.35 : 0.14, 'sine', heavy ? 160 : 220, 40, heavy ? 0.9 : 0.5);
  }
  guard() { if (this.ok('guard')) { this.tone(0.09, 'square', 1300, 700, 0.15); this.noise(0.08, 'highpass', 3000, 2000, 0.25); } }
  whiff() { if (this.ok('whiff')) this.noise(0.12, 'bandpass', 900, 2400, 0.25, 2); }
  blast() { if (this.ok('blast', 0.05)) { this.noise(0.25, 'bandpass', 2400, 500, 0.4, 3); this.tone(0.2, 'triangle', 700, 180, 0.2); } }
  dash() { if (this.ok('dash')) this.noise(0.22, 'bandpass', 600, 3000, 0.35, 1.5); }
  vanish() { if (this.ok('vanish')) { this.tone(0.14, 'sine', 1800, 200, 0.35); this.noise(0.1, 'highpass', 4000, 1500, 0.3); } }
  charge() { if (this.ok('charge', 0.3)) { this.noise(0.9, 'lowpass', 300, 1400, 0.35); this.tone(0.9, 'sawtooth', 60, 110, 0.08); } }
  transform() { if (this.ok('transform', 0.5)) { this.tone(0.7, 'sawtooth', 80, 900, 0.12); this.noise(0.7, 'bandpass', 400, 3000, 0.4, 0.8); } }
  boom() { if (this.ok('boom', 0.2)) { this.noise(0.9, 'lowpass', 1500, 60, 1.0); this.tone(0.8, 'sine', 120, 30, 1.0); } }
  beam(dur) { if (this.ok('beam', 0.3)) { this.noise(dur, 'lowpass', 900, 2200, 0.5); this.tone(dur, 'sawtooth', 70, 140, 0.1); } }
  ko() { this.boom(); }
}
