import * as THREE from 'three';
import { INK } from '../shared/ink.js';
import type { MapKit } from './builder.js';
import { populateJungleDetails } from './jungle-props.js';

const MAP_EXTENT = 64;
const CANOPY_Y = 10.6;
const PASS_COORDS = [-39, -13, 13, 39] as const;

function buildPerimeter(kit: MapKit, arena: boolean) {
  const P = MAP_EXTENT;
  kit.box(0, -1, 0, 2 * P + 12, 1, 2 * P + 12, { ink: INK.GREEN });
  const cliffs = [-52, -26, 0, 26, 52];
  for (const offset of cliffs) {
    const edges: readonly [number, number, number, number][] = [
      [offset, -P, 16, 8],
      [offset, P, 16, 8],
      [-P, offset, 8, 16],
      [P, offset, 8, 16],
    ];
    for (const [x, z, w, d] of edges) {
      kit.box(x, 0, z, w, 10, d, { ink: INK.BLACK });
      kit.box(x, 10, z, w * 0.8, 5, d * 0.8, { ink: INK.GREEN, noNav: true });
      if (!arena) kit.collider(x, 15, z, w, 40, d, { noNav: true, noGrapple: true });
    }
  }
  for (const c of PASS_COORDS) {
    kit.spawn(c, 0, -P + 6);
    kit.spawn(c, 0, P - 6);
    kit.spawn(-P + 6, 0, c);
    kit.spawn(P - 6, 0, c);
  }
  kit.collider(0, 64, 0, 2 * P + 40, 6, 2 * P + 40, { noNav: true, noGrapple: true });
}

function buildCentralTemple(kit: MapKit) {
  for (const sx of [-6, 6]) {
    for (const sz of [-6, 6]) {
      kit.box(sx, 0, sz, 8, 3.2, 8, { ink: INK.BLACK });
    }
  }
  kit.slab(-10, -10, 10, 10, 3.6, 0.4, { ink: INK.AMBER });
  kit.stairs(15.4, 0, 0, '-x', 12, 3.4, { rise: 0.3, run: 0.45, ink: INK.AMBER });
  kit.stairs(-15.4, 0, 0, '+x', 12, 3.4, { rise: 0.3, run: 0.45, ink: INK.AMBER });

  kit.box(0, 3.6, 0, 12, 3.6, 12, { ink: INK.BLUE });
  kit.stairs(0, 3.6, -10, '+z', 10, 3.2, { rise: 0.36, run: 0.4, ink: INK.AMBER });
  kit.stairs(0, 3.6, 10, '-z', 10, 3.2, { rise: 0.36, run: 0.4, ink: INK.AMBER });

  for (const px of [-2.6, 2.6]) {
    for (const pz of [-2.6, 2.6]) {
      kit.box(px, 7.2, pz, 0.6, 4.0, 0.6, { ink: INK.ORANGE });
    }
  }
  kit.slab(-3.4, -3.4, 3.4, 3.4, 11.8, 0.6, { ink: INK.ORANGE });
  kit.box(0, 11.8, 0, 1.2, 3.0, 1.2, { ink: INK.AMBER });
  kit.sphere(0, 15.6, 0, 0.9, { ink: INK.ORANGE });
  kit.ring(0, 17.4, 0, 'y');
}

function buildStreamAndBridge(kit: MapKit) {
  kit.box(0, 0, -20, 84, 0.05, 5.2, { noCollide: true, ink: INK.BLUE });
  kit.box(0, 0, -22.7, 84, 0.08, 0.5, { noCollide: true, ink: INK.GREEN });
  kit.box(0, 0, -17.3, 84, 0.08, 0.5, { noCollide: true, ink: INK.GREEN });

  kit.stairs(0, 0, -16.4, '-z', 4, 3.6, { rise: 0.35, run: 0.45, ink: INK.AMBER });
  kit.box(0, 1.0, -20, 3.6, 0.4, 3.6, { ink: INK.AMBER });
  kit.stairs(0, 0, -23.6, '+z', 4, 3.6, { rise: 0.35, run: 0.45, ink: INK.AMBER });
  kit.rail(-1.7, -21.6, -1.7, -18.4, 1.4, { ink: INK.AMBER });
  kit.rail(1.7, -21.6, 1.7, -18.4, 1.4, { ink: INK.AMBER });

  for (const x of [-40, -14, 14, 40]) {
    kit.box(x, 0, -20, 2.2, 0.35, 2.2, { ink: INK.BLACK });
  }
}

function buildCanopyTree(kit: MapKit, x: number, z: number) {
  kit.cyl(x, 0, z, 1.4, CANOPY_Y - 0.6, { ink: INK.AMBER });
  for (const [dx, dz] of [
    [-1.6, 0],
    [1.6, 0],
    [0, -1.6],
    [0, 1.6],
  ]) {
    kit.box(x + dx, 0, z + dz, 0.8, 1.8, 0.8, { ink: INK.AMBER, noNav: true });
  }
  kit.box(x, CANOPY_Y - 0.6, z, 10, 0.6, 10, { ink: INK.GREEN });
  kit.box(x, CANOPY_Y + 3.4, z, 7.5, 0.5, 7.5, { ink: INK.GREEN, noCollide: true });
  kit.ring(x, CANOPY_Y + 2.4, z, 'y');
}

function buildCanopyNetwork(kit: MapKit) {
  for (const x of [-28, 28]) {
    for (const z of [-32, 0, 30]) buildCanopyTree(kit, x, z);
    kit.box(x, CANOPY_Y - 0.35, -16, 2.6, 0.35, 22, { ink: INK.AMBER });
    kit.rail(x - 1.2, -27, x - 1.2, -5, CANOPY_Y, { ink: INK.AMBER });
    kit.rail(x + 1.2, -27, x + 1.2, -5, CANOPY_Y, { ink: INK.AMBER });
    kit.ring(x, CANOPY_Y - 2.2, -16, 'y');

    kit.box(x, CANOPY_Y - 0.35, 15, 2.6, 0.35, 20, { ink: INK.AMBER });
    kit.rail(x - 1.2, 5, x - 1.2, 25, CANOPY_Y, { ink: INK.AMBER });
    kit.rail(x + 1.2, 5, x + 1.2, 25, CANOPY_Y, { ink: INK.AMBER });
  }
  kit.box(0, CANOPY_Y - 0.6, -32, 6, 0.6, 6, { ink: INK.GREEN });
  for (const sx of [-13, 13]) {
    kit.box(sx, CANOPY_Y - 0.35, -32, 20, 0.35, 2.6, { ink: INK.AMBER });
    kit.rail(sx - 10, -33.2, sx + 10, -33.2, CANOPY_Y, { ink: INK.AMBER });
    kit.rail(sx - 10, -30.8, sx + 10, -30.8, CANOPY_Y, { ink: INK.AMBER });
  }
  kit.ring(0, CANOPY_Y - 2.2, -32, 'y');
}

function buildLandmarks(kit: MapKit) {
  // North watchtower + stairs linking ground -> tower -> north canopy hub
  for (const wx of [-2.2, 2.2]) {
    for (const wz of [-49.2, -44.8]) kit.box(wx, 0, wz, 0.5, 8, 0.5, { ink: INK.AMBER });
  }
  kit.box(0, 7.6, -47, 6, 0.4, 6, { ink: INK.AMBER });
  kit.box(0, 12.0, -47, 6.4, 0.4, 6.4, { ink: INK.GREEN, noNav: true });
  kit.stairs(-12.12, 0, -47, '+x', 24, 2.4, { rise: 0.333, run: 0.38, ink: INK.AMBER });
  kit.stairs(0, 8.0, -44, '+z', 8, 2.8, { rise: 0.325, run: 0.45, ink: INK.AMBER });
  kit.box(0, 10.25, -37.7, 2.8, 0.35, 5.4, { ink: INK.AMBER });

  // West waterfall cliff & cave alcove
  kit.box(-53, 0, 0, 3, 7.5, 12, { ink: INK.BLACK });
  kit.box(-48.5, 0, -5, 6, 4.5, 2, { ink: INK.BLACK });
  kit.box(-48.5, 0, 5, 6, 4.5, 2, { ink: INK.BLACK });
  kit.slab(-54.5, -6, -45.5, 6, 5.2, 0.7, { ink: INK.GREEN });
  kit.box(-51.5, 5.2, -2, 4, 2.4, 7, { ink: INK.BLACK });
  kit.stairs(-48.5, 0, 11.4, '-z', 14, 2.4, { rise: 0.37, run: 0.38, ink: INK.BLACK });
  kit.box(-45.4, 0.1, -2, 0.2, 7.5, 3.2, { noCollide: true, ink: INK.BLUE });
  kit.box(-44, 0, -2, 3.4, 0.06, 4.4, { noCollide: true, ink: INK.BLUE });
  kit.ring(-44, 8.8, 0, 'y');

  // East ruined sanctum
  kit.box(49, 0, 0, 10, 1.2, 12, { ink: INK.AMBER });
  kit.stairs(42.2, 0, 0, '+x', 4, 3.2, { rise: 0.3, run: 0.45, ink: INK.AMBER });
  for (const rx of [46, 52]) {
    for (const rz of [-4.5, 4.5]) kit.cyl(rx, 1.2, rz, 0.45, 4.0, { ink: INK.BLACK });
  }
  kit.box(46, 5.2, 0, 1.0, 0.7, 10, { ink: INK.BLACK, noNav: true });
  kit.ring(48, 8.6, 0, 'y');

  // South expedition camp
  for (const tx of [-14, 14]) {
    kit.box(tx, 0, 44, 5, 0.2, 6, { ink: INK.AMBER });
    kit.box(tx - 2.3, 0.2, 44, 0.25, 2.6, 5.8, { ink: INK.ORANGE, noNav: true });
    kit.box(tx + 2.3, 0.2, 44, 0.25, 2.6, 5.8, { ink: INK.ORANGE, noNav: true });
    kit.box(tx, 2.8, 44, 4.9, 0.25, 5.8, { ink: INK.BLUE, noNav: true });
  }
  kit.cyl(0, 0, 44, 1.1, 0.35, { ink: INK.BLACK });
  kit.addGeo(new THREE.ConeGeometry(0.65, 1.2, 6).translate(0, 0.9, 44), INK.ORANGE);
}

function addBackdropAndPoints(kit: MapKit) {
  for (const [x, y, z] of [
    [0, 11.8, 0],
    [0, 8.0, -47],
    [-28, CANOPY_Y, -32],
    [28, CANOPY_Y, -32],
    [-28, CANOPY_Y, 30],
    [28, CANOPY_Y, 30],
    [-51.5, 7.6, -2],
  ]) {
    kit.sniper(x, y, z);
  }
  for (const [x, y, z] of [
    [-7, 3.6, -7],
    [0, 7.2, 0],
    [0, CANOPY_Y, -32],
    [-28, CANOPY_Y, 0],
    [28, CANOPY_Y, 0],
    [-49, 0, 0],
    [49, 1.2, 0],
    [0, 1.4, -20],
    [0, 0, 36],
    [-20, 0, 14],
    [20, 0, 14],
    [-20, 0, -10],
    [20, 0, -10],
  ]) {
    kit.pickup(x, y, z);
  }
  for (const [x, y, z] of [
    [0, 7.2, 4],
    [-7, 3.6, 7],
    [0, 8.0, -47],
    [-28, CANOPY_Y, -32],
    [28, CANOPY_Y, -32],
    [-28, CANOPY_Y, 30],
    [28, CANOPY_Y, 30],
    [-48, 5.2, 2],
    [49, 1.2, 0],
    [-40, 0, -40],
    [40, 0, -40],
    [-40, 0, 40],
    [40, 0, 40],
    [0, 0, 32],
  ]) {
    kit.L.arenaSpawns.push(new THREE.Vector3(x, y, z));
  }
  // Distant misty mountain ridges outside the clearing
  for (const [x, z, w, h] of [
    [-110, -145, 70, 38],
    [80, -155, 85, 44],
    [-145, 40, 60, 32],
    [145, 50, 65, 34],
  ]) {
    kit.addGeo(new THREE.ConeGeometry(w * 0.55, h, 5).translate(x, h / 2, z), INK.GREEN);
  }
}

/** Builds the original Paper Jungle level for solo and arena modes. */
export function buildJungle(kit: MapKit, arena = false) {
  kit.L.key = 'jungle';
  kit.L.playerStart.set(0, 0, 22);
  kit.L.bounds = { minX: -MAP_EXTENT, maxX: MAP_EXTENT, minZ: -MAP_EXTENT, maxZ: MAP_EXTENT };
  buildPerimeter(kit, arena);
  buildCentralTemple(kit);
  buildStreamAndBridge(kit);
  buildCanopyNetwork(kit);
  buildLandmarks(kit);
  populateJungleDetails(kit);
  addBackdropAndPoints(kit);
  return kit.finish();
}
