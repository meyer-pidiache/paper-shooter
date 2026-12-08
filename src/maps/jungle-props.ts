import * as THREE from 'three';
import { makeInkMaterial } from '../presentation/ink/materials.js';
import { TAU } from '../engine/math.js';
import { INK } from '../shared/ink.js';
import type { MapKit } from './builder.js';
import type { MapBreakable } from './map-contracts.js';

interface BreakableSpec {
  kind: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  hp: number;
  ink: number;
  build: (group: THREE.Group) => void;
}

function addBreakable(kit: MapKit, spec: BreakableSpec): MapBreakable {
  const group = new THREE.Group();
  spec.build(group);
  group.position.set(spec.x, spec.y, spec.z);
  kit.scene.add(group);
  kit.L.meshes.push(group);
  const box = kit.collider(spec.x, spec.y, spec.z, spec.w, spec.h, spec.d, { noNav: true });
  const br: MapBreakable = {
    id: kit.L.breakables.length,
    kind: spec.kind,
    group,
    hp: spec.hp,
    pos: new THREE.Vector3(spec.x, spec.y + spec.h / 2, spec.z),
    alive: true,
    ink: spec.ink,
    box,
  };
  box.data.breakable = br;
  kit.L.breakables.push(br);
  return br;
}

function part(geo: THREE.BufferGeometry, ink: number) {
  return new THREE.Mesh(geo, makeInkMaterial({ ink }));
}

function buildUrn(kit: MapKit, x: number, z: number, tall = false) {
  const r = tall ? 0.44 : 0.36;
  const h = tall ? 1.15 : 0.85;
  return addBreakable(kit, {
    kind: 'urn',
    x,
    y: 0,
    z,
    w: r * 2.2,
    h,
    d: r * 2.2,
    hp: 1,
    ink: INK.ORANGE,
    build: (group) => {
      group.add(
        part(new THREE.CylinderGeometry(r * 0.72, r, h, 9).translate(0, h / 2, 0), INK.ORANGE),
      );
      group.add(
        part(
          new THREE.TorusGeometry(r * 0.7, 0.05, 5, 12).rotateX(Math.PI / 2).translate(0, h, 0),
          INK.BLACK,
        ),
      );
      group.add(
        part(
          new THREE.TorusGeometry(r * 0.94, 0.04, 4, 12)
            .rotateX(Math.PI / 2)
            .translate(0, h * 0.5, 0),
          INK.GREEN,
        ),
      );
    },
  });
}

function buildCrate(kit: MapKit, x: number, z: number) {
  return addBreakable(kit, {
    kind: 'crate',
    x,
    y: 0,
    z,
    w: 1.1,
    h: 1.1,
    d: 1.1,
    hp: 30,
    ink: INK.BLUE,
    build: (group) => {
      group.add(part(new THREE.BoxGeometry(1.1, 1.1, 1.1).translate(0, 0.55, 0), INK.BLUE));
      for (const side of [-1, 1]) {
        group.add(
          part(
            new THREE.BoxGeometry(1.14, 0.12, 0.12).translate(0, 0.55 + side * 0.34, 0.56),
            INK.BLACK,
          ),
        );
      }
    },
  });
}

function buildBamboo(kit: MapKit, x: number, z: number) {
  return addBreakable(kit, {
    kind: 'bamboo',
    x,
    y: 0,
    z,
    w: 1.1,
    h: 2.6,
    d: 1.1,
    hp: 25,
    ink: INK.GREEN,
    build: (group) => {
      const offsets: readonly [number, number, number][] = [
        [-0.22, -0.18, 2.5],
        [0.24, -0.16, 2.2],
        [-0.18, 0.24, 2.0],
        [0.2, 0.22, 2.6],
      ];
      for (const [ox, oz, height] of offsets) {
        group.add(
          part(
            new THREE.CylinderGeometry(0.09, 0.11, height, 7).translate(ox, height / 2, oz),
            INK.GREEN,
          ),
        );
        group.add(
          part(
            new THREE.TorusGeometry(0.11, 0.025, 4, 8)
              .rotateX(Math.PI / 2)
              .translate(ox, height * 0.55, oz),
            INK.BLACK,
          ),
        );
      }
    },
  });
}

function buildTotem(kit: MapKit, x: number, z: number) {
  return addBreakable(kit, {
    kind: 'totem',
    x,
    y: 0,
    z,
    w: 1.0,
    h: 2.5,
    d: 1.0,
    hp: 35,
    ink: INK.AMBER,
    build: (group) => {
      group.add(part(new THREE.BoxGeometry(0.74, 0.85, 0.74).translate(0, 0.425, 0), INK.AMBER));
      group.add(part(new THREE.BoxGeometry(0.68, 0.85, 0.68).translate(0, 1.275, 0), INK.ORANGE));
      group.add(part(new THREE.BoxGeometry(0.62, 0.75, 0.62).translate(0, 2.075, 0), INK.PINK));
      group.add(part(new THREE.BoxGeometry(1.15, 0.16, 0.22).translate(0, 1.55, 0), INK.BLACK));
    },
  });
}

function addJungleBirds(kit: MapKit) {
  const specs: readonly [number, number, number, number][] = [
    [26, 20, 0.17, 0],
    [34, 24, -0.14, 2.1],
    [42, 28, 0.12, 4.2],
  ];
  for (const [radius, baseY, speed, phase] of specs) {
    const bird = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.ConeGeometry(0.45, 1.9, 4).rotateX(Math.PI / 2),
      makeInkMaterial({ ink: INK.ORANGE }),
    );
    const wingL = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.08, 0.55).translate(-0.75, 0, 0),
      makeInkMaterial({ ink: INK.PINK }),
    );
    const wingR = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.08, 0.55).translate(0.75, 0, 0),
      makeInkMaterial({ ink: INK.PINK }),
    );
    const beak = new THREE.Mesh(
      new THREE.ConeGeometry(0.16, 0.6, 4).rotateX(Math.PI / 2).translate(0, 0.05, 1.1),
      makeInkMaterial({ ink: INK.BLACK }),
    );
    bird.add(body, wingL, wingR, beak);
    kit.scene.add(bird);
    kit.L.meshes.push(bird);
    kit.L.grappleMovers.push({ mesh: bird, radius: 2.6 });
    kit.L.animated.push({
      mesh: bird,
      update: (t: number) => {
        const angle = t * speed + phase;
        const nextAngle = angle + (speed >= 0 ? 0.05 : -0.05);
        const y = baseY + Math.sin(angle * 2) * 2.2;
        const nextY = baseY + Math.sin(nextAngle * 2) * 2.2;
        bird.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius * 0.85);
        bird.lookAt(Math.cos(nextAngle) * radius, nextY, Math.sin(nextAngle) * radius * 0.85);
        const flap = Math.sin(t * 7 + phase) * 0.42;
        wingL.rotation.z = flap;
        wingR.rotation.z = -flap;
      },
    });
  }
}

function addSwingingVines(kit: MapKit) {
  const anchors: readonly [number, number, number, number, 'x' | 'z', number][] = [
    [-16, 11.2, -32, 5.2, 'z', 0.4],
    [16, 11.2, -32, 5.2, 'z', 2.2],
    [-28, 10.6, 15, 4.8, 'x', 1.1],
    [28, 10.6, 15, 4.8, 'x', 3.4],
  ];
  for (const [ax, ay, az, len, axis, phase] of anchors) {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, len, 6).translate(0, -len / 2, 0),
      makeInkMaterial({ ink: INK.GREEN }),
    );
    stem.position.set(ax, ay, az);
    const blossom = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 8, 6),
      makeInkMaterial({ ink: INK.ORANGE }),
    );
    blossom.position.set(ax, ay - len, az);
    kit.scene.add(stem, blossom);
    kit.L.meshes.push(stem, blossom);
    kit.L.grappleMovers.push({ mesh: blossom, radius: 1.9 });
    kit.L.animated.push({
      mesh: blossom,
      update: (t: number) => {
        const swing = Math.sin(t * 1.45 + phase) * 0.55;
        const dx = axis === 'x' ? Math.sin(swing) * len : 0;
        const dz = axis === 'z' ? Math.sin(swing) * len : 0;
        const dy = Math.cos(swing) * len;
        blossom.position.set(ax + dx, ay - dy, az + dz);
        stem.rotation.set(axis === 'z' ? -swing : 0, 0, axis === 'x' ? swing : 0);
      },
    });
  }
}

/** Populates animated grapple targets and breakable props in the jungle map. */
export function populateJungleDetails(kit: MapKit) {
  addJungleBirds(kit);
  addSwingingVines(kit);

  for (const [x, z] of [
    [-12, 12],
    [12, 12],
    [-12, -12],
    [12, -12],
    [43, -5],
    [43, 5],
    [-40, 8],
  ]) {
    buildUrn(kit, x, z, (Math.abs(x) + Math.abs(z)) % 3 === 0);
  }
  for (const [x, z] of [
    [-11, 41],
    [-17, 41],
    [11, 41],
    [17, 41],
    [-4, -40],
    [4, -40],
  ]) {
    buildCrate(kit, x, z);
  }
  for (const [x, z] of [
    [-36, -24],
    [-38, 16],
    [36, -22],
    [38, 22],
    [-18, -36],
    [18, -36],
    [-20, 34],
    [20, 34],
  ]) {
    buildBamboo(kit, x, z);
  }
  for (const [x, z] of [
    [-16, -4],
    [16, 4],
    [-42, -12],
    [40, 12],
  ]) {
    buildTotem(kit, x, z);
  }
  // Decorative swaying canopy ring markers at temple corners.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    kit.ring(Math.cos(a) * 14, 10.2, Math.sin(a) * 14, 'y');
  }
}
