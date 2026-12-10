import { Group, type Material } from 'three';
import { bx } from './character-kit.js';

/** Player-held version of the paper shield silhouette; the solo enemy model stays untouched. */
export function buildHeldShield(mat: Material, dark: Material) {
  const shield = new Group();
  bx([0.92, 1.3, 0.07], [0, 0, 0], mat, shield);
  bx([0.62, 0.06, 0.09], [0, 0.26, 0.04], dark, shield);
  bx([0.06, 0.62, 0.09], [0, 0.26, 0.04], dark, shield);
  return shield;
}
