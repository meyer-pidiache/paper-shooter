import { expect, it } from 'vitest';
import { Object3D, Raycaster, Vector3 } from 'three';
import { ShieldAnimation } from '../../src/presentation/weapons/shield-animation.js';
import { buildHeldShield } from '../../src/presentation/models/held-shield.js';
import { buildHumanoid } from '../../src/presentation/models/humanoid.js';
import { makeInkMaterial } from '../../src/presentation/ink/materials.js';
import { INK } from '../../src/shared/ink.js';

it('lowers the camera shield to the side and centers it when raised', () => {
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

  animation.update(false, 1);
  animation.firstPerson(shield);
  expect(shield.position.distanceTo(rest)).toBeLessThan(0.001);
});

it('aligns the raised viewport with the reticle and keeps the rest of the shield opaque', () => {
  const animation = new ShieldAnimation();
  const shield = buildHeldShield(INK.BLUE).model;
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

it.each([-0.49, 0, 0.49])(
  'covers the side of the remote face only while blocking, at head tilt %s',
  (headTilt) => {
    const ink = makeInkMaterial();
    const { root, J } = buildHumanoid(ink, ink, { scale: 1, weapon: 'rifle' }, () => {});
    const shield = buildHeldShield(INK.BLUE).model;
    J.gun.add(shield);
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
    expect(shield.getWorldPosition(new Vector3()).x).toBeGreaterThan(0.4);

    animation.update(true, 1);
    animation.thirdPerson(J);
    root.updateMatrixWorld(true);
    const raised = shield.getWorldPosition(new Vector3());
    expect(raised.x).toBeCloseTo(0);
    expect(J.torso.worldToLocal(raised).y).toBeLessThan(0.65);
    expect(front.intersectObject(shield).length).toBeGreaterThan(0);
  },
);
