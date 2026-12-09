import type { MapKit } from './builder.js';
import {
  buildBamboo,
  buildCrate,
  buildNest,
  buildSign,
  buildTotem,
  buildUrn,
} from './jungle-breakables.js';

const urns: readonly (readonly [number, number, number, boolean, number])[] = [
  [-16.5, 6, -16.5, true, 0],
  [16.5, 6, 16.5, true, 0],
  [16.5, 6, -16.5, false, 0],
  [-16.5, 6, 16.5, false, 0.7],
  [-27, 0, -22, false, 0],
  [27, 0, 22, true, 0],
  [22, 0, -27, false, 1.1],
  [-22, 0, 27, false, 0],
  [-14, 0, 3, true, 0],
  [12, 0, -3, false, 0],
  [-83, 0, 80, true, 0],
  [-86, 0, 76, false, 0],
  [-81.4, 2.66, 92.3, false, 0],
  [91, 0, 24, false, 0],
  [80, 0, 36, true, 0],
  [82.5, 5.6, 28.3, false, 0],
  [66, 0, -55.5, false, 0],
  [61, 0, -59, true, 0],
  [19.5, 0, -90.5, false, 0],
  [24.5, 0, -85.5, true, 0],
  [-57, 0, 46, false, 0],
  [-77, 0, -46, false, 2],
  [-6.2, 12.4, 90, false, 0.4],
];

const crates: readonly (readonly [number, number, number, number])[] = [
  [-49, 0, 50, 0.3],
  [-47.6, 0, 52.2, 0],
  [-49, 0, 40, -0.5],
  [-51, 1.2, 44.5, 0],
  [-22, 0, 14, 0],
  [22, 0, -14, 0.4],
  [64, 0, -58, 0],
  [52, 0, 12, 0.8],
  [-58, 0, -40, 0],
  [20, 0, 60, 0],
  [-4.5, 12.4, 86.8, 0.2],
  [70, 30, -92, 0],
  [30, 0, -90, 0.3],
  [-72, 0, 50, 0.7],
  [-70.8, 0, 51.5, 0],
  [-70.8, 1.2, 51, 0],
];

const bamboo: readonly (readonly [number, number, number, number])[] = [
  [-86, -8, 3, 5],
  [-82, 2, 4, 5.5],
  [-88, 10, 3, 4.5],
  [-76, -4, 3, 5],
  [-72, 8, 3, 4.5],
  [-80, -12, 4, 6],
  [-70, -10, 3, 4],
  [-84, 14, 3, 5],
  [-78, 12, 3, 5.5],
  [-30, 70, 3, 4.5],
  [46, 20, 3, 4],
  [-40, 76, 4, 5],
  [54, -28, 3, 4.5],
  [-52, -30, 3, 5],
];

export function populateJungleBreakables(kit: MapKit) {
  for (const [x, y, z, tall, yaw] of urns) buildUrn(kit, [x, y, z], tall, yaw);
  for (const [x, y, z, yaw] of crates) buildCrate(kit, x, y, z, yaw);
  for (const [x, z, stalks, height] of bamboo) buildBamboo(kit, x, z, stalks, height);
  for (const [x, y, z, yaw] of [
    [-26, 34, 0, 0],
    [26, 0, -36, 0.5],
    [-70, 0, 70, -0.6],
    [70, 0, 30, 2],
    [-40, 0, -88, 1],
  ])
    buildTotem(kit, x, y, z, yaw);
  for (const [x, y, z, yaw] of [
    [-8, 0, 52, 0.4],
    [-46, 0, 36, -1],
    [32, 0, -50, 2.2],
    [10, 0, 86, 1.6],
  ])
    buildSign(kit, x, y, z, yaw);
  for (const [x, y, z] of [
    [-41, 6.4, -46],
    [23, 7.4, 26],
    [56, 9.4, 44],
    [-23, 9.4, -14],
    [-51, 5.4, 12],
    [40, 8.4, -6],
    [75, 10.4, -16],
    [-74, 11.4, 44],
  ])
    buildNest(kit, x, y, z);
}
