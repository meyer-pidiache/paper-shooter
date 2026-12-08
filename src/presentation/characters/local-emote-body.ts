import * as THREE from 'three';
import type { SceneResourcePort } from '../../engine/ports.js';
import type { EmoteId } from '../../domain/emotes.js';
import { CHARACTER_INKS, type CharacterColor } from '../../shared/character-color.js';
import { INK } from '../../shared/ink.js';
import { makeInkMaterial, setInk, type InkMaterial } from '../ink/materials.js';
import { buildHumanoid } from '../models/humanoid.js';
import type { CharacterAppearance } from '../models/character-contracts.js';
import { applyEmotePose } from './emote-animation.js';

const LOCAL_APPEARANCE: CharacterAppearance = {
  weapon: 'rifle',
  scale: 1.0,
  build: { bodyW: 1, headS: 1, limbR: 0.033 },
};

/** Owns the local player's 3rd-person humanoid body, built lazily on first emote. */
export class LocalEmoteBody {
  private color: CharacterColor;
  private mat: InkMaterial | null = null;
  private model: ReturnType<typeof buildHumanoid> | null = null;
  private disposed = false;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly resources: SceneResourcePort,
    color: CharacterColor = 'blue',
  ) {
    this.color = color;
  }

  private ensureModel() {
    if (this.model) return this.model;
    const mat = makeInkMaterial({ ink: CHARACTER_INKS[this.color], shadeScale: 0, shadeBias: 1 });
    const solid = makeInkMaterial({ ink: INK.BLACK, fill: true, side: THREE.DoubleSide });
    const model = buildHumanoid(mat, solid, LOCAL_APPEARANCE, () => {});
    model.root.visible = false;
    this.scene.add(model.root);
    this.resources.track(model.root);
    this.mat = mat;
    this.model = model;
    return model;
  }

  setColor(color: CharacterColor) {
    this.color = color;
    if (this.mat) setInk(this.mat, CHARACTER_INKS[color]);
  }

  update(
    emote: EmoteId | null,
    emoteTime: number,
    position: THREE.Vector3,
    facingYaw: number,
    visible: boolean,
  ) {
    if (this.disposed || !visible || !emote) {
      if (this.model) this.model.root.visible = false;
      return;
    }
    const model = this.ensureModel();
    model.root.visible = true;
    model.root.position.copy(position);
    model.root.rotation.y = facingYaw + Math.PI;
    applyEmotePose(emote, emoteTime, model.root, model.J);
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.model) {
      this.resources.release(this.model.root);
      this.model = null;
      this.mat = null;
    }
  }
}
