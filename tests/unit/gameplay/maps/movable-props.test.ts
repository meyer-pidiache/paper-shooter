import { Group, Quaternion, Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { makeBody, World } from '../../../../src/engine/physics.js';
import { updateMovableProps } from '../../../../src/gameplay/movable-props.js';
import { createBuilder } from '../../../../src/maps/builder.js';
import { INK } from '../../../../src/shared/ink.js';
import { Hitscan } from '../../../../src/gameplay/weapons/hitscan.js';

describe('movable map props', () => {
  function propAtPerimeter() {
    const world = new World();
    world.addBox(new Vector3(90, -1, -5), new Vector3(98, 0, 5));
    world.addBox(new Vector3(96, 0, -5), new Vector3(99, 3, 5));
    const kit = createBuilder(new Scene(), world);
    const prop = kit.movable('log', new Group(), 94.4, 0, 0, 3.2, 1, 0.8, 1, 'yaw');
    kit.finish();
    return { world, prop };
  }

  it('kicks a prop when a hitscan shot hits its collider', () => {
    const world = new World();
    const kit = createBuilder(new Scene(), world);
    const wheel = kit.movable('wheel', new Group(), 0, 0, 0, 1.4, 1.4, 0.4, 1.2);
    kit.finish();
    const initialColliderMaxZ = wheel.box.max.z;
    const feedback = {
      tracer: vi.fn(),
      bulletImpact: vi.fn(),
      ricochet: vi.fn(),
      shot: vi.fn(),
    };
    const hitscan = new Hitscan({
      world,
      enemies: { raycast: () => null, damage: vi.fn() },
      players: { raycast: () => null, damage: vi.fn() },
      breakableHit: () => false,
      feedback,
    });

    expect(
      hitscan.fire(
        { kind: 'rifle', damage: 20, headMul: 1.5, falloff: null, tracer: 0.04 },
        new Vector3(0, 0.7, 3),
        new Vector3(0, 0, -1),
        (out) => out.set(0, 0.7, 3),
        INK.RED,
      ),
    ).toBe(true);
    expect(wheel.velocity.z).toBeLessThan(0);
    expect(wheel.velocity.y).toBeGreaterThan(0);
    expect(wheel.rest).toBe(false);
    expect(feedback.bulletImpact).toHaveBeenCalledOnce();
    expect(feedback.bulletImpact).toHaveBeenCalledWith(
      expect.any(Vector3),
      expect.any(Vector3),
      INK.RED,
    );

    updateMovableProps(world, [wheel], 0.1);
    expect(wheel.position.z).toBeLessThan(-0.2);
    expect(wheel.mesh.position.z).toBe(wheel.position.z);
    expect(wheel.box.max.z).toBeLessThan(initialColliderMaxZ);
  });

  it('responds to player collision, moves its collider, and settles on the floor', () => {
    const world = new World();
    world.addBox(new Vector3(-10, -1, -10), new Vector3(10, 0, 10));
    const kit = createBuilder(new Scene(), world);
    const wheel = kit.movable('wheel', new Group(), 0, 0, 0, 1.4, 1.4, 0.4, 1.2);
    kit.finish();

    const player = makeBody(new Vector3(0, 0, 0.9), 0.35, 1.75);
    player.pushProps = true;
    player.vel.z = -5;
    world.moveBody(player, 0.1);
    expect(wheel.velocity.z).toBeLessThan(0);

    const initialZ = wheel.position.z;
    for (let frame = 0; frame < 10; frame++) updateMovableProps(world, [wheel], 0.1);

    expect(wheel.position.z).toBeLessThan(initialZ - 0.2);
    expect(wheel.onGround).toBe(true);
    expect(world.query(wheel.box.min, wheel.box.max)).toContain(wheel.box);
  });

  it('resolves downward motion against the highest of overlapping surfaces', () => {
    const world = new World();
    world.addBox(new Vector3(-2, -1, -2), new Vector3(2, 0, 2));
    world.addBox(new Vector3(-0.5, 0, -0.5), new Vector3(0.5, 0.12, 0.5));
    const kit = createBuilder(new Scene(), world);
    const wheel = kit.movable('wheel', new Group(), 0, 0.13, 0, 1, 0.2, 1, 1);
    kit.finish();
    wheel.velocity.y = -2;

    updateMovableProps(world, [wheel], 0.05);

    expect(wheel.box.min.y).toBeGreaterThanOrEqual(0.12);
    expect(wheel.onGround).toBe(true);
  });

  it('resolves positive motion using the smallest correction across overlapping walls', () => {
    const world = new World();
    world.addBox(new Vector3(0.2, -1, -1), new Vector3(0.7, 2, 1));
    world.addBox(new Vector3(0.5, -1, -1), new Vector3(1, 2, 1));
    const kit = createBuilder(new Scene(), world);
    const wheel = kit.movable('wheel', new Group(), -0.5, 0, 0, 1, 1, 1, 1);
    kit.finish();
    wheel.velocity.x = 6;

    updateMovableProps(world, [wheel], 0.1);

    expect(wheel.box.max.x).toBeLessThan(0.2);
    expect(
      world.query(wheel.box.min, wheel.box.max).filter((box) => box !== wheel.box),
    ).toHaveLength(0);
  });

  it('rejects airborne rotation that would expand a prop collider into a wall', () => {
    const { world, prop } = propAtPerimeter();
    prop.rest = false;
    prop.angularVelocity.y = 1;

    updateMovableProps(world, [prop], 0.1);

    expect(prop.rotation.angleTo(new Quaternion())).toBeCloseTo(0);
    expect(prop.box.max.x).toBeCloseTo(96);
    expect(world.query(prop.box.min, prop.box.max).some((box) => box !== prop.box)).toBe(false);
  });

  it('rejects resting snap rotations that would expand a prop collider into a wall', () => {
    const { world, prop } = propAtPerimeter();
    prop.snapRotation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.1);

    updateMovableProps(world, [prop], 0.1);

    expect(prop.rotation.angleTo(new Quaternion())).toBeCloseTo(0);
    expect(prop.snapRotation).not.toBeNull();
    expect(prop.box.max.x).toBeCloseTo(96);
    expect(world.query(prop.box.min, prop.box.max).some((box) => box !== prop.box)).toBe(false);
  });

  it('wakes a resting prop when its supporting collider is removed', () => {
    const world = new World();
    const support = world.addBox(new Vector3(-1, 0, -1), new Vector3(1, 0.5, 1));
    const kit = createBuilder(new Scene(), world);
    const wheel = kit.movable('wheel', new Group(), 0, 0.5, 0, 1, 1, 1, 1);
    kit.finish();
    world.removeBox(support);

    updateMovableProps(world, [wheel], 0.1);

    expect(wheel.rest).toBe(false);
    expect(wheel.position.y).toBeLessThan(0.5);
  });
});
