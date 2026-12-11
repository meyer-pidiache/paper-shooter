import type { Vector3 } from 'three';
import type { PickupKind } from '../domain/pickups.js';
import { SHIELD_MAX_DURABILITY } from '../domain/pickups.js';
import { rand, choose } from '../engine/math.js';
import { PickupModels } from '../presentation/pickups.js';
import type { Pickup, PickupPorts } from './pickup-contracts.js';

/** Owns collection, expiry and host replenishment; model recipes never see gameplay state. */
export class PickupController {
  private pickupId = 1;
  private readonly models: PickupModels;
  constructor(private readonly ports: PickupPorts) {
    this.models = new PickupModels(ports.resources);
  }
  makePickup(kind: PickupKind) {
    return this.models.create(kind, this.ports.map());
  }
  spawnPickup(
    kind: PickupKind,
    point: Vector3,
    id: number | null = null,
    droppedBy: string | null = null,
  ): Pickup {
    const { scene, resources, state, transport } = this.ports;
    if (id !== null) {
      const existing = state.pickups.find((pickup) => pickup.id === id);
      if (existing) return existing;
    }
    const mesh = this.makePickup(kind);
    mesh.position.copy(point);
    mesh.position.y += 0.6;
    scene.add(mesh);
    resources.track(mesh);
    const pickupId = id ?? this.pickupId;
    this.pickupId = Math.max(this.pickupId, pickupId + 1);
    const pickup = {
      id: pickupId,
      kind,
      mesh,
      base: mesh.position.y,
      t: rand(0, 6),
      life: kind === 'shield' ? 60 : 45,
      expiresAt: kind === 'shield' ? performance.now() + 60_000 : null,
      requestedAt: -Infinity,
      droppedBy,
    };
    state.pickups.push(pickup);
    if (transport.isHost)
      transport.send('pickup', {
        id: pickup.id,
        kind,
        pos: [point.x, point.y, point.z],
        ...(droppedBy ? { owner: droppedBy } : {}),
      });
    return pickup;
  }
  removePickup(pickup: Pickup) {
    const { state, resources } = this.ports;
    resources.release(pickup.mesh);
    const index = state.pickups.indexOf(pickup);
    if (index >= 0) state.pickups.splice(index, 1);
  }
  private collectPickup(pickup: Pickup) {
    const { player, collected } = this.ports;
    if (pickup.kind === 'shield') {
      if (player.shieldDurability > 0 || this.ports.transport.id === pickup.droppedBy) return false;
      player.setShield(SHIELD_MAX_DURABILITY);
    } else if (pickup.kind === 'ammo') {
      player.addAmmoAll(0.4);
      player.grenades = Math.min(player.maxGrenades, player.grenades + 1);
    } else player.hp = Math.min(player.maxHp, player.hp + 35);
    collected(pickup.kind, pickup.mesh.position);
    return true;
  }
  updatePickups(dt: number) {
    const { state, player, transport } = this.ports;
    for (let index = state.pickups.length - 1; index >= 0; index--) {
      const pickup = state.pickups[index];
      if (pickup.expiresAt !== null) {
        // The host still owns collection. The local deadline only prevents
        // stale shield meshes if a removal report never reaches this peer.
        pickup.life = Math.max(0, (pickup.expiresAt - performance.now()) / 1000);
        if (pickup.life === 0) {
          this.removePickup(pickup);
          if (transport.isHost) transport.send('taken', { id: pickup.id });
          continue;
        }
      }
      pickup.t += dt;
      pickup.mesh.position.y = pickup.base + Math.sin(pickup.t * 2.5) * 0.12;
      pickup.mesh.rotation.y += dt * 1.8;
      if (player.alive && pickup.mesh.position.distanceTo(player.center) < 1.5) {
        if (pickup.kind === 'shield' && transport.active && !transport.isHost) {
          const now = performance.now();
          if (
            player.shieldDurability === 0 &&
            transport.id !== pickup.droppedBy &&
            now - pickup.requestedAt >= 300
          ) {
            pickup.requestedAt = now;
            transport.send('take', { id: pickup.id });
          }
        } else if ((pickup.kind !== 'shield' || transport.active) && this.collectPickup(pickup)) {
          this.removePickup(pickup);
          if (transport.active)
            transport.send(transport.isHost ? 'taken' : 'take', {
              id: pickup.id,
              ...(pickup.kind === 'shield' && transport.id ? { by: transport.id } : {}),
            });
          if (pickup.kind === 'shield' && transport.isHost && transport.id)
            transport.send('shield-state', {
              id: transport.id,
              durability: SHIELD_MAX_DURABILITY,
              pickupId: pickup.id,
            });
          continue;
        }
      }
      if (pickup.expiresAt === null && (!transport.active || transport.isHost)) {
        pickup.life -= dt;
        if (pickup.life <= 0) {
          this.removePickup(pickup);
          if (transport.isHost) transport.send('taken', { id: pickup.id });
        }
      }
    }
  }
  updateArenaPickups(dt: number) {
    const { state, transport, spawnPoints } = this.ports;
    if (!transport.isHost) return;
    state.pickupClock -= dt;
    if (state.pickupClock <= 0 && state.pickups.length < 10) {
      state.pickupClock = 7;
      this.spawnPickup('ammo', choose(spawnPoints()));
    }
  }
  dispose() {
    for (const pickup of [...this.ports.state.pickups]) this.removePickup(pickup);
    this.models.dispose();
  }
}
