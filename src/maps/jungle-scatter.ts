import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeInkMaterial } from '../presentation/ink/materials.js';
import { INK } from '../shared/ink.js';
import type { MapKit } from './builder.js';

type PropPart = (x: number, y: number, z: number, yaw?: number) => void;
type CylinderOptions = { height?: number; radius?: number; horizontal?: boolean };
type CylinderPart = (
  x: number,
  y: number,
  z: number,
  yaw?: number,
  options?: CylinderOptions,
) => void;

function addProp(
  kit: MapKit,
  position: readonly [x: number, y: number, z: number],
  bounds: readonly [width: number, height: number, depth: number],
  build: (
    box: PropPart,
    cylinder: CylinderPart,
    sphere: PropPart,
    ring: PropPart,
    endRing: PropPart,
  ) => void,
  kind: string,
  mass: number,
  snap: 'cube' | 'yaw' | 'free',
  yaw = 0,
) {
  const [x, y, z] = position;
  const [width, height, depth] = bounds;
  const geometries = new Map<number, THREE.BufferGeometry[]>();
  const group = new THREE.Group();
  const addGeometry = (geometry: THREE.BufferGeometry, ink: number) => {
    let parts = geometries.get(ink);
    if (!parts) {
      parts = [];
      geometries.set(ink, parts);
    }
    parts.push(geometry);
  };

  const box: PropPart = (px, py, pz, yaw = 0) => {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    geometry
      .translate(0, height / 2, 0)
      .rotateY(yaw)
      .translate(px, py - bounds[1] / 2, pz);
    addGeometry(geometry, INK.BLUE);
  };
  const cylinder: CylinderPart = (px, py, pz, partYaw = 0, options = {}) => {
    const horizontal = options.horizontal ?? false;
    const partHeight = horizontal ? width : (options.height ?? height);
    const radius = options.radius ?? (horizontal ? Math.min(height, depth) / 2 : width * 0.3);
    const geometry = new THREE.CylinderGeometry(radius, radius, partHeight, 8);
    if (horizontal) {
      geometry
        .rotateZ(Math.PI / 2)
        .translate(0, height / 2, 0)
        .rotateY(partYaw)
        .translate(px, py - height / 2, pz);
    } else {
      geometry
        .translate(0, partHeight / 2, 0)
        .rotateY(partYaw)
        .translate(px, py - height / 2, pz);
    }
    addGeometry(geometry, INK.ORANGE);
  };
  const sphere: PropPart = (px, py, pz, yaw = 0) => {
    const geometry = new THREE.SphereGeometry(width * 0.32, 8, 6);
    geometry.rotateY(yaw).translate(px, py - bounds[1] / 2, pz);
    addGeometry(geometry, INK.BLACK);
  };
  const ring: PropPart = (px, py, pz, yaw = 0) => {
    const geometry = new THREE.TorusGeometry(width * 0.36, 0.08, 5, 10);
    geometry
      .rotateX(Math.PI / 2)
      .rotateY(yaw)
      .translate(px, py - bounds[1] / 2, pz);
    addGeometry(geometry, INK.BLACK);
  };
  const endRing: PropPart = (px, py, pz) => {
    const radius = Math.min(height, depth) / 2 - 0.04;
    const geometry = new THREE.TorusGeometry(radius, 0.04, 5, 10)
      .rotateY(Math.PI / 2)
      .translate(px, py - height / 2, pz);
    addGeometry(geometry, INK.BLACK);
  };

  build(box, cylinder, sphere, ring, endRing);
  for (const [ink, parts] of geometries) {
    const merged = mergeGeometries(parts, false);
    for (const part of parts) part.dispose();
    if (!merged) throw new Error(`Jungle ${kind} geometry has incompatible attributes`);
    group.add(new THREE.Mesh(merged, makeInkMaterial({ ink })));
  }
  kit.movable(kind, group, x, y, z, width, height, depth, mass, snap, yaw);
}

/** Adds the paper props scattered around the original Jungle layout. */
function addCratesAndBarrels(kit: MapKit) {
  const crates: readonly (readonly [number, number, number, number])[] = [
    [-88, 0, 40, 0],
    [-84, 0, 42, 0],
    [-86, 0, 46, 0.7],
    [-88, 0, 38, 0],
    [-86, 1.3, 42, 0],
    [-42, 0, 46, 0],
    [-42, 0, 42, 0.3],
    [-40, 0, 44, -0.5],
    [35, 0, 12, 0],
    [36, 0, 14, 0],
    [34, 1.3, 12, 0],
    [67, 0, -58, 0.5],
    [70, 0, -56, 0],
    [68, 0, -60, 0],
  ];
  for (const [x, y, z, yaw] of crates) {
    addProp(
      kit,
      [x, y, z],
      [1.3, 1.3, 1.3],
      (box) => {
        box(0, 0, 0);
      },
      'crate',
      1,
      'cube',
      yaw,
    );
  }

  const barrels: readonly (readonly [number, number, number])[] = [
    [-45, 0, 47],
    [-40, 0, 40],
    [68, 0, -64],
    [72, 0, -58],
    [-58, 0, 46],
    [-24, 0, -20],
  ];
  for (const [x, y, z] of barrels)
    addProp(
      kit,
      [x, y, z],
      [0.9, 1.6, 0.9],
      (_box, cylinder, _sphere, ring) => {
        cylinder(0, 0, 0);
        ring(0, 0.3, 0);
        ring(0, 1, 0);
      },
      'barrel',
      1.3,
      'cube',
    );
}

function addNaturalProps(kit: MapKit) {
  const boulders: readonly (readonly [number, number, number])[] = [
    [-90, 0, 20],
    [-75, 0, 40],
    [-60, 0, -48],
    [-50, 0, 65],
    [58, 0, 54],
    [70, 0, 20],
    [40, 0, -78],
    [-30, 0, 86],
  ];
  for (const [x, y, z] of boulders)
    addProp(
      kit,
      [x, y, z],
      [2.2, 1.4, 2.1],
      (_box, _cylinder, sphere) => {
        sphere(0, 0.8, 0);
      },
      'boulder',
      3.2,
      'free',
    );

  const coconuts: readonly (readonly [number, number, number])[] = [
    [-86, 0, 32],
    [-88, 0, 34],
    [-44, 0, 42],
    [-46, 0, 40],
    [66, 0, -65],
    [70, 0, -62],
    [-56, 0, 48],
    [-54, 0, 42],
    [60, 0, 40],
    [24, 0, -80],
    [-20, 0, 82],
    [82, 0, 48],
  ];
  for (const [x, y, z] of coconuts)
    addProp(
      kit,
      [x, y, z],
      [0.55, 0.5, 0.55],
      (_box, _cylinder, sphere) => {
        sphere(0, 0.25, 0);
      },
      'coconut',
      0.25,
      'free',
    );

  const logs: readonly (readonly [number, number, number, number])[] = [
    [-84, 0, 28, 0.3],
    [-52, 0, 54, 1.2],
    [58, 0, 36, 0.5],
    [74, 0, -38, 0.8],
    [-42, 0, -72, 1.4],
    [20, 0, 72, 0],
  ];
  for (const [x, y, z, yaw] of logs)
    addProp(
      kit,
      [x, y, z],
      [3.2, 0.55, 0.7],
      (_box, cylinder, _sphere, _ring, endRing) => {
        cylinder(0, 0, 0, 0, { horizontal: true });
        endRing(-1.56, 0.275, 0);
        endRing(1.56, 0.275, 0);
      },
      'log',
      1.6,
      'yaw',
      yaw,
    );
}

function addRuinsProps(kit: MapKit) {
  const idols: readonly (readonly [number, number, number])[] = [
    [-62, 0, 20],
    [72, 0, 36],
    [36, 0, -66],
    [-30, 0, 66],
  ];
  for (const [x, y, z] of idols)
    addProp(
      kit,
      [x, y, z],
      [1.2, 2, 1.2],
      (box, _cylinder, sphere) => {
        box(0, 0, 0);
        sphere(0, 1.45, 0.42);
      },
      'idol',
      4,
      'cube',
    );

  const skulls: readonly (readonly [number, number, number])[] = [
    [-80, 0, 28],
    [-76, 0, 30],
    [-48, 0, 38],
    [-46, 0, 36],
    [62, 0, -62],
    [64, 0, -60],
    [54, 0, 48],
    [56, 0, 46],
    [-20, 0, 56],
    [30, 0, 72],
    [80, 0, 54],
    [-64, 0, -60],
    [42, 0, -84],
    [-38, 0, -82],
  ];
  for (const [x, y, z] of skulls)
    addProp(
      kit,
      [x, y, z],
      [0.8, 0.65, 0.7],
      (_box, _cylinder, sphere) => {
        sphere(0, 0.32, 0);
      },
      'skull',
      0.3,
      'free',
    );

  const jars: readonly (readonly [number, number, number])[] = [
    [-78, 0, 38],
    [-76, 0, 36],
    [-44, 0, 50],
    [-38, 0, 46],
    [64, 0, -54],
    [72, 0, -52],
    [50, 0, 48],
    [28, 0, -72],
    [-36, 0, 82],
  ];
  for (const [x, y, z] of jars)
    addProp(
      kit,
      [x, y, z],
      [0.75, 1.1, 0.75],
      (_box, cylinder, _sphere, ring) => {
        cylinder(0, 0, 0);
        ring(0, 0.95, 0);
      },
      'jar',
      0.7,
      'cube',
    );
}

function addArtifacts(kit: MapKit) {
  const chests: readonly (readonly [number, number, number])[] = [
    [-60, 0, 36],
    [-36, 0, 52],
    [64, 0, -48],
    [48, 0, 60],
    [30, 0, -78],
  ];
  for (const [x, y, z] of chests)
    addProp(
      kit,
      [x, y, z],
      [1.5, 0.8, 1],
      (box) => {
        box(0, 0, 0);
      },
      'chest',
      2.5,
      'cube',
    );

  const bundles: readonly (readonly [number, number, number])[] = [
    [-68, 0, 42],
    [-40, 0, 58],
    [62, 0, -46],
    [34, 0, 82],
  ];
  for (const [x, y, z] of bundles)
    addProp(
      kit,
      [x, y, z],
      [0.9, 1.1, 0.9],
      (_box, cylinder, _sphere, ring) => {
        cylinder(-0.2, 0, 0);
        cylinder(0.2, 0, 0.1);
        ring(0, 0.45, 0);
      },
      'bundle',
      1.1,
      'yaw',
    );

  const heads: readonly (readonly [number, number, number])[] = [
    [-54, 0, 32],
    [-44, 0, 60],
    [58, 0, -50],
    [70, 0, -70],
    [-28, 0, 74],
    [38, 0, 48],
    [80, 0, 40],
    [-76, 0, -50],
  ];
  for (const [x, y, z] of heads)
    addProp(
      kit,
      [x, y, z],
      [0.9, 1.1, 0.9],
      (_box, _cylinder, sphere) => {
        sphere(0, 0.55, 0);
      },
      'head',
      6,
      'free',
    );

  const gourds: readonly (readonly [number, number, number])[] = [
    [-82, 0, 50],
    [-48, 0, 62],
    [-40, 0, 32],
    [56, 0, -66],
    [72, 0, -30],
    [36, 0, 70],
    [-26, 0, -70],
    [18, 0, 80],
  ];
  for (const [x, y, z] of gourds)
    addProp(
      kit,
      [x, y, z],
      [0.85, 1.2, 0.85],
      (_box, cylinder, sphere) => {
        sphere(0, 0.55, 0);
        cylinder(0, 1, 0, 0, { height: 0.2, radius: 0.12 });
      },
      'gourd',
      0.35,
      'free',
    );
}

export function populateJungleScatter(kit: MapKit) {
  addCratesAndBarrels(kit);
  addNaturalProps(kit);
  addRuinsProps(kit);
  addArtifacts(kit);
}
