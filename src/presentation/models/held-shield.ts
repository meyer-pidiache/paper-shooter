import { ExtrudeGeometry, Group, Mesh, Path, Shape } from 'three';
import { INK } from '../../shared/ink.js';
import { makeInkMaterial } from '../ink/materials.js';
import { bx } from './character-kit.js';

function shieldPanel() {
  const outline = new Shape();
  outline.moveTo(-0.38, 0.6);
  outline.lineTo(0.38, 0.6);
  outline.lineTo(0.45, 0.51);
  outline.lineTo(0.42, -0.24);
  outline.quadraticCurveTo(0.37, -0.47, 0, -0.65);
  outline.quadraticCurveTo(-0.37, -0.47, -0.42, -0.24);
  outline.lineTo(-0.45, 0.51);
  outline.closePath();
  // A cutout through all three layers keeps the scene visible through the shield.
  const sight = new Path();
  sight.moveTo(-0.2, 0.16);
  sight.lineTo(0.2, 0.16);
  sight.lineTo(0.23, 0.19);
  sight.lineTo(0.23, 0.31);
  sight.lineTo(0.2, 0.34);
  sight.lineTo(-0.2, 0.34);
  sight.lineTo(-0.23, 0.31);
  sight.lineTo(-0.23, 0.19);
  sight.closePath();
  outline.holes.push(sight);
  return new ExtrudeGeometry(outline, {
    depth: 0.04,
    bevelThickness: 0.016,
    bevelSize: 0.016,
    bevelSegments: 1,
    curveSegments: 5,
  });
}

/** Layered paper face, inked cross and colored edge inspired by the solo shieldbearer. */
export function buildHeldShield(color: number) {
  const model = new Group();
  const accent = makeInkMaterial({ ink: color, fill: true, shadeScale: 0, shadeBias: 1 });
  const board = makeInkMaterial({ ink: INK.BLACK, shadeScale: 0.3, shadeBias: 0.65 });
  const dark = makeInkMaterial({ ink: INK.BLACK, fill: true });
  const panel = shieldPanel();
  const edge = new Mesh(panel, accent);
  edge.position.z = -0.021;
  model.add(edge);
  const face = new Mesh(panel, board);
  face.scale.set(0.9, 0.91, 1);
  face.position.z = 0.009;
  model.add(face);
  const back = new Mesh(panel, board);
  back.scale.copy(face.scale);
  back.position.z = -0.049;
  model.add(back);
  for (const side of [-1, 1]) {
    bx([0.46, 0.055, 0.026], [0, -0.13, side * 0.06], dark, model);
    bx([0.055, 0.46, 0.026], [0, -0.13, side * 0.06], dark, model);
    bx([0.14, 0.14, 0.034], [0, -0.13, side * 0.072], accent, model).rotation.z = Math.PI / 4;
  }
  bx([0.18, 0.06, 0.13], [0.18, -0.04, -0.11], dark, model);
  return { model, accent };
}
