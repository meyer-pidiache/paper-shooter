// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { applicationFixture } from '../../support/application.js';
import { flushMessages, peerNetwork } from '../../support/peer-network.js';
import { INK } from '../../../src/shared/ink.js';
import { Net } from '../../../src/network/peer-transport.js';
import {
  browserRejoinCredentials,
  RejoinCredentials,
} from '../../../src/network/rejoin-credentials.js';

const fixtures = [];
afterEach(() => {
  for (const fixture of fixtures) fixture.app.dispose();
  fixtures.length = 0;
  localStorage.removeItem('paper_match_rejoins');
  vi.clearAllTimers();
  vi.useRealTimers();
});
function clients() {
  const { Peer } = peerNetwork();
  return (map = 'district', rejoinCredentials = new RejoinCredentials(null)) => {
    const net = new Net({
      PeerClass: Peer,
      options: async () => ({}),
      namespace: 'application-test-',
      rejoinCredentials,
    });
    const fixture = applicationFixture(map, { net });
    fixtures.push(fixture);
    return fixture;
  };
}

function fireTestShot(client) {
  const raycast = vi.spyOn(client.world, 'raycast').mockReturnValue(null);
  const { player } = client;
  const eye = player.eye.clone();
  const aim = vi.spyOn(player, 'aimDir').mockReturnValue(new Vector3(0, 0, -1));
  player.eye.set(0, 100, 0);
  try {
    player.weapon.fire(player._weaponState(false, false, 0));
  } finally {
    player.eye.copy(eye);
    aim.mockRestore();
    raycast.mockRestore();
  }
}

it(
  'publishes gunfire pings to both minimap styles, not continuous opponent snapshots',
  { timeout: 10_000 },
  async () => {
    const make = clients();
    const host = make();
    const guest = make();
    await host.app.multiplayer.createLobby(false);
    await guest.app.multiplayer.joinLobby(host.net.code);
    host.app.session.hostStart();
    await flushMessages();

    const minimap = vi.spyOn(guest.app.runtime.hud, 'setMinimapPose');
    const visible = () => {
      guest.frame();
      return minimap.mock.lastCall[0].blips;
    };
    for (let i = 0; i < 3; i++) host.app.multiplayer.netUpdate(0);
    await flushMessages();
    expect(guest.remote.get(host.net.id).root).not.toBeNull();
    expect(visible()).toEqual([]);
    host.net.broadcast('shots', { k: 'rifle', e: [] });
    host.net.broadcast('shots', { k: 'katana', e: [0, 1, 2] });
    await flushMessages();
    expect(visible()).toEqual([]);

    const { x, z } = guest.remote.get(host.net.id).body.pos;
    fireTestShot(host);
    host.app.multiplayer.netUpdate(0);
    await flushMessages();
    const ping = [{ x, z, kind: 'enemy' }];
    expect(visible()).toEqual(ping);
    guest.app.runtime.userSettings.setMinimapStyle('radar');
    expect(visible()).toEqual(ping);

    guest.app.session.startMatch(false);
    expect(visible()).toEqual([]);
  },
);

// The multiplayer cases start two full clients with real arena rebuilds.
describe('shooter ink', { timeout: 10_000 }, () => {
  it.each([
    ['teams', { red: INK.RED, blue: INK.BLUE }],
    ['ffa', { host: INK.GREEN, guest: INK.AMBER }],
  ])('uses the shooter’s ink in both clients in %s', async (mode, inks) => {
    const make = clients();
    const host = make();
    const guest = make();
    host.app.runtime.userSettings.setPlayerColor('green');
    guest.app.runtime.userSettings.setPlayerColor('amber');
    await host.app.multiplayer.createLobby(false);
    host.lobby.mode = mode;
    await guest.app.multiplayer.joinLobby(host.net.code);
    await flushMessages();
    host.app.session.hostStart();
    await flushMessages();
    if (mode === 'teams') {
      expect(
        [host, guest].map((client) => host.lobby.players.get(client.net.id).team).sort(),
      ).toEqual(['blue', 'red']);
      const localInk = vi.spyOn(host.player, 'setColor');
      host.app.multiplayer.broadcastLobby();
      expect(localInk).toHaveBeenCalledWith(
        host.lobby.players.get(host.net.id).team === 'red' ? 'red' : 'blue',
      );
      host.app.runtime.userSettings.setPlayerColor('amber');
      expect(localInk).toHaveBeenLastCalledWith(
        host.lobby.players.get(host.net.id).team === 'red' ? 'red' : 'blue',
      );
      host.app.runtime.userSettings.setPlayerColor('green');
      localInk.mockRestore();
    }

    const endpoint = new Vector3(0, 100, -300);
    for (const [shooter, viewer, role] of [
      [host, guest, 'host'],
      [guest, host, 'guest'],
    ]) {
      const member = viewer.lobby.players.get(shooter.net.id);
      const expected = inks[mode === 'teams' ? member.team : role];
      const actor = viewer.remote.get(shooter.net.id);
      expect(actor.ink).toBe(expected);
      expect(actor.rope.material.inkId).toBe(expected);
      const remoteTag = actor.tagG.children[0].material.uniforms;
      const outgoing = vi.spyOn(shooter.effects, 'tracer');
      const incoming = vi.spyOn(viewer.effects, 'tracer');
      const localSmoke = vi.spyOn(shooter.effects, 'smoke');
      const remoteSmoke = vi.spyOn(viewer.effects, 'smoke');
      const wire = vi.spyOn(shooter.net, 'broadcast');
      const hp = [shooter.player.hp, viewer.player.hp];
      fireTestShot(shooter);
      shooter.app.multiplayer.netUpdate(0);
      await flushMessages();

      expect
        .soft(outgoing)
        .toHaveBeenCalledExactlyOnceWith(expect.any(Vector3), endpoint, expected, 0.02, 0.05);
      expect(wire).toHaveBeenCalledExactlyOnceWith('shots', { k: 'rifle', e: endpoint.toArray() });
      expect
        .soft(incoming)
        .toHaveBeenCalledExactlyOnceWith(expect.any(Vector3), endpoint, expected, 0.02, 0.06);
      for (const smoke of [localSmoke, remoteSmoke]) {
        expect(smoke).toHaveBeenCalledExactlyOnceWith(
          expect.any(Vector3),
          expect.any(Vector3),
          2,
          expected,
        );
        smoke.mockRestore();
      }
      expect.soft(remoteTag.uHealthInk?.value).toBe(expected);
      expect([shooter.player.hp, viewer.player.hp]).toEqual(hp);
      outgoing.mockRestore();
      incoming.mockRestore();
      wire.mockRestore();
    }

    if (mode === 'teams') {
      const localInk = vi.spyOn(host.player, 'setColor');
      host.app.multiplayer.leaveOnline();
      expect(localInk).toHaveBeenCalledWith('green');
      localInk.mockRestore();
    }
  });

  it('uses the selected color for solo shots and wall impacts without queuing a network shot', () => {
    const client = clients()();
    client.app.runtime.userSettings.setPlayerColor('magenta');
    client.app.session.begin();
    const tracer = vi.spyOn(client.effects, 'tracer');
    const smoke = vi.spyOn(client.effects, 'smoke');
    const decal = vi.spyOn(client.effects, 'decal');
    const sparks = vi.spyOn(client.effects, 'sparks');
    const point = new Vector3(0, 100, -3);
    const normal = new Vector3(0, 0, 1);
    const raycast = vi.spyOn(client.world, 'raycast').mockReturnValue({ dist: 3, point, normal });
    const { player } = client;
    player.eye.set(0, 100, 0);
    try {
      player.weapon.fire(player._weaponState(false, false, 0));
    } finally {
      raycast.mockRestore();
    }
    expect(tracer).toHaveBeenCalledExactlyOnceWith(
      expect.any(Vector3),
      point,
      INK.MAGENTA,
      0.02,
      0.05,
    );
    expect(smoke).toHaveBeenCalledExactlyOnceWith(
      expect.any(Vector3),
      expect.any(Vector3),
      2,
      INK.MAGENTA,
    );
    expect(decal).toHaveBeenCalledExactlyOnceWith(
      point,
      normal,
      INK.MAGENTA,
      expect.any(Number),
      'hole',
    );
    expect(sparks).toHaveBeenCalledExactlyOnceWith(point, normal, INK.MAGENTA, 5);
    expect(client.shotQueue).toEqual([]);
  });
});

describe('complete multiplayer sessions through an in-memory signaling boundary', () => {
  it('lets the host block five frontal impacts while lateral and rear hits still count', async () => {
    vi.useFakeTimers();
    const make = clients();
    const host = make();
    const guest = make();
    await host.app.multiplayer.createLobby(false);
    await guest.app.multiplayer.joinLobby(host.net.code);
    host.app.session.hostStart();
    await flushMessages();
    host.player.body.pos.set(0, 0, -8);
    guest.player.body.pos.set(0, 0, 0);
    guest.player.yaw = 0;
    host.frame(0.016, 3);
    guest.frame(0.016, 3);
    await flushMessages();
    guest.player.shieldT = 0;
    host.player.shieldT = 0;
    const target = host.remote.get(guest.net.id);
    target.setShield(5);
    guest.player.setShield(5);
    guest.player.switchTo(4);
    document.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
    guest.frame(0.016, 3);
    await flushMessages();
    expect(target.shieldActive).toBe(true);
    const shot = () =>
      host.app.combat.hitPlayer(target, 10, {
        part: 'torso',
        source: 'rifle',
        point: target.center,
        dir: new Vector3(0, 0, -1),
        crit: false,
      });
    const hp = guest.player.hp;
    shot();
    await flushMessages();
    expect(guest.player.hp).toBe(hp);
    expect(guest.player.shieldDurability).toBe(4);
    expect(target.shieldDurability).toBe(4);
    guest.frame(0.016);
    expect(guest.hud.el.shieldNum.textContent).toBe('4/5');
    host.app.multiplayer.resolveGrenadeBlast(target.center.clone().add(new Vector3(0, 0, -3)));
    await flushMessages();
    expect(guest.player.hp).toBe(hp);
    expect(guest.player.shieldDurability).toBe(3);

    host.player.body.pos.set(8, 0, 0);
    host.player.center.copy(host.player.body.pos);
    shot();
    host.player.body.pos.set(0, 0, 8);
    host.player.center.copy(host.player.body.pos);
    shot();
    await flushMessages();
    expect(guest.player.hp).toBe(hp - 20);
    expect(guest.player.shieldDurability).toBe(3);

    host.player.body.pos.set(0, 0, -8);
    host.player.center.copy(host.player.body.pos);
    for (let i = 0; i < 3; i++) shot();
    await flushMessages();
    await flushMessages();
    await flushMessages();
    expect(guest.player.hp).toBe(hp - 20);
    expect(guest.player.shieldDurability).toBe(0);
    expect(guest.player.shieldActive).toBe(false);
    expect(target.shieldDurability).toBe(0);
    expect(guest.player.weapon.kind).toBe('rifle');
    document.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
    guest.frame(0.016);
    expect(guest.hud.el.shieldStatus.hidden).toBe(true);
    shot();
    await flushMessages();
    expect(guest.player.hp).toBe(hp - 30);
  });

  it('adjudicates grenade damage on the host even after the thrower disconnects', async () => {
    vi.useFakeTimers();
    const make = clients();
    const host = make();
    const guest = make();
    await host.app.multiplayer.createLobby(false);
    await guest.app.multiplayer.joinLobby(host.net.code);
    host.app.session.hostStart();
    await flushMessages();
    host.player.body.pos.set(0, 0, 0);
    guest.player.body.pos.set(0, 0, -8);
    host.player.yaw = 0;
    host.frame(0.016, 3);
    guest.frame(0.016, 3);
    await flushMessages();
    host.player.shieldT = 0;
    host.player.setShield(5);
    guest.remote.get(host.net.id).setShield(5);
    host.player.switchTo(4);
    document.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
    host.frame(0.016, 3);
    await flushMessages();
    const hp = host.player.hp;
    guest.net.sendTo(host.net.id, 'pdmg', { amount: 30, from: [0, 0, -8] });
    await flushMessages();
    expect(host.player.hp).toBe(hp);
    expect(host.player.shieldDurability).toBe(5);
    guest.app.multiplayer.reportDamage(host.net.id, {
      amount: 30,
      from: null,
      src: 'rifle',
    });
    await flushMessages();
    expect(host.player.hp).toBe(hp);
    expect(host.player.shieldDurability).toBe(4);
    expect(guest.remote.get(host.net.id).shieldDurability).toBe(4);
    for (const from of [undefined, null, host.player.center.toArray()]) {
      guest.net.send('damage-intent', { target: host.net.id, amount: 30, from, src: 'grenade' });
    }
    await flushMessages();
    expect(host.player.hp).toBe(hp);
    expect(host.player.shieldDurability).toBe(4);

    const knockdown = vi.spyOn(host.player, 'knockdown');
    const explode = async (point, disconnect = false) => {
      guest.net.broadcast('nade', {
        pos: point
          .clone()
          .add(new Vector3(0, -0.25, 0))
          .toArray(),
        vel: [0, 0, 0],
      });
      await flushMessages();
      if (disconnect) {
        const id = guest.net.id;
        guest.app.multiplayer.leaveOnline();
        await flushMessages();
        expect(host.remote.has(id)).toBe(false);
      } else guest.player.grenadeSystem.onExplosion(point, true);
      const [grenade] = host.player.grenadeSystem.projectiles;
      grenade.fuse = 0;
      grenade.rest = true;
      host.player.grenadeSystem.update(0.02);
      await flushMessages();
    };

    await explode(host.player.center.clone().add(new Vector3(0, 0, -3)));
    expect(host.player.hp).toBe(hp);
    expect(host.player.shieldDurability).toBe(3);
    expect(knockdown).not.toHaveBeenCalled();

    const thrower = guest.net.id;
    await explode(host.player.center.clone().add(new Vector3(0, 0, 3)), true);
    expect(host.player.hp).toBe(hp - 37);
    expect(host.player.lastHitBy).toBe(thrower);
    expect(host.player.shieldDurability).toBe(3);
    expect(knockdown).toHaveBeenCalledOnce();
    document.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
  });

  it('allows host and guest to recover their own shields after respawning', async () => {
    vi.useFakeTimers();
    const make = clients();
    const host = make();
    const guest = make();
    await host.app.multiplayer.createLobby(false);
    await guest.app.multiplayer.joinLobby(host.net.code);
    host.app.session.hostStart();
    await flushMessages();
    guest.frame(0.016, 4);
    await flushMessages();
    host.frame(0.016, 4);
    await flushMessages();
    for (const client of [host, guest]) {
      client.player.die();
      await flushMessages();
      const drop = client.state.pickups.find((p) => p.droppedBy === client.net.id);
      client.app.match.respawnLocal();
      client.player.body.pos.set(drop.mesh.position.x, drop.base - 0.6, drop.mesh.position.z);
      client.frame(0.016, 4);
      await flushMessages();
      host.app.multiplayer.netUpdate(0.016);
      await vi.advanceTimersByTimeAsync(310);
      client.frame();
      await flushMessages();
      expect(client.player.shieldDurability, client === host ? 'host' : 'guest').toBe(5);
      for (const replica of [host, guest])
        expect(replica.state.pickups.some((p) => p.id === drop.id)).toBe(false);
    }
  });

  it('equips a collected shield as the primary weapon and synchronizes held Fire', async () => {
    vi.useFakeTimers();
    const make = clients();
    const host = make();
    const guest = make();
    await host.app.multiplayer.createLobby(false);
    await guest.app.multiplayer.joinLobby(host.net.code);
    host.app.session.hostStart();
    await flushMessages();
    host.player.die();
    await flushMessages();
    const drop = host.state.pickups.find((pickup) => pickup.kind === 'shield');
    const guestPickup = guest.state.pickups.find((pickup) => pickup.id === drop.id);
    expect(guestPickup?.mesh.parent).toBe(guest.renderer.scene);

    host.app.match.respawnLocal();

    guest.net.send('take', { id: drop.id });
    await flushMessages();
    expect(host.state.pickups).toContain(drop);
    expect(guest.player.shieldDurability).toBe(0);

    host.net.maxPlayers = 3;
    const observer = make();
    await observer.app.multiplayer.joinLobby(host.net.code);
    await flushMessages();
    expect(observer.state.pickups.some((pickup) => pickup.id === drop.id)).toBe(false);

    guest.player.body.pos.set(drop.mesh.position.x, drop.base - 0.6, drop.mesh.position.z);
    guest.frame(0.016, 3);
    await flushMessages();
    host.app.multiplayer.netUpdate(0.016);
    expect(host.remote.get(guest.net.id).snapB.p.distanceTo(drop.mesh.position)).toBeLessThan(2.5);
    await vi.advanceTimersByTimeAsync(310);
    // The grant itself must clean up the exact pickup, even without the separate removal.
    const send = host.net.send.bind(host.net);
    const withoutTaken = vi.spyOn(host.net, 'send').mockImplementation((type, data, relay) => {
      if (type !== 'taken') send(type, data, relay);
    });
    guest.frame(0.016);
    await flushMessages();
    withoutTaken.mockRestore();
    expect(host.state.pickups).not.toContain(drop);
    expect(guest.state.pickups.some((pickup) => pickup.id === drop.id)).toBe(false);
    expect(drop.mesh.parent).toBeNull();
    expect(guestPickup.mesh.parent).toBeNull();
    expect(guest.player.shieldDurability).toBe(5);
    expect(host.remote.get(guest.net.id).shieldDurability).toBe(5);
    expect(observer.remote.get(guest.net.id).shieldDurability).toBe(5);
    expect(guest.player.weapon.kind).toBe('rifle');
    const second = host.app.pickups.spawnPickup('shield', guest.player.body.pos.clone());
    await flushMessages();
    guest.net.send('take', { id: second.id });
    await flushMessages();
    expect(host.state.pickups).toContain(second);
    expect(guest.player.shieldDurability).toBe(5);
    guest.frame(0.016);
    const status = guest.hud.el.shieldStatus;
    expect(status.hidden).toBe(false);
    expect(status.textContent).toContain('5/5');
    const rifle = guest.player.weapon;
    const magazine = rifle.mag;
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Digit5' }));
    guest.frame(0.016, 3);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Digit5' }));
    await flushMessages();
    const shield = guest.player.weapon;
    expect(shield.kind).toBe('shield');
    expect(shield.root.visible).toBe(true);
    expect(rifle.root.visible).toBe(false);
    expect(status.textContent).toContain('HOLD LMB TO BLOCK');

    const remote = host.remote.get(guest.net.id);
    const remoteShield = remote.J.gun.children.find((child) => child.isGroup);
    expect(remoteShield).toBeDefined();
    expect(remote.J.gun.parent).toBe(remote.J.foreL);
    expect(remote.weaponIndex).toBe(4);
    host.app.multiplayer.netUpdate(0.05);
    const remoteRest = remote.J.foreL.rotation.x;
    const localRest = shield.root.position.y;

    document.dispatchEvent(new MouseEvent('mousedown', { button: 0 }));
    guest.frame(0.016, 3);
    await flushMessages();
    host.app.multiplayer.netUpdate(0.05);
    expect(guest.player.shieldActive).toBe(true);
    expect(guest.hud.el.crosshair.classList.contains('shield')).toBe(true);
    expect(guest.hud.el.crosshair.classList.contains('ads')).toBe(false);
    expect(guest.player.firing).toBe(false);
    expect(rifle.mag).toBe(magazine);
    expect(shield.root.position.y).toBeGreaterThan(localRest);
    expect(remote.shieldActive).toBe(true);
    expect(remote.J.foreL.rotation.x).not.toBeCloseTo(remoteRest);
    expect(observer.remote.get(guest.net.id).shieldActive).toBe(true);
    expect(status.textContent).toContain('BLOCKING');

    document.dispatchEvent(new MouseEvent('mouseup', { button: 0 }));
    guest.frame(0.016, 3);
    await flushMessages();
    expect(guest.player.shieldActive).toBe(false);
    expect(remote.shieldActive).toBe(false);

    guest.player.switchTo(0);
    guest.frame(0.016, 3);
    await flushMessages();
    expect(guest.hud.el.crosshair.classList.contains('shield')).toBe(false);
    expect(shield.root.visible).toBe(false);
    expect(rifle.root.visible).toBe(true);
    expect(remoteShield.parent).toBeNull();
    expect(remote.J.gun.parent).toBe(remote.J.foreR);

    guest.player.reset(guest.player.body.pos.clone());
    guest.frame(0.016);
    expect(status.hidden).toBe(true);
    expect(guest.player.shieldDurability).toBe(0);

    guest.player.die();
    await flushMessages();
    const guestDrop = host.state.pickups.find(
      (pickup) => pickup.kind === 'shield' && pickup.droppedBy === guest.net.id,
    );
    expect(guestDrop).toBeDefined();
    const observedDrop = observer.state.pickups.find((pickup) => pickup.id === guestDrop.id);
    expect(observedDrop?.mesh.parent).toBe(observer.renderer.scene);
    host.player.body.pos.set(
      guestDrop.mesh.position.x,
      guestDrop.base - 0.6,
      guestDrop.mesh.position.z,
    );
    host.frame(0.016);
    await flushMessages();
    expect(host.player.shieldDurability).toBe(5);
    expect(guest.remote.get(host.net.id).shieldDurability).toBe(5);
    expect(observer.state.pickups).not.toContain(observedDrop);
    expect(observedDrop.mesh.parent).toBeNull();
  });

  it('drops one shield at each multiplayer death and expires it on the host after 60 seconds', async () => {
    vi.useFakeTimers();
    const make = clients();
    const host = make();
    const guest = make();
    await host.app.multiplayer.createLobby(false);
    await guest.app.multiplayer.joinLobby(host.net.code);
    host.app.session.hostStart();
    await flushMessages();
    guest.frame(0.016, 3);
    host.frame(0.016, 3);
    await flushMessages();

    const deathPosition = guest.player.body.pos.clone();
    guest.player.die();
    await flushMessages();
    const hostDrop = host.state.pickups.find((pickup) => pickup.kind === 'shield');
    const guestDrop = guest.state.pickups.find((pickup) => pickup.kind === 'shield');
    expect(hostDrop).toBeDefined();
    expect(guestDrop?.id).toBe(hostDrop.id);
    expect(hostDrop.mesh.position.toArray()).toEqual([
      deathPosition.x,
      deathPosition.y + 0.6,
      deathPosition.z,
    ]);
    expect(hostDrop.life).toBe(60);

    // A dead player cannot collect a drop.
    guest.net.send('take', { id: hostDrop.id });
    await flushMessages();
    const clock = vi.spyOn(performance, 'now');
    clock.mockReturnValue(hostDrop.expiresAt - 1_000);
    host.app.pickups.updatePickups(0);
    guest.app.pickups.updatePickups(60);
    expect(hostDrop.life).toBe(1);
    expect(host.state.pickups).toContain(hostDrop);
    expect(guest.state.pickups).toContain(guestDrop);
    clock.mockReturnValue(hostDrop.expiresAt);
    host.player.center.copy(hostDrop.mesh.position);
    host.app.pickups.updatePickups(0);
    expect(host.player.shieldDurability).toBe(0);
    await flushMessages();
    clock.mockRestore();
    expect(host.state.pickups).not.toContain(hostDrop);
    expect(guest.state.pickups).not.toContain(guestDrop);

    const hostPosition = host.player.body.pos.clone();
    host.player.die();
    await flushMessages();
    const localDrop = host.state.pickups.find((pickup) => pickup.kind === 'shield');
    expect(localDrop.mesh.position.toArray()).toEqual([
      hostPosition.x,
      hostPosition.y + 0.6,
      hostPosition.z,
    ]);
    expect(guest.state.pickups.some((pickup) => pickup.id === localDrop.id)).toBe(true);

    // The host keeps authoring drops even while its own player awaits respawn.
    guest.app.match.respawnLocal();
    guest.frame(0.016, 3);
    await flushMessages();
    guest.player.die();
    await flushMessages();
    expect(host.state.pickups.filter((pickup) => pickup.kind === 'shield')).toHaveLength(2);
    expect(guest.state.pickups.filter((pickup) => pickup.kind === 'shield')).toHaveLength(2);
  });

  it(
    'restores a reload through Quick Play in a full match and replaces the old connection for everyone',
    { timeout: 15_000 },
    async () => {
      vi.useFakeTimers();
      const make = clients();
      const host = make();
      const guest = make('district', browserRejoinCredentials());
      const observer = make();
      host.net.maxPlayers = 3;
      host.app.runtime.userSettings.setPlayerColor('graphite');
      const join = guest.net.join.bind(guest.net);
      vi.spyOn(guest.net, 'join').mockImplementationOnce((code, metadata) => {
        guest.app.runtime.userSettings.setPlayerColor('green');
        return join(code, metadata);
      });
      await host.app.multiplayer.createLobby(true);
      const code = host.net.code;
      await guest.app.multiplayer.joinLobby(code);
      await observer.app.multiplayer.joinLobby(code);
      await flushMessages();
      expect(guest.remote.get(host.net.id).ink).toBe(INK.BLACK);
      expect(observer.remote.get(guest.net.id).ink).toBe(INK.GREEN);
      host.app.session.hostStart();
      await flushMessages();

      const guestReplica = observer.remote.get(guest.net.id);
      guest.app.runtime.userSettings.setPlayerColor('magenta');
      await flushMessages();
      expect(host.remote.get(guest.net.id).ink).toBe(INK.MAGENTA);
      expect(guestReplica.ink).toBe(INK.MAGENTA);
      expect(guest.hud.el.pvpscore.querySelector('.me .name')?.dataset.ink).toBe('magenta');

      guest.app.runtime.userSettings.setPlayerColor('blue');
      await flushMessages();
      expect(host.remote.get(guest.net.id).ink).toBe(INK.BLUE);
      expect(observer.remote.get(guest.net.id)).toBe(guestReplica);
      expect(guestReplica.ink).toBe(INK.BLUE);
      expect(guest.hud.el.pvpscore.querySelector('.me .name')?.dataset.ink).toBe('blue');

      const emit = vi.spyOn(observer.net, '_emit');
      for (const invalid of [null, undefined, 'x'.repeat(200), { color: 'green' }, '#ffffff']) {
        guest.net.broadcast('player-color', 'blue');
        await flushMessages();
        expect(guestReplica.ink).toBe(INK.BLUE);
        expect(guest.hud.el.pvpscore.querySelector('.me .name')?.dataset.ink).toBe('blue');
        guest.net.broadcast('player-color', invalid);
        await flushMessages();
        expect(host.remote.get(guest.net.id).ink).toBe(INK.RED);
        expect(guestReplica.ink).toBe(INK.RED);
        expect(emit).toHaveBeenLastCalledWith('player-color', 'original', guest.net.id);
      }
      guest.net.broadcast('player-color', 'blue');
      await flushMessages();
      emit.mockRestore();

      const previous = guest.net.id;
      host.app.match.tallyDeath(host.net.id, previous);
      host.app.match.tallyDeath(previous, host.net.id);
      host.app.match.tallyDeath(previous, observer.net.id);
      await flushMessages();
      const score = { name: 'player', kills: 1, deaths: 2 };
      expect(guest.scores.get(previous)).toEqual(score);
      expect(observer.net.rejoinCredentials.get(code).token).not.toBe(
        guest.net.rejoinCredentials.get(code).token,
      );

      const reloaded = make('district', browserRejoinCredentials());
      reloaded.app.runtime.userSettings.setPlayerColor('amber');
      await reloaded.app.multiplayer.quickPlay();
      await flushMessages();
      const id = reloaded.net.id;
      expect(reloaded.game.state).toBe('play');
      expect(host.remote.get(id).ink).toBe(INK.AMBER);
      expect(observer.remote.get(id).ink).toBe(INK.AMBER);
      expect(host.net.peerIds).toEqual([observer.net.id, id]);
      expect(guest.net.active).toBe(false);
      for (const peer of [host, reloaded, observer]) {
        expect(peer.lobby.players.has(previous)).toBe(false);
        expect(peer.scores.has(previous)).toBe(false);
        expect(peer.scores.get(id)).toEqual(score);
        expect(peer.scores.size).toBe(3);
      }

      // An untrusted name or a previous peer ID cannot claim this live score.
      host.net.maxPlayers = 4;
      const other = make();
      await other.net.join(code, { name: 'player', prev: id, color: '__proto__' });
      await flushMessages();
      expect(host.remote.get(other.net.id).ink).toBe(INK.RED);
      expect(observer.remote.get(other.net.id).ink).toBe(INK.RED);
      expect(host.scores.get(other.net.id)).toEqual({ name: 'player', kills: 0, deaths: 0 });
      expect(host.scores.get(id)).toEqual(score);
    },
  );

  it(
    'restores scores after a timeout via public quick play and clears them at match end',
    { timeout: 15_000 },
    async () => {
      vi.useFakeTimers();
      await vi.advanceTimersByTimeAsync(1);
      const make = clients();
      const host = make();
      const credentials = new RejoinCredentials(null);
      const guest = make('district', credentials);
      await host.app.multiplayer.createLobby(true);
      const code = host.net.code;
      await guest.app.multiplayer.joinLobby(code);
      host.app.session.hostStart();
      await flushMessages();
      host.app.match.tallyDeath(host.net.id, guest.net.id);
      host.app.match.tallyDeath(guest.net.id, host.net.id);

      const timedOut = guest.net.id;
      guest.net.onDisconnect = null;
      await vi.advanceTimersByTimeAsync(9001);
      host.app.multiplayer.netUpdate(0);
      expect(host.net.peerIds).not.toContain(timedOut);
      expect(host.scores.has(timedOut)).toBe(false);

      const rejoined = make('district', credentials);
      const joining = rejoined.app.multiplayer.quickPlay();
      await vi.advanceTimersByTimeAsync(1600);
      await joining;
      await flushMessages();
      expect(rejoined.scores.get(rejoined.net.id)).toMatchObject({ kills: 1, deaths: 1 });

      const previous = rejoined.net.id;
      rejoined.net.leave();
      expect(host.scores.has(previous)).toBe(false);
      host.scores.get(host.net.id).kills = 20;
      host.app.match.checkWin();
      host.app.session.updateResults(20, () => {});
      expect(host.game.state).toBe('lobby');
      host.app.session.hostStart();
      await rejoined.app.multiplayer.joinLobby(code);
      await flushMessages();
      expect(rejoined.scores.get(rejoined.net.id)).toMatchObject({ kills: 0, deaths: 0 });
    },
  );

  // Two complete clients rebuild real maps during the scenario; covered CI runs exceeded 5s.
  // Keep the fake-clock/in-memory protocol checks bounded without changing other test limits.
  it(
    'shares the host map, snapshots, damage, pickups, broken props, clock and match result',
    { timeout: 10_000 },
    async () => {
      vi.useFakeTimers();
      const make = clients();
      const host = make('mexico'),
        guest = make();
      await host.app.multiplayer.createLobby(false);
      await guest.app.multiplayer.joinLobby(host.net.code);
      await flushMessages();
      expect(host.lobby.players.size).toBe(2);
      expect(guest.lobby.players.size).toBe(2);
      expect(host.lobby.duration).toBe(300);
      expect(guest.lobby.duration).toBe(300);
      const duration = host.hud.el.panel.querySelector('#matchDuration');
      duration.value = '900';
      duration.dispatchEvent(new Event('change'));
      await flushMessages();
      expect(guest.lobby.duration).toBe(900);
      expect(guest.hud.el.panel.textContent).toContain('Time limit · 15 minutes');
      expect(guest.hud.el.panel.querySelector('#matchDuration')).toBeNull();
      host.app.session.hostStart();
      await flushMessages();
      expect(host.state.matchLeft).toBe(900);
      expect(guest.state.matchLeft).toBe(900);
      expect(guest.game).toMatchObject({ mode: 'ffa', state: 'play' });
      expect(guest.state.level.key).toBe('mexico');
      host.player.shieldT = 0;
      guest.player.shieldT = 0;
      const hpBeforeInvalid = [host.player.hp, guest.player.hp];
      const guestConnection = guest.net.conns.get(host.net.id);
      for (const d of [null, { amount: -25 }, { amount: NaN }, { amount: 25, from: [0, 1] }]) {
        guestConnection.send({ t: 'pdmg', d });
        guestConnection.send({ t: 'pdmg', d, to: host.net.id, relay: true });
      }
      await flushMessages();
      expect([host.player.hp, guest.player.hp]).toEqual(hpBeforeInvalid);
      host.frame(0.016, 3);
      guest.frame(0.016, 3);
      await flushMessages();
      host.app.multiplayer.netUpdate(0.016);
      guest.app.multiplayer.netUpdate(0.016);
      expect(host.remote.get(guest.net.id).snapB).not.toBeNull();
      const previousSnapshot = host.remote.get(guest.net.id).snapB;
      guestConnection.send({ t: 'ps', d: [NaN], relay: true });
      await flushMessages();
      expect(host.remote.get(guest.net.id).snapB).toBe(previousSnapshot);
      const remote = host.remote.get(guest.net.id);
      guest.player.shieldT = 0;
      const hp = guest.player.hp;
      host.app.combat.hitPlayer(remote, 25, {
        part: 'torso',
        source: 'rifle',
        point: remote.center,
        dir: new Vector3(0, 0, -1),
        crit: false,
      });
      await flushMessages();
      expect(guest.player.hp).toBe(hp - 25);
      expect(guest.player.lastHitBy).toBe(host.net.id);
      const pickup = host.app.pickups.spawnPickup('ammo', new Vector3(999, 0, 999));
      await flushMessages();
      expect(guest.state.pickups.some((item) => item.id === pickup.id)).toBe(true);
      guest.net.send('take', { id: pickup.id });
      await flushMessages();
      expect(host.state.pickups.some((item) => item.id === pickup.id)).toBe(false);
      expect(guest.state.pickups.some((item) => item.id === pickup.id)).toBe(false);
      const prop = host.state.level.breakables[0];
      host.app.combat.breakProp(prop, new Vector3(1, 0, 0), true);
      await flushMessages();
      expect(guest.state.level.breakables[prop.id].alive).toBe(false);
      guest.app.session.pause();
      const menu = guest.hud.el.panel;
      const settings = menu.querySelector('#settingsShell');
      // jsdom does not implement the modal dialog methods.
      settings.open = true;
      settings.close = () => {
        settings.open = false;
      };
      settings.querySelector('#closeSettings').focus();
      const focused = document.activeElement;
      const pauseScores = menu.querySelector('#pauseScores');
      expect(pauseScores.querySelector('.me').textContent).toContain('0 K · 0 D');
      host.net.sendTo(guest.net.id, 'pdmg', { amount: 300, src: 'rifle' });
      await flushMessages();
      expect(guest.scores.get(host.net.id).kills).toBe(1);
      expect(pauseScores.querySelector('.me').textContent).toContain('0 K · 1 D');
      expect(settings.open).toBe(true);
      expect(document.activeElement).toBe(focused);
      expect(guest.game).toMatchObject({ state: 'dying', menu: true });
      host.app.multiplayer.netUpdate(1);
      await flushMessages();
      expect(guest.state.clockRunning).toBe(true);
      expect(guest.state.matchLeft).toBeGreaterThan(898);
      expect(guest.state.matchLeft).toBeLessThan(900);
      expect(guest.hud.el.timer.closest('.hud-tr')).toBeTruthy();
      const late = make();
      host.state.matchLeft = 9.5;
      await late.app.multiplayer.joinLobby(host.net.code);
      await flushMessages();
      expect(late.game.state).toBe('play');
      expect(late.state.matchLeft).toBeGreaterThan(9);
      expect(late.state.matchLeft).toBeLessThanOrEqual(9.5);
      expect(late.lobby.duration).toBe(900);
      late.app.multiplayer.netUpdate(0);
      expect(late.hud.el.timer.textContent).toBe('0:10');
      expect(late.hud.el.timer.parentElement).toBe(late.hud.root);
      expect(late.hud.el.timer.nextElementSibling).toBe(late.hud.el.screen);
      expect(late.hud.el.timer.classList.contains('urgent')).toBe(true);
      host.scores.get(host.net.id).kills = 20;
      host.app.match.checkWin();
      await flushMessages();
      expect(guest.game.state).toBe('over');
      expect(guest.game.over.id).toBe(host.net.id);
      expect(late.hud.el.timer.classList.contains('urgent')).toBe(false);
      expect(late.hud.el.timer.textContent).toBe('');
      expect(late.hud.el.timer.closest('.hud-tr')).toBeTruthy();
      host.app.session.screenClick();
      host.app.session.returnFromResults();
      expect(host.game.state).toBe('over');
      const hostChoice = host.hud.el.panel.querySelector('[data-vote-map="district"]');
      const guestChoice = guest.hud.el.panel.querySelector('[data-vote-map="mexico"]');
      hostChoice.click();
      guestChoice.click();
      // A ballot from an earlier match must have no effect.
      guest.net.send('mapvote', { voteId: 0, map: 'district' });
      await flushMessages();
      expect(hostChoice.getAttribute('aria-pressed')).toBe('true');
      expect(guestChoice.getAttribute('aria-pressed')).toBe('true');
      expect(hostChoice.textContent).toContain('1 vote');
      expect(guestChoice.textContent).toContain('1 vote');
      host.app.session.updateResults(5, () => {});
      host.app.session.screenClick();
      expect(host.game.state).toBe('over');
      host.app.session.updateResults(15, () => {});
      await flushMessages();
      expect(guest.game.state).toBe('over');
      guest.app.session.updateResults(5, () => {});
      expect(guest.game.state).toBe('lobby');
      expect(host.lobby).toMatchObject({ map: 'district', mapLocked: true });
      expect(guest.lobby).toMatchObject({ map: 'district', mapLocked: true });
      expect(host.hud.el.panel.textContent).toContain('Next map · PAPER DISTRICT');
      expect(host.hud.el.panel.querySelector('[data-map]')).toBeNull();
      await guest.app.multiplayer.leaveOnline('done');
      expect(guest.game.state).toBe('start');
    },
  );

  it(
    'publishes mixed teams to everyone in the locked rematch lobby before starting',
    { timeout: 10_000 },
    async () => {
      vi.useFakeTimers();
      const make = clients();
      const host = make();
      const guests = [make(), make()];
      await host.app.multiplayer.createLobby(true);
      const mode = host.hud.el.panel.querySelector('#matchMode');
      mode.value = 'teams';
      mode.dispatchEvent(new Event('change'));
      for (const guest of guests) await guest.app.multiplayer.joinLobby(host.net.code);
      await flushMessages();
      host.app.session.hostStart();
      await flushMessages();
      const teams = (client) => client.app.multiplayer.lobbyRows().map((row) => row.team);
      expect(teams(host)).toEqual(['red', 'blue', 'red']);
      host.scores.get(host.net.id).kills = 20;
      host.app.match.checkWin();
      await flushMessages();
      host.app.session.mapVote.cast('mexico');
      host.app.session.updateResults(20, () => {});
      await flushMessages();
      for (const guest of guests) guest.app.session.updateResults(5, () => {});

      expect(host.game.state).toBe('lobby');
      expect(host.lobby).toMatchObject({ map: 'mexico', mapLocked: true });
      const send = vi.spyOn(host.net, 'send');
      const mix = host.hud.el.panel.querySelector('#mixTeamsBtn');
      expect(mix?.textContent).toBe('Mix Teams');
      const previousHostTeam = host.lobby.players.get(host.net.id).team;
      mix.click();
      await flushMessages();
      expect(send.mock.calls).toEqual([
        ['lobby', expect.objectContaining({ mode: 'teams', map: 'mexico', mapLocked: true })],
      ]);
      expect(host.lobby.players.get(host.net.id).team).not.toBe(previousHostTeam);
      const lineup = teams(host);
      expect(lineup[0]).not.toBe(lineup[2]);
      for (const client of [host, ...guests]) {
        expect(client.game.state).toBe('lobby');
        expect(teams(client)).toEqual(lineup);
        expect(client.lobby).toMatchObject({ map: 'mexico', mapLocked: true });
        expect(client.hud.el.panel.querySelector('[data-map]')).toBeNull();
        expect(
          [...client.hud.el.panel.querySelectorAll('.plist div span:first-child')].map(
            (label) => label.textContent,
          ),
        ).toEqual(lineup.map((team) => `player [${team.toUpperCase()}]`));
      }
      host.hud.el.panel.querySelector('#startBtn').click();
      await flushMessages();
      for (const client of [host, ...guests]) {
        expect(client.game.state).toBe('play');
        expect(client.state.level.key).toBe('mexico');
        expect([...client.scores.values()].map((score) => score.team)).toEqual(lineup);
      }
    },
  );

  it(
    'transfers a running lobby to the remaining player and reclaims its public alias',
    { timeout: 10_000 },
    async () => {
      vi.useFakeTimers();
      const make = clients();
      const host = make(),
        guest = make();
      await host.app.multiplayer.createLobby(true);
      const code = host.net.code;
      const duration = host.hud.el.panel.querySelector('#matchDuration');
      duration.value = '900';
      duration.dispatchEvent(new Event('change'));
      await guest.app.multiplayer.joinLobby(code);
      await flushMessages();
      host.app.session.hostStart();
      await flushMessages();
      host.state.matchLeft = 730.5;
      host.app.multiplayer.netUpdate(0);
      await flushMessages();
      expect(guest.state.matchLeft).toBe(730.5);
      host.net.leave();
      await flushMessages();
      await vi.advanceTimersByTimeAsync(1600);
      await flushMessages();
      expect(guest.net.isHost).toBe(true);
      expect(guest.net.code).toBe(`${code}-1`);
      expect(guest.net.aliasCode).toBe(code);
      expect(guest.game.state).toBe('play');
      expect(guest.lobby.duration).toBe(900);
      expect(guest.state.matchLeft).toBe(730.5);
      expect(guest.game.clockStarted).toBe(true);
    },
  );
  it(
    'rejoins a third player to the elected successor without losing scores',
    { timeout: 10_000 },
    async () => {
      vi.useFakeTimers();
      const make = clients();
      const host = make(),
        successor = make(),
        follower = make();
      await host.app.multiplayer.createLobby(true);
      const code = host.net.code;
      await successor.app.multiplayer.joinLobby(code);
      await follower.app.multiplayer.joinLobby(code);
      await flushMessages();
      host.scores.set(follower.net.id, { name: 'player', kills: 3, deaths: 1 });
      host.app.match.sendScores();
      await flushMessages();
      const previousFollower = follower.net.id;
      host.net.leave();
      await flushMessages();
      await vi.advanceTimersByTimeAsync(1800);
      await flushMessages();
      expect(successor.net.isHost).toBe(true);
      expect(follower.net.active).toBe(true);
      expect(follower.net.authorityId).toBe(successor.net.id);
      expect(follower.net.code).toBe(`${code}-1`);
      expect(follower.game.state).toBe('lobby');
      expect(successor.lobby.players.has(previousFollower)).toBe(false);
      expect(successor.scores.get(follower.net.id)).toMatchObject({ kills: 3, deaths: 1 });
    },
  );
});
