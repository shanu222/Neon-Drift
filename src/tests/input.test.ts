import { describe, expect, it } from 'vitest';
import { GameLoop } from '../game/GameLoop';
import { InputManager } from '../input/InputManager';
import { KeyboardControls } from '../input/KeyboardControls';

describe('input', () => {
  it('tracks held keys and clears them', () => {
    const input = new InputManager();
    const buffer = { steer: 0, boost: false, brake: false, drift: false };
    input.pressKey('KeyA', 'left');
    input.pressKey('Space', 'drift');
    input.read(buffer);
    expect(buffer.steer).toBe(-1);
    expect(buffer.drift).toBe(true);
    input.releaseKey('KeyA');
    input.read(buffer);
    expect(buffer.steer).toBe(0);
    expect(buffer.drift).toBe(true);
    input.clear();
    input.read(buffer);
    expect(buffer.drift).toBe(false);
    expect(input.heldCount).toBe(0);
  });

  it('stops steering when the key is released, even if the game has since paused', () => {
    const input = new InputManager();
    let active = true;
    const keys = new KeyboardControls(input, { gameActive: () => active });
    keys.attach(window);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }));
    expect(input.isHeld('right')).toBe(true);
    active = false;
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight', bubbles: true }));
    expect(input.isHeld('right')).toBe(false);
    keys.detach();
    expect(keys.isAttached).toBe(false);
  });

  it('does not capture keys typed into a field', () => {
    const input = new InputManager();
    const keys = new KeyboardControls(input, { gameActive: () => true });
    keys.attach(window);
    const field = document.createElement('input');
    document.body.append(field);
    field.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowLeft', bubbles: true }));
    expect(input.isHeld('left')).toBe(false);
    field.remove();
    keys.detach();
  });

  it('uses analog steer only while no digital steer is held', () => {
    const input = new InputManager();
    const buffer = { steer: 0, boost: false, brake: false, drift: false };
    input.setAnalogSteer(0.4);
    input.read(buffer);
    expect(buffer.steer).toBeCloseTo(0.4);
    input.pressPointer(1, 'left');
    input.read(buffer);
    expect(buffer.steer).toBe(-1);
    input.releasePointer(1);
    input.setAnalogSteer(Number.NaN);
    input.read(buffer);
    expect(buffer.steer).toBe(0);
  });

  it('does not stack animation frames when start is called twice', () => {
    let pending = 0;
    const loop = new GameLoop(
      { update: () => undefined, render: () => undefined },
      () => {
        pending++;
        return pending;
      },
      () => {
        pending = Math.max(0, pending - 1);
      },
      () => 0,
    );
    loop.start();
    loop.start();
    expect(loop.pendingFrames).toBe(1);
    expect(pending).toBe(1);
    loop.stop();
    expect(loop.pendingFrames).toBe(0);
    expect(pending).toBe(0);
  });
});
