import * as THREE from 'three';
import { makeInkMaterial } from '../presentation/ink/materials.js';
import { INK } from '../shared/ink.js';
import type { MapKit } from './builder.js';

function addJungleBirds(kit: MapKit) {
  const specs: readonly [number, number, number, number][] = [
    [40, 46, 0.1, 0],
    [49, 50, 0.1, 2.1],
    [58, 54, 0.1, 4.2],
    [67, 58, 0.1, 0.7],
    [76, 62, 0.1, 3.5],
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
    kit.L.grappleMovers.push({ mesh: bird, radius: 1.3 });
    kit.L.animated.push({
      mesh: bird,
      update: (t: number) => {
        const angle = t * speed + phase;
        const nextAngle = angle + (speed >= 0 ? 0.05 : -0.05);
        const y = baseY + Math.sin(angle * 2) * 3;
        const nextY = baseY + Math.sin(nextAngle * 2) * 3;
        bird.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        bird.lookAt(Math.cos(nextAngle) * radius, nextY, Math.sin(nextAngle) * radius);
        const flap = Math.sin(t * 7 + phase) * 0.42;
        wingL.rotation.z = flap;
        wingR.rotation.z = -flap;
      },
    });
  }
}

function addSwingingVines(kit: MapKit) {
  const anchors: readonly (readonly [number, number, number, number, number, number])[] = [
    [18, 27.7, 0, 15, 0, 0.3],
    [0, 24.7, 54, 13, 1.5, 1.4],
    [-30, 21.7, -46, 11, 3, 0.1],
    [-30, 19.3, -24, 11, 2.2, 1.2],
    [48, 19.3, -35.5, 10, 4.1, 0.4],
    [57, 31.7, 44, 15, 0.7, 2],
    [-58, 25.7, -20, 12, 2.8, 1.57],
    [-14, 11.7, 28, 7, 1.1, 1.57],
    [-70, 39.7, -72, 17, 0.9, 0],
    [76, 41.7, 64, 18, 2.4, 0.5],
    [-80, 37.7, 50, 16, 3.3, 0.1],
    [82, 37.7, -8, 16, 1.7, 0.3],
    [-18, 39.7, -76, 17, 4.4, 0],
    [34, 41.7, 82, 17, 0.2, 1.57],
    [66, 30, -78.4, 7.5, 3.1, 0],
  ];
  for (const [ax, ay, az, len, phase, direction] of anchors) {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 1, 6),
      makeInkMaterial({ ink: INK.GREEN }),
    );
    stem.position.set(ax, ay - len / 2, az);
    const blossom = new THREE.Mesh(
      new THREE.SphereGeometry(0.45, 8, 6),
      makeInkMaterial({ ink: INK.ORANGE }),
    );
    blossom.position.set(ax, ay - len, az);
    kit.scene.add(stem, blossom);
    kit.L.meshes.push(stem, blossom);
    kit.L.grappleMovers.push({ mesh: blossom, radius: 1.3 });
    kit.L.animated.push({
      mesh: blossom,
      update: (t: number) => {
        const swing = 0.45 * Math.sin(t * 1.1 + phase);
        const dx = Math.sin(swing) * len * Math.cos(direction);
        const dz = Math.sin(swing) * len * Math.sin(direction);
        const dy = Math.cos(swing) * len;
        blossom.position.set(ax + dx, ay - dy, az + dz);
        stem.position.set(ax + dx / 2, ay - dy / 2, az + dz / 2);
        const displacement = new THREE.Vector3(dx, -dy, dz);
        const stemLength = displacement.length();
        stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), displacement.normalize());
        stem.scale.y = stemLength;
        blossom.rotation.y = t * 0.6;
      },
    });
  }
}

export function populateJungleMovers(kit: MapKit) {
  addJungleBirds(kit);
  addSwingingVines(kit);
}
