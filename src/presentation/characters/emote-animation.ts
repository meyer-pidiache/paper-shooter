import type { Object3D } from 'three';
import type { EmoteId } from '../../domain/emotes.js';
import type { WalkingJoints } from './animation-contracts.js';

function resetJoints(J: WalkingJoints) {
  J.hips.position.set(0, 0.86, 0);
  J.hips.rotation.set(0, 0, 0);
  J.torso.rotation.set(0, 0, 0);
  J.headG.rotation.set(0, 0, 0);
  J.armL.rotation.set(0, 0, 0);
  J.armR.rotation.set(0, 0, 0);
  J.foreL.rotation.set(0, 0, 0);
  J.foreR.rotation.set(0, 0, 0);
  J.legL.rotation.set(0, 0, 0);
  J.legR.rotation.set(0, 0, 0);
  J.shinL.rotation.set(0, 0, 0);
  J.shinR.rotation.set(0, 0, 0);
}

/** Procedural joint choreography shared by the local 3rd-person body and remote replicas. */
export function applyEmotePose(emote: EmoteId, t: number, root: Object3D, J: WalkingJoints) {
  resetJoints(J);
  root.rotation.x = 0;
  J.gun.visible = false;

  switch (emote) {
    case 'wave': {
      const sway = Math.sin(t * 3.4);
      const wave = Math.sin(t * 11.5);
      J.hips.position.y = 0.86 + Math.abs(Math.sin(t * 3.4)) * 0.03;
      J.hips.rotation.z = sway * 0.06;
      J.torso.rotation.z = -sway * 0.08;
      J.torso.rotation.y = 0.14;
      J.headG.rotation.z = 0.14 + sway * 0.08;
      J.headG.rotation.x = -0.06;
      // Right arm raised high waving hello
      J.armR.rotation.set(-2.55, 0.1, -0.35 + wave * 0.18);
      J.foreR.rotation.set(-0.25, 0, -0.3 + wave * 0.55);
      // Left hand relaxed on hip
      J.armL.rotation.set(0.15, 0, 0.45);
      J.foreL.rotation.set(-0.7, 0, -0.55);
      J.legL.rotation.z = 0.06;
      J.legR.rotation.z = -0.06;
      break;
    }

    case 'floss': {
      const beat = t * 8.2;
      const sway = Math.sin(beat);
      const frontBack = Math.sin(beat * 0.5) >= 0 ? 1 : -1;
      const bounce = Math.abs(Math.cos(beat)) * 0.06;
      J.hips.position.set(sway * 0.16, 0.82 + bounce, 0);
      J.hips.rotation.z = -sway * 0.14;
      J.hips.rotation.y = sway * 0.12;
      J.torso.rotation.z = sway * 0.12;
      J.torso.rotation.y = -sway * 0.18;
      J.headG.rotation.z = -sway * 0.1;
      // Straight arms swing together opposite the hips, alternating front/back
      const armZ = -sway * 0.85;
      const armX = frontBack * 0.28 + Math.abs(sway) * 0.15 * frontBack;
      J.armL.rotation.set(armX, 0, armZ - 0.12);
      J.armR.rotation.set(armX, 0, armZ + 0.12);
      J.foreL.rotation.set(-0.1, 0, 0);
      J.foreR.rotation.set(-0.1, 0, 0);
      // Knees absorb the hip swing
      J.legL.rotation.set(-0.18, 0, 0.14 + sway * 0.12);
      J.legR.rotation.set(-0.18, 0, -0.14 + sway * 0.12);
      J.shinL.rotation.x = 0.32;
      J.shinR.rotation.x = 0.32;
      break;
    }

    case 'take-the-l': {
      const beat = t * 7.8;
      const side = Math.sin(beat);
      const hop = Math.abs(Math.sin(beat));
      const leftUp = Math.max(0, side);
      const rightUp = Math.max(0, -side);
      J.hips.position.set(side * 0.09, 0.84 + hop * 0.16, 0);
      J.hips.rotation.z = side * 0.12;
      J.torso.rotation.z = -side * 0.14;
      J.torso.rotation.x = -0.08;
      J.headG.rotation.z = side * 0.18;
      // Right hand raised to forehead making the "L"
      J.armR.rotation.set(-2.05, -0.35, -0.45);
      J.foreR.rotation.set(-1.35, 0.2, 0.25);
      // Left arm extended out to balance
      J.armL.rotation.set(-0.2, 0, 1.05 + side * 0.22);
      J.foreL.rotation.set(-0.35, 0, 0.25);
      // Alternating high-knee kicks
      J.legL.rotation.set(-1.15 * leftUp + 0.18 * rightUp, 0, 0.22 * leftUp);
      J.shinL.rotation.set(0.95 * leftUp + 0.1 * rightUp, 0, 0);
      J.legR.rotation.set(-1.15 * rightUp + 0.18 * leftUp, 0, -0.22 * rightUp);
      J.shinR.rotation.set(0.95 * rightUp + 0.1 * leftUp, 0, 0);
      break;
    }

    case 'default-dance': {
      const cycle = t % 4.0;
      const groove = Math.sin(t * 9.0);
      const bounce = Math.abs(Math.sin(t * 9.0));
      if (cycle < 0.85) {
        // Beat 1: Clap!
        const clap = Math.pow(Math.sin((cycle / 0.85) * Math.PI), 2);
        J.hips.position.y = 0.86 - clap * 0.08;
        J.torso.rotation.x = 0.12 * clap;
        J.armL.rotation.set(-1.2, 0.55 * clap, 0.35 - 0.55 * clap);
        J.foreL.rotation.set(-0.7, 0.45 * clap, 0);
        J.armR.rotation.set(-1.2, -0.55 * clap, -0.35 + 0.55 * clap);
        J.foreR.rotation.set(-0.7, -0.45 * clap, 0);
        J.legL.rotation.set(-0.2 * clap, 0, 0.12);
        J.legR.rotation.set(-0.2 * clap, 0, -0.12);
        J.shinL.rotation.x = 0.4 * clap;
        J.shinR.rotation.x = 0.4 * clap;
      } else if (cycle < 2.2) {
        // Beat 2: Step-and-point shoulder groove
        J.hips.position.set(groove * 0.12, 0.82 + bounce * 0.08, 0);
        J.torso.rotation.y = groove * 0.35;
        J.torso.rotation.z = -groove * 0.12;
        J.headG.rotation.y = -groove * 0.2;
        J.armL.rotation.set(-1.1 + groove * 0.5, 0, 0.55);
        J.foreL.rotation.set(-0.9 - groove * 0.3, 0, 0);
        J.armR.rotation.set(-1.1 - groove * 0.5, 0, -0.55);
        J.foreR.rotation.set(-0.9 + groove * 0.3, 0, 0);
        J.legL.rotation.set(-0.45 * Math.max(0, groove), 0, 0.14);
        J.shinL.rotation.x = 0.65 * Math.max(0, groove);
        J.legR.rotation.set(-0.45 * Math.max(0, -groove), 0, -0.14);
        J.shinR.rotation.x = 0.65 * Math.max(0, -groove);
      } else if (cycle < 3.25) {
        // Beat 3: Double-arm swing & spin
        const p = (cycle - 2.2) / 1.05;
        J.hips.position.y = 0.84 + Math.sin(p * Math.PI * 2) * 0.08;
        J.hips.rotation.y = p * Math.PI * 2;
        J.armL.rotation.set(-0.7, 0, 1.1);
        J.armR.rotation.set(-0.7, 0, -1.1);
        J.foreL.rotation.set(-0.5, 0, 0);
        J.foreR.rotation.set(-0.5, 0, 0);
        J.legL.rotation.set(-0.25, 0, 0.12);
        J.legR.rotation.set(0.25, 0, -0.12);
        J.shinL.rotation.x = 0.35;
        J.shinR.rotation.x = 0.2;
      } else {
        // Beat 4: Finale pose!
        const p = Math.min(1, (cycle - 3.25) / 0.25);
        J.hips.position.y = 0.82;
        J.torso.rotation.x = -0.12 * p;
        J.headG.rotation.z = 0.16 * p;
        J.armL.rotation.set(0.1, 0, 0.65 * p);
        J.foreL.rotation.set(-0.9 * p, 0, -0.6 * p);
        J.armR.rotation.set(-1.6 * p, 0, -0.45 * p);
        J.foreR.rotation.set(-0.4 * p, 0, 0);
        J.legL.rotation.set(-0.18, 0, 0.2);
        J.legR.rotation.set(-0.18, 0, -0.2);
        J.shinL.rotation.x = 0.35;
        J.shinR.rotation.x = 0.35;
      }
      break;
    }

    case 'orange-justice': {
      const beat = t * 9.4;
      const s = Math.sin(beat);
      const c = Math.cos(beat);
      const knee = (1 - Math.abs(s)) * 0.45;
      J.hips.position.set(s * 0.11, 0.78 + Math.abs(s) * 0.1, 0);
      J.hips.rotation.z = s * 0.1;
      J.torso.rotation.x = -0.14 + c * 0.2;
      J.torso.rotation.y = s * 0.28;
      J.headG.rotation.x = 0.1 - c * 0.15;
      // Energetic opposing diagonal arm waves
      J.armL.rotation.set(-1.25 + c * 0.95, 0.2, 0.65 + s * 0.55);
      J.foreL.rotation.set(-0.75 - s * 0.45, 0, 0.35 * c);
      J.armR.rotation.set(-1.25 - c * 0.95, -0.2, -0.65 + s * 0.55);
      J.foreR.rotation.set(-0.75 + s * 0.45, 0, -0.35 * c);
      // Wide athletic knee pump
      J.legL.rotation.set(-0.3 - knee, 0, 0.24);
      J.legR.rotation.set(-0.3 - knee, 0, -0.24);
      J.shinL.rotation.x = 0.55 + knee * 1.1;
      J.shinR.rotation.x = 0.55 + knee * 1.1;
      break;
    }

    case 'dab': {
      // Quick snap into dab, hold, then relax
      const snap = Math.min(1, t / 0.22);
      const ease = 1 - Math.pow(1 - snap, 3);
      const relax = t > 1.35 ? Math.max(0, 1 - (t - 1.35) / 0.45) : 1;
      const p = ease * relax;
      J.hips.position.y = 0.86 - 0.14 * p;
      J.hips.rotation.y = -0.25 * p;
      J.torso.rotation.set(0.18 * p, 0.35 * p, 0.22 * p);
      // Head tucked into left elbow
      J.headG.rotation.set(0.55 * p, 0.42 * p, 0.22 * p);
      // Left arm bent across face
      J.armL.rotation.set(-1.65 * p, -0.55 * p, 0.45 * p);
      J.foreL.rotation.set(-1.25 * p, -0.5 * p, -0.4 * p);
      // Right arm extended straight out and up
      J.armR.rotation.set(-0.55 * p, 0.2 * p, -2.15 * p);
      J.foreR.rotation.set(-0.08 * p, 0, 0);
      // Wide power stance
      J.legL.rotation.set(-0.32 * p, 0, 0.26 * p);
      J.legR.rotation.set(-0.24 * p, 0, -0.26 * p);
      J.shinL.rotation.x = 0.55 * p;
      J.shinR.rotation.x = 0.45 * p;
      break;
    }
  }
}
