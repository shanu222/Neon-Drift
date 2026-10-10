export type AppState =
  | 'boot'
  | 'menu'
  | 'garage'
  | 'howto'
  | 'settings'
  | 'countdown'
  | 'playing'
  | 'paused'
  | 'results';

/** Allowed transitions. Anything not listed is rejected, so invalid combinations cannot occur. */
const TRANSITIONS: Record<AppState, readonly AppState[]> = {
  boot: ['menu'],
  menu: ['garage', 'howto', 'settings', 'countdown'],
  garage: ['menu', 'countdown', 'results'],
  howto: ['menu', 'paused'],
  settings: ['menu', 'paused'],
  countdown: ['playing', 'paused', 'menu'],
  playing: ['paused', 'results', 'menu'],
  paused: ['playing', 'countdown', 'menu', 'settings', 'howto'],
  results: ['countdown', 'menu', 'garage'],
};

export type StateListener = (to: AppState, from: AppState) => void;

export class StateManager {
  private current: AppState = 'boot';
  private readonly listeners: StateListener[] = [];

  get state(): AppState {
    return this.current;
  }

  can(to: AppState): boolean {
    return TRANSITIONS[this.current].includes(to);
  }

  /** Performs the transition if allowed. Returns false (and changes nothing) otherwise. */
  go(to: AppState): boolean {
    if (!this.can(to)) return false;
    const from = this.current;
    this.current = to;
    for (const l of this.listeners) l(to, from);
    return true;
  }

  onChange(listener: StateListener): void {
    this.listeners.push(listener);
  }

  is(...states: AppState[]): boolean {
    return states.includes(this.current);
  }
}
