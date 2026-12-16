// Checked remote target/read model. Independent components own interpolation and presentation.
import * as THREE from 'three';
import { ONLINE_PLAYER_MAX_HP } from '../domain/player-health.js';
import type { RemoteServices, RemoteDamageTarget } from './remote/services.js';
import type {
  CharacterAppearance,
  CharacterPart,
} from '../presentation/models/character-contracts.js';
import type { RemoteAnimationRig } from '../presentation/characters/remote-animation.js';
import { buildRemoteNameTag } from '../presentation/characters/remote-name-tag.js';
import { RemoteRagdoll } from '../presentation/characters/remote-ragdoll.js';
import { RemoteGrapple } from '../presentation/remote-grapple.js';
import { RemoteInterpolation } from './remote/interpolation.js';
import {
  makeInkMaterial,
  setFill,
  setInk,
  type InkMaterial,
} from '../presentation/ink/materials.js';
import { INK } from '../shared/ink.js';
import { CHARACTER_INKS, type CharacterColor } from '../shared/character-color.js';
import { decodeEmoteFlags, type EmoteId } from '../domain/emotes.js';
import { buildHumanoid } from '../presentation/models/humanoid.js';
import { buildHeldWeapon } from '../presentation/models/held-weapon.js';
import { SHIELD_WEAPON_INDEX } from '../domain/shield.js';
import { buildRemoteShield } from '../presentation/models/held-shield.js';
import {
  RemoteAnimation,
  remoteAnimationFrame,
} from '../presentation/characters/remote-animation.js';

const CELEBRATION_COOLDOWN_SECONDS = 1;
const _v = new THREE.Vector3();
const WEAPON_KINDS = ['rifle', 'shotgun', 'sniper', 'blade'] as const;
const HIT: [Exclude<CharacterPart, 'shield'>, number][] = [
  ['head', 0.3],
  ['torso', 0.33],
  ['hips', 0.2],
  ['armL', 0.11],
  ['armR', 0.11],
  ['foreL', 0.1],
  ['foreR', 0.1],
  ['legL', 0.13],
  ['legR', 0.13],
  ['shinL', 0.11],
  ['shinR', 0.11],
];

export { encodeLocal } from '../domain/player-snapshots.js';

type RemoteModel = ReturnType<typeof buildHumanoid> & {
  tagG: THREE.Group;
  nameTag: ReturnType<typeof buildRemoteNameTag>;
  animation: RemoteAnimationRig;
  weapon: ReturnType<RemotePlayer['buildWeapon']>;
};
export class RemotePlayer {
  private displayName = 'paper';
  get name() {
    return this.displayName;
  }
  set name(name: string) {
    const next = name.slice(0, 14) || 'paper';
    if (next === this.displayName) return;
    this.displayName = next;
    if (this.root) this.model.nameTag.setName(next);
  }
  readonly isLocal = false;
  alive = true;
  shieldDurability = 0;
  private shieldRaised = false;
  spawnProtectedUntil = 0;
  parryWindow = false;
  knockedDown = false;
  idle = false;
  idleSince = 0;
  untouched = false;
  away = false;
  maxHp: number = ONLINE_PLAYER_MAX_HP;
  hp = this.maxHp;
  speed = 0;
  weaponIndex = 0;
  readonly body = {
    pos: new THREE.Vector3(0, -50, 0),
    vel: new THREE.Vector3(),
    halfW: 0.35,
    height: 1.75,
    onGround: true,
  };
  readonly center = new THREE.Vector3();
  readonly eye = new THREE.Vector3();
  readonly forward = new THREE.Vector3(0, 0, -1);
  readonly right = new THREE.Vector3(1, 0, 0);
  yaw = 0;
  pitch = 0;
  crouching = false;
  sliding = false;
  blocking = false;
  aiming = false;
  firing = false;
  emote: EmoteId | null = null;
  emoteT = 0;
  private nextCelebrationAt = 0;
  private readonly animation = new RemoteAnimation();
  private readonly death: RemoteRagdoll;
  private readonly animationFrame = remoteAnimationFrame(this.body.vel, this.body.pos);
  private flashT = 0;
  deadT = 0;
  kills = 0;
  deaths = 0;
  score = 0;
  lastSeen = 0;
  readonly mat: InkMaterial;
  readonly solid: THREE.ShaderMaterial;
  private readonly sight: THREE.ShaderMaterial;
  private readonly bandana: InkMaterial;
  private readonly releaseMaterials: () => void;
  readonly T: CharacterAppearance & { blockRadius: number } = {
    weapon: 'rifle',
    scale: 1.0,
    build: { bodyW: 1, headS: 1, limbR: 0.033 },
    blockRadius: 0,
  };
  readonly hit = HIT;
  readonly hitSpheres = HIT.map(() => new THREE.Vector3());
  readonly vel = new THREE.Vector3();
  private readonly deathPose = { center: this.center, position: this.body.pos, velocity: this.vel };
  private readonly interpolation = new RemoteInterpolation(this.body, this.vel);
  grappling = false;
  readonly gPoint = new THREE.Vector3();
  private readonly ropeView: RemoteGrapple;
  private model: RemoteModel;
  root: THREE.Group | null;
  private corpse = false;
  onDamage:
    ((target: RemoteDamageTarget, amount: number, from: THREE.Vector3 | null) => void) | null =
    null;
  constructor(
    private readonly services: RemoteServices,
    readonly id: string,
    name: string,
    readonly team: number,
    ink: number,
  ) {
    this.displayName = name.slice(0, 14) || 'paper';
    this.death = new RemoteRagdoll(services.scene, services.effects);
    this.mat = makeInkMaterial({ ink: INK.BLACK, shadeScale: 0, shadeBias: 1 });
    this.bandana = makeInkMaterial({ ink, fill: true, shadeScale: 0, shadeBias: 1 });
    this.solid = makeInkMaterial({ ink: INK.BLACK, fill: true, side: THREE.DoubleSide });
    this.sight = makeInkMaterial({ ink: INK.RED, fill: true });
    this.releaseMaterials = services.resources.retain([
      this.mat,
      this.solid,
      this.sight,
      this.bandana,
    ]);
    this.model = this.buildModel();
    this.root = this.model.root;
    this.ropeView = new RemoteGrapple(services.scene, services.resources, ink);
  }
  get ink() {
    return this.bandana.inkId;
  }
  setColor(color: CharacterColor) {
    const ink = CHARACTER_INKS[color];
    setInk(this.bandana, ink);
    this.ropeView.setInk(ink);
    if (this.root) {
      this.model.nameTag.setHealthInk(ink);
      if (this.model.weapon?.accent) setInk(this.model.weapon.accent, ink);
    }
  }
  get parts() {
    return this.model.parts;
  }
  get J() {
    return this.model.J;
  }
  get face() {
    return this.model.face;
  }
  get tagG() {
    return this.model.tagG;
  }
  get rope() {
    return this.ropeView.rope;
  }
  get hook() {
    return this.ropeView.hook;
  }
  private get animationRig() {
    return this.model.animation;
  }
  private buildModel(): RemoteModel {
    const weapon = this.buildWeapon();
    const model = buildHumanoid(
      this.mat,
      this.solid,
      this.T,
      (gun) => {
        if (weapon) gun.add(weapon.model);
      },
      this.bandana,
    );
    this.mountWeapon(model.J);
    model.root.visible = false;
    this.services.scene.add(model.root);
    const tagG = new THREE.Group();
    model.root.add(tagG);
    tagG.position.y = 2.25;
    const nameTag = buildRemoteNameTag(this.ink);
    nameTag.setName(this.name);
    nameTag.setHealth(this.hp, this.maxHp);
    tagG.add(nameTag.mesh);
    const animation: RemoteAnimationRig = {
      root: model.root,
      joints: model.J,
      tag: tagG,
      face: model.face,
    };
    this.corpse = false;
    this.services.resources.track(model.root);
    return { ...model, tagG, nameTag, animation, weapon };
  }
  private buildWeapon(): { model: THREE.Group; accent?: InkMaterial } | null {
    if (this.weaponIndex === SHIELD_WEAPON_INDEX)
      return this.shieldDurability > 0 ? buildRemoteShield(this.ink) : null;
    return buildHeldWeapon(WEAPON_KINDS[this.weaponIndex], {
      mat: this.mat,
      dark: this.solid,
      red: this.sight,
    });
  }
  private mountWeapon(joints: RemoteModel['J']) {
    // The rig faces +Z; its negative-X limb (foreL) is the avatar's own right.
    const hand = this.weaponIndex === SHIELD_WEAPON_INDEX ? joints.foreL : joints.foreR;
    if (joints.gun.parent !== hand) hand.add(joints.gun);
  }
  // knocked flat with some physics: the whole figure tumbles away as debris (bits come off on a
  // big hit), and a fresh figure is drawn when the player comes back
  ragdoll(dir: THREE.Vector3 | null = null, over = false) {
    if (this.corpse) return;
    this.setShield(0);
    this.corpse = true;
    this.tagG.visible = false;
    this.ropeView.hide();
    this.death.perform(this.animationRig, this.deathPose, dir, over, this.ink);
    this.root = null;
  }

  get isBlocking() {
    return this.blocking;
  }
  get shieldActive() {
    return (
      this.alive &&
      !this.away &&
      !this.knockedDown &&
      !this.emote &&
      this.weaponIndex === SHIELD_WEAPON_INDEX &&
      this.shieldDurability > 0 &&
      this.shieldRaised
    );
  }
  setShield(durability: number) {
    const hadShield = this.shieldDurability > 0;
    this.shieldDurability = durability;
    if (durability === 0) this.shieldRaised = false;
    if (this.weaponIndex === SHIELD_WEAPON_INDEX && hadShield !== durability > 0)
      this.replaceWeapon();
  }
  get blockRadius() {
    return 0;
  }
  setWeapon(i: number) {
    if (i !== SHIELD_WEAPON_INDEX && !WEAPON_KINDS[i]) i = 0;
    if (i === this.weaponIndex) return;
    this.weaponIndex = i;
    this.replaceWeapon();
  }
  private replaceWeapon() {
    if (!this.root) return;
    if (this.model.weapon) this.services.resources.release(this.model.weapon.model);
    this.mountWeapon(this.J);
    this.model.weapon = this.buildWeapon();
    if (this.model.weapon) {
      this.J.gun.add(this.model.weapon.model);
      this.services.resources.track(this.model.weapon.model);
    }
    this.animation.resetShield();
  }
  get snapA() {
    return this.interpolation.previous;
  }
  get snapB() {
    return this.interpolation.next;
  }
  private updateEmote(next: EmoteId | null, position: THREE.Vector3, receivedAt: number) {
    if (next === this.emote) return;
    this.emote = next;
    this.emoteT = 0;
    // Only throttle sound. The timestamp comes from the receiving client's clock.
    if (!next || !this.alive || this.away || receivedAt < this.nextCelebrationAt) return;
    this.nextCelebrationAt = receivedAt + CELEBRATION_COOLDOWN_SECONDS;
    this.services.celebration?.(position);
  }
  push(snap: readonly number[] | null, t: number) {
    if (!snap) return;
    const latest = this.interpolation.push(snap, t);
    this.setWeapon(snap[5]);
    const f = snap[6];
    this.crouching = !!(f & 1);
    this.sliding = !!(f & 2);
    const holdingShield = this.weaponIndex === SHIELD_WEAPON_INDEX;
    this.shieldRaised = holdingShield && !!(f & 4);
    this.blocking = !holdingShield && !!(f & 4);
    this.aiming = !!(f & 8);
    this.body.onGround = !!(f & 16);
    this.firing = !!(f & 32);
    const wasAlive = this.alive;
    this.alive = !!(f & 64);
    this.hp = snap[7];
    if (this.root) this.model.nameTag.setHealth(this.hp, this.maxHp);
    if (snap.length > 10) this.vel.set(snap[8], snap[9], snap[10]);
    else this.vel.set(0, 0, 0);
    this.grappling = !!(f & 128) && snap.length > 13;
    if (this.grappling) this.gPoint.set(snap[11], snap[12], snap[13]);
    this.parryWindow = !!(f & 256);
    const idle = !!(f & 512);
    if (idle && !this.idle) this.idleSince = t;
    this.idle = idle;
    this.untouched = !!(f & 1024);
    this.away = !!(f & 2048);
    this.knockedDown = !!(f & 4096);
    this.updateEmote(decodeEmoteFlags(f), latest.p, t);
    if (wasAlive && !this.alive) this.deadT = 0;
    if (this.alive && this.corpse) {
      this.spawnProtectedUntil = performance.now() + 2000;
      this.model = this.buildModel();
      this.root = this.model.root;
      this.animation.resetAim(this.aiming);
      this.interpolation.clearPrevious();
      this.body.pos.copy(latest.p);
    }
    const root = this.root;
    if (!root) return;
    if (this.away) root.visible = false;
    else if (!root.visible) {
      this.body.pos.copy(latest.p);
      root.visible = true;
    }
  }
  // damage dealt to this player by the host's bots or by another player's shot goes to its owner
  takeDamage(amount: number, fromPos: THREE.Vector3 | null = null) {
    if (this.onDamage) this.onDamage(this, amount, fromPos);
  }
  knockback() {
    /* the owner's client applies its own physics */
  }
  tryBlockMelee(e: { center: THREE.Vector3 }) {
    if (!this.alive || !this.blocking) return false;
    _v.subVectors(e.center, this.eye).normalize();
    return _v.dot(this.forward) > 0.35;
  }
  tryDeflect(): false {
    return false;
  }
  flash() {
    this.flashT = 0.08;
    setFill(this.mat, true);
  }
  update(dt: number, now: number) {
    if (this.flashT > 0) {
      this.flashT -= dt;
      if (this.flashT <= 0) setFill(this.mat, false);
    }
    const angles = this.interpolation.update(dt, now);
    if (angles) {
      this.yaw = angles.yaw;
      this.pitch = angles.pitch;
    }
    this.speed = this.body.vel.length();
    this.body.height = this.crouching ? 1.05 : 1.75;
    this.eye.set(this.body.pos.x, this.body.pos.y + (this.crouching ? 0.88 : 1.6), this.body.pos.z);
    this.center.set(this.body.pos.x, this.body.pos.y + this.body.height * 0.55, this.body.pos.z);
    this.forward.set(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch),
    );
    this.right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    if (!this.alive) this.deadT += dt;
    if (!this.root) {
      for (const hs of this.hitSpheres) hs.set(0, -100, 0);
      this.rope.visible = false;
      this.hook.visible = false;
      return;
    }
    this.root.position.copy(this.body.pos);
    this.root.rotation.y = this.yaw + Math.PI;
    this._animate(dt);
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < HIT.length; i++)
      this.hitSpheres[i].setFromMatrixPosition(this.parts[HIT[i][0]].matrixWorld);
    this._updateRope();
  }
  private _updateRope() {
    this.ropeView.update(
      this.grappling && this.alive && !this.away,
      this.body.pos,
      this.right,
      this.gPoint,
    );
  }

  private _animate(dt: number) {
    const frame = this.animationFrame;
    frame.onGround = this.body.onGround;
    frame.alive = this.alive;
    frame.blade = WEAPON_KINDS[this.weaponIndex] === 'blade';
    frame.aiming = this.aiming;
    frame.firing = this.firing;
    frame.blocking = this.blocking;
    frame.shield = this.weaponIndex === SHIELD_WEAPON_INDEX && this.shieldDurability > 0;
    frame.shieldActive = this.shieldActive;
    frame.pitch = this.pitch;
    frame.sliding = this.sliding;
    frame.crouching = this.crouching;
    frame.knockedDown = this.knockedDown;
    if (this.alive && this.emote) this.emoteT += dt;
    else this.emoteT = 0;
    frame.emote = this.alive ? this.emote : null;
    frame.emoteTime = this.emoteT;
    frame.localEye = this.alive ? this.services.localEye() : null;
    this.animation.update(frame, this.animationRig, dt);
  }

  dispose() {
    if (this.root) this.services.resources.release(this.root);
    this.ropeView.dispose();
    this.releaseMaterials();
  }
}
