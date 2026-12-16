import type { Object3D, Vector3 } from 'three';
import { ShieldAnimation } from '../weapons/shield-animation.js';
import { HeldWeaponPose } from './held-weapon-pose.js';
import { clamp, damp } from '../../engine/math.js';
import type { EmoteId } from '../../domain/emotes.js';
import type { WalkingJoints } from './animation-contracts.js';
import { applyEmotePose } from './emote-animation.js';
export interface RemoteAnimationFrame {
  velocity: Vector3;
  position: Vector3;
  onGround: boolean;
  alive: boolean;
  blade: boolean;
  aiming: boolean;
  firing: boolean;
  blocking: boolean;
  shield: boolean;
  shieldActive: boolean;
  pitch: number;
  sliding: boolean;
  crouching: boolean;
  knockedDown: boolean;
  emote?: EmoteId | null;
  emoteTime?: number;
  localEye: Vector3 | null;
}
export interface RemoteAnimationRig {
  root: Object3D;
  joints: WalkingJoints;
  tag: Object3D;
  face: { eyes: Object3D; xeyes: Object3D } | null;
}
export function remoteAnimationFrame(velocity: Vector3, position: Vector3): RemoteAnimationFrame {
  return {
    velocity,
    position,
    onGround: true,
    alive: true,
    blade: false,
    aiming: false,
    firing: false,
    blocking: false,
    shield: false,
    shieldActive: false,
    pitch: 0,
    sliding: false,
    crouching: false,
    knockedDown: false,
    localEye: null,
  };
}
/** Owns remote gait and joint poses; model replacement does not reset the gait clock. */
export class RemoteAnimation {
  private walk = 0;
  private phase = 0;
  private aim = 0;
  private readonly weaponPose = new HeldWeaponPose();
  private readonly shieldAnimation = new ShieldAnimation();

  resetShield() {
    this.shieldAnimation.reset();
  }

  resetAim(aiming: boolean) {
    this.aim = Number(aiming);
  }

  update(frame: RemoteAnimationFrame, rig: RemoteAnimationRig, dt: number) {
    const J = rig.joints;
    const sp = Math.hypot(frame.velocity.x, frame.velocity.z);
    this.walk = damp(this.walk, clamp(sp / 4, 0, 1), 10, dt);
    const w = this.walk;
    this.phase += dt * (sp * 2.2 + (sp > 0.4 ? 3 : 0));
    const s = Math.sin(this.phase),
      c = Math.cos(this.phase);
    if (!frame.alive) {
      // slumped on the page until they respawn
      rig.root.rotation.x = damp(rig.root.rotation.x, Math.PI / 2, 5, dt);
      if (rig.face) {
        rig.face.eyes.visible = false;
        rig.face.xeyes.visible = true;
      }
      return;
    }
    if (rig.face) {
      rig.face.eyes.visible = true;
      rig.face.xeyes.visible = false;
    }
    if (frame.knockedDown) {
      J.gun.visible = true;
      if (frame.shield) this.shieldAnimation.update(frame.shieldActive, dt);
      J.hips.position.x = 0;
      J.hips.rotation.y = 0;
      J.hips.rotation.z = 0;
      J.torso.rotation.z = 0;
      J.headG.rotation.y = 0;
      J.headG.rotation.z = 0;
      J.armL.rotation.y = J.armR.rotation.y = 0;
      J.armL.rotation.z = J.armR.rotation.z = 0;
      J.foreL.rotation.y = J.foreR.rotation.y = 0;
      J.foreL.rotation.z = J.foreR.rotation.z = 0;
      J.legL.rotation.z = J.legR.rotation.z = 0;
      this.poseKnockdown(rig, dt);
      this.faceLocal(rig, frame);
      return;
    }
    rig.root.rotation.x = damp(rig.root.rotation.x, 0, 8, dt);
    if (frame.emote) {
      applyEmotePose(frame.emote, frame.emoteTime ?? 0, rig.root, J);
      const localEye = frame.localEye;
      rig.tag.rotation.y =
        -rig.root.rotation.y +
        (localEye ? Math.atan2(localEye.x - frame.position.x, localEye.z - frame.position.z) : 0);
      return;
    }
    J.gun.visible = true;
    J.hips.position.x = 0;
    J.hips.rotation.set(0, 0, 0);
    J.torso.rotation.z = 0;
    J.headG.rotation.y = 0;
    J.headG.rotation.z = 0;
    J.legL.rotation.z = 0;
    J.legR.rotation.z = 0;
    J.legL.rotation.x = s * 0.9 * w;
    J.legR.rotation.x = -s * 0.9 * w;
    J.shinL.rotation.x = Math.max(0, c) * 1.1 * w;
    J.shinR.rotation.x = Math.max(0, -c) * 1.1 * w;
    if (!frame.onGround) {
      J.legL.rotation.x = -0.5;
      J.legR.rotation.x = 0.6;
      J.shinL.rotation.x = 1.0;
      J.shinR.rotation.x = 0.5;
    }
    this.aim = frame.blade
      ? 0
      : damp(this.aim, Number(frame.aiming || frame.firing), frame.firing ? 35 : 18, dt);
    J.torso.rotation.x = -0.2 * w + (frame.sliding ? 0.5 : 0) + (frame.crouching ? 0.25 : 0);
    J.torso.rotation.y = frame.blade ? 0 : -0.14 - 0.16 * this.aim;
    J.gun.position.set(0, -0.3, 0);
    if (frame.shield) {
      J.torso.rotation.y = 0;
      this.shieldAnimation.update(frame.shieldActive, dt);
      this.shieldAnimation.thirdPerson(J);
    } else if (frame.blade) {
      const g = frame.blocking ? 1 : 0;
      J.armR.rotation.set(-0.9 - g * 0.9 - s * 0.6 * w * (1 - g), 0, -0.3 - g * 0.5);
      J.foreR.rotation.set(-1.0 - g * 0.6, 0, 0);
      J.armL.rotation.set(s * 0.8 * w * (1 - g) - g * 1.4, 0, 0);
      J.foreL.rotation.set(-0.5, 0, 0);
      if (frame.blocking) {
        this.weaponPose.guard(J);
      } else {
        J.gun.rotation.set(0, 0, 0);
      }
    } else {
      this.weaponPose.poseGun(J, this.aim, frame.pitch, 0, s * 0.1 * w);
    }
    J.hips.position.y = (frame.crouching ? 0.55 : 0.86) + Math.abs(c) * 0.07 * w;
    J.headG.rotation.x = clamp(-frame.pitch, -0.7, 0.7) * 0.7;
    this.faceLocal(rig, frame);
  }
  private faceLocal(rig: RemoteAnimationRig, frame: RemoteAnimationFrame) {
    const localEye = frame.localEye;
    rig.tag.rotation.y =
      -rig.root.rotation.y +
      (localEye ? Math.atan2(localEye.x - frame.position.x, localEye.z - frame.position.z) : 0);
  }
  private poseKnockdown(rig: RemoteAnimationRig, dt: number) {
    const J = rig.joints;
    // only the knockdown pose owns root pitch here; standing recovery runs after its early return
    rig.root.rotation.x = damp(rig.root.rotation.x, 0.55, 8, dt);
    J.hips.position.y = damp(J.hips.position.y, 0.32, 10, dt);
    J.torso.rotation.x = damp(J.torso.rotation.x, 0.6, 10, dt);
    J.torso.rotation.y = damp(J.torso.rotation.y, 0, 10, dt);
    J.legL.rotation.x = damp(J.legL.rotation.x, -1.1, 10, dt);
    J.legR.rotation.x = damp(J.legR.rotation.x, -0.8, 10, dt);
    J.shinL.rotation.x = damp(J.shinL.rotation.x, 1.2, 10, dt);
    J.shinR.rotation.x = damp(J.shinR.rotation.x, 0.9, 10, dt);
    J.armL.rotation.x = damp(J.armL.rotation.x, 0.9, 10, dt);
    J.armR.rotation.x = damp(J.armR.rotation.x, 0.7, 10, dt);
    J.foreL.rotation.x = damp(J.foreL.rotation.x, -0.4, 10, dt);
    J.foreR.rotation.x = damp(J.foreR.rotation.x, -0.3, 10, dt);
    J.headG.rotation.x = damp(J.headG.rotation.x, 0.2, 10, dt);
    J.gun.position.set(0, -0.3, 0);
    J.gun.rotation.set(0, 0, 0);
  }
}
