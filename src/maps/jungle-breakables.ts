import * as THREE from 'three';
import { makeInkMaterial } from '../presentation/ink/materials.js';
import { INK } from '../shared/ink.js';
import type { MapKit } from './builder.js';
import type { MapBreakable } from './map-contracts.js';

type Position = readonly [x: number, y: number, z: number];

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

export function buildUrn(kit: MapKit, [x, y, z]: Position, tall = false, yaw = 0) {
  const r = tall ? 0.44 : 0.36;
  const h = tall ? 1.15 : 0.85;
  return addBreakable(kit, {
    kind: 'urn',
    x,
    y,
    z,
    w: r * 2.2,
    h,
    d: r * 2.2,
    hp: 1,
    ink: INK.ORANGE,
    build: (group) => {
      group.rotation.y = yaw;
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

export function buildCrate(kit: MapKit, x: number, y: number, z: number, yaw = 0) {
  const size = 1.3;
  const halfExtent = (size / 2) * (Math.abs(Math.cos(yaw)) + Math.abs(Math.sin(yaw)));
  return addBreakable(kit, {
    kind: 'crateB',
    x,
    y,
    z,
    w: halfExtent * 2,
    h: size,
    d: halfExtent * 2,
    hp: 30,
    ink: INK.BLUE,
    build: (group) => {
      group.rotation.y = yaw;
      group.add(part(new THREE.BoxGeometry(size, size, size).translate(0, size / 2, 0), INK.BLUE));
      for (const [xRotation, yRotation, ink] of [
        [0, 0, INK.BLUE],
        [0, Math.PI, INK.BLUE],
        [0, Math.PI / 2, INK.ORANGE],
        [0, -Math.PI / 2, INK.ORANGE],
        [Math.PI / 2, 0, INK.BLUE],
        [-Math.PI / 2, 0, INK.BLUE],
      ]) {
        const band = new THREE.BoxGeometry(1.24, 0.36, 0.08);
        band.translate(0, 0.65, 0.62);
        band.rotateX(xRotation);
        band.rotateY(yRotation);
        group.add(part(band, ink));
      }
    },
  });
}

export function buildBamboo(kit: MapKit, x: number, z: number, stalks = 3, height = 5) {
  return addBreakable(kit, {
    kind: 'bamboo',
    x,
    y: 0,
    z,
    w: 1.1,
    h: height,
    d: 1.1,
    hp: 25,
    ink: INK.GREEN,
    build: (group) => {
      for (let i = 0; i < stalks; i++) {
        const angle = i * 2.4 + x;
        const ox = Math.cos(angle) * 0.4;
        const oz = Math.sin(angle) * 0.4;
        const stalkHeight = height * (0.75 + (i % 3) * 0.125);
        const segmentHeight = stalkHeight / 3;
        for (let segment = 0; segment < 3; segment++) {
          group.add(
            part(
              new THREE.CylinderGeometry(0.11, 0.13, segmentHeight - 0.05, 6).translate(
                ox,
                segment * segmentHeight + segmentHeight / 2,
                oz,
              ),
              INK.GREEN,
            ),
          );
          group.add(
            part(
              new THREE.CylinderGeometry(0.15, 0.15, 0.06, 6).translate(
                ox,
                (segment + 1) * segmentHeight - 0.03,
                oz,
              ),
              INK.BLACK,
            ),
          );
        }
      }
    },
  });
}

export function buildTotem(kit: MapKit, x: number, y: number, z: number, yaw = 0) {
  return addBreakable(kit, {
    kind: 'totem',
    x,
    y,
    z,
    w: 1.0,
    h: 5.2,
    d: 1.0,
    hp: 35,
    ink: INK.AMBER,
    build: (group) => {
      group.rotation.y = yaw;
      for (let level = 0; level < 4; level++) {
        const y0 = level * 1.25;
        group.add(
          part(
            new THREE.BoxGeometry(1.1, 1.2, 1).translate(0, y0 + 0.6, 0),
            level % 2 ? INK.ORANGE : INK.BLUE,
          ),
        );
        group.add(
          part(new THREE.BoxGeometry(1.1, 0.3, 0.1).translate(0, y0 + 0.78, 0.52), INK.BLACK),
        );
      }
      group.add(part(new THREE.BoxGeometry(2.4, 0.25, 0.5).translate(0, 5.05, 0), INK.GREEN));
    },
  });
}

export function buildSign(kit: MapKit, x: number, y: number, z: number, yaw = 0) {
  return addBreakable(kit, {
    kind: 'sign',
    x,
    y,
    z,
    w: 0.8,
    h: 3.2,
    d: 0.8,
    hp: 15,
    ink: INK.ORANGE,
    build: (group) => {
      group.rotation.y = yaw;
      group.add(
        part(new THREE.CylinderGeometry(0.09, 0.11, 3.1, 6).translate(0, 1.55, 0), INK.BLACK),
      );
      for (let i = 0; i < 3; i++) {
        const sign = new THREE.Group();
        sign.add(part(new THREE.BoxGeometry(1.3, 0.32, 0.06).translate(0.55, 0, 0), INK.ORANGE));
        sign.add(part(new THREE.BoxGeometry(0.7, 0.05, 0.07).translate(0.5, 0.02, 0), INK.BLACK));
        sign.position.y = 2.9 - i * 0.5;
        sign.rotation.y = i * 2.2;
        group.add(sign);
      }
    },
  });
}

export function buildNest(kit: MapKit, x: number, y: number, z: number) {
  return addBreakable(kit, {
    kind: 'nest',
    x,
    y,
    z,
    w: 1,
    h: 1.4,
    d: 1,
    hp: 1,
    ink: INK.ORANGE,
    build: (group) => {
      for (const [radius, height] of [
        [0.28, 1.2],
        [0.42, 0.85],
        [0.48, 0.5],
        [0.36, 0.2],
      ]) {
        const egg = new THREE.SphereGeometry(radius, 9, 6);
        egg.scale(1, 0.6, 1);
        egg.translate(0, height, 0);
        group.add(part(egg, INK.ORANGE));
      }
      group.add(
        part(new THREE.CylinderGeometry(0.03, 0.03, 1.3, 4).translate(0, 1.95, 0), INK.BLACK),
      );
    },
  });
}
