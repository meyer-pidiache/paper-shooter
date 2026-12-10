import type { Vector3 } from 'three';
import type { Score, ScoreRow, Winner } from '../domain/match.js';
import type { GamePayloads } from '../network/game-message-types.js';
import type { RemoteDamageTarget, RemoteServices } from '../gameplay/remote/services.js';
import type { Breakable } from '../gameplay/combat/props.js';
import type { CombatMessagePorts, CombatMessagePeer } from './combat-messages.js';
import type {
  NetworkCombatFeedbackPorts,
  ShotActor,
} from '../presentation/network-combat-feedback.js';
import type { ReplicatedPeer, NetworkSyncPorts } from './network-sync.js';
import type { MatchClockPorts } from './match-clock.js';
import type { RosterPeer } from './remote-roster.js';
import type { ProofSeat, TokenSeat } from './match-rejoins.js';
import type { LobbyTransport, LobbyState, LobbyConnectionPorts } from './lobby-contracts.js';
import type { PickupKind } from '../domain/pickups.js';
import type { Pickup } from './pickup-contracts.js';
import type { KillFeedEntry } from '../presentation/kill-feed.js';
import type { CharacterColor } from '../shared/character-color.js';
import type { World, MovableProp } from '../engine/physics.js';

export type MultiplayerPeer = RosterPeer &
  ReplicatedPeer &
  CombatMessagePeer &
  ShotActor & {
    readonly idle: boolean;
    readonly idleSince: number;
    lastSeen: number;
    push(snapshot: readonly number[], time: number): void;
    readonly snapB: { readonly p: Vector3; readonly yaw: number } | null;
    readonly yaw: number;
    readonly shieldDurability: number;
    readonly shieldActive: boolean;
    readonly spawnProtectedUntil: number;
    setShield(durability: number, active: boolean): void;
    onDamage: ((target: RemoteDamageTarget, amount: number, from: Vector3 | null) => void) | null;
  };
export interface MultiplayerTransport extends LobbyTransport {
  readonly active: boolean;
  readonly isHost: boolean;
  readonly hostId: string | null;
  readonly authorityId: string | null;
  readonly aliasCode?: string | null;
  readonly rejoinKey?: string | null;
  readonly conns: Map<string, { close(): void }>;
  hostName: string;
  onPeerJoin: ((id: string, metadata: unknown, previous?: string) => void) | null;
  onPeerLeave: ((id: string, reason?: string) => void) | null;
  onPeerResume: ((token: string) => TokenSeat | undefined) | null;
  onPeerProof?: ((match: string, verifier: string) => ProofSeat | undefined) | null;
  canSeatPeer?: ((id: string, previous?: string) => boolean) | null;
  rejoinVerifierFor?(id: string): unknown;
  clearMatchProof?(): void;
  dropPeer(id: string, reason: string): boolean;
  onDisconnect: (() => void) | null;
  on<K extends keyof GamePayloads>(
    kind: K,
    callback: (data: GamePayloads[K], sender: string) => void,
  ): void;
  onHost<K extends keyof GamePayloads>(
    kind: K,
    callback: (data: GamePayloads[K], sender: string) => void,
  ): void;
  send<K extends keyof GamePayloads>(kind: K, data: GamePayloads[K], relay?: boolean): void;
  sendTo<K extends keyof GamePayloads>(id: string, kind: K, data: GamePayloads[K]): void;
  broadcast<K extends keyof GamePayloads>(kind: K, data: GamePayloads[K]): void;
}
export interface MultiplayerPorts {
  remote: Map<string, MultiplayerPeer>;
  remoteServices: RemoteServices;
  net: MultiplayerTransport;
  lobby: LobbyState;
  scores: Map<string, Score>;
  local: MatchClockPorts['state'] &
    LobbyConnectionPorts['local'] & {
      readonly pickups: readonly Pickup[];
      readonly level: {
        readonly breakables: readonly Breakable[];
        readonly movableProps: readonly MovableProp[];
      };
    };
  world: World;
  game: CombatMessagePorts['game'] & MatchClockPorts['game'];
  player: CombatMessagePorts['player'] &
    NetworkSyncPorts['player'] &
    NetworkCombatFeedbackPorts['player'] & {
      onFall: (() => void) | null;
      setColor(color: CharacterColor): void;
      readonly shieldDurability: number;
      readonly shieldActive: boolean;
      setShield(durability: number, active: boolean): void;
    };
  input: NetworkCombatFeedbackPorts['input'] & { readonly idleSeconds: number };
  effects: NetworkCombatFeedbackPorts['effects'];
  audio: NetworkCombatFeedbackPorts['audio'] & {
    enemyDie(point: Vector3): void;
    kill(strong: boolean): void;
    empty(): void;
  };
  hud: NetworkCombatFeedbackPorts['hud'] & {
    kill(entry: KillFeedEntry, points: number): void;
    hitmarker(kill: boolean, critical: boolean): void;
    setTimer(text: string, urgent?: boolean): void;
    message(title: string, detail: string, duration: number): void;
  };
  shotQueue: number[];
  inMatch(): boolean;
  online(): boolean;
  canHurt(target: RemoteDamageTarget): boolean;
}
export interface MultiplayerActions {
  renderLobby(): void;
  sendScores(): void;
  refreshScoreHud(): void;
  farthestSpawnIndex(): number;
  startMatch(late: boolean, spawn?: number): void;
  breakProp(prop: Breakable, direction: Vector3 | null, local: boolean, quiet?: boolean): void;
  hostStart(): void;
  endMatch(winner: Winner, voteId?: number): void;
  receiveMapVote(data: GamePayloads['mapvote'], sender: string): void;
  receiveMapVotes(data: GamePayloads['mapvotes']): void;
  requestLobbyReturn(): void;
  spawnPickup(
    kind: GamePayloads['pickup']['kind'],
    point: Vector3,
    id: number,
    owner?: string,
  ): void;
  dropShield(point: Vector3, owner: string): void;
  removePickup(pickup: Pickup): void;
  pickupCollected(kind: PickupKind, point: Vector3): void;
  tallyDeath(victim: string, killer?: string | null): void;
  colorFor(id: string): CharacterColor | undefined;
  applyScores(rows: ScoreRow[]): void;
  sortedScores(): Array<[string, Score]>;
  session: LobbyConnectionPorts['session'];
  connectionPresentation: LobbyConnectionPorts['presentation'] & { start(): void };
}
