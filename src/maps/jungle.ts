import * as THREE from 'three';
import type { MapKit } from './builder.js';
import { buildJungleForest } from './jungle-forest-builder.js';
import { buildJungleLandmarks } from './jungle-landmarks.js';
import { buildJunglePalms } from './jungle-palms.js';
import { populateJungleMovableProps } from './jungle-movable-props.js';
import { populateJungleDetails } from './jungle-props.js';
import { populateJungleScatter } from './jungle-scatter.js';

const spawnPoints = [
  [-64, 0, 2],
  [66, 0, 26],
  [4, 0, -62],
  [-60, 0, 66],
  [40, 0, -66],
  [-70, 0, -66],
  [66, 0, 60],
  [-8, 0, 76],
  [30, 0, -12],
  [-28, 0, 24],
  [-66, 0, -34],
  [56, 0, 26],
  [-88, 0, -76],
  [88, 0, -50],
  [-40, 0, 88],
  [88, 0, 8],
  [16, 0, 90],
] as const;

const sniperPoints = [
  [-46, 22.2, -46],
  [18, 28.2, -30],
  [-28, 25.2, 54],
  [48, 30.6, -44],
  [-3.5, 20, 3.5],
  [70, 25, -70],
  [-32, 34.6, -14],
  [62, 32.2, 44],
  [-70, 40.2, -80],
  [76, 42.2, 72],
  [64, 30, -88],
  [-6, 12.4, 88],
] as const;

const pickupPoints = [
  [-64, 0, 2],
  [66, 0, 26],
  [4, 0, -62],
  [-60, 0, 66],
  [40, 0, -68],
  [-70, 0, -66],
  [66, 0, 60],
  [-8, 0, 76],
  [30, 0, -12],
  [-28, 0, 24],
  [-66, 0, -34],
  [56, 0, 26],
  [-88, 0, -76],
  [88, 0, -50],
  [-40, 0, 88],
  [88, 0, 8],
  [16, 0, 90],
  [0, 6, 15],
  [0, 11, -10.5],
  [0, 16, -6.5],
  [-24, 0, 0],
  [24, 0, 0],
  [0, 0, -30],
  [-46, 22.2, -46],
  [18, 28.2, 0],
  [-28, 25.2, 54],
  [63.5, 0, -57],
  [-50, 0, 47],
  [-32, 34.6, -12],
  [48, 0, 24],
  [-56, 17.2, 12],
  [10, 0, 40],
  [-40, 0, -46],
  [30, 0, -46],
  [-70, 40.2, -80],
  [76, 42.2, 72],
  [-80, 38.2, 44],
  [82, 38.2, -16],
  [-18, 40.2, -82],
  [28, 42.2, 82],
  [64, 30, -88],
  [70, 25, -70],
  [-6, 12.4, 88],
  [-80, 0, 80],
  [84, 5.6, 30],
  [22, 0, -88],
  [-77.3, 0, -51.3],
  [-76, 0, 0],
  [46, 0, 68],
] as const;

const arenaSpawnPoints = [
  [-64, 0, 2],
  [66, 0, 26],
  [4, 0, -62],
  [-60, 0, 62],
  [40, 0, -66],
  [-46, 22.2, -46],
  [18, 28.2, -30],
  [-28, 25.2, 54],
  [48, 30.6, -44],
  [62, 32.2, 44],
  [-56, 17.2, 12],
  [10.5, 11, -10.5],
  [70, 25, -70],
  [63.5, 0, -57],
  [-52, 0, 44],
  [56, 18.2, 8],
  [-8, 0, 76],
  [24, 0, 6],
  [-70, 40.2, -80],
  [76, 42.2, 72],
  [-80, 38.2, 44],
  [82, 38.2, -16],
  [64, 30, -88],
  [-6, 12.4, 88],
  [-80, 0, 80],
  [84, 3, 34],
  [22, 0, -84],
  [-78, 0, -44],
] as const;

/** Builds the original Doodle Jungle layout with its native field palette and landmarks. */
export function buildJungle(kit: MapKit) {
  kit.L.key = 'jungle';
  kit.L.playerStart.set(0, 0, 50);
  kit.L.bounds = { minX: -100, maxX: 100, minZ: -100, maxZ: 100 };
  kit.L.style = {
    paper: [0.955, 0.948, 0.865],
    lines: 1,
    inks: [
      [0.06, 0.3, 0.52],
      [0.86, 0.12, 0.2],
      [0.34, 0.21, 0.1],
      [0.95, 0.55, 0.1],
      [0.1, 0.55, 0.22],
      [0.9, 0.32, 0.55],
    ],
  };

  buildJungleLandmarks(kit);
  buildJungleForest(kit);
  buildJunglePalms(kit);
  populateJungleScatter(kit);
  populateJungleMovableProps(kit);
  populateJungleDetails(kit);
  for (const [x, y, z] of sniperPoints) kit.sniper(x, y, z);
  for (const [x, y, z] of spawnPoints) kit.spawn(x, y, z);
  for (const [x, y, z] of pickupPoints) kit.pickup(x, y, z);
  for (const [x, y, z] of arenaSpawnPoints) kit.L.arenaSpawns.push(new THREE.Vector3(x, y, z));
  return kit.finish();
}
