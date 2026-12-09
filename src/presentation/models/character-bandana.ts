import * as THREE from 'three';
import { bx } from './character-kit.js';

/** A rolled collar with a triangular fold across the chest and a short knot at the back. */
export function buildNeckerchief(mat: THREE.Material, torso: THREE.Group, bodyW: number) {
  const cloth = new THREE.Group();
  cloth.position.y = 0.54;
  cloth.scale.set(bodyW, 1, bodyW);
  torso.add(cloth);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.091, 0.032, 6, 18), mat);
  collar.rotation.x = Math.PI / 2;
  collar.scale.y = 1.25;
  cloth.add(collar);

  const fold = new THREE.Shape();
  fold.moveTo(-0.115, 0);
  fold.quadraticCurveTo(0, -0.034, 0.115, 0);
  fold.quadraticCurveTo(0.12, -0.082, 0.02, -0.205);
  fold.quadraticCurveTo(-0.094, -0.154, -0.115, 0);
  const bib = new THREE.Mesh(new THREE.ShapeGeometry(fold), mat);
  bib.rotation.x = -0.43;
  bib.position.set(0, -0.018, 0.125);
  cloth.add(bib);

  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.044, 6, 5), mat);
  knot.position.set(0, 0, -0.129);
  cloth.add(knot);
  const tail = bx([0.07, 0.125, 0.025], [-0.023, -0.048, -0.158], mat, cloth);
  tail.rotation.set(0.38, 0, 0.3);
}
