export type MinimapStyle = 'map' | 'radar';

export interface MinimapBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface MinimapBoxInput {
  readonly min: { readonly x: number; readonly y: number; readonly z: number };
  readonly max: { readonly x: number; readonly y: number; readonly z: number };
  readonly data?: {
    readonly breakable?: unknown;
    readonly movable?: unknown;
    readonly noNav?: boolean;
    readonly noGrapple?: boolean;
    readonly tag?: string;
  };
}

export type MinimapLayer = 'platform' | 'cover' | 'wall';

export interface MinimapRect {
  readonly x: number;
  readonly z: number;
  readonly w: number;
  readonly d: number;
  readonly layer: MinimapLayer;
}

export interface MinimapLayout {
  readonly bounds: MinimapBounds;
  readonly width: number;
  readonly depth: number;
  readonly rects: readonly MinimapRect[];
}

export type MinimapBlipKind = 'enemy' | 'boss' | 'ally';

export interface MinimapBlip {
  readonly x: number;
  readonly z: number;
  readonly kind: MinimapBlipKind;
}

export interface MinimapPose {
  readonly x: number;
  readonly z: number;
  readonly forwardX: number;
  readonly forwardZ: number;
  readonly blips?: readonly MinimapBlip[];
}

const LAYER_ORDER: Record<MinimapLayer, number> = {
  platform: 0,
  cover: 1,
  wall: 2,
};

export function normalizeMinimapStyle(value: string | null | undefined): MinimapStyle {
  return value === 'radar' ? 'radar' : 'map';
}

export function extractMinimapLayout(
  boxes: readonly MinimapBoxInput[],
  bounds: MinimapBounds,
): MinimapLayout {
  const width = Math.max(1, bounds.maxX - bounds.minX);
  const depth = Math.max(1, bounds.maxZ - bounds.minZ);
  const rects: MinimapRect[] = [];

  for (const box of boxes) {
    if (box.data?.breakable || box.data?.movable) continue;
    if (box.max.y <= 0.15) continue;
    if (box.data?.tag === 'sky-lid') continue;

    const rawW = box.max.x - box.min.x;
    const rawD = box.max.z - box.min.z;
    if (rawW > width * 0.85 && rawD > depth * 0.85) continue;

    const x1 = Math.max(bounds.minX, box.min.x);
    const x2 = Math.min(bounds.maxX, box.max.x);
    const z1 = Math.max(bounds.minZ, box.min.z);
    const z2 = Math.min(bounds.maxZ, box.max.z);
    const w = x2 - x1;
    const d = z2 - z1;
    if (w <= 0 || d <= 0) continue;
    if (w < 0.25 && d < 0.25) continue;

    const height = box.max.y - box.min.y;
    let layer: MinimapLayer;
    if (box.max.y <= 1.5 || (box.min.y >= 1.2 && height <= 1.25)) layer = 'platform';
    else if (box.max.y <= 4.2) layer = 'cover';
    else layer = 'wall';

    rects.push({ x: x1, z: z1, w, d, layer });
  }

  rects.sort((a, b) => LAYER_ORDER[a.layer] - LAYER_ORDER[b.layer]);
  return { bounds, width, depth, rects };
}

export function worldToMinimap(
  x: number,
  z: number,
  bounds: MinimapBounds,
): { u: number; v: number } {
  const spanX = Math.max(1e-6, bounds.maxX - bounds.minX);
  const spanZ = Math.max(1e-6, bounds.maxZ - bounds.minZ);
  const u = Math.min(1, Math.max(0, (x - bounds.minX) / spanX));
  const v = Math.min(1, Math.max(0, (z - bounds.minZ) / spanZ));
  return { u, v };
}

export function facingAngle(forwardX: number, forwardZ: number): number {
  if (Math.abs(forwardX) < 1e-6 && Math.abs(forwardZ) < 1e-6) return -Math.PI / 2;
  return Math.atan2(forwardZ, forwardX);
}
