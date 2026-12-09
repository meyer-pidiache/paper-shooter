import * as THREE from 'three';
import type { ColliderData } from '../engine/physics.js';
import { INK } from '../shared/ink.js';
import type { MapKit } from './builder.js';
import { canopyTrees } from './jungle-canopy-layout.js';
import { trees, type Tree } from './jungle-forest.js';

type Point = readonly [x: number, z: number];

function addTrunk(kit: MapKit, tree: Tree) {
  const { x, z, canopyY, radius, trunkRadius } = tree;
  const height = canopyY - radius * 0.15;
  const trunk = new THREE.CylinderGeometry(trunkRadius * 0.72, trunkRadius * 1.15, height, 9);
  trunk.translate(x, height / 2, z);
  kit.addGeo(trunk, INK.BLACK);
  kit.collider(x, 0, z, trunkRadius * 1.7, height, trunkRadius * 1.7);
}

function addRoots(kit: MapKit, tree: Tree) {
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI * 2) / 4 + (tree.x + tree.z) * 0.13;
    const root = new THREE.CylinderGeometry(
      tree.trunkRadius * 0.32,
      tree.trunkRadius * 0.5,
      tree.trunkRadius * 1.6,
      6,
    );
    root.rotateZ(-1.15).rotateY(-angle);
    root.translate(
      tree.x + Math.cos(angle) * tree.trunkRadius * 0.95,
      tree.trunkRadius * 0.55,
      tree.z + Math.sin(angle) * tree.trunkRadius * 0.95,
    );
    kit.addGeo(root, INK.BLACK);
    kit.collider(
      tree.x + Math.cos(angle) * (tree.trunkRadius + 0.4),
      0,
      tree.z + Math.sin(angle) * (tree.trunkRadius + 0.4),
      1.1,
      0.9,
      1.1,
    );
  }
}

function addCanopy(kit: MapKit, tree: Tree) {
  const count = 5 + Math.floor(tree.radius / 2.5);
  for (let i = 0; i < count; i++) {
    const angle = (i * Math.PI * 2) / count + 0.4 + tree.x * 0.01;
    const offset = i === 0 ? 0 : tree.radius * 0.55;
    const radius = tree.radius * (i === 0 ? 0.72 : 0.42 + ((i * 7) % 4) * 0.05);
    const canopy = new THREE.SphereGeometry(radius, 10, 7);
    canopy.scale(1, 0.42, 1);
    canopy.translate(
      tree.x + Math.cos(angle) * offset,
      tree.canopyY - 1.1 + ((i * 3) % 3) * 0.2,
      tree.z + Math.sin(angle) * offset,
    );
    kit.addGeo(canopy, INK.GREEN);
  }
  kit.box(tree.x, tree.canopyY - 0.3, tree.z, tree.radius * 1.36, 0.5, tree.radius * 1.36, {
    ink: INK.GREEN,
  });
}

function addBranches(kit: MapKit, tree: Tree) {
  for (const [direction, y, length] of tree.branches ?? []) {
    const dx = direction === '+x' ? 1 : direction === '-x' ? -1 : 0;
    const dz = direction === '+z' ? 1 : direction === '-z' ? -1 : 0;
    const reach = tree.trunkRadius + length - 0.3;
    kit.box(
      tree.x + dx * (reach - length / 2),
      y,
      tree.z + dz * (reach - length / 2),
      dx ? length : 0.75,
      0.7,
      dz ? length : 0.75,
      { ink: INK.BLACK },
    );
    const leaves = new THREE.SphereGeometry(length * 0.32, 8, 6);
    leaves.scale(1, 0.55, 1);
    leaves.translate(tree.x + dx * reach, y + 1, tree.z + dz * reach);
    kit.addGeo(leaves, INK.GREEN);
  }
}

function addVines(kit: MapKit, tree: Tree) {
  for (const [angle, length] of tree.vines ?? []) {
    kit.box(
      tree.x + Math.cos(angle) * tree.radius * 0.85,
      tree.canopyY - length,
      tree.z + Math.sin(angle) * tree.radius * 0.85,
      0.14,
      length,
      0.14,
      { noCollide: true, ink: INK.GREEN },
    );
  }
}

function addFruit(kit: MapKit, tree: Tree) {
  for (let i = 0; i < (tree.fruit ?? 0); i++) {
    const angle = i * 2.4 + tree.z * 0.02;
    kit.sphere(
      tree.x + Math.cos(angle) * tree.radius * 0.7,
      tree.canopyY - 1.4 - (i % 2) * 0.7,
      tree.z + Math.sin(angle) * tree.radius * 0.7,
      0.32,
      { seg: 7, ink: i % 3 ? INK.ORANGE : INK.PINK },
    );
  }
}

function addTree(kit: MapKit, tree: Tree) {
  addTrunk(kit, tree);
  addRoots(kit, tree);
  addCanopy(kit, tree);
  addBranches(kit, tree);
  addVines(kit, tree);
  addFruit(kit, tree);
}

function addOrientedBox(
  kit: MapKit,
  x: number,
  z: number,
  centerY: number,
  width: number,
  height: number,
  depth: number,
  yaw: number,
  ink: number,
  colliderData?: ColliderData,
) {
  const geometry = new THREE.BoxGeometry(width, height, depth)
    .rotateY(yaw)
    .translate(x, centerY, z);
  kit.addGeo(geometry, ink);
  if (!colliderData) return;

  const xExtent = (Math.abs(Math.cos(yaw)) * width) / 2 + (Math.abs(Math.sin(yaw)) * depth) / 2;
  const zExtent = (Math.abs(Math.sin(yaw)) * width) / 2 + (Math.abs(Math.cos(yaw)) * depth) / 2;
  kit.world.addBox(
    { x: x - xExtent, y: centerY - height / 2, z: z - zExtent },
    { x: x + xExtent, y: centerY + height / 2, z: z + zExtent },
    colliderData,
  );
}

function addDiagonalCanopyBridge(kit: MapKit, start: Point, end: Point, y: number) {
  const [x1, z1] = start;
  const [x2, z2] = end;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz);
  const yaw = Math.atan2(dx, dz);
  const nx = -dz / length;
  const nz = dx / length;
  const deckSegments = Math.ceil(length / 1.8);
  const segmentLength = length / deckSegments + 0.08;

  for (let i = 0; i < deckSegments; i++) {
    const t = (i + 0.5) / deckSegments;
    addOrientedBox(
      kit,
      x1 + dx * t,
      z1 + dz * t,
      y - 0.125,
      2.4,
      0.25,
      segmentLength,
      yaw,
      INK.ORANGE,
      { tag: 'canopy-bridge' },
    );
  }

  const plankCount = Math.ceil(length);
  const plankLength = (length / plankCount) * 0.8;
  for (let i = 0; i <= plankCount; i++) {
    const t = i / plankCount;
    addOrientedBox(
      kit,
      x1 + dx * t,
      z1 + dz * t,
      y + 0.015,
      2.2,
      0.03,
      plankLength,
      yaw,
      INK.BLACK,
    );
  }

  for (const side of [-1, 1]) {
    const offsetX = nx * side * 1.2;
    const offsetZ = nz * side * 1.2;
    const railLength = length + 0.1;
    const railSegments = Math.ceil(railLength / 1.8);
    const railSegmentLength = railLength / railSegments + 0.08;
    addOrientedBox(
      kit,
      (x1 + x2) / 2 + offsetX,
      (z1 + z2) / 2 + offsetZ,
      y + 0.9,
      0.12,
      0.12,
      railLength,
      yaw,
      INK.BLACK,
    );
    for (let i = 0; i < railSegments; i++) {
      const t = (i + 0.5) / railSegments;
      addOrientedBox(
        kit,
        x1 + dx * t + offsetX,
        z1 + dz * t + offsetZ,
        y + 0.5,
        0.12,
        1,
        railSegmentLength,
        yaw,
        INK.BLACK,
        { noNav: true, noShoot: true },
      );
    }
    const postCount = Math.ceil(length / 2);
    for (let i = 0; i <= postCount; i++) {
      const t = i / postCount;
      addOrientedBox(
        kit,
        x1 + dx * t + offsetX,
        z1 + dz * t + offsetZ,
        y + 0.45,
        0.1,
        0.9,
        0.1,
        yaw,
        INK.BLACK,
      );
    }
  }

  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;
  kit.ring(cx, y - 1.4, cz, 'y');
  if (length > 36) {
    for (const t of [0.25, 0.75]) kit.ring(x1 + dx * t, y - 1.4, z1 + dz * t, 'y');
  }
}

function addCanopyBridge(kit: MapKit, start: Point, end: Point, y: number) {
  const [x1, z1] = start;
  const [x2, z2] = end;
  if (Math.abs(x2 - x1) > 1e-4 && Math.abs(z2 - z1) > 1e-4) {
    addDiagonalCanopyBridge(kit, start, end, y);
    return;
  }
  const alongX = Math.abs(x2 - x1) > Math.abs(z2 - z1);
  const length = Math.hypot(x2 - x1, z2 - z1);
  const cx = (x1 + x2) / 2;
  const cz = (z1 + z2) / 2;
  kit.box(cx, y - 0.25, cz, alongX ? length : 2.4, 0.25, alongX ? 2.4 : length, {
    ink: INK.ORANGE,
  });
  for (let i = 0; i <= Math.floor(length); i++) {
    const t = i / length;
    kit.box(
      x1 + (x2 - x1) * t,
      y,
      z1 + (z2 - z1) * t,
      alongX ? 0.08 : 2.2,
      0.03,
      alongX ? 2.2 : 0.08,
      { noCollide: true, ink: INK.BLACK },
    );
  }
  if (alongX) {
    kit.rail(x1, cz - 1.2, x2, cz - 1.2, y, { ink: INK.BLACK });
    kit.rail(x1, cz + 1.2, x2, cz + 1.2, y, { ink: INK.BLACK });
  } else {
    kit.rail(cx - 1.2, z1, cx - 1.2, z2, y, { ink: INK.BLACK });
    kit.rail(cx + 1.2, z1, cx + 1.2, z2, y, { ink: INK.BLACK });
  }
  kit.ring(cx, y - 1.4, cz, 'y');
  if (length > 36) {
    for (const t of [0.25, 0.75]) kit.ring(x1 + (x2 - x1) * t, y - 1.4, z1 + (z2 - z1) * t, 'y');
  }
}

export function buildJungleForest(kit: MapKit) {
  for (const tree of [...trees, ...canopyTrees]) addTree(kit, tree);
  addCanopyBridge(kit, [-41.5, -46], [-17.8, -46], 22.2);
  addCanopyBridge(kit, [18, -24.9], [18, 21.6], 28.2);
  addCanopyBridge(kit, [-23.2, 54], [27.9, 54], 25.2);
  addCanopyBridge(kit, [-64.2, -80], [-23.2, -82], 40.2);
  addCanopyBridge(kit, [33.2, 82], [69.8, 72], 42.2);
}
