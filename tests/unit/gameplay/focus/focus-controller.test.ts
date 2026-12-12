import { expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { FocusController } from '../../../../src/application/focus.js';
import { makeBody } from '../../../../src/engine/physics.js';
import type { FocusTarget } from '../../../../src/gameplay/focus/contracts.js';

it('cancels an armed or dashing focus when the player is knocked down', () => {
  const body = makeBody(new Vector3(), 0.35, 1.75, 0.55);
  const target = {
    alive: true,
    state: 'chase',
    center: new Vector3(0, 1, -3),
    body: { pos: new Vector3(0, 0, -3) },
    T: {},
  } satisfies FocusTarget;
  const marker = vi.fn();
  const state = {
    active: true,
    t: 5,
    chain: 1,
    arm: 0,
    ready: true,
    target,
    dash: { target, t: 0, trail: new Vector3(), lastTrail: 0 },
  };
  const player = {
    body,
    eye: new Vector3(0, 1, 0),
    center: new Vector3(),
    forward: new Vector3(0, 0, -1),
    yaw: 0,
    pitch: 0,
    dashLock: true,
    alive: true,
    knockedDown: false,
    maxHp: 100,
    hp: 100,
    kickFov: vi.fn(),
  };
  const focus = new FocusController({
    state,
    player,
    targets: () => [target],
    damage: vi.fn(),
    world: { hasLineOfSight: () => true, overlapsBody: () => false },
    online: () => false,
    slash: vi.fn(),
    resetCharge: vi.fn(),
    hitstop: vi.fn(),
    marker,
    audio: { focusIn: vi.fn(), dash: vi.fn(), katanaSwing: vi.fn(), focusSlash: vi.fn() },
    hud: { tip: vi.fn(), key: (action: string) => action },
    input: { down: () => false, consume: vi.fn(), rumble: vi.fn() },
    effects: { shakeAmt: 0, tracer: vi.fn(), strokeBurst: vi.fn() },
  });
  player.knockedDown = true;
  focus.updateFocus(1 / 60);
  expect(state.dash).toBeNull();
  expect(state.active).toBe(false);
  expect(player.dashLock).toBe(false);
  expect(marker).toHaveBeenLastCalledWith(null);
});
