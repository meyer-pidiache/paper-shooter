import { describe, expect, it } from 'vitest';
import { decodeGameMessage, isGamePayload } from '../../../src/network/game-messages.js';
import type { GamePayloads } from '../../../src/network/game-message-types.js';
import { PROTOCOL_VERSION } from '../../../src/network/protocol.js';
import { EMOTE_FLAG_SHIFT } from '../../../src/domain/emotes.js';

const offer = {
  hostId: 'host',
  code: 'ABCDE',
  isPublic: true,
  players: 1,
  max: 10,
  inMatch: false,
  hostName: 'paper',
  protocol: PROTOCOL_VERSION,
};
const valid: GamePayloads = {
  welcome: offer,
  refused: { reason: 'full', ...offer },
  stay: undefined,
  'rejoin-token': { key: 'a'.repeat(32), token: 'b'.repeat(32) },
  'player-color': 'green',
  lobby: {
    players: [{ id: 'host', name: 'paper' }],
    hostId: 'host',
    isPublic: true,
    map: 'mexico',
    shown: 'ABCDE',
  },
  leave: { id: 'guest' },
  start: { spawns: { host: 0 }, map: 'district' },
  startreq: {},
  end: { id: 'host', name: 'paper' },
  mapvote: { voteId: 1, map: 'district' },
  mapvotes: { voteId: 1, ballots: [{ id: 'guest', map: 'mexico' }] },
  backtolobby: {},
  pickup: { id: 1, kind: 'health', pos: [1, 2, 3] },
  taken: { id: 1 },
  take: { id: 1 },
  'shield-state': { id: 'guest', durability: 5, pickupId: 1 },
  ps: [0, 1, 0, 0, 0, 1, 64, 120, 0, 0, 0],
  'damage-intent': { target: 'guest', amount: 25, from: [1, 2, 3], src: 'rifle' },
  pdmg: { amount: 25, from: [1, 2, 3], by: 'host', crit: false, src: 'rifle' },
  pdead: { killer: null, dir: null, over: false, how: null, crit: false },
  nade: { pos: [1, 2, 3], vel: [4, 5, 6] },
  brk: { id: 0 },
  pstate: { s: [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 3] },
  parry: { ret: true, by: 'host' },
  shots: { k: 'rifle', e: [1, 2, 3] },
  cut: {},
  score: [{ id: 'host', name: 'paper', kills: 1, deaths: 0 }],
  fell: {},
  feed: { text: 'left' },
  clock: { left: 600, on: true },
  kick: { reason: 'idle' },
};

describe('gameplay wire contracts', () => {
  it.each(Object.entries(valid))('accepts the established %s representation', (t, d) => {
    expect(decodeGameMessage({ t, d })).toEqual({ t, d });
  });
  it('accepts optional legacy fields and grapple snapshots', () => {
    expect(isGamePayload('start', { spawn: 2, late: true, broken: [0, 1] })).toBe(true);
    expect(
      isGamePayload('start', {
        spawn: 2,
        late: true,
        shields: [{ id: 'guest', durability: 5 }],
      }),
    ).toBe(true);
    expect(isGamePayload('pdmg', { amount: 0 })).toBe(true);
    expect(isGamePayload('pdead', {})).toBe(true);
    expect(isGamePayload('ps', [0, 1, 0, 0, 0, 0, 192, 100, 0, 0, 0, 2, 3, 4])).toBe(true);
    expect(isGamePayload('ps', [0, 1, 0, 0, 0, 0, 4096, 100, 0, 0, 0])).toBe(true);
    expect(isGamePayload('refused', { reason: 'closed' })).toBe(true);
  });
  it('rejects invalid map ballots and duplicated voter IDs', () => {
    expect(isGamePayload('mapvote', { voteId: 1, map: 'unknown' })).toBe(false);
    expect(isGamePayload('mapvote', { voteId: -1, map: 'district' })).toBe(false);
    expect(
      isGamePayload('mapvotes', {
        voteId: 1,
        ballots: [
          { id: 'guest', map: 'district' },
          { id: 'guest', map: 'mexico' },
        ],
      }),
    ).toBe(false);
  });
  it('validates bounded movable-prop snapshots and rejects malformed batches', () => {
    const state = valid.pstate.s;
    expect(
      isGamePayload('pstate', { s: [...state, 1, 2, 3, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0] }),
    ).toBe(true);
    for (const packet of [
      { s: [0, 0, 0] },
      { s: [...state, ...state] },
      { s: [2048, ...state.slice(1)] },
      { s: [0, 251, ...state.slice(2)] },
      { s: [0, ...state.slice(1, 14), 4] },
      { s: Array(3841).fill(0) },
    ])
      expect(isGamePayload('pstate', packet)).toBe(false);
  });
  it('rejects invalid envelopes, unrecognized kinds and non-record payloads', () => {
    for (const value of [
      null,
      [],
      { t: 'unknown', d: {} },
      { t: '__proto__', d: {} },
      { t: 'pdmg', d: null },
      { t: 'pdmg', d: [] },
      { t: 'pdmg', d: { amount: 1 }, from: 1 },
    ])
      expect(decodeGameMessage(value)).toBeNull();
  });
  it('rejects non-finite, negative, excessive and malformed gameplay values', () => {
    const packets = [
      ['player-color', { color: 'green' }],
      ['player-color', 'x'.repeat(17)],
      ['pdmg', { amount: -1 }],
      ['damage-intent', { target: '', amount: 25 }],
      ['damage-intent', { target: 'guest', amount: 25, from: [1, 2] }],
      ['pdmg', { amount: NaN }],
      ['pdmg', { amount: Infinity }],
      ['pdmg', { amount: 10001 }],
      ['pdmg', { amount: 1, from: [1, 2] }],
      ['nade', { pos: [0, 0, 0], vel: [0, null, 0] }],
      ['pickup', { id: 1, kind: 'invalid', pos: [0, 0, 0] }],
      ['take', { id: -1 }],
      ['start', { spawn: 0, shields: [{ id: 'guest', durability: 6 }] }],
      ['shield-state', { id: 'guest', durability: 6 }],
      ['shield-state', { id: 'guest', durability: '5' }],
      ['shield-state', { id: 'guest', durability: 5, pickupId: '1' }],
      ['ps', valid.ps.slice(0, 8)],
      ['ps', [...valid.ps.slice(0, 5), 5, ...valid.ps.slice(6)]],
      ['ps', [...valid.ps.slice(0, 6), 128, ...valid.ps.slice(7)]],
      ['ps', [...valid.ps, 1]],
      ['ps', [...valid.ps.slice(0, 7), -1, ...valid.ps.slice(8)]],
      ['ps', [...valid.ps.slice(0, 6), 7 << EMOTE_FLAG_SHIFT, ...valid.ps.slice(7)]],
      ['shots', { k: 'rifle', e: [1, 2] }],
      ['shots', { k: 'rifle', e: Array(771).fill(0) }],
      ['clock', { left: 901, on: true }],
      ['clock', { left: 1, on: 'yes' }],
      ['feed', { text: 'x'.repeat(513) }],
      ['score', [{ id: 'host', name: 'paper', kills: -1, deaths: 0 }]],
      ['cut', { extra: true }],
      ['stay', { token: 'short' }],
      ['rejoin-token', { key: 'a'.repeat(32), token: null }],
    ];
    for (const [t, d] of packets) expect(decodeGameMessage({ t, d }), String(t)).toBeNull();
  });
  it('bounds rosters and validates every spawn and breakable index', () => {
    const roster = valid.lobby;
    for (const value of [
      { ...roster, players: [] },
      { ...roster, players: [roster.players[0], roster.players[0]] },
      { ...roster, hostId: 'absent' },
      { ...roster, players: Array(11).fill(roster.players[0]) },
      { ...roster, map: 'unknown' },
      { ...roster, shown: '<html>' },
    ])
      expect(isGamePayload('lobby', value)).toBe(false);
    for (const value of [
      {},
      { spawn: -1 },
      { spawns: { host: NaN } },
      { spawn: 0, broken: [-1] },
      { spawns: Array(10) },
      { spawn: 65536 },
    ])
      expect(isGamePayload('start', value)).toBe(false);
    expect(isGamePayload('welcome', { ...offer, players: 11 })).toBe(false);
    expect(isGamePayload('welcome', { ...offer, hostName: 1 })).toBe(false);
  });

  it('rejects sparse vectors, snapshots, rosters and batches rather than skipping empty slots', () => {
    const snapshot = [...valid.ps];
    delete snapshot[0];
    for (const [t, d] of [
      ['ps', snapshot],
      ['pdmg', { amount: 1, from: Array(3) }],
      ['shots', { k: 'rifle', e: Array(3) }],
      ['lobby', { ...valid.lobby, players: Array(1) }],
      ['start', { spawn: 1, broken: Array(1) }],
    ])
      expect(decodeGameMessage({ t, d })).toBeNull();
  });
});
