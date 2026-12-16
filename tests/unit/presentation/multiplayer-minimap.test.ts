import { expect, it } from 'vitest';
import { MultiplayerMinimap } from '../../../src/application/multiplayer-minimap.js';

function player(x: number, z: number) {
  return { alive: true, body: { pos: { x, y: 0, z } } };
}

it('shows a stationary opponent ping for one second and refreshes it on another shot', () => {
  const minimap = new MultiplayerMinimap();
  const peer = player(3, 4);
  const peers = new Map([['opponent', peer]]);
  const blips = (now: number) => minimap.blips(peers, undefined, () => undefined, now);

  expect(blips(100)).toEqual([]);
  minimap.recordShot(peer, 100);
  peer.body.pos.x = 8;
  expect(blips(1099)).toEqual([{ x: 3, z: 4, kind: 'enemy' }]);
  minimap.recordShot(peer, 1099);
  expect(blips(1100)).toEqual([{ x: 8, z: 4, kind: 'enemy' }]);
  expect(blips(2098)).toEqual([{ x: 8, z: 4, kind: 'enemy' }]);
  expect(blips(2099)).toEqual([]);
});

it('tracks teammates without shots and retires enemy pings on death, departure or round reset', () => {
  const minimap = new MultiplayerMinimap();
  const teammate = player(1, 2);
  const enemy = player(3, 4);
  const peers = new Map([
    ['ally', teammate],
    ['enemy', enemy],
  ]);
  const blips = () => minimap.blips(peers, 'red', (id) => (id === 'ally' ? 'red' : 'blue'), 200);
  const ally = { x: 5, z: 2, kind: 'ally' };
  teammate.body.pos.x = 5;
  expect(blips()).toEqual([ally]);

  minimap.recordShot(enemy, 100);
  expect(blips()).toEqual([ally, { x: 3, z: 4, kind: 'enemy' }]);
  enemy.alive = false;
  expect(blips()).toEqual([ally]);
  enemy.alive = true;
  expect(blips()).toEqual([ally]);

  minimap.recordShot(enemy, 100);
  peers.set('enemy', player(3, 4)); // A new replica must not inherit the departed player's ping.
  expect(blips()).toEqual([ally]);
  minimap.recordShot(peers.get('enemy')!, 100);
  minimap.clear();
  expect(blips()).toEqual([ally]);
});

it('preserves a shot until a valid pose arrives without extending its expiry', () => {
  const minimap = new MultiplayerMinimap();
  const peer = { ...player(3, 4), root: {} };
  const peers = new Map([['opponent', peer]]);
  const blips = (now: number) => minimap.blips(peers, undefined, () => undefined, now);

  minimap.recordPendingShot('opponent', 100, peer);
  expect(blips(500)).toEqual([]);
  minimap.receivePose('opponent', peer, [8, 0, 6, 0, 0], 500);
  expect(blips(1099)).toEqual([{ x: 3, z: 4, kind: 'enemy' }]);
  expect(blips(1100)).toEqual([]);

  minimap.recordPendingShot('opponent', 100, peer);
  minimap.receivePose('opponent', peer, [8, 0, 6, 0, 0], 1101);
  expect(blips(1101)).toEqual([]);
});

it('clears a pending shot when the sender is removed', () => {
  const minimap = new MultiplayerMinimap();
  const peer = { ...player(3, 4), root: {} };
  const peers = new Map([['opponent', peer]]);
  const blips = (now: number) => minimap.blips(peers, undefined, () => undefined, now);

  minimap.recordPendingShot('opponent', 100);
  minimap.forgetPending('opponent');
  minimap.receivePose('opponent', peer, [8, 0, 6, 0, 0], 500);
  expect(blips(500)).toEqual([]);
});

it('samples silent opponents every five seconds and resets the scan clock each round', () => {
  const minimap = new MultiplayerMinimap();
  const peer = player(3, 4);
  const peers = new Map([['opponent', peer]]);
  const blips = (now: number) => minimap.blips(peers, undefined, () => undefined, now);
  expect(blips(100)).toEqual([]);
  expect(blips(5099)).toEqual([]);
  expect(blips(5100)).toEqual([{ x: 3, z: 4, kind: 'enemy' }]);
  peer.body.pos.x = 20;
  expect(blips(5500)[0].x).toBe(3);
  expect(blips(5750)).toEqual([]);
  expect(blips(10100)[0].x).toBe(20);
  minimap.clear();
  expect(blips(10200)).toEqual([]);
});
