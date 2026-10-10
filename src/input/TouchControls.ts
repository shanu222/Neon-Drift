import type { InputAction, InputManager } from './InputManager';

export interface RectLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Maps a client-space pointer position into canvas pixel space, accounting for CSS scaling. */
export function toCanvasCoords(
  clientX: number,
  clientY: number,
  rect: RectLike,
  canvasWidth: number,
  canvasHeight: number,
): { x: number; y: number } {
  const w = rect.width > 0 ? rect.width : 1;
  const h = rect.height > 0 ? rect.height : 1;
  return {
    x: ((clientX - rect.left) / w) * canvasWidth,
    y: ((clientY - rect.top) / h) * canvasHeight,
  };
}

interface ButtonSpec {
  action: InputAction;
  label: string;
  aria: string;
  cls: string;
}

const BUTTONS: readonly ButtonSpec[] = [
  { action: 'left', label: '◀', aria: 'Steer left', cls: 'tc-left' },
  { action: 'right', label: '▶', aria: 'Steer right', cls: 'tc-right' },
  { action: 'brake', label: 'BRAKE', aria: 'Brake', cls: 'tc-brake' },
  { action: 'boost', label: 'BOOST', aria: 'Boost', cls: 'tc-boost' },
  { action: 'drift', label: 'DRIFT', aria: 'Drift', cls: 'tc-drift' },
];

/**
 * On-screen touch buttons plus optional swipe steering on the play area.
 * Uses Pointer Events with capture; every release path (up, cancel, lost capture) frees the input.
 */
export class TouchControls {
  readonly root: HTMLElement;
  private readonly buttons = new Map<HTMLElement, InputAction>();
  private swipeId: number | null = null;
  private swipeStartX = 0;
  swipeEnabled = false;
  private attachedSurface: HTMLElement | null = null;

  constructor(
    private readonly input: InputManager,
    container: HTMLElement,
  ) {
    this.root = document.createElement('div');
    this.root.className = 'touch-controls';
    this.root.id = 'touch-controls';
    this.root.hidden = true;
    const leftGroup = document.createElement('div');
    leftGroup.className = 'tc-group tc-group-left';
    const rightGroup = document.createElement('div');
    rightGroup.className = 'tc-group tc-group-right';
    for (const spec of BUTTONS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `tc-btn ${spec.cls}`;
      b.textContent = spec.label;
      b.setAttribute('aria-label', spec.aria);
      b.dataset.action = spec.action;
      b.tabIndex = -1;
      this.bindButton(b, spec.action);
      (spec.action === 'left' || spec.action === 'right' ? leftGroup : rightGroup).appendChild(b);
    }
    this.root.append(leftGroup, rightGroup);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
    container.appendChild(this.root);
  }

  private bindButton(b: HTMLElement, action: InputAction): void {
    this.buttons.set(b, action);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try {
        b.setPointerCapture(e.pointerId);
      } catch {
        /* synthetic or already-released pointers cannot be captured */
      }
      this.input.pressPointer(e.pointerId, action);
      b.classList.add('is-held');
    });
    const release = (e: PointerEvent): void => {
      this.input.releasePointer(e.pointerId);
      b.classList.remove('is-held');
    };
    b.addEventListener('pointerup', release);
    b.addEventListener('pointercancel', release);
    b.addEventListener('lostpointercapture', release);
    // Keyboard/assistive "click" on a touch button should not leave anything held.
    b.addEventListener('click', (e) => e.preventDefault());
  }

  /** Swipe steering on the play surface (canvas). Attached once. */
  attachSwipe(surface: HTMLElement): void {
    if (this.attachedSurface) return;
    this.attachedSurface = surface;
    surface.addEventListener('pointerdown', (e) => {
      if (!this.swipeEnabled || e.pointerType === 'mouse' || this.swipeId !== null) return;
      this.swipeId = e.pointerId;
      this.swipeStartX = e.clientX;
      try {
        surface.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    });
    surface.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.swipeId) return;
      const rect = surface.getBoundingClientRect();
      const start = toCanvasCoords(this.swipeStartX, 0, rect, 1, 1).x;
      const now = toCanvasCoords(e.clientX, 0, rect, 1, 1).x;
      this.input.setAnalogSteer((now - start) / 0.12);
    });
    const end = (e: PointerEvent): void => {
      if (e.pointerId !== this.swipeId) return;
      this.swipeId = null;
      this.input.setAnalogSteer(0);
    };
    surface.addEventListener('pointerup', end);
    surface.addEventListener('pointercancel', end);
    surface.addEventListener('lostpointercapture', end);
  }

  setVisible(visible: boolean): void {
    this.root.hidden = !visible;
  }

  /** Clears visual held states (inputs themselves are cleared through InputManager). */
  reset(): void {
    this.swipeId = null;
    for (const b of this.buttons.keys()) b.classList.remove('is-held');
  }
}
