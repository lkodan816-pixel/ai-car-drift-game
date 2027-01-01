import type { CarState } from './types';

/**
 * Procedural Web Audio synthesizer delivering BMW S58 Inline-6 turbo engine tone,
 * blow-off valve flutter on upshift, snow plow scrape/crunch, drift tire slide,
 * playful pentatonic combo chimes, upgrade cash ding, and impact thuds.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineOscA: OscillatorNode | null = null;
  private engineOscB: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private snowFilter: BiquadFilterNode | null = null;
  private snowGain: GainNode | null = null;
  private driftFilter: BiquadFilterNode | null = null;
  private driftGain: GainNode | null = null;
  private muted = false;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);

      // Continuous Inline-6 engine harmonics
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 320;
      this.engineFilter.Q.value = 3.2;

      this.engineGain = this.ctx.createGain();
      this.engineGain.gain.value = 0.0;

      this.engineOscA = this.ctx.createOscillator();
      this.engineOscA.type = 'sawtooth';
      this.engineOscA.frequency.value = 62;

      this.engineOscB = this.ctx.createOscillator();
      this.engineOscB.type = 'triangle';
      this.engineOscB.frequency.value = 124;

      this.engineOscA.connect(this.engineFilter);
      this.engineOscB.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.masterGain);
      this.engineOscA.start();
      this.engineOscB.start();

      // Shared looped white-noise buffer for snow scrape & tire drift slide
      const bufferLen = this.ctx.sampleRate * 2;
      const noiseBuf = this.ctx.createBuffer(1, bufferLen, this.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const snowSrc = this.ctx.createBufferSource();
      snowSrc.buffer = noiseBuf;
      snowSrc.loop = true;
      this.snowFilter = this.ctx.createBiquadFilter();
      this.snowFilter.type = 'bandpass';
      this.snowFilter.frequency.value = 540;
      this.snowFilter.Q.value = 1.1;
      this.snowGain = this.ctx.createGain();
      this.snowGain.gain.value = 0;
      snowSrc.connect(this.snowFilter);
      this.snowFilter.connect(this.snowGain);
      this.snowGain.connect(this.masterGain);
      snowSrc.start();

      const driftSrc = this.ctx.createBufferSource();
      driftSrc.buffer = noiseBuf;
      driftSrc.loop = true;
      this.driftFilter = this.ctx.createBiquadFilter();
      this.driftFilter.type = 'bandpass';
      this.driftFilter.frequency.value = 1200;
      this.driftFilter.Q.value = 2.8;
      this.driftGain = this.ctx.createGain();
      this.driftGain.gain.value = 0;
      driftSrc.connect(this.driftFilter);
      this.driftFilter.connect(this.driftGain);
      this.driftGain.connect(this.masterGain);
      driftSrc.start();

      this.unlocked = true;
    } catch {
      // Ignore if audio is blocked by environment
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.04);
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  silenceLoops(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain?.gain.setTargetAtTime(0, t, 0.06);
    this.snowGain?.gain.setTargetAtTime(0, t, 0.05);
    this.driftGain?.gain.setTargetAtTime(0, t, 0.05);
  }

  updateContinuous(
    car: CarState,
    snowClearedAmount: number,
    isPlaying: boolean
  ): void {
    if (!this.unlocked || !this.ctx || !isPlaying || this.muted) {
      this.silenceLoops();
      return;
    }
    const t = this.ctx.currentTime;
    const rpmNorm = Math.min(1, Math.max(0, (car.rpm - 900) / 6300));
    const baseFreq = 48 + rpmNorm * 135;

    if (this.engineOscA && this.engineOscB && this.engineFilter && this.engineGain) {
      this.engineOscA.frequency.setTargetAtTime(baseFreq, t, 0.04);
      this.engineOscB.frequency.setTargetAtTime(baseFreq * 1.498, t, 0.04); // BMW inline-6 fifth growl!
      this.engineFilter.frequency.setTargetAtTime(
        260 + rpmNorm * 1450 + (car.isBoosting ? 550 : 0),
        t,
        0.05
      );
      this.engineGain.gain.setTargetAtTime(
        0.06 + rpmNorm * 0.14 + (car.isBoosting ? 0.06 : 0),
        t,
        0.06
      );
    }

    if (this.snowGain && this.snowFilter) {
      const snowVol = Math.min(0.24, snowClearedAmount * 0.09);
      this.snowGain.gain.setTargetAtTime(snowVol, t, 0.05);
      this.snowFilter.frequency.setTargetAtTime(420 + Math.min(600, car.speedMag * 28), t, 0.06);
    }

    if (this.driftGain && this.driftFilter) {
      const slideIntensity = car.isDrifting
        ? Math.min(1, Math.abs(car.lateralSpeed) / 10)
        : 0;
      const isIce = car.surface === 'ice';
      const isSnowy = car.surface === 'snow' || car.snowUnderPlow > 0.35;
      this.driftGain.gain.setTargetAtTime(slideIntensity * (isIce ? 0.09 : isSnowy ? 0.13 : 0.16), t, 0.04);
      this.driftFilter.frequency.setTargetAtTime(
        isIce ? 2100 : isSnowy ? 760 : 1480 + slideIntensity * 320,
        t,
        0.05
      );
    }

    if (car.justShiftedUp) {
      this.playTurboBov();
    }
  }

  playTurboBov(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1950, t);
    osc.frequency.exponentialRampToValueAtTime(640, t + 0.16);
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.19);
  }

  playComboBank(multiplier: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const count = Math.min(notes.length, Math.max(2, multiplier));
    for (let i = 0; i < count; i++) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(notes[i], t + i * 0.055);
      g.gain.setValueAtTime(0.18, t + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(t + i * 0.055);
      osc.stop(t + i * 0.055 + 0.30);
    }
  }

  playUpgradeBuy(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const chord = [659.25, 880, 1318.5];
    chord.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + idx * 0.045);
      g.gain.setValueAtTime(0.2, t + idx * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.045 + 0.35);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + idx * 0.045);
      osc.stop(t + idx * 0.045 + 0.38);
    });
  }

  playImpact(intensity: number): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120 + intensity * 40, t);
    osc.frequency.exponentialRampToValueAtTime(34, t + 0.14);
    g.gain.setValueAtTime(Math.min(0.45, 0.15 + intensity * 0.3), t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.18);
  }

  playVictoryFanfare(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t = this.ctx.currentTime;
    const melody = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    melody.forEach((f, idx) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + idx * 0.09);
      g.gain.setValueAtTime(0.22, t + idx * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, t + idx * 0.09 + 0.55);
      osc.connect(g);
      g.connect(this.masterGain!);
      osc.start(t + idx * 0.09);
      osc.stop(t + idx * 0.09 + 0.6);
    });
  }

  dispose(): void {
    try {
      this.engineOscA?.stop();
      this.engineOscB?.stop();
      void this.ctx?.close();
    } catch {
      // ignore teardown errors
    }
    this.ctx = null;
  }
}
