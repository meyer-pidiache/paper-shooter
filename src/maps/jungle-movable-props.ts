import * as THREE from 'three';
import { INK } from '../shared/ink.js';
import { makeInkMaterial } from '../presentation/ink/materials.js';
import type { MapKit } from './builder.js';

function wheelMesh() {
  const wheel = new THREE.Group();
  const orange = makeInkMaterial({ ink: INK.ORANGE });
  const black = makeInkMaterial({ ink: INK.BLACK });
  wheel.add(
    new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.1, 6, 16), orange),
    new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.32, 8).rotateX(Math.PI / 2), orange),
  );
  for (let spoke = 0; spoke < 4; spoke++) {
    const geometry = new THREE.BoxGeometry(0.09, 1.12, 0.1);
    geometry.rotateZ((spoke * Math.PI) / 4);
    wheel.add(new THREE.Mesh(geometry, black));
  }
  return wheel;
}

function barrelMesh() {
  const barrel = new THREE.Group();
  const blue = makeInkMaterial({ ink: INK.BLUE });
  const black = makeInkMaterial({ ink: INK.BLACK });
  barrel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 1.5, 8), blue));
  for (const y of [-0.4, 0.4])
    barrel.add(
      new THREE.Mesh(
        new THREE.TorusGeometry(0.39, 0.045, 5, 12).rotateX(Math.PI / 2).translate(0, y, 0),
        black,
      ),
    );
  return barrel;
}

/** Adds the reference wheels and a few loose barrels as pushable Jungle props. */
export function populateJungleMovableProps(kit: MapKit) {
  const wheels = [
    [-36, 0, 59.5, 0],
    [-43.5, 0, 58.3, 0.3],
    [24, 0, 64, 1],
  ] as const;
  for (const [x, y, z, yaw] of wheels) {
    const wheel = wheelMesh();
    wheel.rotation.y = yaw;
    kit.movable('wheel', wheel, x, y, z, 1.4, 1.4, 0.4, 1.2);
  }

  const barrels = [
    [-90, 0, 35],
    [-84, 0, 35],
    [26, 0, 25],
  ] as const;
  for (const [x, y, z] of barrels) kit.movable('barrel', barrelMesh(), x, y, z, 0.9, 1.6, 0.9, 1.3);
}
