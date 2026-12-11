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
    // Pull the shield in as it rises, keeping the viewport aligned with the reticle.
    root.position.set(
      0.56 * (1 - g),
      -0.62 + 0.47 * g - 0.45 * (1 - this.equipped),
      -0.92 + 0.22 * g,
    );
    root.rotation.set(-0.22 + 0.18 * g, -0.35 * (1 - g), 0.17 * (1 - g));
  }

  thirdPerson(joints: WalkingJoints) {
    const g = this.raised;
    // In guard, the elbow stays out and below the wrist, with the forearm angled toward the grip.
    joints.armL.rotation.set(
      -0.03 - 1.445 * g + 0.18 * (1 - this.equipped),
      0.01 - 0.51 * g,
      -0.52 + 1.07 * g,
    );
    joints.foreL.rotation.set(-0.22 + 0.205 * g, -0.1 + 0.095 * g, 0.89 - 0.12 * g);
    joints.armR.rotation.set(-0.16, 0, -0.12);
    joints.foreR.rotation.set(-0.22, 0, 0);
    // Keep the grip on the wrist while counter-rotating the shield face.
    const rest = 1 - g;
    joints.gun.position.set(0, -0.3, 0);
    this.carryRotation.set(-0.16 * rest, -0.42 * rest, -0.14 * rest);
    joints.gun.quaternion
      .copy(joints.armL.quaternion)
      .multiply(joints.foreL.quaternion)
      .invert()
      .multiply(this.carryOrientation.setFromEuler(this.carryRotation));
  }
}
