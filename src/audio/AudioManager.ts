import { MusicGenerator } from './MusicGenerator';
import { noiseBuffer, playSfx, type SfxName } from './SoundEffects';

export interface AudioSettings {
  muted: boolean;
  masterVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
}

interface EngineNodes {
  osc1: OscillatorNode;
  osc2: OscillatorNode;
  filter: BiquadFilterNode;
  gain: GainNode;
  squeal: AudioBufferSourceNode;
  squealFilter: BiquadFilterNode;
  squealGain: GainNode;
}

type AudioCtor = new () => AudioContext;

function findAudioContext(): AudioCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioCtor; webkitAudioContext?: AudioCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * Owns the single AudioContext. The context is only created inside a user gesture
 * (`unlock()`), every public method is failure-safe, and muting suspends the context
 * so the output is truly silent.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private engine: EngineNodes | null = null;
  private music: MusicGenerator | null = null;
  private settings: AudioSettings;
  private musicWanted = false;
  private paused = false;
  private hidden = false;
  private failed = false;

  constructor(settings: AudioSettings) {
    this.settings = { ...settings };
  }

  get available(): boolean {
    return !this.failed && findAudioContext() !== null;
  }

  get started(): boolean {
    return this.ctx !== null;
  }

  get engineRunning(): boolean {
    return this.engine !== null;
  }

  get musicPlaying(): boolean {
    return this.music?.playing ?? false;
  }

  /** Must be called from a user-gesture handler (click, key press, touch). */
  unlock(): void {
    if (this.failed) return;
    try {
      if (!this.ctx) {
        const Ctor = findAudioContext();
        if (!Ctor) {
          this.failed = true;
          return;
        }
        const ctx = new Ctor();
        this.ctx = ctx;
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -10;
        limiter.knee.value = 8;
        limiter.ratio.value = 12;
        limiter.attack.value = 0.003;
        limiter.release.value = 0.2;
        const lowpass = ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.value = 9000;
        this.master = ctx.createGain();
        this.musicBus = ctx.createGain();
        this.sfxBus = ctx.createGain();
        this.musicBus.connect(this.master);
        this.sfxBus.connect(this.master);
        this.master.connect(lowpass).connect(limiter).connect(ctx.destination);
        this.music = new MusicGenerator(ctx, this.musicBus);
      }
      this.applyGains();
      this.syncRunning();
    } catch {
      this.failed = true;
      this.ctx = null;
    }
  }

  apply(settings: AudioSettings): void {
    this.settings = { ...settings };
    this.safe(() => {
      this.applyGains();
      this.syncRunning();
    });
  }

  private applyGains(): void {
    if (!this.ctx || !this.master || !this.musicBus || !this.sfxBus) return;
    const t = this.ctx.currentTime;
    const s = this.settings;
    this.master.gain.setTargetAtTime(s.muted ? 0 : clamp01(s.masterVolume) * 0.7, t, 0.03);
    const musicLevel = s.musicEnabled ? clamp01(s.musicVolume) * 0.55 * (this.paused ? 0.35 : 1) : 0;
    this.musicBus.gain.setTargetAtTime(musicLevel, t, 0.08);
    this.sfxBus.gain.setTargetAtTime(clamp01(s.sfxVolume), t, 0.03);
  }

  /** Keep the context suspended whenever nothing should be audible. */
  private syncRunning(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const silent = this.settings.muted || this.hidden || this.settings.masterVolume <= 0;
    if (silent) {
      if (ctx.state === 'running') void ctx.suspend().catch(() => undefined);
    } else if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    if (this.music) {
      const shouldPlay = this.musicWanted && this.settings.musicEnabled && !silent;
      if (shouldPlay && !this.music.playing) this.music.start();
      else if (!shouldPlay && this.music.playing) this.music.stop();
    }
  }

  setMusicWanted(wanted: boolean): void {
    this.musicWanted = wanted;
    this.safe(() => this.syncRunning());
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.safe(() => {
      this.applyGains();
      if (paused) this.updateEngine(0, 0, false);
    });
  }

  setHidden(hidden: boolean): void {
    this.hidden = hidden;
    this.safe(() => this.syncRunning());
  }

  play(name: SfxName): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || this.settings.muted || ctx.state !== 'running') return;
    this.safe(() => playSfx(ctx, this.sfxBus as GainNode, name));
  }

  startEngine(): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || this.engine) return;
    this.safe(() => {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'square';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 500;
      filter.Q.value = 2;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain).connect(this.sfxBus as GainNode);
      const squeal = ctx.createBufferSource();
      squeal.buffer = noiseBuffer(ctx);
      squeal.loop = true;
      const squealFilter = ctx.createBiquadFilter();
      squealFilter.type = 'bandpass';
      squealFilter.frequency.value = 1400;
      squealFilter.Q.value = 4;
      const squealGain = ctx.createGain();
      squealGain.gain.value = 0;
      squeal.connect(squealFilter).connect(squealGain).connect(this.sfxBus as GainNode);
      osc1.start();
      osc2.start();
      squeal.start();
      this.engine = { osc1, osc2, filter, gain, squeal, squealFilter, squealGain };
    });
  }

  stopEngine(): void {
    const e = this.engine;
    this.engine = null;
    if (!e || !this.ctx) return;
    this.safe(() => {
      const t = (this.ctx as AudioContext).currentTime;
      e.gain.gain.setTargetAtTime(0, t, 0.05);
      e.squealGain.gain.setTargetAtTime(0, t, 0.05);
      for (const n of [e.osc1, e.osc2, e.squeal]) n.stop(t + 0.3);
      e.osc1.onended = () => {
        for (const n of [e.osc1, e.osc2, e.filter, e.gain, e.squeal, e.squealFilter, e.squealGain]) n.disconnect();
      };
    });
  }

  /** speedNorm 0..1, drift 0..1 (slip intensity). */
  updateEngine(speedNorm: number, drift: number, boost: boolean): void {
    const e = this.engine;
    const ctx = this.ctx;
    if (!e || !ctx) return;
    this.safe(() => {
      const t = ctx.currentTime;
      const s = clamp01(speedNorm);
      const base = 48 + s * 85 + (boost ? 10 : 0);
      e.osc1.frequency.setTargetAtTime(base, t, 0.06);
      e.osc2.frequency.setTargetAtTime(base * 0.5, t, 0.06);
      e.filter.frequency.setTargetAtTime(350 + s * 900 + (boost ? 300 : 0), t, 0.08);
      e.gain.gain.setTargetAtTime(this.paused ? 0 : 0.05 + s * 0.06, t, 0.08);
      const d = clamp01(drift);
      e.squealGain.gain.setTargetAtTime(this.paused ? 0 : d * 0.12, t, 0.04);
      e.squealFilter.frequency.setTargetAtTime(1100 + d * 500 + s * 200, t, 0.05);
    });
  }

  private safe(fn: () => void): void {
    try {
      fn();
    } catch {
      /* Audio problems must never interrupt the game. */
    }
  }
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}
