import * as THREE from 'three';
import { INK } from '../shared/ink.js';
import type { MapKit } from './builder.js';

const WALL = { noNav: true, noGrapple: true };
const SKY_LID = { noNav: true, noGrapple: true, tag: 'sky-lid' };
const GROUND = { ink: INK.GREEN };
const RIVER_POINTS = [
  [-50, 62],
  [-38, 56],
  [-24, 50],
  [-10, 46],
  [6, 44],
  [22, 40],
  [38, 32],
  [52, 22],
  [64, 10],
  [80, -6],
  [92, -20],
  [106, -32],
] as const;

function riverCenter(z: number) {
  for (let i = 0; i < RIVER_POINTS.length - 1; i++) {
    const [z0, x0] = RIVER_POINTS[i];
    const [z1, x1] = RIVER_POINTS[i + 1];
    if (z <= z1) {
      const t = Math.max(0, (z - z0) / (z1 - z0));
      const smooth = t * t * (3 - 2 * t);
      return x0 + (x1 - x0) * smooth;
    }
  }
  return RIVER_POINTS.at(-1)![1];
}

function riverWidth(z: number) {
  return z < -44 ? 13 : 7 + 2 * Math.sin(z * 0.21);
}

function addTerrainAndRiver(kit: MapKit) {
  const extent = 100;
  const half = extent + 4;
  kit.box(0, -2, 0, half * 2, 1.5, half * 2, GROUND);
  kit.box(0, -0.5, (-half - 50) / 2, half * 2, 0.5, half + 50, GROUND);

  for (let z = -50; z < half; z += 4) {
    const sampleZ = z + 2;
    const center = riverCenter(sampleZ);
    const width = riverWidth(sampleZ);
    const left = center - width / 2;
    const right = center + width / 2;
    kit.box((-half + left) / 2, -0.5, sampleZ, left + half, 0.5, 4, GROUND);
    kit.box((right + half) / 2, -0.5, sampleZ, half - right, 0.5, 4, GROUND);
    kit.box(center, -0.32, sampleZ, width + 0.5, 0.08, 4.02, {
      noCollide: true,
      ink: INK.BLUE,
      fill: true,
    });
  }
  kit.box(0, -2.3, 0, 800, 1, 800, { noCollide: true, ink: INK.GREEN });

  for (const [x, z] of [
    [27.6, 40],
    [30.4, 41.5],
    [33.4, 40.2],
    [44.2, 4],
    [47.4, 5.4],
    [riverCenter(87) - 2.6, 87],
    [riverCenter(88.5), 88.5],
    [riverCenter(87.5) + 2.6, 87.5],
  ])
    kit.box(x, -0.5, z, 1.3, 0.62, 1.3, { ink: INK.BLUE });
}

function addPerimeter(kit: MapKit) {
  const extent = 100;
  const size = extent * 2 + 8;
  const thickness = 8;
  const height = 34;
  kit.box(0, 0, -extent, size, height, thickness, { ink: INK.GREEN });
  kit.box(0, 0, extent, size, height, thickness, { ink: INK.GREEN });
  kit.box(-extent, 0, 0, thickness, height, size, { ink: INK.GREEN });
  kit.box(extent, 0, 0, thickness, height, size, { ink: INK.GREEN });
  kit.collider(0, height, -extent, size, 60, thickness, WALL);
  kit.collider(0, height, extent, size, 60, thickness, WALL);
  kit.collider(-extent, height, 0, thickness, 60, size, WALL);
  kit.collider(extent, height, 0, thickness, 60, size, WALL);
  kit.collider(0, 84, 0, size + 60, 8, size + 60, SKY_LID);

  for (let i = -9; i <= 9; i++) {
    const offset = i * 11;
    for (const [x, z] of [
      [offset, -extent],
      [offset, extent],
      [-extent, offset],
      [extent, offset],
    ]) {
      const radius = 3.5 + ((i + 9) % 3);
      const crown = new THREE.SphereGeometry(radius, 9, 7);
      crown.scale(1, 0.7, 1);
      crown.translate(x + ((i * 7) % 5) - 2, height + radius * 0.3, z + ((i * 3) % 5) - 2);
      kit.addGeo(crown, INK.GREEN);
    }
  }
  for (let i = -8; i <= 8; i++) {
    const offset = i * 11 + 5.5;
    for (const [x, z, dx, dz] of [
      [offset, -extent, 0, 1],
      [offset, extent, 0, -1],
      [-extent, offset, 1, 0],
      [extent, offset, -1, 0],
    ]) {
      const radius = 2.6 + ((i + 8) % 2);
      const crown = new THREE.SphereGeometry(radius, 8, 6);
      crown.scale(1, 0.75, 1);
      crown.translate(
        x + dx * (thickness / 2 + radius * 0.35),
        height * 0.55 + ((i * 5) % 3) * 1.5,
        z + dz * (thickness / 2 + radius * 0.35),
      );
      kit.addGeo(crown, INK.GREEN);
    }
  }
}

export function buildJungleTerrain(kit: MapKit) {
  addTerrainAndRiver(kit);
  addPerimeter(kit);
}
