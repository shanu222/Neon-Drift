import type { GameMode } from '../game/Difficulty';
import type { VehicleInput } from '../game/Physics';
import type { Settings } from '../storage/SaveSchema';

export interface TestVehicle {
  x: number;
  y: number;
  speed: number;
  drifting: boolean;
  driftAngle: number;
  steer: number;
  shields: number;
}

export interface NeonDriftApi {
  getState(): string;
  start(mode: GameMode): void;
  pause(): void;
  resume(): void;
  restart(): void;
  getVehicle(): TestVehicle | null;
  setInput(partial: Partial<VehicleInput>): void;
  clearInput(): void;
  spawnOrb(distance?: number): void;
  crash(): void;
  getScore(): number;
  getOrbs(): number;
  getDistance(): number;
  getSettings(): Settings;
  setSetting<K extends keyof Settings>(key: K, value: Settings[K]): void;
  frameCount(): number;
  loopCount(): number;
  bindCount(): number;
  persistent(): boolean;
  reducedMotion(): boolean;
}

const HOOK = '__NEON_DRIFT__';

export function installTestHooks(api: NeonDriftApi): void {
  Object.defineProperty(window, HOOK, { value: api, configurable: true });
}
