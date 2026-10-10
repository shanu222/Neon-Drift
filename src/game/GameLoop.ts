import { PHYSICS } from './config';

type RafFn = (cb: FrameRequestCallback) => number;
type CafFn = (id: number) => void;

export interface LoopHooks {
  update: (dt: number) => void;
  render: (alpha: number, frameDelta: number) => void;
}

/**
 * Fixed-timestep accumulator. Large deltas (tab switches, stalls) are clamped so the
 * simulation can never "explode"; rendering receives the interpolation factor.
 */
export class FixedStepper {
  accumulator = 0;
  constructor(
    readonly dt: number = PHYSICS.fixedDt,
    readonly maxDelta: number = PHYSICS.maxFrameDelta,
    readonly maxSteps: number = PHYSICS.maxStepsPerFrame,
  ) {}

  /** Returns the number of fixed steps run for this frame delta (seconds). */
  advance(delta: number, step: (dt: number) => void): number {
    const d = Number.isFinite(delta) ? Math.min(Math.max(delta, 0), this.maxDelta) : 0;
    this.accumulator += d;
    let steps = 0;
    while (this.accumulator >= this.dt - 1e-8 && steps < this.maxSteps) {
      step(this.dt);
      this.accumulator -= this.dt;
      steps++;
    }
    if (this.accumulator < 1e-8 || steps >= this.maxSteps) this.accumulator = 0;
    return steps;
  }

  get alpha(): number {
    return Math.min(1, this.accumulator / this.dt);
  }

  reset(): void {
    this.accumulator = 0;
  }
}

/** Single requestAnimationFrame loop. `start()` is idempotent, so loops can never duplicate. */
export class GameLoop {
  private rafId: number | null = null;
  private last = 0;
  readonly stepper = new FixedStepper();
  frames = 0;

  constructor(
    private readonly hooks: LoopHooks,
    private readonly raf: RafFn = (cb) => requestAnimationFrame(cb),
    private readonly caf: CafFn = (id) => cancelAnimationFrame(id),
    private readonly now: () => number = () => performance.now(),
  ) {}

  get running(): boolean {
    return this.rafId !== null;
  }

  /** Number of outstanding animation-frame requests owned by this loop (0 or 1). */
  get pendingFrames(): number {
    return this.rafId === null ? 0 : 1;
  }

  start(): void {
    if (this.rafId !== null) return;
    this.last = this.now();
    this.stepper.reset();
    this.rafId = this.raf(this.frame);
  }

  stop(): void {
    if (this.rafId !== null) this.caf(this.rafId);
    this.rafId = null;
  }

  /** Drop accumulated time, e.g. after resuming from pause. */
  resetClock(): void {
    this.last = this.now();
    this.stepper.reset();
  }

  private readonly frame = (t: number): void => {
    if (this.rafId === null) return;
    this.rafId = this.raf(this.frame);
    const delta = Math.min((t - this.last) / 1000, PHYSICS.maxFrameDelta);
    this.last = t;
    this.frames++;
    this.stepper.advance(delta, this.hooks.update);
    this.hooks.render(this.stepper.alpha, Math.max(0, delta));
  };
}
