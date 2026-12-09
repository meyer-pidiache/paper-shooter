import type { MovableProp, World } from '../engine/physics.js';
import { applyMovablePropState } from '../gameplay/movable-props.js';
import type { GamePayloads } from '../network/game-message-types.js';
import { clampMovableAngularVelocityComponent } from '../shared/movable-props.js';

const STATE_SIZE = 15;
const SEND_INTERVAL_MS = 100;

interface PropSyncTransport {
  readonly active: boolean;
  readonly isHost: boolean;
  readonly id: string | null;
  send(type: 'pstate', data: GamePayloads['pstate'], relay?: boolean): void;
}

export interface MovablePropSyncPorts {
  transport: PropSyncTransport;
  world: World;
  props(): readonly MovableProp[];
  inMatch(): boolean;
  hasPeer(id: string): boolean;
}

function rounded(value: number, precision: number) {
  return Math.round(value * precision) / precision;
}

function pack(prop: MovableProp) {
  const flags = Number(prop.onGround) | (Number(prop.rest) << 1);
  return [
    prop.id,
    rounded(prop.position.x, 100),
    rounded(prop.position.y, 100),
    rounded(prop.position.z, 100),
    rounded(prop.rotation.x, 10000),
    rounded(prop.rotation.y, 10000),
    rounded(prop.rotation.z, 10000),
    rounded(prop.rotation.w, 10000),
    rounded(prop.velocity.x, 100),
    rounded(prop.velocity.y, 100),
    rounded(prop.velocity.z, 100),
    rounded(clampMovableAngularVelocityComponent(prop.angularVelocity.x), 100),
    rounded(clampMovableAngularVelocityComponent(prop.angularVelocity.y), 100),
    rounded(clampMovableAngularVelocityComponent(prop.angularVelocity.z), 100),
    flags,
  ];
}

function packStart(prop: MovableProp) {
  return [
    prop.id,
    rounded(prop.start.position.x, 100),
    rounded(prop.start.position.y, 100),
    rounded(prop.start.position.z, 100),
    rounded(prop.start.rotation.x, 10000),
    rounded(prop.start.rotation.y, 10000),
    rounded(prop.start.rotation.z, 10000),
    rounded(prop.start.rotation.w, 10000),
    0,
    0,
    0,
    0,
    0,
    0,
    2,
  ];
}

function sameState(a: readonly number[] | undefined, b: readonly number[]) {
  return !!a && a.length === b.length && a.every((value, index) => value === b[index]);
}

export function packMovableProps(props: readonly MovableProp[]) {
  return props.flatMap(pack);
}

/** Ships only changed active prop states; host snapshots are capped at 10 Hz. */
export class MovablePropSync {
  private propsRef: readonly MovableProp[] | null = null;
  private byId = new Map<number, MovableProp>();
  private lastState = new Map<number, number[]>();
  private lastRevision = new Map<number, number>();
  private elapsedSinceSend = 0;

  constructor(private readonly ports: MovablePropSyncPorts) {
    this.refreshProps();
  }

  snapshot() {
    this.refreshProps();
    return { s: packMovableProps(this.propsRef ?? []) };
  }

  update(dt: number) {
    const { transport, inMatch } = this.ports;
    if (!transport.active || !inMatch()) return;
    this.refreshProps();
    this.elapsedSinceSend += Math.max(0, dt) * 1000;
    if (this.elapsedSinceSend < SEND_INTERVAL_MS) return;
    this.elapsedSinceSend %= SEND_INTERVAL_MS;

    const states: number[] = [];
    for (const prop of this.propsRef ?? []) {
      const state = pack(prop);
      if (transport.isHost) {
        if (!sameState(this.lastState.get(prop.id), state)) this.append(states, prop, state);
      } else if (
        prop.revision !== this.lastRevision.get(prop.id) &&
        !sameState(this.lastState.get(prop.id), state)
      ) {
        this.append(states, prop, state);
        this.lastRevision.set(prop.id, prop.revision);
      }
    }
    if (!states.length) return;
    transport.send('pstate', { s: states }, !transport.isHost);
  }

  receiveClient(data: GamePayloads['pstate'], sender: string) {
    const { transport, inMatch, hasPeer } = this.ports;
    if (!transport.isHost || !transport.active || !inMatch() || !hasPeer(sender)) return;
    this.refreshProps();
    const states = this.apply(data.s);
    if (states.length) transport.send('pstate', { s: states });
  }

  receiveHost(data: GamePayloads['pstate']) {
    const { transport, inMatch } = this.ports;
    if (transport.isHost || !transport.active || !inMatch()) return;
    this.refreshProps();
    for (let offset = 0; offset < data.s.length; offset += STATE_SIZE) {
      const state = data.s.slice(offset, offset + STATE_SIZE);
      const prop = this.byId.get(state[0]);
      if (
        !prop ||
        prop.revision !== this.lastRevision.get(prop.id) ||
        sameState(this.lastState.get(prop.id), state)
      )
        continue;
      applyMovablePropState(this.ports.world, prop, state);
      this.lastState.set(prop.id, state);
    }
  }

  private apply(states: readonly number[]) {
    const applied: number[] = [];
    for (let offset = 0; offset < states.length; offset += STATE_SIZE) {
      const state = states.slice(offset, offset + STATE_SIZE);
      const prop = this.byId.get(state[0]);
      if (!prop) continue;
      applyMovablePropState(this.ports.world, prop, state);
      this.lastState.set(prop.id, state);
      applied.push(...state);
    }
    return applied;
  }

  private append(target: number[], prop: MovableProp, state: number[]) {
    target.push(...state);
    this.lastState.set(prop.id, state);
  }

  private refreshProps() {
    const props = this.ports.props();
    if (props === this.propsRef) return;
    this.propsRef = props;
    this.byId = new Map(props.map((prop) => [prop.id, prop]));
    this.lastState = new Map(props.map((prop) => [prop.id, packStart(prop)]));
    this.lastRevision = new Map(props.map((prop) => [prop.id, 0]));
  }
}
