import type { Team } from '../domain/match.js';
import type { MinimapBlip } from '../domain/minimap.js';

interface MinimapPeer {
  readonly alive: boolean;
  readonly root?: unknown;
  readonly body: { readonly pos: { readonly x: number; readonly y: number; readonly z: number } };
}

const SHOT_PING_MS = 1000;

/** Keeps one stationary gunfire ping per replica, separate from continuous teammate markers. */
export class MultiplayerMinimap {
  private shots = new WeakMap<MinimapPeer, { blip: MinimapBlip; expiresAt: number }>();
  private pending = new Map<
    string,
    { expiresAt: number; origin?: { readonly x: number; readonly z: number } }
  >();

  recordShot(peer: MinimapPeer, now: number) {
    const { x, y, z } = peer.body.pos;
    if (!peer.alive || y < -20) return;
    this.shots.set(peer, { blip: { x, z, kind: 'enemy' }, expiresAt: now + SHOT_PING_MS });
  }

  recordPendingShot(id: string, now: number, peer?: MinimapPeer) {
    const origin =
      peer && peer.alive && peer.body.pos.y >= -20
        ? { x: peer.body.pos.x, z: peer.body.pos.z }
        : undefined;
    this.pending.set(id, { expiresAt: now + SHOT_PING_MS, origin });
  }

  receivePose(id: string, peer: MinimapPeer, pose: readonly number[], now: number) {
    const pending = this.pending.get(id);
    if (!pending) return;
    this.pending.delete(id);
    const { expiresAt, origin } = pending;
    if (now >= expiresAt || !peer.alive || !peer.root || pose[1] < -20) return;
    this.shots.set(peer, {
      blip: { x: origin?.x ?? pose[0], z: origin?.z ?? pose[2], kind: 'enemy' },
      expiresAt,
    });
  }

  forget(peer: MinimapPeer) {
    this.shots.delete(peer);
  }

  forgetPending(id: string) {
    this.pending.delete(id);
  }

  clear() {
    this.shots = new WeakMap();
    this.pending.clear();
  }

  blips(
    peers: Iterable<readonly [string, MinimapPeer]>,
    localTeam: Team | undefined,
    teamFor: (id: string) => Team | undefined,
    now: number,
  ): MinimapBlip[] {
    const blips: MinimapBlip[] = [];
    for (const [id, peer] of peers) {
      const { x, y, z } = peer.body.pos;
      if (!peer.alive || y < -20) {
        this.forget(peer);
      } else if (localTeam && teamFor(id) === localTeam) {
        blips.push({ x, z, kind: 'ally' });
      } else {
        const shot = this.shots.get(peer);
        if (shot && now < shot.expiresAt) blips.push(shot.blip);
      }
    }
    return blips;
  }
}
