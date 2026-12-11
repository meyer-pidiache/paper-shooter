import { Euler, Quaternion, type Object3D } from 'three';
import { damp } from '../../engine/math.js';
import type { WalkingJoints } from '../characters/animation-contracts.js';

/** Both views use the same equip and raise transitions, with camera- and torso-relative poses. */
export class ShieldAnimation {
  equipped = 0;
  raised = 0;
  private readonly carryRotation = new Euler();
  private readonly carryOrientation = new Quaternion();

  reset() {
    this.equipped = 0;
    this.raised = 0;
  }

  update(active: boolean, dt: number) {
    this.equipped = damp(this.equipped, 1, 15, dt);
    this.raised = damp(this.raised, Number(active), 16, dt);
  }

  firstPerson(root: Object3D) {
    const g = this.raised;
    // When fully raised, the viewport lines up with the camera's center reticle.
    root.position.set(0.56 * (1 - g), -0.62 + 0.47 * g - 0.45 * (1 - this.equipped), -0.92);
    root.rotation.set(-0.22 + 0.18 * g, -0.35 * (1 - g), 0.17 * (1 - g));
  }

  thirdPerson(joints: WalkingJoints) {
    const g = this.raised;
    joints.armR.rotation.set(-0.28 - 1.32 * g + 0.18 * (1 - this.equipped), 0, 0.43 - 0.83 * g);
    joints.foreR.rotation.set(-0.2 - 0.25 * g, 0, 0);
    joints.armL.rotation.set(-0.16, 0, 0.12);
    joints.foreL.rotation.set(-0.22, 0, 0);
    // Keep the prop hand-mounted, but place its face relative to the torso so
    // arm rotation and camera pitch cannot swing it away from the head.
    const rest = 1 - g;
    joints.gun.position.set(
      0.51 * rest,
      -0.12 + 0.73 * g - 0.13 * (1 - this.equipped),
      0.18 + 0.38 * g,
    );
    joints.torso.localToWorld(joints.gun.position);
    joints.foreR.worldToLocal(joints.gun.position);
    this.carryRotation.set(-0.16 * rest, 0.42 * rest, 0.14 * rest);
    joints.gun.quaternion
      .copy(joints.armR.quaternion)
      .multiply(joints.foreR.quaternion)
      .invert()
      .multiply(this.carryOrientation.setFromEuler(this.carryRotation));
  }
}
