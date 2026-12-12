// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { applicationFixture } from '../../../support/application.js';

it('refreshes the player center after arena recovery before stepping grenades', () => {
  const fixture = applicationFixture();
  const { app, player } = fixture;
  try {
    app.session.begin();
    player.knockdown();
    player.body.pos.set(200, -100, 200);
    const stale = player.center.clone();
    let centerDuringUpdate: Vector3 | null = null;
    vi.spyOn(player.grenadeSystem, 'update').mockImplementation(() => {
      centerDuringUpdate = player.center.clone();
    });
    player.update(1 / 60);
    expect(centerDuringUpdate).not.toBeNull();
    expect(centerDuringUpdate!.equals(stale)).toBe(false);
    expect(centerDuringUpdate!.equals(player.center)).toBe(true);
    expect(centerDuringUpdate!.distanceTo(player.body.pos)).toBeLessThan(3);
  } finally {
    app.dispose();
  }
});
