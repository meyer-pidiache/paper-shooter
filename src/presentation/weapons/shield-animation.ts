import type { Object3D } from 'three';
import { damp } from '../../engine/math.js';
import type { WalkingJoints } from '../characters/animation-contracts.js';

/** Both views use the same equip and raise transitions, with camera- and hand-relative poses. */
export class ShieldAnimation {
  equipped = 0;
  raised = 0;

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
    root.position.set(0.56 - 0.45 * g, -0.62 + 0.34 * g - 0.45 * (1 - this.equipped), -0.92);
    root.rotation.set(-0.22 + 0.18 * g, -0.35 * (1 - g), 0.17 * (1 - g));
  }

  thirdPerson(joints: WalkingJoints, pitch: number) {
    const g = this.raised;
    joints.armR.rotation.set(
      -0.37 - 0.91 * g + 0.36 * (1 - this.equipped) - pitch,
      0,
      -0.2 + 0.56 * g,
    );
    joints.foreR.rotation.set(-0.33 - 0.25 * g, 0, 0);
    joints.armL.rotation.set(-0.16, 0, 0.12);
    joints.foreL.rotation.set(-0.22, 0, 0);
    joints.gun.position.set(-0.13, -0.3, 0.13);
    joints.gun.rotation.set(0.48 + 1.12 * g, 0, 0.24 - 0.42 * g);
  }
}
