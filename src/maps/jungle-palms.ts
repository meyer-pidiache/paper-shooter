import * as THREE from 'three';
import { INK } from '../shared/ink.js';
import type { MapKit } from './builder.js';

type Palm = readonly [x: number, z: number, height: number, bend: number, direction: number];

const palms: readonly Palm[] = [
  [33, 18, 9, 0.9, 0.4],
  [52, 4, 11, 1.1, 2.6],
  [19, 46, 8, 0.8, 1.2],
  [3, 62, 10, 1, 4],
  [68, -38, 9, 0.9, 5.2],
  [-24, 88, 10, 1, 0.6],
  [86, 52, 9, 0.9, 3.4],
  [-90, -62, 11, 1.2, 1],
  [-60, 82, 9, 0.8, 2.2],
];

function addPalm(kit: MapKit, [x, z, height, bend, direction]: Palm) {
  const points = Array.from({ length: 8 }, (_, index) => {
    const t = index / 7;
    return new THREE.Vector3(
      x + Math.cos(direction) * bend * 1.6 * t * t,
      t * height,
      z + Math.sin(direction) * bend * 1.6 * t * t,
    );
  });

  for (let i = 0; i < 7; i++) {
    const start = points[i];
    const end = points[i + 1];
    const segment = end.clone().sub(start);
    const length = segment.length();
    const orientation = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      segment.normalize(),
    );
    const trunk = new THREE.CylinderGeometry(
      0.36 - (i + 1) * 0.028,
      0.36 - i * 0.028,
      length + 0.08,
      7,
    );
    trunk.applyQuaternion(orientation);
    trunk.translate(
      (start.x + end.x) / 2,
      (start.y + end.y) / 2,
      (start.z + end.z) / 2,
    );
    kit.addGeo(trunk, INK.BLACK);

    if (i > 0) {
      const joint = new THREE.TorusGeometry(0.38 - i * 0.028, 0.035, 4, 9);
      joint.rotateX(Math.PI / 2).applyQuaternion(orientation);
      joint.translate(start.x, start.y, start.z);
      kit.addGeo(joint, INK.BLACK);
    }
  }

  const root = points[7];
  for (let i = 0; i < 7; i++) {
    const frond = new THREE.BoxGeometry(0.6, 0.12, 4.2);
    frond.translate(0, 0, 1.9);
    frond.rotateX(0.55);
    frond.rotateY((i * Math.PI * 2) / 7 + x * 0.1);
    frond.translate(root.x, root.y + 0.2, root.z);
    kit.addGeo(frond, INK.GREEN);
  }
  for (let i = 0; i < 3; i++)
    kit.sphere(
      root.x + Math.cos(i * 2.1) * 0.35,
      root.y - 0.15,
      root.z + Math.sin(i * 2.1) * 0.35,
      0.24,
      { seg: 6, ink: INK.BLACK },
    );

  kit.collider(
    x + Math.cos(direction) * bend * 0.6,
    0,
    z + Math.sin(direction) * bend * 0.6,
    1,
    height,
    1,
  );
}

export function buildJunglePalms(kit: MapKit) {
  for (const palm of palms) addPalm(kit, palm);
}
