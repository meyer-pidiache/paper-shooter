import * as THREE from 'three';
import { INK } from '../shared/ink.js';
import type { MapKit } from './builder.js';
import { buildJungleTerrain } from './jungle-terrain.js';

function addCentralTemple(kit: MapKit) {
  const blue = { ink: INK.BLUE };
  kit.box(0, 0, -11.25, 36, 6, 13.5, blue);
  kit.box(0, 0, 11.25, 36, 6, 13.5, blue);
  kit.box(0, 4.4, 0, 36, 1.6, 9, blue);
  kit.box(0, 6, 0, 26, 5, 26, blue);
  kit.box(0, 11, 0, 17, 5, 17, blue);
  kit.box(0, 16, 0, 9, 4, 9, blue);
  kit.box(0, 20, 0, 5, 3.4, 5, blue);
  kit.box(0, 23.4, 0, 5, 0.6, 5, blue);
  kit.box(0, 24, 0, 1.4, 7, 1.4, blue);
  kit.sphere(0, 31.9, 0, 0.9, { seg: 9, ink: INK.ORANGE });
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI * 2) / 8;
    const ray = new THREE.BoxGeometry(1.4, 0.16, 0.16);
    ray.rotateZ(angle);
    ray.translate(Math.cos(angle) * 1.5, 31.9 + Math.sin(angle) * 1.5, 0);
    kit.addGeo(ray, INK.ORANGE);
  }
  kit.collider(0, 31, 0, 1.8, 1.8, 1.8);
  kit.ring(0, 33.8, 0, 'y');

  kit.stairs(0, 0, 25.5, '-z', 16, 4, { rise: 6 / 16, run: 0.47 });
  kit.stairs(0, 0, -25.5, '+z', 16, 4, { rise: 6 / 16, run: 0.47 });
  kit.stairs(-14.1, 6, -15, '+z', 14, 2.2, { rise: 5 / 14, run: 0.45 });
  kit.stairs(9.5, 11, 8, '-z', 12, 2, { rise: 5 / 12, run: 0.45 });
  kit.stairs(-8, 16, 5.5, '+x', 10, 2, { rise: 4 / 10, run: 0.45 });
  kit.stairs(-4.5, 20, -3.3, '+x', 8, 1.6, { rise: 0.5, run: 0.35 });

  for (const [x, y, z, w, h, d] of [
    [-2.8, 8.4, -13.06, 1.8, 0.7, 0.1],
    [2.8, 8.4, -13.06, 1.8, 0.7, 0.1],
    [0, 6.6, -13.06, 3.8, 0.5, 0.1],
    [0, 7.2, -13.06, 0.7, 1.5, 0.1],
    [-4.2, 9.4, -13.06, 1.2, 0.3, 0.1],
    [4.2, 9.4, -13.06, 1.2, 0.3, 0.1],
  ])
    kit.box(x, y, z, w, h, d, { noCollide: true, ink: INK.BLACK });
  for (const [x, y, z, w, h, d] of [
    [-9, 1, 18.06, 6, 3.6, 0.1],
    [12, 0.5, 18.06, 5, 2.6, 0.1],
    [-18.06, 0.5, -9, 0.1, 4, 4],
    [18.06, 1.5, 8, 0.1, 3.4, 4],
    [13.06, 7, 4, 0.1, 3, 4],
    [-6, 12, -8.56, 4, 3, 0.1],
    [4, 16.5, 4.56, 3, 2.4, 0.1],
  ])
    kit.box(x, y, z, w, h, d, { noCollide: true, ink: INK.GREEN });
  for (const [x, z, height] of [
    [-18.2, 1, 12],
    [18.2, 13, 12],
    [13.2, -13.2, 17],
    [-8.6, 8.6, 21],
  ])
    kit.box(x, 1, z, 0.14, height, 0.14, { noCollide: true, ink: INK.GREEN });

  for (const x of [-11.5, 11.5]) {
    for (const z of [-11.5, 11.5]) {
      kit.cyl(x, 6, z, 0.36, 1.3, { seg: 7, ink: INK.BLACK });
      kit.addGeo(new THREE.CylinderGeometry(0.55, 0.4, 0.3, 8).translate(x, 7.4, z), INK.BLACK);
      kit.sphere(x, 8.2, z, 0.9, { seg: 6, ink: INK.ORANGE });
    }
  }
  for (const x of [-24, 24]) {
    for (const z of [-24, 24]) {
      kit.cyl(x, 0, z, 1.1, 13, { seg: 8, ink: INK.BLUE });
      kit.box(x, 13, z, 2.8, 0.5, 2.8, { ink: INK.BLUE });
      const ring = new THREE.TorusGeometry(1.3, 0.12, 5, 10);
      ring.rotateX(Math.PI / 2);
      ring.translate(x, 4, z);
      kit.addGeo(ring, INK.BLACK);
    }
  }
  for (const [x, z, w, d] of [
    [-22, -8, 5, 0.8],
    [22, 8, 5, 0.8],
    [-8, -22, 0.8, 5],
    [8, 22, 0.8, 5],
  ])
    kit.box(x, 0, z, w, 1.1, d, { ink: INK.BLUE });
  for (let i = 0; i < 10; i++)
    kit.box(i % 2 ? 0.9 : -0.9, 0, 27 + i * 2.4, 1.3, 0.12, 1.3, {
      noCollide: true,
      ink: INK.BLUE,
    });
}

function addRuinedSanctuary(kit: MapKit) {
  const blue = { ink: INK.BLUE };
  kit.box(52, 0, -66, 6, 21, 26, blue);
  kit.box(75.5, 0, -66, 7, 21, 26, blue);
  kit.box(63.5, 0, -70, 17, 21, 18, blue);
  kit.box(63.5, 3.6, -57, 17, 17.4, 8, blue);
  kit.box(70, 21, -70, 16, 4, 16, blue);
  kit.box(62, 25, -74, 5, 2, 5, blue);
  kit.box(64, 0, -87.5, 44, 30, 17, blue);
  kit.stairs(66, 25, -73, '-z', 12, 3, { rise: 5 / 12, run: 0.5 });
  kit.ring(64, 33, -88, 'y');

  for (let i = 0; i < 7; i++) {
    const angle = (i * Math.PI * 2) / 7;
    kit.sphere(62 + Math.cos(angle) * 4, -0.1, -48 + Math.sin(angle) * 2.5, 0.7 + (i % 2) * 0.3, {
      seg: 7,
      ink: INK.BLUE,
    });
  }
  kit.box(63.5, 0, -56, 3, 0.4, 3, { noCollide: true, ink: INK.BLACK });
  for (const [x, z, height] of [
    [50, -52, 4],
    [78, -52, 5],
  ])
    kit.box(x, 0, z, 2, height, 2, blue);
  for (const [x, y, z, w, h, d] of [
    [48.94, 4, -60, 0.1, 6, 8],
    [79.06, 6, -62, 0.1, 5, 6],
    [44, 12, -78.94, 10, 8, 0.1],
    [80, 20, -78.94, 8, 6, 0.1],
  ])
    kit.box(x, y, z, w, h, d, { noCollide: true, ink: INK.GREEN });
}

function addWaterfallCave(kit: MapKit) {
  kit.box(-53, 0, 0, 3, 7.5, 12, { ink: INK.BLACK });
  kit.box(-48.5, 0, -5, 6, 4.5, 2, { ink: INK.BLACK });
  kit.box(-48.5, 0, 5, 6, 4.5, 2, { ink: INK.BLACK });
  kit.box(-54.5, -6, 0, 9, 0.7, 12, { ink: INK.GREEN });
  kit.box(-51.5, 5.2, -2, 4, 2.4, 7, { ink: INK.BLACK });
  kit.stairs(-48.5, 0, 11.4, '-z', 14, 2.4, { rise: 0.37, run: 0.38, ink: INK.BLACK });
  kit.box(-45.4, 0.1, -2, 0.2, 7.5, 3.2, { noCollide: true, ink: INK.BLUE });
  kit.box(-44, 0, -2, 3.4, 0.06, 4.4, { noCollide: true, ink: INK.BLUE });
  kit.ring(-44, 8.8, 0, 'y');
}

function addOutlyingStructures(kit: MapKit) {
  kit.box(-30, 34.2, -14, 7.5, 0.4, 7.5, { ink: INK.ORANGE });
  kit.rail(-33.75, -17.75, -26.25, -17.75, 34.6, { ink: INK.BLACK });
  kit.rail(-33.75, -10.25, -26.25, -10.25, 34.6, { ink: INK.BLACK });
  kit.rail(-33.75, -17.75, -33.75, -10.25, 34.6, { ink: INK.BLACK });
  kit.box(-28.6, 34.6, -14, 3.6, 2.8, 3.6, { ink: INK.ORANGE });
  kit.box(-28.6, 37.4, -14, 4.4, 0.3, 4.4, { ink: INK.GREEN });
  kit.box(-28.6, 34.6, -12.15, 1.2, 2.2, 0.1, { noCollide: true, ink: INK.BLACK });
  kit.ring(-30, 39, -14, 'y');

  kit.box(48, 30.2, -44, 5, 0.4, 5, { ink: INK.ORANGE });
  kit.rail(45.5, -46.5, 50.5, -46.5, 30.6, { ink: INK.BLACK });
  kit.rail(50.5, -46.5, 50.5, -41.5, 30.6, { ink: INK.BLACK });
  kit.rail(45.5, -41.5, 50.5, -41.5, 30.6, { ink: INK.BLACK });

  kit.box(-40, 0.75, 62, 4.8, 1.4, 2.3, { ink: INK.BLUE });
  kit.box(-41, 2.15, 62, 2.4, 1.1, 2.1, { ink: INK.BLUE });
  kit.box(-38.2, 2.15, 62, 1.4, 0.15, 2.1, { noCollide: true, ink: INK.BLACK });
  for (const [x, z] of [
    [-41.6, 63.3],
    [-38.4, 63.3],
    [-41.6, 60.7],
    [-38.4, 60.7],
  ])
    kit.cyl(x, 0.35, z, 0.55, 0.4, { seg: 10, ink: INK.BLACK });

  kit.box(-84, 0, 74, 9, 3.4, 1.2, { ink: INK.BLUE });
  kit.box(-89, 0, 82, 1.2, 4.8, 12, { ink: INK.BLUE });
  kit.box(-76, 0, 88, 1.2, 2.8, 8, { ink: INK.BLUE });
  kit.cyl(-80, 0, 78, 0.9, 5.5, { seg: 8, ink: INK.BLUE });
  kit.cyl(-74, 0, 80, 0.9, 3, { seg: 8, ink: INK.BLUE });
  kit.addGeo(new THREE.CylinderGeometry(1.1, 1.1, 0.4, 8).translate(-80, 5.6, 78), INK.BLUE);
  kit.stairs(-86, 0, 91.5, '+x', 7, 2.5, { rise: 0.38, run: 0.5 });
  kit.box(-80.25, 0, 91.5, 4.5, 2.66, 3, { ink: INK.BLUE });
  kit.box(84, 0, 30, 10, 3, 10, { ink: INK.BLUE });
  kit.box(84, 3, 30, 6, 2.6, 6, { ink: INK.BLUE });
  kit.stairs(84, 0, 38.6, '-z', 8, 3, { rise: 3 / 8, run: 0.45 });
  kit.box(22, 0, -88, 13, 11, 2.6, { ink: INK.BLUE });
  kit.box(22, 11, -88, 13, 1.8, 2.6, { ink: INK.BLUE });
  kit.ring(22, 14.6, -88, 'y');

  kit.box(-6, 12, 88, 5.4, 0.4, 5.4, { ink: INK.ORANGE });
  for (const [x, z] of [
    [-8, 86],
    [-4, 86],
    [-8, 90],
    [-4, 90],
  ])
    kit.cyl(x, 0, z, 0.2, 12.4, { noCollide: true, seg: 6, ink: INK.BLACK });
  const shrine = new THREE.ConeGeometry(4.4, 3.2, 7);
  shrine.translate(-6, 17.6, 88);
  kit.addGeo(shrine, INK.ORANGE);
  kit.ring(-6, 20.2, 88, 'y');
  kit.stairs(-9.4, 0, 95, '-z', 24, 1.8, { rise: 0.5, run: 0.3 });
}

function addDistantScenery(kit: MapKit) {
  for (const [x, z, radius, height] of [
    [170, -210, 60, 55],
    [-210, -140, 50, 42],
    [220, 90, 70, 60],
    [-70, 240, 80, 50],
  ]) {
    const peak = new THREE.ConeGeometry(radius, height, 6);
    peak.translate(x, height / 2, z);
    kit.addGeo(peak, INK.BLUE);
  }
  for (const [x, y, z, scale] of [
    [80, 90, -200, 1.1],
    [-50, 98, -220, 1.3],
    [180, 80, -70, 0.9],
    [-190, 84, 60, 1.1],
    [50, 94, 210, 1.2],
  ]) {
    for (let i = 0; i < 6; i++)
      kit.sphere(
        x + (i - 2.5) * 5 * scale,
        y + Math.sin(i * 1.7) * 2.5 * scale,
        z,
        (4 + (i % 3)) * scale,
        { seg: 9, ink: INK.GREEN },
      );
  }
}

export function buildJungleLandmarks(kit: MapKit) {
  buildJungleTerrain(kit);
  addCentralTemple(kit);
  addRuinedSanctuary(kit);
  addWaterfallCave(kit);
  addOutlyingStructures(kit);
  addDistantScenery(kit);
}
