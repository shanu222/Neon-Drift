import { noiseBuffer } from './SoundEffects';

const BPM = 104;
const STEP = 60 / BPM / 4;
const LOOKAHEAD = 0.15;
// A minor: Am - F - C - G (root MIDI notes, bass register)
const PROGRESSION = [45, 41, 48, 43];
const ARP = [0, 7, 12, 15, 12, 7, 3, 7];

const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/**
 * Tiny step sequencer for the synthwave soundtrack. Uses a single interval timer that is
 * created on start() and always cleared on stop(), so it can never accumulate.
 */
export class MusicGenerator {
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextTime = 0;
  private step = 0;
  private bus: GainNode | null = null;

  constructor(
    private readonly ctx: AudioContext,
    private readonly out: AudioNode,
  ) {}

  get playing(): boolean {
    return this.timer !== null;
  }

  start(): void {
    if (this.timer !== null) return;
    this.bus = this.ctx.createGain();
    this.bus.gain.value = 0.0001;
    this.bus.gain.exponentialRampToValueAtTime(1, this.ctx.currentTime + 1.2);
    this.bus.connect(this.out);
    this.nextTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.timer = setInterval(() => this.schedule(), 40);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    const bus = this.bus;
    this.bus = null;
    if (bus) {
      const t = this.ctx.currentTime;
      bus.gain.cancelScheduledValues(t);
      bus.gain.setValueAtTime(Math.max(bus.gain.value, 0.0001), t);
      bus.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      setTimeout(() => bus.disconnect(), 400);
    }
  }

  private schedule(): void {
    if (!this.bus) return;
    if (this.ctx.state !== 'running') {
      this.nextTime = this.ctx.currentTime + 0.1;
      return;
    }
    // If the timer was throttled, skip ahead rather than playing a burst of late notes.
    if (this.nextTime < this.ctx.currentTime - 0.2) this.nextTime = this.ctx.currentTime + 0.05;
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step = (this.step + 1) % 64;
    }
  }

  private playStep(step: number, t: number): void {
    const bus = this.bus;
    if (!bus) return;
    const bar = Math.floor(step / 16) % PROGRESSION.length;
    const root = PROGRESSION[bar] as number;
    const s = step % 16;

    if (s % 4 === 0) this.kick(t, bus);
    if (s % 4 === 2) this.hat(t, bus, 0.035);
    if (s % 2 === 0) {
      const note = root + (s % 8 === 6 ? 12 : 0);
      this.voice('sawtooth', midiToHz(note), t, STEP * 1.8, 0.07, 380, bus);
    }
    const arpNote = root + 24 + (ARP[s % ARP.length] as number);
    if (s % 2 === 1 || s === 0) this.voice('square', midiToHz(arpNote), t, STEP * 0.9, 0.022, 2200, bus);
    if (s === 0) {
      for (const iv of [12, 19, 24]) this.voice('triangle', midiToHz(root + iv), t, STEP * 15, 0.02, 1500, bus);
    }
  }

  private voice(type: OscillatorType, freq: number, t: number, dur: number, gain: number, cutoff: number, out: AudioNode): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    f.type = 'lowpass';
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(f).connect(g).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.05);
    osc.onended = () => {
      osc.disconnect();
      f.disconnect();
      g.disconnect();
    };
  }

  private kick(t: number, out: AudioNode): void {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(120, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + 0.3);
    osc.onended = () => {
      osc.disconnect();
      g.disconnect();
    };
  }

  private hat(t: number, out: AudioNode, gain: number): void {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 7000;
    f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(f).connect(g).connect(out);
    src.start(t, (t * 0.37) % 1);
    src.stop(t + 0.08);
    src.onended = () => {
      src.disconnect();
      f.disconnect();
      g.disconnect();
    };
  }
}
