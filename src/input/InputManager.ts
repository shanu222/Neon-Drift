import type { VehicleInput } from '../game/Physics';

export type InputAction = 'left' | 'right' | 'boost' | 'brake' | 'drift';
export type InputCommand = 'escape' | 'pause' | 'mute' | 'fullscreen';

/**
 * Single source of truth for held controls. Keyboard keys, touch buttons and swipe steering
 * all write here; gameplay reads one merged VehicleInput per step.
 */
export class InputManager {
  private readonly keyHeld = new Map<string, InputAction>();
  private readonly pointerHeld = new Map<number, InputAction>();
  private analogSteer = 0;
  private readonly commandHandlers: ((cmd: InputCommand) => void)[] = [];

  pressKey(code: string, action: InputAction): void {
    this.keyHeld.set(code, action);
  }

  releaseKey(code: string): void {
    this.keyHeld.delete(code);
  }

  pressPointer(id: number, action: InputAction): void {
    this.pointerHeld.set(id, action);
  }

  releasePointer(id: number): void {
    this.pointerHeld.delete(id);
  }

  setAnalogSteer(value: number): void {
    this.analogSteer = Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : 0;
  }

  /** Drop every held input, e.g. on blur, visibility change, pause or state change. */
  clear(): void {
    this.keyHeld.clear();
    this.pointerHeld.clear();
    this.analogSteer = 0;
  }

  isHeld(action: InputAction): boolean {
    for (const a of this.keyHeld.values()) if (a === action) return true;
    for (const a of this.pointerHeld.values()) if (a === action) return true;
    return false;
  }

  get heldCount(): number {
    return this.keyHeld.size + this.pointerHeld.size + (this.analogSteer !== 0 ? 1 : 0);
  }

  read(out: VehicleInput): VehicleInput {
    const left = this.isHeld('left');
    const right = this.isHeld('right');
    let steer = (right ? 1 : 0) - (left ? 1 : 0);
    if (steer === 0) steer = this.analogSteer;
    out.steer = steer;
    out.boost = this.isHeld('boost');
    out.brake = this.isHeld('brake');
    out.drift = this.isHeld('drift');
    return out;
  }

  onCommand(handler: (cmd: InputCommand) => void): void {
    this.commandHandlers.push(handler);
  }

  command(cmd: InputCommand): void {
    for (const h of this.commandHandlers) h(cmd);
  }
}
