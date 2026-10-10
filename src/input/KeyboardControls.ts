import type { InputAction, InputCommand, InputManager } from './InputManager';

export const KEY_ACTIONS: Readonly<Record<string, InputAction>> = {
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  KeyW: 'boost',
  ArrowUp: 'boost',
  KeyS: 'brake',
  ArrowDown: 'brake',
  Space: 'drift',
  ShiftLeft: 'drift',
  ShiftRight: 'drift',
};

export const KEY_COMMANDS: Readonly<Record<string, InputCommand>> = {
  Escape: 'escape',
  KeyP: 'pause',
  KeyM: 'mute',
  KeyF: 'fullscreen',
};

/** True for elements where keys have their own meaning (text fields, sliders, selects...). */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).tagName !== 'string') return false;
  const el = target as HTMLElement;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return true;
  return el.isContentEditable === true;
}

export interface KeyboardOptions {
  /** True while driving: game keys are captured and scrolling is prevented. */
  gameActive: () => boolean;
}

/** Attaches keyboard listeners exactly once and routes them into the InputManager. */
export class KeyboardControls {
  private attached: EventTarget | null = null;

  constructor(
    private readonly input: InputManager,
    private readonly options: KeyboardOptions,
  ) {}

  get isAttached(): boolean {
    return this.attached !== null;
  }

  attach(target: EventTarget): void {
    if (this.attached) return;
    this.attached = target;
    target.addEventListener('keydown', this.onKeyDown as EventListener);
    target.addEventListener('keyup', this.onKeyUp as EventListener);
  }

  detach(): void {
    if (!this.attached) return;
    this.attached.removeEventListener('keydown', this.onKeyDown as EventListener);
    this.attached.removeEventListener('keyup', this.onKeyUp as EventListener);
    this.attached = null;
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const editable = isEditableTarget(e.target);
    const action = KEY_ACTIONS[e.code];
    const active = this.options.gameActive();
    if (action && active && !editable) {
      this.input.pressKey(e.code, action);
      e.preventDefault();
      return;
    }
    const cmd = KEY_COMMANDS[e.code];
    if (!cmd || e.repeat) return;
    // Escape still works from a focused slider so players can always back out of a menu.
    if (editable && cmd !== 'escape') return;
    if (cmd === 'escape' || active) e.preventDefault();
    this.input.command(cmd);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    // Always release, even if focus moved to another element while the key was held.
    this.input.releaseKey(e.code);
    if (KEY_ACTIONS[e.code] && this.options.gameActive() && !isEditableTarget(e.target)) e.preventDefault();
  };
}
