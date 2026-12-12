import { Box3, Scene } from 'three';
import { expect, it } from 'vitest';
import { World } from '../../../../src/engine/physics.js';
import { buildBamboo, buildCrate } from '../../../../src/maps/jungle-breakables.js';
import { buildJungleForest } from '../../../../src/maps/jungle-forest-builder.js';
import { populateJungleScatter } from '../../../../src/maps/jungle-scatter.js';
import { createBuilder } from '../../../../src/maps/builder.js';

it('keeps bamboo geometry within its collider and uses the configured height', () => {
  const kit = createBuilder(new Scene(), new World());
  const bamboo = buildBamboo(kit, 0, 0);
  const visibleBounds = new Box3().setFromObject(bamboo.group);

  expect(visibleBounds.max.y).toBeCloseTo(bamboo.box.max.y, 3);
  expect(visibleBounds.max.y).toBeGreaterThan(4.9);
});

it('matches a rotated breakable crate collider to its visible body', () => {
  const kit = createBuilder(new Scene(), new World());
  const yaw = Math.PI / 4;
  const crate = buildCrate(kit, 0, 0, 0, yaw);
  const halfExtent = 0.65 * (Math.abs(Math.cos(yaw)) + Math.abs(Math.sin(yaw)));

  expect(crate.box.min.y).toBe(0);
  expect(crate.box.max.y).toBeCloseTo(1.3);
  expect(crate.box.min.x).toBeCloseTo(-halfExtent);
  expect(crate.box.max.x).toBeCloseTo(halfExtent);
  expect(crate.box.min.z).toBeCloseTo(-halfExtent);
  expect(crate.box.max.z).toBeCloseTo(halfExtent);
});

it('builds diagonal canopy deck collision segments along the bridge', () => {
  const world = new World();
  const kit = createBuilder(new Scene(), world);
  buildJungleForest(kit);

  const collidersAtBridge = world.boxes.filter(
    (box) =>
      box.data.tag === 'canopy-bridge' &&
      box.min.x < 50 &&
      box.max.x > 50 &&
      box.min.y < 42.1 &&
      box.max.y > 42 &&
      box.min.z < 77.4 &&
      box.max.z > 77.4,
  );

  expect(collidersAtBridge.length).toBeGreaterThan(0);
  expect(collidersAtBridge.every((box) => box.max.x - box.min.x < 4)).toBe(true);
});

it('matches movable scatter geometry to its collision bounds and orientation', () => {
  const kit = createBuilder(new Scene(), new World());
  populateJungleScatter(kit);

  const crate = kit.L.movableProps.find(
    (prop) => prop.kind === 'crate' && prop.position.x === -86 && prop.position.z === 46,
  );
  const log = kit.L.movableProps.find(
    (prop) => prop.kind === 'log' && prop.position.x === -84 && prop.position.z === 28,
  );
  const gourd = kit.L.movableProps.find((prop) => prop.kind === 'gourd');

  expect(crate).toBeDefined();
  expect(crate!.rotation.y).not.toBe(0);
  expect(crate!.box.max.x - crate!.box.min.x).toBeGreaterThan(1.8);

  for (const prop of [log!, gourd!]) {
    const bounds = new Box3().setFromObject(prop.mesh);
    expect(bounds.min.x).toBeGreaterThanOrEqual(prop.box.min.x - 0.01);
    expect(bounds.max.x).toBeLessThanOrEqual(prop.box.max.x + 0.01);
    expect(bounds.min.y).toBeGreaterThanOrEqual(prop.box.min.y - 0.01);
    expect(bounds.max.y).toBeLessThanOrEqual(prop.box.max.y + 0.01);
    expect(bounds.min.z).toBeGreaterThanOrEqual(prop.box.min.z - 0.01);
    expect(bounds.max.z).toBeLessThanOrEqual(prop.box.max.z + 0.01);
  }
});
