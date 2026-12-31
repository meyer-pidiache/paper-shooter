import { Object3D, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { World } from '../../../src/engine/physics.js';
import { DebrisSimulation } from '../../../src/presentation/effects/debris.js';

const v = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);

function expectSameRay(world: World, origin: Vector3, direction: Vector3, distance: number) {
  const hit = world.raycastShort(origin, direction, distance);
  const reference = world.raycast(origin, direction, distance);
  expect(hit).toEqual(reference);
  expect(hit?.box).toBe(reference?.box);
  return hit;
}

function runDebris(world: World, useShort: boolean) {
  const raycast = vi.fn(world.raycast.bind(world));
  const raycastShort = vi.fn(world.raycast.bind(world));
  const port = useShort ? { raycast, raycastShort } : { raycast };
  const scene = new Scene();
  const debris = new DebrisSimulation(
    scene,
    port,
    { track() {}, release: (mesh) => mesh.removeFromParent() },
    { splat() {} },
    { spawn() {} },
  );
  const piece = debris.spawn(new Object3D(), v(1, 0.4, 1), v(0, -2, 0), v(0, 0, 1));
  debris.update(0.05);
  debris.update(0.05);
  return {
    raycast,
    raycastShort,
    outcome: {
      position: piece.mesh.position.toArray(),
      velocity: piece.vel.toArray(),
      angle: piece.mesh.rotation.z,
      bounces: piece.bounces,
      rest: piece.rest,
      life: piece.life,
    },
  };
}

describe('short debris collision rays', () => {
  it('preserves slab edge, inside, distance limit and parallel-axis semantics', () => {
    const world = new World(4);
    const floor = world.addBox(v(-4, -1, -4), v(4, 0, 4));
    const wall = world.addBox(v(2, 0, 1), v(3, 3, 3));
    world.finalize();
    const down = v(0, -1, 0);
    const right = v(1, 0, 0);

    expect(expectSameRay(world, v(1, 1, 1), down, 2)?.box).toBe(floor);
    expect(expectSameRay(world, v(1, 1, 1), right, 2)?.box).toBe(wall);
    expect(expectSameRay(world, v(4, 1, -4), down, 2)?.box).toBe(floor);
    expect(expectSameRay(world, v(1, 1, 1), right, 1)).toBeNull();
    expect(expectSameRay(world, v(1, 0, 1), down, 2)).toBeNull();
    expect(expectSameRay(world, v(2.5, 1, 2), right, 3)).toBeNull();
    expect(expectSameRay(world, v(1, 1, 0.9999999999), v(1, 0, 1e-10), 2)).toBeNull();
    expect(expectSameRay(world, v(1, 1, 1), v(1, 0, 1), Infinity)?.box).toBe(wall);
  });

  it('keeps world order on equal hits after movement and removal, even for reused ids', () => {
    const world = new World();
    const removed = world.addBox(v(-4), v(-3, 1, 1));
    const first = world.addBox(v(4, 0, 4), v(5, 2, 5));
    const second = world.addBox(v(2, 0, 3), v(3, 1, 4));
    world.finalize();
    world.removeBox(removed);
    const third = world.addBox(v(2, 0, 3), v(3, 1, 4));
    world.finalize();
    world.moveBox(first, v(2, 0, 3), v(3, 1, 4));
    world.moveBox(second, v(2, 0, 3), v(3, 1, 4));
    const origin = v(1, 0.5, 3.5);
    const direction = v(1);

    expect(expectSameRay(world, origin, direction, 3)?.box).toBe(first);
    world.removeBox(first);
    world.moveBox(second, v(2, 0, 3), v(3, 1, 4));
    expect(expectSameRay(world, origin, direction, 3)?.box).toBe(second);
    world.removeBox(second);
    expect(expectSameRay(world, origin, direction, 3)?.box).toBe(third);
  });

  it('does not drop colliders on adjacent cells, before finalize or after clear', () => {
    const world = new World(2);
    const origin = v(-0.5, 1, 1);
    const direction = v(1);
    const box = world.addBox(v(0, 0, 0), v(1, 2, 2));
    expect(expectSameRay(world, origin, direction, 1)?.box).toBe(box);
    world.finalize();
    expect(expectSameRay(world, origin, direction, 1)?.box).toBe(box);
    world.moveBox(box, v(-0.25, 0, 0), v(0, 2, 2));
    expect(expectSameRay(world, origin, direction, 0.4)?.dist).toBe(0.25);
    const nearer = world.addBox(v(-0.4, 0, 0), v(-0.3, 2, 2));
    expect(expectSameRay(world, origin, direction, 0.4)?.box).toBe(nearer);
    world.clear();
    expect(expectSameRay(world, origin, direction, 1)).toBeNull();
  });

  it('uses the short path for debris when offered and still supports the original port', () => {
    const world = new World();
    world.addBox(v(-6, -1, -6), v(6, 0, 6));
    world.finalize();
    const legacy = runDebris(world, false);
    const optimized = runDebris(world, true);

    expect(legacy.raycast).toHaveBeenCalledTimes(2);
    expect(optimized.raycastShort).toHaveBeenCalledTimes(2);
    expect(optimized.raycast).not.toHaveBeenCalled();
    expect(optimized.outcome).toEqual(legacy.outcome);
    expect(legacy.outcome).toMatchObject({ bounces: 1, rest: true });
  });
});
