import { Vector3 } from 'three';
const GRENADE_RADIUS = 6.4;
const DAMAGE_RADIUS = GRENADE_RADIUS * 0.95;

export function grenadeSplashDamage(distance: number) {
  return distance < DAMAGE_RADIUS ? 12 + 50 * (1 - distance / DAMAGE_RADIUS) : 0;
}
export interface GrenadeBlastPorts {
  local: {
    readonly alive: boolean;
    readonly center: Vector3;
    takeDamage(amount: number, point: Vector3): void;
    knockback(direction: Vector3, amount: number): void;
    knockdown(): void;
  };
  present(point: Vector3, radius: number): void;
  enemies(point: Vector3, radius: number, damage: number): void;
  props(point: Vector3, radius: number): void;
}
/** Presents explosions and applies self-damage and local world effects. */
export class GrenadeBlast {
  constructor(private readonly ports: GrenadeBlastPorts) {}
  explode(point: Vector3, mine: boolean, harmsLocal = true) {
    const { local } = this.ports;
    this.ports.present(point, GRENADE_RADIUS);
    if (mine) this.ports.enemies(point, GRENADE_RADIUS, 120);
    if (mine) this.ports.props(point, GRENADE_RADIUS);
    const distance = local.center.distanceTo(point);
    if (harmsLocal && local.alive && distance < DAMAGE_RADIUS) {
      local.takeDamage(10 + 34 * (1 - distance / DAMAGE_RADIUS), point);
      applyGrenadeImpulse(local, point);
    }
  }
}

export function applyGrenadeImpulse(local: GrenadeBlastPorts['local'], point: Vector3) {
  local.knockback(new Vector3().subVectors(local.center, point).normalize(), 9);
  if (local.alive) local.knockdown();
}
