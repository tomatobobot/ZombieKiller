const MUTE_KEY = 'dly_minigame_1022_muted';

const SHOOT_TONES = {
  NengLiangNanNengLiangQiang: [['sine', 920, 320, 0.075, 0.06]],
  BingNanBingQiang: [['triangle', 1200, 620, 0.075, 0.055]],
  NengLiangNanHongQiang: [['sawtooth', 320, 95, 0.11, 0.075]],
  NengLiangNanZiQiang: [['sawtooth', 1350, 480, 0.08, 0.055]],
  Gatlin: [['square', 460, 170, 0.048, 0.042]],
  RocketLauncher: [['sawtooth', 240, 75, 0.14, 0.08]],
  PlasmaRailgun: [['sine', 1550, 420, 0.09, 0.065]],
  TeslaArc: [['square', 1650, 720, 0.055, 0.048], ['triangle', 980, 1480, 0.05, 0.04, 0.02]],
  Flamethrower: [['sawtooth', 190, 88, 0.085, 0.06]],
  default: [['triangle', 520, 180, 0.06, 0.05]]
};

const SFX_PRESETS = {
  playScrewHit: ['screw', 45, [['square', 780, 980, 0.04, 0.04]]],
  playEnemyHit: ['hit', 45, [['triangle', 220, 110, 0.04, 0.035]]],
  playEnemyDie: ['die', 55, [['sawtooth', 280, 85, 0.1, 0.05]]],
  playCritical: ['critical',120,[['triangle',380,72,.09,.09,0],['sine',1260,680,.08,.055,.02]]],
  playTrainHorn: ['railHorn',900,[
    ['sawtooth',349,337,.64,.045],['triangle',440,425,.67,.105],
    ['sawtooth',349,322,.52,.045,.73],['triangle',440,406,.55,.105,.73]
  ]],
  playRailImpact: ['railImpact',200,[
    ['sine',150,34,.35,.17],['sawtooth',315,58,.19,.08],
    ['triangle',1600,260,.13,.085,.018],['square',520,130,.1,.035,.08]
  ]],
  playCrossing: ['crossing', 600, [['sine', 740, 740, .16, .065, 0], ['sine', 554, 554, .23, .06, .2]]],
  playGatePositive: ['gatePos', 60, [['sine', 523.25, 659.25, 0.11, 0.09, 0], ['sine', 659.25, 1046.5, 0.16, 0.09, 0.06]]],
  playGateNegative: ['gateNeg', 80, [['sawtooth', 230, 120, 0.18, 0.08, 0], ['sawtooth', 165, 95, 0.18, 0.07, 0.07]]],
  playGateFlip: ['gateFlip', 90, [['triangle', 440, 554.37, 0.09, 0.08, 0], ['triangle', 554.37, 880, 0.15, 0.09, 0.06]]],
  playWeaponUp: ['weaponUp', 120, [['triangle', 440, 660, 0.12, 0.09, 0], ['sine', 660, 1320, 0.22, 0.09, 0.08]]],
  playTankSpawn: ['tank', 200, [['sawtooth', 140, 260, 0.16, 0.09, 0], ['triangle', 260, 520, 0.22, 0.09, 0.1]]],
  playJump: ['jump', 180, [['sine', 260, 840, 0.24, 0.09, 0]]],
  playEmp: ['emp', 160, [['sawtooth', 1400, 160, 0.28, 0.1, 0], ['sine', 620, 1280, 0.2, 0.08, 0.05]]],
  playBoost: ['boost', 200, [['triangle', 320, 1120, 0.26, 0.09, 0]]],
  playSkill: ['skill', 250, [['sawtooth', 180, 72, 0.34, 0.12, 0], ['sine', 523.25, 1046.5, 0.28, 0.1, 0.06], ['triangle', 783.99, 1567.98, 0.26, 0.09, 0.12]]],
  playVictory: ['victory', 300, [523.25, 659.25, 783.99, 1046.5].map((n, i) => ['triangle', n, n * 1.01, 0.22, 0.1, i * 0.09])],
  playDefeat: ['defeat', 300, [392, 349.23, 293.66, 220].map((n, i) => ['sawtooth', n, n * 0.96, 0.24, 0.08, i * 0.11])]
};

class SimpleAudioKit {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try { this.muted = globalThis.localStorage && globalThis.localStorage.getItem(MUTE_KEY) === '1'; } catch (_) {}
    this._lastPlay = {};
    this._noiseContext = null; this._explosionNoise = null;
  }
  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }
  setMuted(flag) {
    this.muted = !!flag;
    try { if (globalThis.localStorage) globalThis.localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0'); } catch (_) {}
  }
  toggleMute() {
    this.setMuted(!this.muted);
    if (!this.muted) this.unlock();
    return this.muted;
  }
  _canPlay(key, minIntervalMs) {
    if (this.muted) return false;
    if (!this.ctx) this.unlock();
    if (!this.ctx || this.ctx.state !== 'running') return false;
    const now = performance.now();
    if (now - (this._lastPlay[key] || 0) < minIntervalMs) return false;
    this._lastPlay[key] = now;
    return true;
  }
  _tone(type, freqStart, freqEnd, duration, gainPeak, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain); gain.connect(this.ctx.destination);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
    osc.start(t0); osc.stop(t0 + duration + 0.01);
  }
  _seq(key, interval, tones) {
    if (!this._canPlay(key, interval)) return;
    for (const tone of tones) this._tone(...tone);
  }
  playShoot(weaponId) { this._seq('shoot', 55, SHOOT_TONES[weaponId] || SHOOT_TONES.default); }
  playBossWindup(style) {
    this._seq('bossWindup', 200, [
      ['sawtooth', style === 'roar' ? 65 : 100, style === 'channel' ? 280 : 140, style === 'roar' ? 0.55 : 0.26, 0.035],
      ['sine', 55, 80, 0.3, 0.055]
    ]);
  }
  playBossAttack(kind) {
    const tones = kind === 'mortar' || kind === 'slam' ? [['sine', 110, 38, 0.28, 0.12], ['sawtooth', 180, 55, 0.18, 0.05]]
      : kind === 'frost' || kind === 'hail' ? [['triangle', 1300, 460, 0.16, 0.055], ['sine', 680, 1600, 0.08, 0.035]]
      : kind === 'venom' || kind === 'spit' ? [['sawtooth', 155, 48, 0.22, 0.06], ['sine', 300, 90, 0.13, 0.05]]
      : [['sine', 680, 160, 0.16, 0.065], ['triangle', 320, 950, 0.12, 0.04]];
    this._seq('bossAttack', 100, tones);
  }
  playExplosion() {
    if (!this._canPlay('boom', 70) || !this.ctx) return;
    const dur = 0.28;
    if (this._noiseContext !== this.ctx || !this._explosionNoise) {
      const sampleRate = this.ctx.sampleRate, len = Math.floor(sampleRate * dur);
      const buffer = this.ctx.createBuffer(1, len, sampleRate), data = buffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 1.8);
      this._noiseContext = this.ctx; this._explosionNoise = buffer;
    }
    const src = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), gain = this.ctx.createGain();
    src.buffer = this._explosionNoise; filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(120, this.ctx.currentTime + dur);
    gain.gain.setValueAtTime(0.18, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    src.connect(filter); filter.connect(gain); gain.connect(this.ctx.destination);
    src.onended = () => { src.disconnect(); filter.disconnect(); gain.disconnect(); src.onended = null; };
    src.start();
    this._tone('sine', 130, 42, 0.25, 0.14);
  }
}
for (const [method, [key, interval, tones]] of Object.entries(SFX_PRESETS)) {
  SimpleAudioKit.prototype[method] = function () { this._seq(key, interval, tones); };
}

const Audio = new SimpleAudioKit();

export { Audio, SimpleAudioKit };
