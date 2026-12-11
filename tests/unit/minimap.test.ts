import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  extractMinimapLayout,
  facingAngle,
  normalizeMinimapStyle,
  worldToMinimap,
} from '../../src/domain/minimap.js';
import { World } from '../../src/engine/physics.js';
import { buildLevel } from '../../src/maps/index.js';

describe('minimap domain', () => {
  it('normalizes minimap styles with map as default', () => {
    expect(normalizeMinimapStyle('radar')).toBe('radar');
    expect(normalizeMinimapStyle('map')).toBe('map');
    expect(normalizeMinimapStyle('circle')).toBe('map');
    expect(normalizeMinimapStyle(null)).toBe('map');
    expect(normalizeMinimapStyle(undefined)).toBe('map');
  });

  it('filters ground, sky lids, breakables, and movables, and orders layers', () => {
    const bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
    const layout = extractMinimapLayout(
      [
        // Ground slab (filtered)
        { min: { x: -55, y: -1, z: -55 }, max: { x: 55, y: 0, z: 55 } },
        // Sky lid (filtered)
        {
          min: { x: -60, y: 56, z: -60 },
          max: { x: 60, y: 64, z: 60 },
          data: { noNav: true, noGrapple: true, tag: 'sky-lid' },
        },
        // Breakable prop (filtered)
        {
          min: { x: 0, y: 0, z: 0 },
          max: { x: 1, y: 1, z: 1 },
          data: { breakable: { id: 1 } },
        },
        // Movable prop (filtered)
        {
          min: { x: 2, y: 0, z: 2 },
          max: { x: 3, y: 1, z: 3 },
          data: { movable: {} },
        },
        // Tall wall (clipped to bounds)
        { min: { x: -60, y: 0, z: -10 }, max: { x: -45, y: 12, z: 10 } },
        // Mid cover
        { min: { x: 5, y: 0, z: 5 }, max: { x: 9, y: 2.5, z: 8 } },
        // Low platform
        { min: { x: -10, y: 0, z: 10 }, max: { x: -2, y: 1.2, z: 16 } },
      ],
      bounds,
    );

    expect(layout.width).toBe(100);
    expect(layout.depth).toBe(100);
    expect(layout.rects.map((r) => r.layer)).toEqual(['platform', 'cover', 'wall']);
    const wall = layout.rects[2];
    expect(wall.x).toBe(-50);
    expect(wall.w).toBe(5);
  });

  it('preserves elevated solid geometry while filtering tagged sky lids', () => {
    const bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
    const layout = extractMinimapLayout(
      [
        {
          min: { x: -60, y: 56, z: -60 },
          max: { x: 60, y: 64, z: 60 },
          data: { noNav: true, noGrapple: true, tag: 'sky-lid' },
        },
        {
          min: { x: -40, y: 39.95, z: -46 },
          max: { x: 40, y: 40.2, z: -44 },
          data: { tag: 'canopy-bridge' },
        },
      ],
      bounds,
    );

    expect(layout.rects).toEqual([
      { x: -40, z: -46, w: 80, d: 2, layer: 'platform' },
    ]);
  });

  it('projects world positions and facing directions consistently', () => {
    const bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };
    expect(worldToMinimap(0, 0, bounds)).toEqual({ u: 0.5, v: 0.5 });
    expect(worldToMinimap(-100, 100, bounds)).toEqual({ u: 0, v: 1 });
    expect(facingAngle(0, -1)).toBeCloseTo(-Math.PI / 2);
    expect(facingAngle(1, 0)).toBeCloseTo(0);
    expect(facingAngle(0, 1)).toBeCloseTo(Math.PI / 2);
    expect(facingAngle(0, 0)).toBeCloseTo(-Math.PI / 2);
  });

  it.each([
    ['district', false],
    ['district', true],
    ['mexico', false],
    ['mexico', true],
  ] as const)('extracts navigable layout geometry for %s (arena=%s)', (key, arena) => {
    const world = new World();
    const level = buildLevel(new THREE.Scene(), world, key, { arena });
    const layout = extractMinimapLayout(world.boxes, level.bounds);
    expect(layout.rects.length).toBeGreaterThan(20);
    expect(layout.rects.some((r) => r.layer === 'wall')).toBe(true);
    const start = worldToMinimap(level.playerStart.x, level.playerStart.z, layout.bounds);
    expect(start.u).toBeGreaterThanOrEqual(0);
    expect(start.u).toBeLessThanOrEqual(1);
    expect(start.v).toBeGreaterThanOrEqual(0);
    expect(start.v).toBeLessThanOrEqual(1);
  });
});
