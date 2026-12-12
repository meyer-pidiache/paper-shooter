import { Group, Scene, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { MovablePropSync } from '../../../../src/application/movable-prop-sync.js';
import { World } from '../../../../src/engine/physics.js';
import { updateMovableProps } from '../../../../src/gameplay/movable-props.js';
import { createBuilder } from '../../../../src/maps/builder.js';
import { isGamePayload } from '../../../../src/network/game-messages.js';
import { MAX_MOVABLE_PROP_ANGULAR_VELOCITY } from '../../../../src/shared/movable-props.js';

function fixture(isHost = false) {
  const world = new World();
  const kit = createBuilder(new Scene(), world);
  const prop = kit.movable('wheel', new Group(), 0, 0, 0, 1, 1, 1, 1);
  kit.finish();
  const props = [prop];
  const transport = {
    active: true,
    isHost,
    id: isHost ? 'host' : 'guest',
    send: vi.fn(),
  };
  const sync = new MovablePropSync({
    transport,
    world,
    props: () => props,
    inMatch: () => true,
    hasPeer: (id) => id === 'guest',
  });
  return { world, prop, transport, sync };
}

it('batches a client impact at 10 Hz and stays silent until another impact', () => {
  const { prop, transport, sync } = fixture();
  sync.update(0.1);
  expect(transport.send).not.toHaveBeenCalled();

  prop.hit(new Vector3(1, 0, 0), 20);
  sync.update(0.1);
  expect(transport.send).toHaveBeenCalledOnce();
  const [type, message, relay] = vi.mocked(transport.send).mock.calls[0];
  expect(type).toBe('pstate');
  expect(relay).toBe(true);
  expect(message.s).toHaveLength(15);
  expect(message.s[0]).toBe(prop.id);

  prop.hit(new Vector3(0, 0, 1), 20);
  sync.update(0.05);
  expect(transport.send).toHaveBeenCalledOnce();
  sync.update(0.05);
  expect(transport.send).toHaveBeenCalledTimes(2);
  sync.update(0.1);
  expect(transport.send).toHaveBeenCalledTimes(2);
});

it('keeps large hit-generated angular velocity within the pstate wire contract', () => {
  const { prop, transport, sync } = fixture();
  prop.mass = 0.25;
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.8);
  try {
    for (let hit = 0; hit < 2; hit++) {
      prop.hitAt = Number.NEGATIVE_INFINITY;
      prop.hit(new Vector3(1, 0, 0), 150);
    }

    expect([prop.angularVelocity.x, prop.angularVelocity.y, prop.angularVelocity.z]).toEqual([
      MAX_MOVABLE_PROP_ANGULAR_VELOCITY,
      MAX_MOVABLE_PROP_ANGULAR_VELOCITY,
      MAX_MOVABLE_PROP_ANGULAR_VELOCITY,
    ]);

    sync.update(0.1);
    const [type, message] = vi.mocked(transport.send).mock.calls[0];
    expect(type).toBe('pstate');
    expect(isGamePayload(type, message)).toBe(true);
    expect(message.s.slice(11, 14)).toEqual([
      MAX_MOVABLE_PROP_ANGULAR_VELOCITY,
      MAX_MOVABLE_PROP_ANGULAR_VELOCITY,
      MAX_MOVABLE_PROP_ANGULAR_VELOCITY,
    ]);
  } finally {
    random.mockRestore();
  }
});

it('applies guest states on the host and relays only known peers’ prop states', () => {
  const { world, prop, transport, sync } = fixture(true);
  const state = [0, 1, 2, 3, 0, 0, 0, 1, 4, 5, 6, 0, 0, 0, 0];

  sync.receiveClient({ s: state }, 'guest');
  expect(prop.position.toArray()).toEqual([1, 2, 3]);
  expect(prop.velocity.toArray()).toEqual([4, 5, 6]);
  expect(prop.mesh.position.y).toBeGreaterThan(2);
  expect(world.query(prop.box.min, prop.box.max)).toContain(prop.box);
  expect(transport.send).toHaveBeenCalledWith('pstate', { s: state });

  sync.receiveClient({ s: [0, 8, 8, 8, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0] }, 'stranger');
  expect(prop.position.toArray()).toEqual([1, 2, 3]);
  expect(transport.send).toHaveBeenCalledOnce();
});

it('applies host snapshots and includes the complete deterministic state for late joiners', () => {
  const { prop, sync } = fixture();
  const state = [0, -2, 1, 4, 0, 0, 0, 1, -3, 2, 1, 0, 0.5, 0, 0];

  sync.receiveHost({ s: state });
  expect(prop.position.toArray()).toEqual([-2, 1, 4]);
  expect(prop.velocity.toArray()).toEqual([-3, 2, 1]);
  expect(sync.snapshot().s).toHaveLength(15);
});

it('preserves an unsent local impact when an earlier host state arrives', () => {
  const { prop, transport, sync } = fixture();
  prop.hit(new Vector3(1, 0, 0), 20);
  const revision = prop.revision;

  sync.receiveHost({ s: [0, 8, 8, 8, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0] });

  expect(prop.position.toArray()).not.toEqual([8, 8, 8]);
  expect(prop.revision).toBe(revision);
  sync.update(0.1);
  expect(transport.send).toHaveBeenCalledOnce();
});

it('does not rewind local physics when the host echoes the last sent state', () => {
  const { world, prop, transport, sync } = fixture();
  prop.hit(new Vector3(1, 0, 0), 20);
  sync.update(0.1);
  const sent = vi.mocked(transport.send).mock.calls[0][1];

  updateMovableProps(world, [prop], 0.05);
  const advancedPosition = prop.position.toArray();
  const advancedVelocity = prop.velocity.toArray();
  sync.receiveHost(sent);

  expect(prop.position.toArray()).toEqual(advancedPosition);
  expect(prop.velocity.toArray()).toEqual(advancedVelocity);
});
