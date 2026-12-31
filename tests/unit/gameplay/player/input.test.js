// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Input } from '../../../../src/platform/input.js';

let input;
afterEach(() => {
  input?.dispose();
  input = null;
  vi.restoreAllMocks();
  vi.useRealTimers();
});
const key = (type, code, options = {}) =>
  window.dispatchEvent(new KeyboardEvent(type, { code, ...options }));

describe('browser input adapter', () => {
  it('preserves saved controls and uses the regular Fire and selection bindings for the shield', () => {
    input = new Input(document.createElement('canvas'));
    const saved = input.getKeyBindings();
    delete saved.equipShield;
    saved.shield = { keys: ['KeyB'], mouse: [] };
    saved.jump.keys = ['KeyH'];
    input.setKeyBindings(saved);
    key('keydown', 'KeyB');
    input.update(1 / 60);
    expect(input.anyPressed()).toBe(false);
    expect(input.keyLabel('jump')).toBe('H');
    expect(input.keyLabel('equipShield')).toBe('5');
    expect(input.updateBinding('equipShield', 'key', 'KeyH')).toBe('jump');
    key('keydown', 'Digit5');
    document.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
    input.update(1 / 60);
    expect(input.pressed('equipShield')).toBe(true);
    expect(input.down('fire')).toBe(true);
    document.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
    input.update(1 / 60);
    expect(input.released('fire')).toBe(true);
  });

  it('normalizes keyboard movement, detects edges and releases held keys on blur', () => {
    input = new Input(document.createElement('canvas'));
    key('keydown', 'KeyW');
    key('keydown', 'KeyD');
    input.update(1 / 60);
    expect(Math.hypot(input.move.x, input.move.y)).toBeCloseTo(1);
    expect(input.pressed('forward')).toBe(true);
    expect(input.anyPressed()).toBe(true);
    input.update(1 / 60);
    expect(input.pressed('forward')).toBe(false);
    key('keyup', 'KeyW');
    input.update(1 / 60);
    expect(input.released('forward')).toBe(true);
    key('keydown', 'Space', { repeat: true });
    expect(input.keys.jump).not.toBe(true);
    input.consume('right');
    expect(input.down('right')).toBe(false);
    window.dispatchEvent(new Event('blur'));
    input.update(1 / 60);
    expect(input.move.x).toBe(0);
    expect(input.anyPressed()).toBe(false);
    expect(input.idleSeconds).toBeGreaterThanOrEqual(0);
  });

  it('leaves T free and gives katana and shield separate number keys', () => {
    input = new Input(document.createElement('canvas'));
    key('keydown', 'KeyT');
    input.update(1 / 60);
    expect(input.pressed('talk')).toBe(false);
    expect(input.updateBinding('jump', 'key', 'KeyT')).toBeNull();
    key('keydown', 'Digit4');
    input.update(1 / 60);
    expect(input.pressed('slot4')).toBe(true);
    expect(input.pressed('equipShield')).toBe(false);
    key('keyup', 'Digit4');
    key('keydown', 'Digit5');
    input.update(1 / 60);
    expect(input.pressed('slot4')).toBe(false);
    expect(input.pressed('equipShield')).toBe(true);
    expect(input.keyLabel('slot4')).toBe('4');
  });

  it('supports safe, persistent action remapping and reports conflicts', () => {
    input = new Input(document.createElement('canvas'));
    expect(input.updateBinding('jump', 'key', 'KeyJ')).toBe(null);
    expect(input.keyLabel('jump')).toBe('J');
    expect(input.keyLabel('grapple')).toBe('Q / MMB / Mouse 4');
    expect(input.keyLabel('emote')).toBe('E');
    key('keydown', 'KeyE');
    input.update(1 / 60);
    expect(input.down('emote')).toBe(true);
    expect(input.down('grapple')).toBe(false);
    key('keyup', 'KeyE');
    input.update(1 / 60);
    key('keydown', 'KeyQ');
    input.update(1 / 60);
    expect(input.down('grapple')).toBe(true);
    key('keyup', 'KeyQ');
    input.update(1 / 60);
    expect(input.keyLabel('crouch')).toBe('Ctrl / C');
    expect(input.keyLabel('focus')).toContain('X / Alt');
    expect(input.updateBinding('dash', 'key', 'KeyZ')).toBe(null);
    expect(input.keyLabel('focus')).toContain('Z');
    expect(input.updateBinding('jump', 'key', 'KeyW')).toBe('forward');
    expect(input.keyLabel('jump')).toBe('J');
    key('keydown', 'KeyJ');
    input.update(1 / 60);
    expect(input.down('jump')).toBe(true);
    input.setKeyBindings(input.getKeyBindings());
    expect(input.down('jump')).toBe(false);
    key('keyup', 'KeyJ');
    input.update(1 / 60);
    input.clearBinding('jump', 'key');
    expect(input.keyLabel('jump')).toBe('unassigned');
    input.resetKeyBindings();
    expect(input.keyLabel('jump')).toBe('Space');
  });

  it('handles action aliases, unknown inputs, and mouse binding conflicts', () => {
    input = new Input(document.createElement('canvas'));
    expect(input.keyLabel('slide')).toBe('Ctrl / C');
    expect(input.keyLabel('block')).toBe('RMB');
    expect(input.keyLabel('unmapped')).toBe('unmapped');
    key('keydown', 'KeyB');
    document.dispatchEvent(new MouseEvent('mousedown', { button: 5 }));
    input.update(1 / 60);
    expect(input.down('unmapped')).toBe(false);

    expect(input.updateBinding('jump', 'mouse', 2)).toBe('aim');
    input.clearBinding('aim', 'mouse');
    expect(input.updateBinding('jump', 'mouse', 2)).toBeNull();
    document.dispatchEvent(new MouseEvent('mouseup', { button: 5 }));
    document.dispatchEvent(new MouseEvent('mousedown', { button: 2 }));
    input.update(1 / 60);
    expect(input.down('jump')).toBe(true);
    expect(input.updateBinding('missing', 'key', 'KeyJ')).toBeNull();
    input.clearBinding('missing', 'key');
  });

  it('handles pointer lock, mouse movement, clicks and wheel input', async () => {
    vi.useFakeTimers();
    const canvas = document.createElement('canvas');
    canvas.requestPointerLock = vi.fn().mockRejectedValue(new Error('gesture required'));
    input = new Input(canvas);
    input.requestLock();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await vi.advanceTimersByTimeAsync(1201);
    expect(canvas.requestPointerLock.mock.calls.length).toBeGreaterThan(1);
    input.exitLock();
    input.pointerLocked = true;
    input.invertY = true;
    input.usingGamepad = true;
    input.onDeviceChange = vi.fn();
    const move = new MouseEvent('mousemove');
    Object.defineProperties(move, { movementX: { value: 20 }, movementY: { value: 10 } });
    document.dispatchEvent(move);
    expect(input.usingGamepad).toBe(false);
    expect(input.onDeviceChange).toHaveBeenCalledExactlyOnceWith(false);
    document.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
    expect(input.onDeviceChange).toHaveBeenCalledOnce();
    document.dispatchEvent(new WheelEvent('wheel', { deltaY: 1 }));
    input.update(1 / 60);
    expect(input.look.x).toBeLessThan(0);
    expect(input.look.y).toBeGreaterThan(0);
    expect(input.pressed('fire')).toBe(true);
    expect(input.pressed('nextWeapon')).toBe(true);
    document.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
    input.update(1 / 60);
    expect(input.released('fire')).toBe(true);
    document.dispatchEvent(new WheelEvent('wheel', { deltaY: -1 }));
    input.update(1 / 60);
    expect(input.pressed('prevWeapon')).toBe(true);
  });

  it('merges touch with keyboard, respects invert-Y, and reports consecutive touch taps', () => {
    input = new Input(document.createElement('canvas'));
    const touch = {
      active: true,
      sample: vi.fn(() => ({
        move: { x: 0, y: 0 },
        look: { x: 3, y: -2 },
        down: new Set(['jump']),
        pressed: new Set(['jump']),
        activity: true,
      })),
    };
    input.setTouchInput(touch);
    input.invertY = true;
    key('keydown', 'KeyW');
    input.update(1 / 60);
    expect(input.move).toEqual({ x: 0, y: 1 });
    expect(input.look.x).toBeLessThan(0);
    expect(input.look.y).toBeLessThan(0);
    expect(input.pressed('jump')).toBe(true);
    input.update(1 / 60);
    expect(input.pressed('jump')).toBe(true);
    expect(input.anyPressed()).toBe(true);
    touch.active = false;
    input.update(1 / 60);
    expect(input.released('jump')).toBe(true);
    expect(input.down('forward')).toBe(true);
    expect(touch.sample).toHaveBeenCalledTimes(2);
  });

  it('maps a standard gamepad, applies dead zones and routes rumble', () => {
    input = new Input(document.createElement('canvas'));
    const playEffect = vi.fn();
    const pad = {
      index: 0,
      connected: true,
      axes: [0.5, -0.5, 0.95, 0.95],
      buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
      vibrationActuator: { playEffect },
    };
    pad.buttons[0].pressed = true;
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
    input.update(0.5);
    expect(input.usingGamepad).toBe(true);
    expect(input.move.y).toBeGreaterThan(0);
    expect(input.look.x).toBeLessThan(0);
    expect(input.pressed('jump')).toBe(true);
    input.rumble(2, -1, 50);
    expect(playEffect.mock.calls[0][1]).toMatchObject({ strongMagnitude: 1, weakMagnitude: 0 });
    pad.axes = [0.01, 0.01, 0, 0];
    pad.buttons[0].pressed = false;
    input.update(1 / 60);
    expect(input.move).toEqual({ x: 0, y: 0 });
    key('keydown', 'KeyW');
    expect(input.usingGamepad).toBe(false);
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [] });
    input.update(1 / 60);
    input.rumble();
  });

  it('tolerates a rejected haptic effect after a controller disconnects', async () => {
    input = new Input(document.createElement('canvas'));
    const playEffect = vi.fn().mockRejectedValue(new Error('controller disconnected'));
    input._pad = { vibrationActuator: { playEffect } };
    input.rumble();
    await Promise.resolve();
    expect(playEffect).toHaveBeenCalledOnce();
    input._pad = null;
    input.rumble();
    expect(playEffect).toHaveBeenCalledOnce();
  });
});
