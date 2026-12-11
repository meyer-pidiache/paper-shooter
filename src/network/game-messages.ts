import { isRecord } from '../shared/ice.js';
import { FFA_DURATIONS, MAX_PLAYERS, isMatchDuration, parseScoreRows } from '../domain/match.js';
import { EMOTE_FLAG_MASK, EMOTE_FLAG_SHIFT, EMOTES } from '../domain/emotes.js';
import { SHIELD_WEAPON_INDEX } from '../domain/shield.js';
import { SHIELD_MAX_DURABILITY } from '../domain/pickups.js';
import { LEVELS } from '../domain/maps.js';
import { isWireMessage } from './protocol.js';
import { isRejoinSecret } from './rejoin-credentials.js';
import { isRejoinSignature, isRejoinVerifier, MAX_REJOIN_BINDINGS } from './rejoin-proof.js';
import type { GameMessage, LobbyRoster, WireVector } from './game-message-types.js';
import { MAX_MOVABLE_PROP_ANGULAR_VELOCITY } from '../shared/movable-props.js';

type Validator = (value: unknown) => boolean;
const number: Validator = (value) =>
  typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1_000_000;
const integer: Validator = (value) =>
  number(value) && Number.isSafeInteger(value) && (value as number) >= 0;
const text =
  (max: number): Validator =>
  (value) =>
    typeof value === 'string' && value.length <= max;
const id: Validator = (value) =>
  typeof value === 'string' && value.length > 0 && value.length <= 128;
const boolean: Validator = (value) => typeof value === 'boolean';
const optional =
  (check: Validator): Validator =>
  (value) =>
    value === undefined || check(value);
const nullable =
  (check: Validator): Validator =>
  (value) =>
    value === null || check(value);
function elements(value: unknown, check: Validator, max: number): boolean {
  if (!Array.isArray(value) || value.length > max) return false;
  // for...of visits empty slots as undefined; Array.every would silently skip them.
  for (const entry of value) if (!check(entry)) return false;
  return true;
}
const array =
  (check: Validator, max: number): Validator =>
  (value) =>
    elements(value, check, max);
const code: Validator = (value) => typeof value === 'string' && /^[A-Z0-9_-]{1,64}$/.test(value);
const map: Validator = (value) => LEVELS.some((level) => level.key === value);
const count: Validator = (value) =>
  integer(value) && (value as number) >= 1 && (value as number) <= MAX_PLAYERS;
const index: Validator = (value) => integer(value) && (value as number) <= 65535;
const vector: Validator = (value): value is WireVector =>
  Array.isArray(value) && value.length === 3 && elements(value, number, 3);

function record(fields: Record<string, Validator>): Validator {
  const entries = Object.entries(fields);
  return (value) => isRecord(value) && entries.every(([key, check]) => check(value[key]));
}
const empty: Validator = (value) =>
  value === undefined || (isRecord(value) && Object.keys(value).length === 0);
const reference = record({ id: integer });
const challenge = record({ nonce: isRejoinSecret, match: isRejoinSecret, endpoint: id });
const offerFields = {
  hostId: id,
  code,
  isPublic: boolean,
  players: count,
  max: count,
  inMatch: boolean,
  hostName: text(128),
  protocol: optional(number),
  rejoinKey: optional(isRejoinSecret),
  rejoinChallenge: optional(challenge),
};
const team: Validator = (value) => value === 'red' || value === 'blue';
const player = record({ id, name: text(128), team: optional(team) });
const pendingScore = record({ name: text(128), kills: integer, deaths: integer, team });
const binding = record({
  id,
  verifier: isRejoinVerifier,
  pending: optional(
    record({
      score: pendingScore,
      expiresAt: (value) => typeof value === 'number' && Number.isSafeInteger(value) && value > 0,
    }),
  ),
});
const rejoins = record({
  match: isRejoinSecret,
  bindings: array(binding, MAX_REJOIN_BINDINGS),
  scores: score,
});

const rosterShape = record({
  players: array(player, MAX_PLAYERS),
  mode: optional((value) => value === 'ffa' || value === 'teams'),
  teamBank: optional(record({ red: integer, blue: integer })),
  rejoins: optional(rejoins),
  hostId: id,
  isPublic: boolean,
  map: optional(map),
  shown: optional(code),
  duration: optional(isMatchDuration),
  mapLocked: optional(boolean),
});
function roster(value: unknown): boolean {
  if (!rosterShape(value)) return false;
  const data = value as LobbyRoster;
  const players = new Map(data.players.map((entry) => [entry.id, entry]));
  if (players.size !== data.players.length || !players.has(data.hostId)) return false;
  const snapshot = data.rejoins;
  if (!snapshot) return true;
  if (
    data.mode !== 'teams' ||
    snapshot.scores.some((row) => !players.has(row.id) || row.team !== players.get(row.id)?.team)
  )
    return false;
  const ids = new Set<string>();
  const verifiers = new Set<string>();
  const attributed = { red: 0, blue: 0 };
  for (const { id, verifier, pending } of snapshot.bindings) {
    if (ids.has(id) || verifiers.has(verifier) || players.has(id) === !!pending) return false;
    ids.add(id);
    verifiers.add(verifier);
    if (pending?.score.team) attributed[pending.score.team] += pending.score.kills;
  }
  return (
    attributed.red <= (data.teamBank?.red ?? 0) && attributed.blue <= (data.teamBank?.blue ?? 0)
  );
}
function spawnTable(value: unknown): boolean {
  return (
    isRecord(value) &&
    Object.keys(value).length <= MAX_PLAYERS &&
    Object.entries(value).every(([key, entry]) => id(key) && index(entry))
  );
}
const clockShape = record({
  left: (value) =>
    number(value) && (value as number) >= 0 && (value as number) <= Math.max(...FFA_DURATIONS),
  on: boolean,
});
const startShape = record({
  duration: optional(isMatchDuration),
  clock: optional(clockShape),
  map: optional(map),
  late: optional(boolean),
  spawn: optional(index),
  spawns: optional(spawnTable),
  broken: optional(array(integer, 2048)),
  shields: optional(
    array(
      record({
        id,
        durability: (value) => integer(value) && (value as number) <= SHIELD_MAX_DURABILITY,
      }),
      MAX_PLAYERS,
    ),
  ),
});
function start(value: unknown): boolean {
  return (
    startShape(value) &&
    isRecord(value) &&
    (value.spawn !== undefined || value.spawns !== undefined)
  );
}
function snapshot(value: unknown): boolean {
  if (
    !Array.isArray(value) ||
    (value.length !== 11 && value.length !== 14) ||
    !elements(value, number, 14)
  )
    return false;
  return (
    index(value[5]) &&
    value[5] <= SHIELD_WEAPON_INDEX &&
    integer(value[6]) &&
    value[6] <= 65535 &&
    (value[6] & EMOTE_FLAG_MASK) >>> EMOTE_FLAG_SHIFT <= EMOTES.length &&
    integer(value[7]) &&
    ((value[6] & 128) === 0 || value.length === 14)
  );
}
const shotsShape = record({ k: text(32), e: array(number, 768) });
function shots(value: unknown): boolean {
  return shotsShape(value) && isRecord(value) && Array.isArray(value.e) && value.e.length % 3 === 0;
}
function movablePropStates(value: unknown): boolean {
  if (
    !isRecord(value) ||
    !Array.isArray(value.s) ||
    !elements(value.s, number, 3840) ||
    value.s.length % 15
  )
    return false;
  const states = value.s as number[];
  const ids = new Set<number>();
  for (let offset = 0; offset < states.length; offset += 15) {
    const id = states[offset];
    if (
      !Number.isSafeInteger(id) ||
      id < 0 ||
      id > 2047 ||
      ids.has(id) ||
      Math.abs(states[offset + 1]) > 250 ||
      Math.abs(states[offset + 2]) > 250 ||
      Math.abs(states[offset + 3]) > 250 ||
      Math.abs(states[offset + 4]) > 1.01 ||
      Math.abs(states[offset + 5]) > 1.01 ||
      Math.abs(states[offset + 6]) > 1.01 ||
      Math.abs(states[offset + 7]) > 1.01 ||
      Math.abs(states[offset + 8]) > 100 ||
      Math.abs(states[offset + 9]) > 100 ||
      Math.abs(states[offset + 10]) > 100 ||
      Math.abs(states[offset + 11]) > MAX_MOVABLE_PROP_ANGULAR_VELOCITY ||
      Math.abs(states[offset + 12]) > MAX_MOVABLE_PROP_ANGULAR_VELOCITY ||
      Math.abs(states[offset + 13]) > MAX_MOVABLE_PROP_ANGULAR_VELOCITY ||
      !Number.isSafeInteger(states[offset + 14]) ||
      states[offset + 14] < 0 ||
      states[offset + 14] > 3
    )
      return false;
    ids.add(id);
  }
  return true;
}
const scoreShape = array(record({ name: text(128) }), MAX_PLAYERS);
const ballot = record({ id, map });
function uniqueBallots(value: unknown): boolean {
  if (!elements(value, ballot, MAX_PLAYERS)) return false;
  const ballots = value as Array<{ id: string }>;
  return new Set(ballots.map((entry) => entry.id)).size === ballots.length;
}
function score(value: unknown): boolean {
  return scoreShape(value) && parseScoreRows(value) !== null;
}

// Preserve the established wire representation; reject malformed values before routing/forwarding.
const validators: Record<keyof import('./game-message-types.js').GamePayloads, Validator> = {
  welcome: record(offerFields),
  refused: record({
    reason: text(512),
    ...Object.fromEntries(
      Object.entries(offerFields).map(([key, check]) => [key, optional(check)]),
    ),
  }),
  stay: optional(
    record({
      token: optional(isRejoinSecret),
      proof: optional(isRejoinSignature),
      rejoinVerifier: optional(isRejoinVerifier),
    }),
  ),
  'rejoin-token': record({ key: isRejoinSecret, token: isRejoinSecret }),
  'player-color': optional(text(16)),
  lobby: roster,
  leave: record({ id }),
  start,
  startreq: empty,
  end: record({ id, name: text(128), voteId: optional(integer) }),
  mapvote: record({ voteId: integer, map }),
  mapvotes: record({ voteId: integer, ballots: uniqueBallots }),
  backtolobby: empty,
  pickup: record({
    id: integer,
    kind: (value) => value === 'ammo' || value === 'health' || value === 'shield',
    pos: vector,
    owner: optional(id),
  }),
  taken: record({ id: integer, by: optional(id) }),
  take: reference,
  'shield-state': record({
    id,
    durability: (value) => integer(value) && (value as number) <= SHIELD_MAX_DURABILITY,
    pickupId: optional(integer),
  }),
  ps: snapshot,
  'damage-intent': record({
    target: id,
    amount: (value) => number(value) && (value as number) >= 0 && (value as number) <= 10000,
    from: optional(nullable(vector)),
    crit: optional(boolean),
    src: optional(text(32)),
  }),
  pdmg: record({
    amount: (value) => number(value) && (value as number) >= 0 && (value as number) <= 10000,
    from: optional(nullable(vector)),
    by: optional(id),
    crit: optional(boolean),
    src: optional(text(32)),
  }),
  pdead: record({
    killer: optional(nullable(id)),
    pos: optional(vector),
    dir: optional(nullable(vector)),
    over: optional(boolean),
    how: optional(nullable(text(64))),
    crit: optional(boolean),
  }),
  nade: record({ pos: vector, vel: vector }),
  brk: reference,
  pstate: movablePropStates,
  parry: record({ ret: optional(boolean), by: optional(id) }),
  shots,
  cut: empty,
  score,
  fell: empty,
  feed: record({ text: text(512) }),
  clock: clockShape,
  kick: record({ reason: text(512) }),
};

export function isGamePayload(type: string, value: unknown): boolean {
  return Object.hasOwn(validators, type) && validators[type as keyof typeof validators](value);
}

export function decodeGameMessage(value: unknown): GameMessage | null {
  return isWireMessage(value) && isGamePayload(value.t, value.d) ? (value as GameMessage) : null;
}
