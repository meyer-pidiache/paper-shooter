// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { applicationFixture } from '../../../support/application.js';
import { flushMessages, peerNetwork } from '../../../support/peer-network.js';
import { Net } from '../../../../src/network/peer-transport.js';
import { RejoinCredentials } from '../../../../src/network/rejoin-credentials.js';

const fixtures = [];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const fixture of fixtures) fixture.app.dispose();
  fixtures.length = 0;
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('Paper Jungle integration', () => {
  it(
    'selects Jungle from the menu, advances solo waves and resets breakables cleanly',
    { timeout: 20_000 },
    () => {
      const fixture = applicationFixture('district');
      fixtures.push(fixture);
      const { app, state, game, enemies, world, hud, renderer } = fixture;

      const jungleBtn = hud.el.panel.querySelector('[data-map="jungle"]');
      expect(jungleBtn).toBeTruthy();
      jungleBtn.click();
      expect(state.mapKey).toBe('jungle');

      app.session.begin();
      expect(state.level.key).toBe('jungle');
      expect(renderer.setMapStyle).toHaveBeenLastCalledWith(state.level.style);
      expect(game).toMatchObject({ state: 'play', mode: 'solo', wave: 1 });

      app.waves.updateWaves(3);
      expect(enemies.alive).toBe(1);
      const enemy = enemies.enemies[0];
      enemies.damage(enemy, 100000, {
        point: enemy.center.clone(),
        dir: new Vector3(0, 1, 0),
        part: 'head',
        source: 'rifle',
        crit: true,
      });
      expect(game.kills).toBe(1);

      game.queue.length = 0;
      app.waves.updateWaves(0.1);
      expect(game.intermission).toBe(8);
      app.waves.updateWaves(9);
      expect(game.wave).toBe(2);

      const prop = state.level.breakables[0];
      const boxCount = world.boxes.length;
      app.combat.breakProp(prop, new Vector3(1, 0, 0), true);
      expect(prop.alive).toBe(false);
      expect(world.boxes.length).toBe(boxCount - 1);

      app.session.resetGame();
      expect(state.level.key).toBe('jungle');
      expect(world.boxes.length).toBe(boxCount);
      expect(state.level.breakables.every((item) => item.alive)).toBe(true);
    },
  );

  it(
    'wraps at the Jungle arena wall without a penalty and resolves rematch votes',
    { timeout: 20_000 },
    async () => {
      const { Peer } = peerNetwork();
      const make = (map = 'district') => {
        const net = new Net({
          PeerClass: Peer,
          options: async () => ({}),
          namespace: 'jungle-test-',
          rejoinCredentials: new RejoinCredentials(null),
        });
        const fixture = applicationFixture(map, { net });
        fixtures.push(fixture);
        return fixture;
      };

      const host = make('jungle');
      const guest = make('district');
      await host.app.multiplayer.createLobby(false);
      await guest.app.multiplayer.joinLobby(host.net.code);
      await flushMessages();

      expect(host.lobby.map).toBe('jungle');
      expect(guest.lobby.players.size).toBe(2);
      host.app.session.hostStart();
      await flushMessages();

      expect(host.state.level.key).toBe('jungle');
      expect(guest.state.level.key).toBe('jungle');
      expect(host.state.arenaLoaded).toBe(true);
      expect(guest.state.arenaLoaded).toBe(true);

      // Cross the recovery threshold inside the wall before ending the round.
      host.player.body.pos.set(95.2, 0, 17);
      host.player.hp = 60;
      host.player.regenRate = 0;
      host.frame();
      expect(host.player.body.pos.x).toBeLessThan(-80);
      expect(host.player.body.onGround).toBe(true);
      expect(host.player.hp).toBe(60);
      expect(host.scores.get(host.net.id).deaths).toBe(0);

      host.scores.get(host.net.id).kills = 20;
      host.app.match.checkWin();
      await flushMessages();
      const voteBtn = guest.hud.el.panel.querySelector('[data-vote-map="jungle"]');
      expect(voteBtn).toBeTruthy();
      voteBtn.click();
      await flushMessages();
      expect(voteBtn.textContent).toContain('1 vote');
    },
  );

  it('synchronizes prop impacts through the host', { timeout: 20_000 }, async () => {
    const { Peer } = peerNetwork();
    const make = () => {
      const net = new Net({
        PeerClass: Peer,
        options: async () => ({}),
        namespace: 'jungle-props-test-',
        rejoinCredentials: new RejoinCredentials(null),
      });
      const fixture = applicationFixture('jungle', { net });
      fixtures.push(fixture);
      return fixture;
    };

    const host = make();
    const guest = make();
    await host.app.multiplayer.createLobby(false);
    await guest.app.multiplayer.joinLobby(host.net.code);
    await flushMessages();
    host.app.session.hostStart();
    await flushMessages();

    const guestProp = guest.state.level.movableProps[0];
    const send = vi.spyOn(guest.net, 'send');
    guestProp.hit(new Vector3(1, 0, 0), 20);
    expect(guest.net.active).toBe(true);
    expect(guest.game.state).toBe('play');
    expect(guestProp.revision).toBe(1);
    vi.advanceTimersByTime(100);
    guest.app.multiplayer.netUpdate(0.1);
    expect(send).toHaveBeenCalledWith(
      'pstate',
      expect.objectContaining({ s: expect.any(Array) }),
      true,
    );
    await flushMessages();
    expect(host.state.level.movableProps[0].position.toArray()).toEqual(
      guestProp.position.toArray(),
    );
  });
});
