import type { AudioStatus } from './types';

/**
 * Procedural Web Audio API engine for Furiosa Racing.
 * - Zero copyrighted external audio files (music/tokyodrift.wav is NOT bundled).
 * - Synthesizes license-free arcade/synthwave racing BGM.
 * - Synthesizes dynamic procedural car engine sound modulated by speed/RPM.
 * - Provides racing SFX hooks (countdown, checkpoint, collision, victory).
 */
class RacingAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  // Procedural engine nodes
  private engineOscMain: OscillatorNode | null = null;
  private engineOscSub: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineRunning = false;

  // Procedural synth BGM sequencer
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private bgmPlaying = false;

  private muted = false;

  // D-minor pentatonic / synthwave bass & lead frequencies (Hz)
  private readonly bassPattern = [
    73.42, 73.42, 87.31, 73.42,
    98.0, 98.0, 110.0, 87.31,
    65.41, 65.41, 73.42, 87.31,
    82.41, 82.41, 98.0, 110.0,
  ];

  private readonly leadPattern = [
    293.66, 0, 349.23, 440.0,
    523.25, 0, 440.0, 392.0,
    349.23, 0, 392.0, 440.0,
    587.33, 523.25, 440.0, 392.0,
  ];

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.7;
      this.masterGain.connect(this.ctx.destination);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.24;
      this.bgmGain.connect(this.masterGain);

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;
      this.engineGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.42;
      this.sfxGain.connect(this.masterGain);
    }
    return this.ctx;
  }

  public async unlock(): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx.state === 'running';
  }

  public getStatus(): AudioStatus {
    return {
      unlocked: this.ctx?.state === 'running',
      muted: this.muted,
      bgmPlaying: this.bgmPlaying,
      engineRunning: this.engineRunning,
    };
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.7, this.ctx.currentTime, 0.03);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * Starts license-free procedural synthwave racing BGM (132 BPM, 16th-note pulse).
   */
  public async startBgm(): Promise<void> {
    const ok = await this.unlock();
    if (!ok || this.bgmPlaying) return;

    this.bgmPlaying = true;
    const stepMs = (60 / 132 / 4) * 1000; // ~113.6 ms per 16th note

    this.bgmTimer = window.setInterval(() => {
      if (!this.ctx || !this.bgmGain || this.muted || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const idx = this.bgmStep % 16;

      // Driving bass pulse
      const bassFreq = this.bassPattern[idx];
      this.triggerSynthNote(bassFreq, 'sawtooth', 0.11, 0.14, 420, now);

      // Arpeggio lead
      const leadFreq = this.leadPattern[idx];
      if (leadFreq > 0) {
        this.triggerSynthNote(leadFreq, 'triangle', 0.14, 0.075, 1800, now);
      }

      // Kick drum on quarter notes (0, 4, 8, 12)
      if (idx % 4 === 0) {
        this.triggerKick(now);
      }

      // Hi-hat tick on off-beats
      if (idx % 2 === 1) {
        this.triggerHiHat(now);
      }

      this.bgmStep = (this.bgmStep + 1) % 64;
    }, stepMs);
  }

  public stopBgm(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.bgmPlaying = false;
  }

  private triggerSynthNote(
    freq: number,
    type: OscillatorType,
    duration: number,
    volume: number,
    cutoff: number,
    startTime: number,
  ): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoff, startTime);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private triggerKick(startTime: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(135, startTime);
    osc.frequency.exponentialRampToValueAtTime(38, startTime + 0.1);

    gain.gain.setValueAtTime(0.28, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.12);

    osc.connect(gain);
    gain.connect(this.bgmGain);

    osc.start(startTime);
    osc.stop(startTime + 0.13);
  }

  private triggerHiHat(startTime: number): void {
    if (!this.ctx || !this.bgmGain) return;
    const bufferSize = Math.floor(this.ctx.sampleRate * 0.03);
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6500, startTime);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.045, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.03);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.bgmGain);

    noise.start(startTime);
  }

  /**
   * Starts continuous procedural car engine sound (idle -> high RPM).
   */
  public async startEngine(): Promise<void> {
    const ok = await this.unlock();
    if (!ok || !this.ctx || !this.engineGain || this.engineRunning) return;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 260;
    this.engineFilter.Q.value = 2.5;

    this.engineOscMain = this.ctx.createOscillator();
    this.engineOscMain.type = 'sawtooth';
    this.engineOscMain.frequency.value = 58;

    this.engineOscSub = this.ctx.createOscillator();
    this.engineOscSub.type = 'triangle';
    this.engineOscSub.frequency.value = 29;

    this.engineOscMain.connect(this.engineFilter);
    this.engineOscSub.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);

    this.engineOscMain.start();
    this.engineOscSub.start();

    this.engineGain.gain.setTargetAtTime(0.11, this.ctx.currentTime, 0.08);
    this.engineRunning = true;
  }

  /**
   * Modulates procedural engine pitch and harmonic tone.
   * @param normalizedSpeed value in [0, 1]
   * @param throttle whether gas pedal is pressed
   */
  public updateEngine(normalizedSpeed: number, throttle = false): void {
    if (!this.engineRunning || !this.ctx || !this.engineOscMain || !this.engineOscSub || !this.engineFilter || !this.engineGain) {
      return;
    }
    const clamped = Math.max(0, Math.min(1, normalizedSpeed));
    const now = this.ctx.currentTime;
    const baseFreq = 55 + clamped * 165 + (throttle ? 12 : 0);

    this.engineOscMain.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.engineOscSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);
    this.engineFilter.frequency.setTargetAtTime(240 + clamped * 1100 + (throttle ? 220 : 0), now, 0.06);
    this.engineGain.gain.setTargetAtTime(0.09 + clamped * 0.08 + (throttle ? 0.03 : 0), now, 0.06);
  }

  public stopEngine(): void {
    if (!this.engineRunning) return;
    try {
      this.engineOscMain?.stop();
      this.engineOscSub?.stop();
      this.engineOscMain?.disconnect();
      this.engineOscSub?.disconnect();
      this.engineFilter?.disconnect();
    } catch {
      // Ignore stop errors if already stopped
    }
    this.engineOscMain = null;
    this.engineOscSub = null;
    this.engineFilter = null;
    if (this.engineGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
    this.engineRunning = false;
  }

  /**
   * Plays a countdown tone (isGo=true plays higher green-light tone).
   */
  public playCountdownTone(isGo = false): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.45 : 0.2));
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.48 : 0.22));
  }

  public playCheckpointChime(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [587.33, 880].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.06);
      gain.gain.setValueAtTime(0.2, now + i * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.06 + 0.16);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + i * 0.06);
      osc.stop(now + i * 0.06 + 0.18);
    });
  }

  public playCollisionThud(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.15);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public dispose(): void {
    this.stopBgm();
    this.stopEngine();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}

export const racingAudio = new RacingAudioEngine();
