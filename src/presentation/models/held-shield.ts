import { ExtrudeGeometry, Group, Mesh, Path, Shape, Vector3 } from 'three';
import { INK } from '../../shared/ink.js';
import { makeInkMaterial } from '../ink/materials.js';
import { bx } from './character-kit.js';
import { cylinder, hand, sphere } from './weapon-kit.js';
import type { Triple } from './weapon-contracts.js';

// The remote model faces +Z, so positive X is left from the carrier's view.
const REMOTE_GRIP: Triple = [0.13, 0.035, -0.17];
const LOCAL_GRIP: Triple = [-0.13, 0.04, 0.16];

function buildShieldArm(model: Group) {
  const arm = new Group();
  arm.name = 'shield-arm';
  model.add(arm);
  const ink = makeInkMaterial({ ink: INK.BLACK });
  const elbow = new Vector3(0.27, -0.19, 0.25);
  const shoulder = new Vector3(0.44, -0.69, 0.62);
  const forearm = elbow.clone().sub(new Vector3(...LOCAL_GRIP));
  const upperArm = shoulder.clone().sub(elbow);
  hand(ink, LOCAL_GRIP, arm, { direction: forearm.toArray(), length: forearm.length() });
  sphere(0.052, elbow.toArray(), ink, arm);
  const sleeve = cylinder(
    [0.05, upperArm.length()],
    elbow.clone().lerp(shoulder, 0.5).toArray(),
    ink,
    arm,
    { axis: 'y', segments: 7 },
  );
  sleeve.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), upperArm.normalize());
}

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
export function buildHeldShield(color: number, { firstPerson = false } = {}) {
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
  // The same low-profile handle sits on the carrier-facing side in both views.
  const [x, y, z] = firstPerson ? LOCAL_GRIP : REMOTE_GRIP;
  const handle = bx([0.18, 0.06, 0.13], [x, y, z + (firstPerson ? -0.05 : 0.05)], dark, model);
  handle.name = 'shield-handle';
  if (firstPerson) buildShieldArm(model);
  return { model, accent };
}

/** Put the origin on the grip so the shield follows the remote avatar's wrist. */
export function buildRemoteShield(color: number) {
  const { model, accent } = buildHeldShield(color);
  const grip = new Group();
  model.position.set(...REMOTE_GRIP).negate();
  grip.add(model);
  return { model: grip, accent };
}
