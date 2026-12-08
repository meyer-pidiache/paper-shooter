import * as THREE from 'three';
import { bx } from './character-kit.js';

/**
 * Colored cloth tied around the forehead. The selected player ink lives here so the
 * character keeps its base ink while the owner's color stays visible.
 */
export function buildBandana(mat: THREE.Material, headG: THREE.Object3D, headS = 1) {
  const band = new THREE.Group();
  band.position.y = 0.19;
  band.scale.setScalar(headS);
  headG.add(band);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.032, 6, 18), mat);
  ring.rotation.x = Math.PI / 2;
  band.add(ring);
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5), mat);
  knot.position.set(0, 0.01, -0.285);
  band.add(knot);
  for (const [x, tilt] of [
    [-0.055, 0.35],
    [0.055, -0.15],
  ] as const) {
    const tail = bx([0.06, 0.22, 0.025], [x, -0.09, -0.32], mat, band);
    tail.rotation.set(-0.35, 0, tilt);
  }
  return band;
}
