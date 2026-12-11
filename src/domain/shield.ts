export const SHIELD_WEAPON_INDEX = 4;

/** The host judges a horizontal ±60° cone; missing origins never block. */
export function shieldBlocks(
  active: boolean,
  durability: number,
  yaw: number,
  target: { x: number; z: number },
  origin: readonly [number, number, number] | null | undefined,
) {
  if (!active || durability <= 0 || !origin) return false;
  const dx = origin[0] - target.x;
  const dz = origin[2] - target.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 0.001) return false;
  return (-Math.sin(yaw) * dx - Math.cos(yaw) * dz) / distance >= 0.5;
}
