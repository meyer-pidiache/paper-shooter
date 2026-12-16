import type { Team } from '../domain/match.js';
import type { MinimapBlip } from '../domain/minimap.js';

interface MinimapPeer {
  readonly alive: boolean;
  readonly root?: unknown;
  readonly body: { readonly pos: { readonly x: number; readonly y: number; readonly z: number } };
}

const SHOT_PING_MS = 1000;

const SCAN_INTERVAL_MS = 5000;
const SCAN_DURATION_MS = 650;

/** Stationary enemy reports and continuous teammate markers. */
export class MultiplayerMinimap {
  private scanUntil = 0;
  private nextScan?: number;
  private scans = new WeakMap<MinimapPeer, MinimapBlip>();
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
    this.scans.delete(peer);
    this.shots.delete(peer);
  }

  forgetPending(id: string) {
    this.pending.delete(id);
  }

  clear() {
    this.scanUntil = 0;
    this.nextScan = undefined;
    this.scans = new WeakMap();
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
    this.nextScan ??= now + SCAN_INTERVAL_MS;
    const sweep = now >= this.nextScan;
    if (sweep) {
      const scanTime = now - ((now - this.nextScan) % SCAN_INTERVAL_MS);
      this.nextScan = scanTime + SCAN_INTERVAL_MS;
      this.scanUntil = scanTime + SCAN_DURATION_MS;
      this.scans = new WeakMap();
    }
    for (const [id, peer] of peers) {
      const { x, y, z } = peer.body.pos;
      if (!peer.alive || y < -20) {
        this.forget(peer);
      } else if (localTeam && teamFor(id) === localTeam) {
        blips.push({ x, z, kind: 'ally' });
      } else {
        if (sweep) this.scans.set(peer, { x, z, kind: 'enemy' });
        const shot = this.shots.get(peer);
        const scan = now < this.scanUntil ? this.scans.get(peer) : undefined;
        const report = shot && now < shot.expiresAt ? shot.blip : scan;
        if (report) blips.push(report);
      }
    }
    return blips;
  }
}
