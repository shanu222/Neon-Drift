export type SfxName =
  | 'click'
  | 'back'
  | 'orb'
  | 'combo'
  | 'nearMiss'
  | 'hit'
  | 'crash'
  | 'countdown'
  | 'go'
  | 'driftBank'
  | 'perfect'
  | 'comboLost'
  | 'shield'
  | 'gameOver'
  | 'wall';

let noiseCache: WeakMap<BaseAudioContext, AudioBuffer> | null = null;

export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  noiseCache ??= new WeakMap();
  const cached = noiseCache.get(ctx);
  if (cached) return cached;
  const len = Math.floor(ctx.sampleRate * 1.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let seed = 1234567;
  for (let i = 0; i < len; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    data[i] = (seed / 4294967296) * 2 - 1;
  }
  noiseCache.set(ctx, buf);
  return buf;
}

function tone(
  ctx: AudioContext,
  out: AudioNode,
  type: OscillatorType,
  freq: number,
  start: number,
  dur: number,
  gain: number,
  endFreq?: number,
): void {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gain, start + Math.min(0.02, dur / 4));
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(g).connect(out);
  osc.start(start);
  osc.stop(start + dur + 0.05);
  osc.onended = () => {
    osc.disconnect();
    g.disconnect();
  };
}

function noiseBurst(ctx: AudioContext, out: AudioNode, start: number, dur: number, gain: number, freq: number, q = 1): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.setValueAtTime(freq, start);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f).connect(g).connect(out);
  src.start(start, Math.random() * 0.5);
  src.stop(start + dur + 0.05);
  src.onended = () => {
    src.disconnect();
    f.disconnect();
    g.disconnect();
  };
}

/** One-shot sounds. Every node is short-lived and disconnects itself when finished. */
export function playSfx(ctx: AudioContext, out: AudioNode, name: SfxName): void {
  const t = ctx.currentTime + 0.005;
  switch (name) {
    case 'click':
      tone(ctx, out, 'triangle', 880, t, 0.07, 0.18, 1320);
      break;
    case 'back':
      tone(ctx, out, 'triangle', 660, t, 0.08, 0.16, 440);
      break;
    case 'orb':
      tone(ctx, out, 'sine', 988, t, 0.09, 0.22);
      tone(ctx, out, 'sine', 1319, t + 0.06, 0.12, 0.2);
      tone(ctx, out, 'triangle', 1976, t + 0.11, 0.12, 0.08);
      break;
    case 'combo':
      tone(ctx, out, 'square', 523, t, 0.08, 0.07);
      tone(ctx, out, 'square', 784, t + 0.07, 0.12, 0.07);
      break;
    case 'nearMiss':
      noiseBurst(ctx, out, t, 0.25, 0.25, 900, 0.8);
      tone(ctx, out, 'sawtooth', 300, t, 0.2, 0.05, 900);
      break;
    case 'hit':
      noiseBurst(ctx, out, t, 0.35, 0.5, 500, 0.7);
      tone(ctx, out, 'sine', 140, t, 0.35, 0.45, 45);
      break;
    case 'crash':
      noiseBurst(ctx, out, t, 0.9, 0.55, 320, 0.5);
      tone(ctx, out, 'sine', 110, t, 0.8, 0.5, 30);
      tone(ctx, out, 'sawtooth', 220, t + 0.05, 0.6, 0.06, 55);
      break;
    case 'countdown':
      tone(ctx, out, 'square', 440, t, 0.16, 0.1);
      break;
    case 'go':
      tone(ctx, out, 'square', 880, t, 0.35, 0.12);
      tone(ctx, out, 'triangle', 1320, t, 0.35, 0.06);
      break;
    case 'driftBank':
      tone(ctx, out, 'triangle', 660, t, 0.1, 0.12, 990);
      break;
    case 'perfect':
      tone(ctx, out, 'triangle', 660, t, 0.1, 0.13);
      tone(ctx, out, 'triangle', 880, t + 0.08, 0.1, 0.13);
      tone(ctx, out, 'triangle', 1320, t + 0.16, 0.22, 0.12);
      break;
    case 'comboLost':
      tone(ctx, out, 'sawtooth', 330, t, 0.25, 0.06, 165);
      break;
    case 'shield':
      tone(ctx, out, 'sine', 523, t, 0.15, 0.15, 1046);
      tone(ctx, out, 'sine', 784, t + 0.1, 0.2, 0.12, 1568);
      break;
    case 'gameOver':
      tone(ctx, out, 'triangle', 440, t, 0.3, 0.14, 330);
      tone(ctx, out, 'triangle', 330, t + 0.28, 0.35, 0.14, 247);
      tone(ctx, out, 'triangle', 247, t + 0.6, 0.6, 0.14, 165);
      break;
    case 'wall':
      noiseBurst(ctx, out, t, 0.18, 0.25, 1400, 1.2);
      break;
  }
}
