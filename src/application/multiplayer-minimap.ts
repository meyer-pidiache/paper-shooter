import type { Team } from '../domain/match.js';
import type { MinimapBlip } from '../domain/minimap.js';

interface MinimapPeer {
  readonly alive: boolean;
  readonly body: { readonly pos: { readonly x: number; readonly y: number; readonly z: number } };
}

const SHOT_PING_MS = 1000;

/** Keeps one stationary gunfire ping per replica, separate from continuous teammate markers. */
export class MultiplayerMinimap {
  private shots = new WeakMap<MinimapPeer, { blip: MinimapBlip; expiresAt: number }>();

  recordShot(peer: MinimapPeer, now: number) {
    const { x, y, z } = peer.body.pos;
    if (!peer.alive || y < -20) return;
    this.shots.set(peer, { blip: { x, z, kind: 'enemy' }, expiresAt: now + SHOT_PING_MS });
  }

  forget(peer: MinimapPeer) {
    this.shots.delete(peer);
  }

  clear() {
    this.shots = new WeakMap();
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
