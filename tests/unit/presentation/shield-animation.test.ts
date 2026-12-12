import { expect, it } from 'vitest';
import { CylinderGeometry, Mesh, Object3D, Raycaster, Vector3 } from 'three';
import { ShieldAnimation } from '../../../src/presentation/weapons/shield-animation.js';
import {
  buildHeldShield,
  buildRemoteShield,
} from '../../../src/presentation/models/held-shield.js';
import { buildHumanoid } from '../../../src/presentation/models/humanoid.js';
import { makeInkMaterial } from '../../../src/presentation/ink/materials.js';
import { INK } from '../../../src/shared/ink.js';

it('uses the same low-profile handle geometry in both shield views', () => {
  const local = buildHeldShield(INK.BLUE, { firstPerson: true }).model;
  const remote = buildRemoteShield(INK.BLUE).model;
  const nearHandle = local.getObjectByName('shield-handle');
  const farHandle = remote.getObjectByName('shield-handle');
  expect(nearHandle).toBeInstanceOf(Mesh);
  expect(farHandle).toBeInstanceOf(Mesh);
  if (!(nearHandle instanceof Mesh) || !(farHandle instanceof Mesh)) return;

  expect(farHandle.geometry.parameters).toEqual(nearHandle.geometry.parameters);
  expect(farHandle.position.z).toBeLessThan(0);
  expect(nearHandle.position.z).toBeGreaterThan(0);
});

it('lowers the camera shield to the side and brings it in when raised', () => {
  const animation = new ShieldAnimation();
  const shield = new Object3D();
  animation.update(false, 1);
  animation.firstPerson(shield);
  const rest = shield.position.clone();
  expect(rest.x).toBeGreaterThan(0.4);

  animation.update(true, 1);
  animation.firstPerson(shield);
  expect(shield.position.x).toBeCloseTo(0);
  expect(shield.position.y).toBeGreaterThan(rest.y);
  expect(shield.position.z).toBeGreaterThan(rest.z + 0.15);

  animation.update(false, 1);
  animation.firstPerson(shield);
  expect(shield.position.distanceTo(rest)).toBeLessThan(0.001);
});

it('aligns the raised viewport with the reticle and keeps the rest of the shield opaque', () => {
  const animation = new ShieldAnimation();
  const shield = buildHeldShield(INK.BLUE, { firstPerson: true }).model;
  shield.scale.setScalar(0.62);
  animation.update(true, 1);
  animation.firstPerson(shield);
  shield.updateMatrixWorld(true);

  const look = (x: number, y: number) =>
    new Raycaster(new Vector3(), new Vector3(x, y, -1).normalize()).intersectObject(shield);
  expect(look(0, 0)).toHaveLength(0);
  expect(look(0.06, 0.02)).toHaveLength(0);
  expect(look(0, 0.1).length).toBeGreaterThan(0);
  expect(look(0, -0.1).length).toBeGreaterThan(0);
  expect(look(0.21, 0).length).toBeGreaterThan(0);
});

it('shows the first-person hand in front of the shield grip in both poses', () => {
  const animation = new ShieldAnimation();
  const shield = buildHeldShield(INK.BLUE, { firstPerson: true }).model;
  shield.scale.setScalar(0.62);
  for (const raised of [false, true]) {
    animation.update(raised, 1);
    animation.firstPerson(shield);
    shield.updateMatrixWorld(true);
    const towardGrip = shield.localToWorld(new Vector3(-0.13, 0.04, 0.16)).normalize();
    const [hit] = new Raycaster(new Vector3(), towardGrip).intersectObject(shield);
    expect(hit?.object).toMatchObject({ geometry: { type: 'SphereGeometry' } });
  }
});

it('shows a bent elbow from the first-person camera when blocking', () => {
  const shield = buildHeldShield(INK.BLUE, { firstPerson: true }).model;
  shield.scale.setScalar(0.62);
  const animation = new ShieldAnimation();
  animation.update(true, 1);
  animation.firstPerson(shield);
  shield.updateMatrixWorld(true);

  const arm = shield.getObjectByName('shield-arm')!;
  const segments = arm.children.filter(
    (node): node is Mesh<CylinderGeometry> =>
      node instanceof Mesh && node.geometry instanceof CylinderGeometry,
  );
  expect(segments).toHaveLength(2);
  expect(segments[0].geometry.parameters.height).toBeLessThan(0.5);
  const [forearm, upperArm] = segments.map((segment) =>
    new Vector3(0, 1, 0).transformDirection(segment.matrixWorld),
  );
  expect(forearm.angleTo(upperArm)).toBeGreaterThan(Math.PI / 6);

  const elbow = segments[0].localToWorld(
    new Vector3(0, segments[0].geometry.parameters.height / 2, 0),
  );
  expect(elbow.x).toBeGreaterThan(0);
  const [hit] = new Raycaster(new Vector3(), elbow.normalize()).intersectObject(shield);
  expect(hit?.object.parent).toBe(arm);
});

it.each([-0.49, 0, 0.49])(
  'covers the side of the remote face only while blocking, at head tilt %s',
  (headTilt) => {
    const ink = makeInkMaterial();
    const { root, J } = buildHumanoid(ink, ink, { scale: 1, weapon: 'rifle' }, () => {});
    const grip = buildRemoteShield(INK.BLUE).model;
    const [shield] = grip.children;
    J.foreL.add(J.gun);
    J.gun.add(grip);
    J.headG.rotation.x = headTilt;
    const animation = new ShieldAnimation();
    const face = J.headG.localToWorld(new Vector3(-0.24, 0.26, 0.12));
    const front = new Raycaster(
      face.clone().add(new Vector3(0, 0, 3)),
      new Vector3(0, 0, -1),
      0,
      3,
    );

    animation.update(false, 1);
    animation.thirdPerson(J);
    root.updateMatrixWorld(true);
    expect(front.intersectObject(shield)).toHaveLength(0);
    expect(shield.getWorldPosition(new Vector3()).x).toBeLessThan(-0.4);

    animation.update(true, 1);
    animation.thirdPerson(J);
    root.updateMatrixWorld(true);
    const raised = shield.getWorldPosition(new Vector3());
    expect(Math.abs(raised.x)).toBeLessThan(0.02);
    expect(J.torso.worldToLocal(raised).y).toBeLessThan(0.65);
    expect(front.intersectObject(shield).length).toBeGreaterThan(0);

    const wrist = J.gun.getWorldPosition(new Vector3());
    const elbow = J.foreL.getWorldPosition(new Vector3());
    expect(shield.worldToLocal(wrist.clone()).x).toBeGreaterThan(0.1);
    // The carrier's right is negative X. The forearm rises diagonally from the elbow to the grip.
    expect(wrist.x - elbow.x).toBeGreaterThan(0.2);
    expect(wrist.y - elbow.y).toBeGreaterThan(0.1);
    expect(wrist.y - elbow.y).toBeLessThan(0.18);
  },
);
