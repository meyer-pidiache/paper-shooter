// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector3 } from 'three';
import { applicationFixture } from '../../support/application.js';
import { TYPES } from '../../../src/domain/enemies.js';
import { NavGrid } from '../../../src/engine/navigation.js';

let fixture;
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  fixture?.app.dispose();
  fixture = null;
  vi.clearAllTimers();
  vi.useRealTimers();
});

describe('composed application without the GPU transport', () => {
  it('starts solo, moves, jumps, switches weapons, pauses and resumes', () => {
    fixture = applicationFixture();
    const { app, game, player, input, frame, renderer } = fixture;
    app.session.begin();
    expect(game).toMatchObject({ state: 'play', mode: 'solo', wave: 1 });
    const start = player.body.pos.clone();
    input.keys.forward = true;
    frame(1 / 60, 40);
    expect(player.body.pos.distanceTo(start)).toBeGreaterThan(1);
    input.keys.jump = true;
    frame();
    expect(player.body.vel.y).toBeGreaterThan(0);
    input.keys.jump = false;
    frame();
    input.keys.jump = true;
    frame();
    expect(player.airJumps).toBe(0);
    input.keys.jump = false;
    input.keys.slot2 = true;
    frame();
    expect(player.weapon.kind).toBe('shotgun');
    input.keys.slot2 = false;
    app.session.pause();
    expect(game.state).toBe('pause');
    app.session.resume();
    expect(game.state).toBe('play');
    expect(renderer.render).toHaveBeenCalled();
  });

  it('plays the configured emote once on press and stops it on the next press', () => {
    fixture = applicationFixture();
    const { app, player, input, frame, values, audio } = fixture;
    app.session.begin();
    app.runtime.userSettings.setDefaultEmote('floss');
    expect(values.get('paper_defaultEmote')).toBe('floss');
    const sound = vi.spyOn(audio, 'celebration');
    input.keys.emote = true;
    frame();
    expect(player.emote).toBe('floss');
    expect(player.emoteWheelOpen).toBe(false);
    frame(1 / 60, 5);
    expect(sound).toHaveBeenCalledTimes(1);
    input.keys.emote = false;
    frame();
    input.keys.emote = true;
    frame();
    expect(player.emote).toBeNull();
  });

  it('raises the gun during a sprint shot and returns to running after release', () => {
    fixture = applicationFixture();
    const { app, player, input, frame } = fixture;
    app.session.begin();
    input.keys.forward = input.keys.sprint = true;
    frame(1 / 60, 30);
    const gun = player.weapon;
    expect(gun.root.rotation.y).toBeLessThan(-0.4);
    input.keys.fire = true;
    frame();
    expect(player.firing).toBe(true);
    expect(player._sprinting).toBe(true);
    expect(gun.root.rotation.y).toBeGreaterThan(-0.15);
    input.keys.fire = false;
    frame(1 / 60, 3);
    expect(player.firing).toBe(true);
    frame(1 / 60, 30);
    expect(player.firing).toBe(false);
    expect(gun.root.rotation.y).toBeLessThan(-0.4);
  });

  it('cancels combat state and grenade charges when emotes take control', () => {
    fixture = applicationFixture();
    const { app, player, input, frame } = fixture;
    app.session.begin();
    player.switchTo(3);
    input.keys.aim = true;
    frame();
    frame();
    expect(player.weapon.blocking).toBe(true);
    const guard = player.tryDeflect({
      vel: new Vector3(0, 0, 1),
      pos: player.eye.clone().add(player.forward),
    });
    expect(guard.perfect).toBe(true);

    player.startEmote('wave');
    expect(player.weapon.blocking).toBe(false);
    expect(player.locomotion.aiming).toBe(false);
    player.emoteT = 0.5;
    player.startEmote('wave');
    expect(player.emoteT).toBe(0.5);

    player.stopEmote();
    player.grenadeSystem.updateInput(0.5, true, true, false, player.grenadePose);
    expect(player.grenadeSystem.charge).toBeGreaterThan(0);
    const grenades = player.grenades;
    player.setEmoteWheelOpen(true);
    player.update(0.01);
    expect(player.grenadeSystem.charge).toBe(0);
    expect(player.grenades).toBe(grenades);
  });

  it('suppresses new weapon actions while animating the emote wheel', () => {
    fixture = applicationFixture();
    const { app, player, input, frame } = fixture;
    app.session.begin();
    const animate = vi.spyOn(player.weapon, 'animate');
    input.keys.fire = true;
    input.keys.reload = true;
    input.keys.melee = true;
    player.setEmoteWheelOpen(true);
    frame();
    const weaponFrame = animate.mock.calls.at(-1)[1];
    expect(weaponFrame).toMatchObject({
      fire: false,
      firePressed: false,
      reloadPressed: false,
      meleePressed: false,
    });
  });

  it('retains Mexico, collects pickups and rebuilds broken props on reset', () => {
    fixture = applicationFixture('mexico');
    const { app, state, world, player, frame, game } = fixture;
    app.session.beginAtWave(5);
    expect(state.level.key).toBe('mexico');
    expect(game.queue[0]).toBe('boss');
    player.hp = 10;
    const pickup = app.pickups.spawnPickup(
      'health',
      player.center.clone().add(new Vector3(0, -0.6, 0)),
    );
    app.pickups.updatePickups(0);
    expect(state.pickups).not.toContain(pickup);
    expect(player.hp).toBe(45);
    const prop = state.level.breakables[0];
    const oldLevel = state.level;
    const count = world.boxes.length;
    app.combat.breakProp(prop, new Vector3(1, 0, 0), true);
    expect(prop.alive).toBe(false);
    expect(world.boxes.length).toBe(count - 1);
    app.session.resetGame();
    expect(state.level).not.toBe(oldLevel);
    expect(state.level.key).toBe('mexico');
    expect(world.boxes.length).toBe(count);
    expect(state.level.breakables.every((item) => item.alive)).toBe(true);
    frame(1 / 60, 2);
  });

  it('advances waves, records rewards and handles solo death/checkpoints', () => {
    fixture = applicationFixture();
    const { app, game, enemies, player, frame, values } = fixture;
    app.session.begin();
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
    expect(game.score).toBeGreaterThan(100);
    game.queue.length = 0;
    app.waves.updateWaves(0.1);
    expect(game.intermission).toBe(8);
    app.waves.updateWaves(9);
    expect(game.wave).toBe(2);
    app.session.jumpToWave(10);
    expect(values.get('paper_checkpoint')).toBe('10');
    player.takeDamage(1000, null);
    expect(game.state).toBe('dying');
    frame(0.05, 36);
    expect(game.state).toBe('dead');
    expect(document.querySelector('#hud').textContent).toContain('ERASED');
    app.session.begin();
    expect(player.alive).toBe(true);
  });

  it('executes a focus dash and ends focus for online play', () => {
    fixture = applicationFixture();
    const { app, game, player, enemies, frame } = fixture;
    app.session.begin();
    const enemy = enemies.spawn('grunt', player.body.pos.clone().add(new Vector3(0, 0, -4)));
    enemy.state = 'hunt';
    enemy.center.copy(enemy.body.pos).add(new Vector3(0, 1, 0));
    player.forward.set(0, 0, -1);
    player.eye.copy(player.body.pos).add(new Vector3(0, 1.6, 0));
    expect(app.focus.focusCandidate()).toBe(enemy);
    app.focus.enterFocus();
    expect(game.focus.active).toBe(true);
    app.focus.startFocusDash(enemy);
    frame(0.05, 8);
    expect(enemy.alive).toBe(false);
    game.mode = 'ffa';
    app.focus.updateFocus(3);
    app.focus.endFocus();
    expect(game.focus.active).toBe(false);
    expect(player.dashLock).toBe(false);
  });

  it('runs every enemy archetype through AI, projectiles, hits and cleanup', () => {
    fixture = applicationFixture();
    const { app, player, enemies, world, state, frame } = fixture;
    app.session.begin();
    // Use a simple collision arena to exercise AI independently from randomly chosen map spawns.
    world.clear();
    world.addBox({ x: -60, y: -1, z: -60 }, { x: 60, y: 0, z: 60 });
    world.finalize();
    state.nav = new NavGrid(world, { minX: -20, maxX: 20, minZ: -20, maxZ: 20 }, 2).build();
    player.maxHp = player.hp = 100000;
    player.body.pos.set(0, 0, 0);
    for (const type of Object.keys(TYPES)) {
      const enemy = enemies.spawn(type, new Vector3(0, 0, -8));
      frame(0.05, 65);
      expect(Number.isFinite(enemy.body.pos.x)).toBe(true);
      enemies.damage(enemy, 100000, {
        point: enemy.center.clone(),
        dir: new Vector3(0, 1, 0),
        part: 'torso',
        source: 'katana',
        crit: false,
      });
      frame(0.05, 2);
    }
    expect(app.runtime.game.kills).toBeGreaterThanOrEqual(8);
    enemies.clear();
    expect(enemies.alive).toBe(0);
  });

  it('honors the results read time after disconnecting and keeps the original status', () => {
    fixture = applicationFixture();
    const { app, game, hud, state, net, lobby } = fixture;
    app.session.finishMatch({ id: 'host', name: 'player' });
    const leave = vi.spyOn(net, 'leave');
    app.multiplayer.leaveOnline('could not take over the lobby');
    expect(leave).toHaveBeenCalledOnce();
    expect(game.state).toBe('over');
    app.session.requestLobbyReturn();

    const leaveDisconnected = vi.fn();
    app.session.updateResults(4, leaveDisconnected);
    expect(game.state).toBe('over');
    app.session.updateResults(1, leaveDisconnected);
    expect(state.screen).toBe('online');
    expect(lobby.status).toBe('could not take over the lobby');
    expect(hud.el.panel.textContent).toContain(lobby.status);
    expect(leaveDisconnected).not.toHaveBeenCalled();
    expect(leave).toHaveBeenCalledOnce();
  });

  it('scores and respawns an FFA match without changing its rules', () => {
    fixture = applicationFixture();
    const { app, game, net, lobby, player, scores } = fixture;
    net.id = 'host';
    net.isHost = true;
    net.connected = true;
    net.peer = { destroy() {} };
    lobby.players.set('host', { name: 'player' });
    lobby.players.set('other', { name: '<img src=x>' });
    app.session.enterLobby();
    app.session.hostStart();
    expect(game.mode).toBe('ffa');
    expect(player.shieldT).toBe(2);
    expect(scores.size).toBe(2);
    expect(app.match.boardHTML()).not.toContain('<img');
    app.match.tallyDeath('other', 'host');
    expect(scores.get('host').kills).toBe(1);
    player.lastHitBy = 'other';
    app.match.onLocalDeath();
    expect(game.state).toBe('dying');
    app.match.respawnLocal();
    expect(game.state).toBe('play');
    scores.get('host').kills = 20;
    app.match.checkWin();
    expect(game.state).toBe('over');
    app.session.toLobbyScreen();
    expect(game.state).toBe('lobby');
  });

  it('renders and wires settings, checkpoints, lobby and main menu screens', () => {
    fixture = applicationFixture('mexico');
    const { app, state, values, game, hud, net, lobby } = fixture;
    const sens = document.querySelector('#setSens');
    sens.value = '150';
    sens.dispatchEvent(new Event('input'));
    expect(values.get('paper_sens')).toBe('150');
    document.querySelector('#onlineBtn').click();
    expect(state.screen).toBe('online');
    const name = document.querySelector('#setName');
    name.value = 'new player';
    name.dispatchEvent(new Event('input'));
    expect(values.get('paper_name')).toBe('new player');
    net.id = 'host';
    net.isHost = true;
    lobby.players.set('host', { name: 'new player' });
    lobby.hostId = 'host';
    game.state = 'lobby';
    app.screens.renderLobby();
    expect(hud.el.panel.textContent).toContain('LOBBY');
    app.session.toMainMenu();
    expect(state.screen).toBe('main');
    app.session.beginAtWave(5);
    app.session.pause();
    document.querySelector('#menuBtn').click();
    expect(game.state).toBe('start');
  });

  it('releases input listeners, connections and scene resources exactly once', () => {
    fixture = applicationFixture();
    const { app, input, renderer } = fixture;
    app.dispose();
    app.dispose();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    expect(input.keys.forward).not.toBe(true);
    expect(renderer.scene.children).toHaveLength(0);
    expect(renderer.dispose).toHaveBeenCalledOnce();
    expect(window.__game).toBeUndefined();
  });

  it('recovers the menu if an unexpected error interrupts host migration', async () => {
    fixture = applicationFixture();
    const { app, net, lobby, state } = fixture;
    net.id = 'successor';
    lobby.hostId = 'departed';
    lobby.code = 'ABCDE';
    lobby.order = ['departed', 'successor'];
    lobby.players.set('successor', { name: 'player' });
    vi.spyOn(net, 'host').mockResolvedValue();
    vi.spyOn(net, 'claimAlias').mockImplementation(() => {
      throw new Error('alias setup failed');
    });
    vi.spyOn(net, 'listLobbies').mockResolvedValue({ rows: [], incomplete: false });
    await app.multiplayer.migrateHost();
    expect(state.screen).toBe('online');
    expect(lobby.status).toContain('could not recover the lobby');
    expect(lobby.players.size).toBe(0);
    expect(net.active).toBe(false);
  });

  it('looks up public lobbies on first open and retries when the section reopens', async () => {
    fixture = applicationFixture();
    const lookup = vi
      .spyOn(fixture.net, 'listLobbies')
      .mockRejectedValueOnce(new Error('signalling timed out'))
      .mockResolvedValueOnce({ rows: [], incomplete: false })
      .mockResolvedValue({
        rows: [{ code: 'FULL1', hostName: 'Ink', players: 10, max: 10, inMatch: true, full: true }],
        incomplete: true,
      });
    document.querySelector('#onlineBtn').click();
    expect(lookup).not.toHaveBeenCalled();
    const browse = document.querySelector('#browseFlow');
    browse.open = true;
    await vi.advanceTimersByTimeAsync(0);
    expect(document.querySelector('#lobbyRows').textContent).toContain(
      'Could not load public lobbies',
    );
    browse.open = false;
    await vi.advanceTimersByTimeAsync(0);
    browse.open = true;
    await vi.advanceTimersByTimeAsync(0);
    expect(lookup).toHaveBeenCalledTimes(2);
    expect(document.querySelector('#lobbyRows').textContent).toContain('No public lobbies found.');
    browse.open = false;
    await vi.advanceTimersByTimeAsync(0);
    browse.open = true;
    await vi.advanceTimersByTimeAsync(0);
    const rows = document.querySelector('#lobbyRows');
    expect(lookup).toHaveBeenCalledTimes(3);
    expect(rows.textContent).toContain('Search incomplete. Press Refresh to try again.');
    expect(rows.textContent).toContain('10/10');
    expect(rows.textContent).toContain('full');
    expect(rows.querySelector('[data-join]')).toBeNull();
  });

  it.each([true, false])(
    'resumes the skipped lookup after failed Quick Play only if Browse stays open (%s)',
    async (staysOpen) => {
      fixture = applicationFixture();
      const { net } = fixture;
      let rejectJoin;
      vi.spyOn(net, 'quickJoin').mockReturnValue(
        new Promise((_, reject) => {
          rejectJoin = reject;
        }),
      );
      const lookup = vi
        .spyOn(net, 'listLobbies')
        .mockResolvedValue({ rows: [], incomplete: false });
      document.querySelector('#onlineBtn').click();
      document.querySelector('#quickBtn').click();
      const browse = document.querySelector('#browseFlow');
      const refresh = document.querySelector('#refreshBtn');
      expect(refresh.disabled).toBe(true);
      browse.open = true;
      await vi.advanceTimersByTimeAsync(0);
      expect(lookup).not.toHaveBeenCalled();

      if (!staysOpen) browse.open = false;
      rejectJoin(new Error('signalling timed out'));
      await vi.advanceTimersByTimeAsync(0);
      expect(refresh.disabled).toBe(false);
      expect(document.querySelector('#status').textContent).toContain('matchmaking server');
      expect(lookup).toHaveBeenCalledTimes(staysOpen ? 1 : 0);
      if (staysOpen)
        expect(document.querySelector('#lobbyRows').textContent).toContain(
          'No public lobbies found.',
        );
    },
  );
});
