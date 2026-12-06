// Procedural Web Audio Synthesizer — 0 KB external audio assets, rich tactical soundscape
// Handles iOS AudioContext resume, rate limiting, and CrazyGames muteAudio priority.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.musicGain = null;
    this.userMuted = false;
    this.musicEnabled = true;
    this.sdkMuted = false;
    this.adMuted = false;
    this.lastPlayed = {};
    this._ambientTimer = null;
    this._ambientStep = 0;
    this._unlocked = false;
  }

  init() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.gain.value = 0.55;
      this.musicGain.gain.value = 0.14;
      this.sfxGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this._applyMute();
    } catch (_) {}
  }

  // Must be called on user gesture (click / pointerdown / touchend) for iOS & Chrome autoplay
  unlock() {
    if (!this.ctx) this.init();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this.ctx.resume().catch(() => {});
    }
    this._unlocked = true;
    if (this.musicEnabled && !this._ambientTimer) {
      this._startAmbient();
    }
  }

  setSdkMuted(muted) {
    this.sdkMuted = !!muted;
    this._applyMute();
  }

  setAdMuted(muted) {
    this.adMuted = !!muted;
    this._applyMute();
  }

  setUserMuted(muted) {
    this.userMuted = !!muted;
    this._applyMute();
  }

  setMusicEnabled(enabled) {
    this.musicEnabled = !!enabled;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicEnabled ? 0.14 : 0.0001, this.ctx.currentTime, 0.08);
    }
    if (this.musicEnabled && this._unlocked && !this._ambientTimer) {
      this._startAmbient();
    }
  }

  isEffectivelyMuted() {
    return this.sdkMuted || this.adMuted || this.userMuted;
  }

  _applyMute() {
    if (!this.masterGain || !this.ctx) return;
    const target = this.isEffectivelyMuted() ? 0 : 0.85;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.02);
  }

  _canPlay(key, minGapMs = 45) {
    if (!this.ctx || !this._unlocked || this.isEffectivelyMuted()) return false;
    if (this.ctx.state !== 'running') return false;
    const now = performance.now();
    if (this.lastPlayed[key] && now - this.lastPlayed[key] < minGapMs) return false;
    this.lastPlayed[key] = now;
    return true;
  }

  _tone(freq, endFreq, dur, type = 'sine', vol = 0.2, delay = 0, target = null) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(target || this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noise(dur, vol = 0.15, filterFreq = 900, filterType = 'lowpass', delay = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay;
    const sampleCount = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filt = this.ctx.createBiquadFilter();
    filt.type = filterType;
    filt.frequency.setValueAtTime(filterFreq, t);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filt);
    filt.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  playShot(towerType) {
    if (!this._canPlay('shot_' + towerType, towerType === 'sentinel' ? 65 : 85)) return;
    const j = 0.94 + Math.random() * 0.12;
    switch (towerType) {
      case 'sentinel':
        this._tone(620 * j, 260 * j, 0.065, 'triangle', 0.14);
        break;
      case 'pyre':
        this._tone(175 * j, 55, 0.16, 'sine', 0.24);
        this._noise(0.11, 0.14, 650, 'lowpass');
        break;
      case 'glacier':
        this._tone(1050 * j, 1520 * j, 0.11, 'sine', 0.11);
        this._tone(1560 * j, 880 * j, 0.12, 'triangle', 0.06, 0.02);
        break;
      case 'volt':
        this._tone(920 * j, 210 * j, 0.09, 'sawtooth', 0.09);
        this._noise(0.05, 0.08, 2600, 'bandpass');
        break;
      case 'prism':
        this._tone(520 * j, 1280 * j, 0.14, 'sine', 0.13);
        this._tone(1040 * j, 1560 * j, 0.11, 'triangle', 0.07);
        break;
    }
  }

  playExplosion() {
    if (!this._canPlay('boom', 110)) return;
    this._tone(110, 32, 0.22, 'sine', 0.25);
    this._noise(0.18, 0.18, 520, 'lowpass');
  }

  playKill(isBoss = false) {
    if (isBoss) {
      if (!this._canPlay('bosskill', 200)) return;
      const notes = [261.6, 329.6, 392.0, 523.3, 659.3];
      notes.forEach((n, i) => this._tone(n, n * 1.01, 0.32, 'triangle', 0.22, i * 0.07));
      this._noise(0.28, 0.2, 480, 'lowpass');
      return;
    }
    if (!this._canPlay('kill', 55)) return;
    const p = 1 + Math.random() * 0.18;
    this._tone(520 * p, 780 * p, 0.08, 'sine', 0.11);
  }

  playPlace() {
    if (!this._canPlay('place', 40)) return;
    this._tone(240, 420, 0.09, 'triangle', 0.22);
    this._tone(480, 620, 0.08, 'sine', 0.14, 0.04);
  }

  playMerge(newLevel = 2) {
    if (!this._canPlay('merge', 60)) return;
    const base = 300 + Math.min(newLevel, 7) * 55;
    this._tone(base, base * 1.25, 0.14, 'triangle', 0.24, 0);
    this._tone(base * 1.25, base * 1.5, 0.16, 'triangle', 0.22, 0.055);
    this._tone(base * 1.5, base * 2.0, 0.24, 'sine', 0.25, 0.11);
  }

  playSell() {
    if (!this._canPlay('sell', 60)) return;
    this._tone(740, 980, 0.07, 'sine', 0.15, 0);
    this._tone(980, 1240, 0.09, 'sine', 0.13, 0.05);
  }

  playUnlockHex() {
    if (!this._canPlay('unlock', 60)) return;
    this._tone(330, 660, 0.16, 'triangle', 0.2);
    this._tone(495, 990, 0.18, 'sine', 0.15, 0.06);
  }

  playWaveStart(isBoss = false) {
    if (!this._canPlay('wave', 150)) return;
    if (isBoss) {
      this._tone(146.8, 110, 0.45, 'sawtooth', 0.18, 0);
      this._tone(220, 164.8, 0.45, 'triangle', 0.18, 0.08);
      this._tone(110, 82.4, 0.6, 'sawtooth', 0.2, 0.22);
    } else {
      this._tone(330, 392, 0.12, 'triangle', 0.16, 0);
      this._tone(440, 587.3, 0.18, 'triangle', 0.16, 0.09);
    }
  }

  playCoreHit() {
    if (!this._canPlay('corehit', 120)) return;
    this._tone(160, 58, 0.25, 'sawtooth', 0.22);
    this._noise(0.14, 0.18, 420, 'lowpass');
  }

  playRelicPick() {
    if (!this._canPlay('relic', 80)) return;
    [440, 554.4, 659.3, 880].forEach((n, i) => {
      this._tone(n, n, 0.22, 'sine', 0.16, i * 0.055);
    });
  }

  playUiClick() {
    if (!this._canPlay('ui', 30)) return;
    this._tone(580, 440, 0.04, 'triangle', 0.1);
  }

  playError() {
    if (!this._canPlay('err', 100)) return;
    this._tone(210, 140, 0.14, 'sawtooth', 0.14);
  }

  playVictory() {
    if (!this._canPlay('win', 300)) return;
    [392, 493.9, 587.3, 784, 987.8].forEach((n, i) => {
      this._tone(n, n, 0.38, 'triangle', 0.2, i * 0.09);
    });
  }

  playDefeat() {
    if (!this._canPlay('lose', 300)) return;
    [329.6, 293.7, 246.9, 196].forEach((n, i) => {
      this._tone(n, n * 0.96, 0.34, 'triangle', 0.18, i * 0.12);
    });
  }

  // Subtle dark-fantasy crystalline ambient pulse (calm, non-intrusive)
  _startAmbient() {
    if (this._ambientTimer) return;
    const chords = [
      [146.83, 220.0, 293.66, 349.23], // Dm7
      [130.81, 196.0, 261.63, 329.63], // Cmaj7
      [116.54, 174.61, 233.08, 293.66], // Bbmaj7
      [110.0, 164.81, 220.0, 277.18],  // A7
    ];
    this._ambientTimer = setInterval(() => {
      if (!this.ctx || !this.musicEnabled || this.isEffectivelyMuted() || this.ctx.state !== 'running') return;
      const chord = chords[this._ambientStep % chords.length];
      this._ambientStep++;
      const root = chord[0];
      const pad = chord[1 + (this._ambientStep % 3)];
      this._tone(root, root, 2.6, 'sine', 0.22, 0, this.musicGain);
      this._tone(pad * 2, pad * 2, 1.9, 'triangle', 0.08, 0.35, this.musicGain);
    }, 2800);
  }
}

export const sound = new SoundEngine();
