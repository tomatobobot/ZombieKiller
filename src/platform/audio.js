const MUTE_KEY = 'dly_minigame_1022_muted';
class SimpleAudioKit {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = globalThis.localStorage && globalThis.localStorage.getItem(MUTE_KEY) === '1';
    } catch (_) {}
    this._lastPlay = {};
    this._noiseContext=null;this._explosionNoise=null;
  }
  unlock() {
    if (this.muted) return;
    if (!this.ctx) {
      const AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }
  setMuted(flag) {
    this.muted = !!flag;
    try {
      if (globalThis.localStorage) {
        globalThis.localStorage.setItem(MUTE_KEY, this.muted ? '1' : '0');
      }
    } catch (_) {}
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
    const prev = this._lastPlay[key] || 0;
    if (now - prev < minIntervalMs) return false;
    this._lastPlay[key] = now;
    return true;
  }
  _tone(type, freqStart, freqEnd, duration, gainPeak, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), t0 + duration);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(gainPeak, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
    osc.start(t0);
    osc.stop(t0 + duration + 0.01);
  }
  playShoot(weaponId) {
    if (!this._canPlay('shoot', 55)) return;
    switch (weaponId) {
      case 'NengLiangNanNengLiangQiang':
        this._tone('sine', 920, 320, 0.075, 0.06);
        break;
      case 'BingNanBingQiang':
        this._tone('triangle', 1200, 620, 0.075, 0.055);
        break;
      case 'NengLiangNanHongQiang':
        this._tone('sawtooth', 320, 95, 0.11, 0.075);
        break;
      case 'NengLiangNanZiQiang':
        this._tone('sawtooth', 1350, 480, 0.08, 0.055);
        break;
      case 'Gatlin':
        this._tone('square', 460, 170, 0.048, 0.042);
        break;
      case 'RocketLauncher':
        this._tone('sawtooth', 240, 75, 0.14, 0.08);
        break;
      case 'PlasmaRailgun':
        this._tone('sine', 1550, 420, 0.09, 0.065);
        break;
      case 'TeslaArc':
        this._tone('square', 1650, 720, 0.055, 0.048);
        this._tone('triangle', 980, 1480, 0.05, 0.04, 0.02);
        break;
      case 'Flamethrower':
        this._tone('sawtooth', 190, 88, 0.085, 0.06);
        break;
      default:
        this._tone('triangle', 520, 180, 0.06, 0.05);
        break;
    }
  }
  playScrewHit() {
    if (!this._canPlay('screw', 45)) return;
    this._tone('square', 780, 980, 0.04, 0.04);
  }
  playEnemyHit() {
    if (!this._canPlay('hit', 45)) return;
    this._tone('triangle', 220, 110, 0.04, 0.035);
  }
  playBossWindup(style) {
    if(!this._canPlay('bossWindup',200)) return;
    this._tone('sawtooth',style==='roar'?65:100,style==='channel'?280:140,style==='roar'?.55:.26,.035);
    this._tone('sine',55,80,.3,.055);
  }
  playBossAttack(kind) {
    if(!this._canPlay('bossAttack',100)) return;
    if(kind==='mortar' || kind==='slam') {this._tone('sine',110,38,.28,.12);this._tone('sawtooth',180,55,.18,.05);}
    else if(kind==='frost' || kind==='hail') {this._tone('triangle',1300,460,.16,.055);this._tone('sine',680,1600,.08,.035);}
    else if(kind==='venom' || kind==='spit') {this._tone('sawtooth',155,48,.22,.06);this._tone('sine',300,90,.13,.05);}
    else {this._tone('sine',680,160,.16,.065);this._tone('triangle',320,950,.12,.04);}
  }
  playEnemyDie() {
    if (!this._canPlay('die', 55)) return;
    this._tone('sawtooth', 280, 85, 0.1, 0.05);
  }
  playGatePositive() {
    if (!this._canPlay('gatePos', 60)) return;
    this._tone('sine', 523.25, 659.25, 0.11, 0.09, 0);
    this._tone('sine', 659.25, 1046.5, 0.16, 0.09, 0.06);
  }
  playGateNegative() {
    if (!this._canPlay('gateNeg', 80)) return;
    this._tone('sawtooth', 230, 120, 0.18, 0.08, 0);
    this._tone('sawtooth', 165, 95, 0.18, 0.07, 0.07);
  }
  playGateFlip() {
    if (!this._canPlay('gateFlip', 90)) return;
    this._tone('triangle', 440, 554.37, 0.09, 0.08, 0);
    this._tone('triangle', 554.37, 880, 0.15, 0.09, 0.06);
  }
  playWeaponUp() {
    if (!this._canPlay('weaponUp', 120)) return;
    this._tone('triangle', 440, 660, 0.12, 0.09, 0);
    this._tone('sine', 660, 1320, 0.22, 0.09, 0.08);
  }
  playTankSpawn() {
    if (!this._canPlay('tank', 200)) return;
    this._tone('sawtooth', 140, 260, 0.16, 0.09, 0);
    this._tone('triangle', 260, 520, 0.22, 0.09, 0.1);
  }
  playJump() {
    if (!this._canPlay('jump', 180)) return;
    this._tone('sine', 260, 840, 0.24, 0.09, 0);
  }
  playEmp() {
    if (!this._canPlay('emp', 160)) return;
    this._tone('sawtooth', 1400, 160, 0.28, 0.1, 0);
    this._tone('sine', 620, 1280, 0.2, 0.08, 0.05);
  }
  playBoost() {
    if (!this._canPlay('boost', 200)) return;
    this._tone('triangle', 320, 1120, 0.26, 0.09, 0);
  }
  playSkill() {
    if (!this._canPlay('skill', 250)) return;
    this._tone('sawtooth', 180, 72, 0.34, 0.12, 0);
    this._tone('sine', 523.25, 1046.5, 0.28, 0.1, 0.06);
    this._tone('triangle', 783.99, 1567.98, 0.26, 0.09, 0.12);
  }
  playExplosion() {
    if (!this._canPlay('boom', 70)) return;
    if (!this.ctx) return;
    const dur = 0.28;
    if(this._noiseContext!==this.ctx || !this._explosionNoise) {
      const sampleRate=this.ctx.sampleRate,len=Math.floor(sampleRate*dur);
      const buffer=this.ctx.createBuffer(1,len,sampleRate),data=buffer.getChannelData(0);
      for(let i=0;i<len;i++) data[i]=(Math.random()*2-1)*Math.pow(1-i/len,1.8);
      this._noiseContext=this.ctx;this._explosionNoise=buffer;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this._explosionNoise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, this.ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(120, this.ctx.currentTime + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.18, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.onended=()=>{src.disconnect();filter.disconnect();gain.disconnect();src.onended=null;};
    src.start();
    this._tone('sine', 130, 42, 0.25, 0.14);
  }
  playVictory() {
    if (!this._canPlay('victory', 300)) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this._tone('triangle', n, n * 1.01, 0.22, 0.1, idx * 0.09);
    });
  }
  playDefeat() {
    if (!this._canPlay('defeat', 300)) return;
    const notes = [392, 349.23, 293.66, 220];
    notes.forEach((n, idx) => {
      this._tone('sawtooth', n, n * 0.96, 0.24, 0.08, idx * 0.11);
    });
  }
}

const Audio = new SimpleAudioKit();

export { Audio, SimpleAudioKit };
