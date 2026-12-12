import { describe, expect, it, vi } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { makeBody } from '../../../../src/engine/physics.js';
import { FirstPersonView } from '../../../../src/presentation/first-person.js';

describe('first-person emote camera', () => {
  it('does not force the camera past a nearby clipping point', () => {
    const camera = new PerspectiveCamera();
    const body = makeBody(new Vector3(), 0.35, 1.75, 0.55);
    const view = new FirstPersonView(
      camera,
      body,
      () => 0,
      () => {},
    );
    const clipCamera = vi.fn(() => 0.1);
    const frame = {
      alive: true,
      crouching: false,
      sliding: false,
      knockedDown: false,
      strafe: 0,
      sprinting: false,
      aiming: false,
      adsFov: 60,
      grappling: false,
      emoting: true,
      clipCamera,
    };

    view.update(1, frame);
    expect(clipCamera).toHaveBeenCalledOnce();
    expect(camera.position.y).toBeCloseTo(body.pos.y + 1.25 + 0.2, 5);
  });
});
