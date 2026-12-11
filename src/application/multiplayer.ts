import * as THREE from 'three';
import { LobbyConnection } from './lobby-connection.js';
import { connectionError } from '../presentation/network-errors.js';
import { CHARACTER_INKS, type CharacterColor } from '../shared/character-color.js';
import { grenadeSplashDamage } from '../gameplay/combat/grenade-blast.js';
import type { GrenadeThrower } from '../gameplay/player/grenades.js';
import { RemotePlayer } from '../gameplay/remote-player.js';
import { knownMap } from '../domain/maps.js';
import { teamWinner } from '../domain/match.js';
import type {
  MultiplayerPorts,
  MultiplayerActions,
  MultiplayerPeer,
} from './multiplayer-contracts.js';
import { IdlePlayers } from './idle-players.js';
import { MatchClock } from './match-clock.js';
import { NetworkSync } from './network-sync.js';
import { CombatMessages } from './combat-messages.js';
import { RemoteRoster } from './remote-roster.js';
import { NetworkCombatFeedback } from '../presentation/network-combat-feedback.js';
import { MovablePropSync } from './movable-prop-sync.js';
import { SHIELD_MAX_DURABILITY } from '../domain/pickups.js';
import { shieldBlocks } from '../domain/shield.js';
import { GUNS } from '../domain/weapons.js';
import { INK } from '../shared/ink.js';
import type { GamePayloads } from '../network/game-message-types.js';
import { MultiplayerMinimap } from './multiplayer-minimap.js';

export function createMultiplayer(ports: MultiplayerPorts, actions: MultiplayerActions) {
  const audio = ports.audio;
  const {
    remote,
    remoteServices,
    hud,
    net,
    lobby,
    scores,
    inMatch,
    game,
    player,
    input,
    effects,
    online,
    shotQueue,
  } = ports;
  const {
    renderLobby,
    sendScores,
    refreshScoreHud,
    farthestSpawnIndex,
    startMatch,
    breakProp,
    hostStart,
    endMatch,
    receiveMapVote,
    receiveMapVotes,
    requestLobbyReturn,
    spawnPickup,
    dropShield,
    removePickup,
    pickupCollected,
    tallyDeath,
    applyScores,
    sortedScores,
    session,
    connectionPresentation,
  } = actions;
  const connection = new LobbyConnection({
    transport: net,
    lobby,
    scores,
    local: ports.local,
    removeRemote: (id) => removeRemote(id),
    reconcileRejoin: (previous, current) => roster.reconcileRejoin(previous, current),
    remoteIds: () => remote.keys(),
    inMatch,
    broadcastLobby: () => broadcastLobby(),
    session,
    presentation: connectionPresentation,
  });
  const cancelPending = () => {
    roster.clearRejoins();
    connection.cancelPending();
  };
  const leaveOnline = (reason = '') => {
    roster.clearRejoins();
    connection.leaveOnline(reason);
    player.setColor(ports.local.playerColor);
  };
  const migrateHost = () => connection.migrateHost();
  const minimap = new MultiplayerMinimap();
  const combatFeedback = new NetworkCombatFeedback({
    player,
    opponents: remote,
    effects,
    audio,
    input,
    hud,
  });
  const movablePropSync = new MovablePropSync({
    transport: net,
    world: ports.world,
    props: () => ports.local.level.movableProps,
    inMatch,
    hasPeer: (id) => lobby.players.has(id),
  });
  const canReceiveDamage = (sender: string) =>
    lobby.mode !== 'teams' ||
    (!!net.id &&
      !!lobby.players.get(net.id)?.team &&
      !!lobby.players.get(sender)?.team &&
      lobby.players.get(net.id)?.team !== lobby.players.get(sender)?.team);
  const combatMessages = new CombatMessages({
    player,
    game,
    transport: net,
    scores,
    opponents: remote,
    feedback: {
      death: (point) => audio.enemyDie(point),
      kill: () => audio.kill(true),
      feed: (text) => hud.kill(text, 0),
      parry: (returned) => combatFeedback.parry(returned),
      cut: () => combatFeedback.cut(),
    },
    canReceiveDamage,
    tally: tallyDeath,
    dropShield,
    colorFor: actions.colorFor,
  });
  function shieldFeedback(id: string, durability: number) {
    const point = id === net.id ? player.center : remote.get(id)?.center;
    if (!point) return;
    audio.shieldHit(point);
    effects.strokeBurst(point, INK.ORANGE, 8, 4, { life: 0.2, size: 0.03 });
    if (id === net.id) {
      input.rumble(0.3, 0.2, 70);
      hud.tip(durability ? `SHIELD ${durability}/${SHIELD_MAX_DURABILITY}` : 'SHIELD BROKEN', 1);
    }
  }
  function adjudicateDamage(
    data: GamePayloads['damage-intent'],
    sender: string,
    thrower?: GrenadeThrower,
  ) {
    if (!net.isHost || (game.state !== 'play' && game.state !== 'dying')) return;
    const attacker = sender === net.id ? player : remote.get(sender);
    const victim = data.target === net.id ? player : remote.get(data.target);
    const source = thrower ?? lobby.players.get(sender);
    const destination = lobby.players.get(data.target);
    if (
      !source ||
      !destination ||
      sender === data.target ||
      !victim?.alive ||
      (data.src === 'grenade' ? !thrower || !data.from : !attacker?.alive) ||
      (lobby.mode === 'teams' &&
        (!source.team || !destination.team || source.team === destination.team))
    )
      return;
    if (data.target === net.id && player.shieldT > 0) return;
    if (data.target !== net.id && remote.get(data.target)!.spawnProtectedUntil > performance.now())
      return;
    const pose = data.target === net.id ? player.body.pos : remote.get(data.target)?.snapB?.p;
    const yaw = data.target === net.id ? player.yaw : remote.get(data.target)?.snapB?.yaw;
    const attackerPose = sender === net.id ? player.body.pos : remote.get(sender)?.snapB?.p;
    let origin = data.from;
    if (data.src !== 'grenade') {
      if (!attackerPose) return;
      origin = [attackerPose.x, attackerPose.y, attackerPose.z];
    }
    if (
      pose &&
      yaw !== undefined &&
      shieldBlocks(victim.shieldActive, victim.shieldDurability, yaw, pose, origin)
    ) {
      const durability = victim.shieldDurability - 1;
      victim.setShield(durability);
      shieldFeedback(data.target, durability);
      net.send('shield-state', { id: data.target, durability });
      return;
    }
    const approved = { amount: data.amount, from: origin, crit: data.crit, src: data.src };
    if (data.target === net.id) combatMessages.damage(approved, sender, true);
    else
      net.sendTo(data.target, 'pdmg', {
        amount: approved.amount,
        from: approved.from,
        by: sender,
        crit: approved.crit,
        src: approved.src,
      });
  }
  function resolveGrenadeBlast(point: THREE.Vector3, thrower?: GrenadeThrower) {
    if (!net.active || !net.isHost || !net.id) return;
    const source = thrower ?? { id: net.id, team: lobby.players.get(net.id)?.team };
    const from = point.toArray();
    const visit = (target: string, center: THREE.Vector3) => {
      if (target === source.id) return;
      const amount = Math.round(grenadeSplashDamage(center.distanceTo(point)));
      if (amount > 0) adjudicateDamage({ target, amount, from, src: 'grenade' }, source.id, source);
    };
    visit(net.id, player.center);
    for (const [id, actor] of remote) {
      if (actor.snapB) visit(id, actor.center);
    }
  }
  function reportDamage(target: string, hit: GamePayloads['pdmg']) {
    if (!net.active || !net.id || hit.src === 'grenade') return;
    const request = { target, amount: hit.amount, from: hit.from, crit: hit.crit, src: hit.src };
    if (net.isHost) adjudicateDamage(request, net.id);
    else net.send('damage-intent', request);
  }

  const roster = new RemoteRoster<MultiplayerPeer>({
    peers: remote,
    lobby,
    scores,
    onRemove: (id) => {
      const actor = remote.get(id);
      if (actor) minimap.forget(actor);
      minimap.forgetPending(id);
    },
    transport: net,
    createPeer: makeRemote,
    map: () => ports.local.mapKey,
    phase: () => game.state,
    inMatch,
    clock: () => ({ left: ports.local.matchLeft, on: game.clockStarted }),
    brokenIds: () =>
      ports.local.level.breakables.filter((prop) => !prop.alive).map((prop) => prop.id),
    movablePropStates: () => movablePropSync.snapshot(),
    shields: () => [
      ...(net.id && player.shieldDurability > 0
        ? [{ id: net.id, durability: player.shieldDurability }]
        : []),
      ...[...remote].flatMap(([id, actor]) =>
        actor.alive && actor.shieldDurability > 0
          ? [{ id, durability: actor.shieldDurability }]
          : [],
      ),
    ],
    farthestSpawnIndex,
    render: renderLobby,
    sendScores,
    refreshScores: refreshScoreHud,
    feed: (text) => hud.kill(text, 0),
  });
  function makeRemote(id: string, name: string, color: CharacterColor) {
    const rp = new RemotePlayer(remoteServices, id, name, 0, CHARACTER_INKS[color]);
    rp.lastSeen = performance.now();
    return rp;
  }
  function addRemote(id: string, name: string) {
    return roster.add(id, name);
  }
  function removeRemote(id: string) {
    roster.remove(id);
  }
  function lobbyRows() {
    return roster.rows();
  }
  function broadcastLobby() {
    roster.broadcast();
    syncLocalPlayerColor();
  }
  function syncLocalPlayerColor() {
    if (net.id === null) return;
    const color = actions.colorFor(net.id);
    if (color) player.setColor(color);
  }
  function setPlayerColor(color: CharacterColor) {
    if (!net.active || net.id === null) return;
    if (lobby.mode === 'teams') {
      syncLocalPlayerColor();
      return;
    }
    roster.setColor(net.id, color);
    net.broadcast('player-color', color);
    if (inMatch()) refreshScoreHud();
  }

  net.onPeerLeave = (id, reason) => roster.peerLeave(id, reason);
  net.onDisconnect = () => {
    if (lobby.order && lobby.order.some((id) => id !== lobby.hostId)) void migrateHost();
    else if (game.state !== 'over') leaveOnline('the host left the lobby');
  };
  net.on('refused', (d) => leaveOnline(d.reason));
  net.hostName = ports.local.myName;
  net.onPeerJoin = (id, metadata, previous) => roster.join(id, metadata, previous);
  net.onPeerResume = (token) => roster.resumePeer(token);
  net.onPeerProof = (match, verifier) => roster.resumeProof(match, verifier);
  net.canSeatPeer = (id, previous) => roster.canSeat(id, previous);
  net.onHost('lobby', (data) => {
    roster.receive(data);
    syncLocalPlayerColor();
    // Settings can change while a join or migration handshake is in flight.
    const member = net.id === null ? undefined : lobby.players.get(net.id);
    if (lobby.mode !== 'teams' && member && member.color !== ports.local.playerColor)
      setPlayerColor(ports.local.playerColor);
  });
  net.on('player-color', (color, sender) => roster.setColor(sender, color));
  net.onHost('leave', (data) => roster.leave(data.id));
  net.onHost('start', (d) => {
    if (net.isHost) return;
    if (d.map) lobby.map = knownMap(d.map);
    if (d.duration !== undefined) lobby.duration = d.duration;
    startMatch(!!d.late, d.spawns ? (net.id === null ? undefined : d.spawns[net.id]) : d.spawn);
    if (d.clock) clock.receive(d.clock);
    if (d.broken)
      for (const id of d.broken) {
        const br = ports.local.level.breakables[id];
        if (br) breakProp(br, null, false, true);
      }
    for (const shield of d.shields ?? []) {
      if (shield.id === net.id) player.setShield(shield.durability);
      else remote.get(shield.id)?.setShield(shield.durability);
    }
  });
  net.on('startreq', () => {
    if (net.isHost && game.state === 'lobby') hostStart();
  });
  net.onHost('end', ({ id, name, voteId }) => endMatch({ id, name }, voteId));
  net.on('mapvote', receiveMapVote);
  net.onHost('mapvotes', receiveMapVotes);
  net.onHost('backtolobby', () => {
    if (!net.isHost) requestLobbyReturn();
  });
  net.onHost('pickup', (d) => {
    if (!net.isHost) spawnPickup(d.kind, new THREE.Vector3().fromArray(d.pos), d.id, d.owner);
  });
  const confirmedShieldCollections = new Set<string>();
  function confirmPickup(id: number, by?: string, shieldOnly = false) {
    const p = ports.local.pickups.find((x) => x.id === id);
    if (!p) {
      // A local deadline can remove the mesh before the host's grant arrives. Keep the
      // collection feedback deduplicated on the confirmation instead of the pickup mesh.
      confirmShieldCollection(id, by, player.center);
      return;
    }
    if (shieldOnly && p.kind !== 'shield') return;
    if (p.kind === 'shield') confirmShieldCollection(id, by, p.mesh.position);
    removePickup(p);
  }
  function confirmShieldCollection(id: number, by: string | undefined, point: THREE.Vector3) {
    const key = `${net.code ?? ''}:${id}`;
    if (by !== net.id || !player.alive || confirmedShieldCollections.has(key)) return;
    confirmedShieldCollections.add(key);
    pickupCollected('shield', point);
  }
  net.onHost('taken', (d) => {
    confirmPickup(d.id, d.by);
  });
  net.on('take', (d, sender) => {
    if (!net.isHost) return;
    const p = ports.local.pickups.find((x) => x.id === d.id);
    if (!p) return;
    if (p.kind === 'shield') {
      const actor = remote.get(sender);
      if (
        (game.state !== 'play' && game.state !== 'dying') ||
        !actor?.alive ||
        !actor.root ||
        actor.shieldDurability > 0 ||
        p.droppedBy === sender ||
        (p.expiresAt !== null && p.expiresAt <= performance.now()) ||
        !actor.snapB ||
        actor.snapB.p.distanceTo(p.mesh.position) > 2.5
      )
        return;
      actor.setShield(SHIELD_MAX_DURABILITY);
      removePickup(p);
      net.send('taken', { id: d.id, by: sender });
      net.send('shield-state', {
        id: sender,
        durability: SHIELD_MAX_DURABILITY,
        pickupId: p.id,
      });
      return;
    }
    removePickup(p);
    net.send('taken', { id: d.id });
  });
  net.onHost('shield-state', (data) => {
    if (data.pickupId !== undefined) confirmPickup(data.pickupId, data.id, true);
    const previous =
      data.id === net.id ? player.shieldDurability : remote.get(data.id)?.shieldDurability;
    if (data.id === net.id) {
      if (player.alive) player.setShield(data.durability);
    } else remote.get(data.id)?.setShield(data.durability);
    if (previous !== undefined && previous > data.durability)
      shieldFeedback(data.id, data.durability);
  });
  net.on('ps', (d, from) => {
    const r = remote.get(from);
    if (r) {
      r.push(d, performance.now() / 1000);
      r.lastSeen = performance.now();
      minimap.receivePose(from, r, d, performance.now());
    }
  });
  net.on('pstate', (data, sender) => {
    if (net.isHost) movablePropSync.receiveClient(data, sender);
    else if (sender === (net.authorityId ?? net.hostId)) movablePropSync.receiveHost(data);
  });
  net.on('damage-intent', (data, sender) => adjudicateDamage(data, sender));
  net.on('pdmg', (data, sender) => {
    if (net.active && (net.isHost || sender !== net.authorityId)) return;
    combatMessages.damage(data, net.active ? (data.by ?? sender) : sender, net.active);
  });
  net.on('pdead', (data, sender) => {
    const actor = remote.get(sender);
    if (actor) minimap.forget(actor);
    minimap.forgetPending(sender);
    combatMessages.death(data, sender);
  });
  net.on('nade', (data, sender) => {
    const member = lobby.players.get(sender);
    if (member && (game.state === 'play' || game.state === 'dying'))
      combatMessages.grenade(data, { id: sender, team: member.team });
  });
  net.on('brk', (d) => {
    const br = ports.local.level.breakables[d.id];
    if (br) breakProp(br, null, false);
  });
  net.on('parry', (data) => combatMessages.parry(data));
  net.on('shots', (data, sender) => {
    const actor = remote.get(sender);
    if (
      lobby.players.has(sender) &&
      (game.state === 'play' || game.state === 'dying') &&
      data.e.length >= 3 &&
      Object.hasOwn(GUNS, data.k)
    ) {
      const now = performance.now();
      if (actor?.root && actor.alive && actor.body.pos.y >= -20) {
        minimap.recordShot(actor, now);
        minimap.forgetPending(sender);
      } else minimap.recordPendingShot(sender, now, actor);
    }
    const color = actions.colorFor(sender);
    combatFeedback.shots(
      data.k,
      data.e,
      sender,
      color === undefined ? undefined : CHARACTER_INKS[color],
    );
  });
  net.on('cut', (_data, sender) => {
    if (canReceiveDamage(sender)) combatMessages.cut();
  });
  net.onHost('score', (rows) => {
    if (!net.isHost) applyScores(rows);
  });
  net.on('fell', (d, from) => {
    if (!net.isHost) return;
    const sc = scores.get(from);
    if (sc) {
      sc.kills = Math.max(0, sc.kills - 1);
      sendScores();
      net.send('feed', { text: sc.name + ' fell off the page · -1' });
      hud.kill(sc.name + ' fell off the page · -1', 0);
    }
  });
  net.onHost('feed', (d) => hud.kill(String(d.text || ''), 0));
  player.onFall = () => {
    if (!online() || !inMatch()) return;
    hud.kill('fell off the page · -1 kill', 0);
    if (net.isHost) {
      const sc = net.id === null ? undefined : scores.get(net.id);
      if (sc) {
        sc.kills = Math.max(0, sc.kills - 1);
        sendScores();
        net.send('feed', { text: sc.name + ' fell off the page · -1' });
      }
    } else net.send('fell', {});
  };
  const clock = new MatchClock({
    state: ports.local,
    game,
    transport: net,
    now: () => performance.now(),
    inMatch,
    opponentCount: () => remote.size,
    localName: () => ports.local.myName,
    sortedScores,
    winner: () => (lobby.mode === 'teams' ? teamWinner(scores, lobby.teamBank) : null),
    timer: (text, urgent) => hud.setTimer(text, urgent),
    end: endMatch,
  });
  const idle = new IdlePlayers({
    transport: net,
    opponents: () => remote.entries(),
    inMatch,
    idleSeconds: () => input.idleSeconds,
    now: () => performance.now(),
    warn: () => {
      hud.message('STILL THERE?', 'move or you get kicked for inactivity', 3);
      audio.empty();
    },
    leave: leaveOnline,
    rejoin: (code) => {
      lobby.rejoinCode = code;
      if (code) connectionPresentation.start();
    },
    kick: (id) => {
      net.sendTo(id, 'kick', { reason: 'kicked for inactivity' });
      const connection = net.conns.get(id);
      setTimeout(() => {
        try {
          connection?.close();
        } catch {
          /* The channel may already be closed. */
        }
      }, 500);
    },
  });
  const sync = new NetworkSync({
    transport: net,
    player,
    opponents: () => remote.entries(),
    shotQueue,
    inMatch,
    migrating: () => connection.migrating,
    awaitRosterDeparture: () => lobby.mode === 'teams',
    idleSeconds: () => input.idleSeconds,
    now: () => performance.now(),
    idle: (dt) => idle.update(dt),
    clock: (dt, frameAt) => clock.update(dt, frameAt),
    remove: removeRemote,
    drop: (id) => {
      if (!net.dropPeer(id, 'lost connection')) roster.peerLeave(id, 'lost connection');
    },
    migrate: migrateHost,
    feed: (text) => hud.kill(text, 0),
  });
  net.onHost('clock', (data) => clock.receive(data));
  net.onHost('kick', (data) => idle.kicked(data.reason));
  function dispose() {
    net.onPeerJoin = null;
    net.onPeerLeave = null;
    net.onPeerResume = null;
    net.onPeerProof = null;
    net.canSeatPeer = null;
    net.onDisconnect = null;
    roster.clearRejoins();
    connection.dispose();
  }

  return {
    cancelPending,
    dispose,
    clearMinimapShots: () => minimap.clear(),
    minimapBlips: () => {
      const localTeam =
        lobby.mode === 'teams' && net.id ? lobby.players.get(net.id)?.team : undefined;
      return minimap.blips(
        remote,
        localTeam,
        (id) => lobby.players.get(id)?.team,
        performance.now(),
      );
    },
    beginMatch: () => roster.beginMatch(),
    clearRejoins: () => roster.clearRejoins(),
    addRemote,
    removeRemote,
    lobbyRows,
    broadcastLobby,
    setPlayerColor,
    migrateHost,
    idleUpdate: (dt: number) => idle.update(dt),
    netUpdate: (dt: number, clockElapsed?: number, frameAt?: number) => (
      sync.update(dt, clockElapsed, frameAt),
      movablePropSync.update(dt)
    ),
    reportDamage,
    resolveGrenadeBlast,
    leaveOnline,
    createLobby: (isPublic: boolean) => connection.createLobby(isPublic),
    joinLobby: (code: string) => connection.joinLobby(code),
    quickPlay: () => connection.quickPlay(),
    friendlyError: connectionError,
    setStatus: (message: string) => connection.setStatus(message),
  };
}
