import type { WeaponFrame } from '../../domain/weapon-frame.js';
import type { SceneResourcePort } from '../../engine/ports.js';
import { Spring3 } from '../../engine/math.js';
import { buildHeldShield } from '../../presentation/models/held-shield.js';
import { setInk } from '../../presentation/ink/materials.js';
import { ShieldAnimation } from '../../presentation/weapons/shield-animation.js';

export class Shield {
  readonly kind = 'shield';
  readonly name = 'SHIELD';
  readonly hint = 'hold Fire to block';
  readonly isGun = false;
  readonly scope = false;
  readonly aimAmt = 0;
  readonly adsFov = 60;
  readonly spreadPx = 0;
  readonly recoil = new Spring3();
  readonly recoilRot = new Spring3();
  readonly root;
  private readonly accent;
  private readonly animation = new ShieldAnimation();
  active = false;
  inputEnabled = true;

  constructor(
    private readonly resources: SceneResourcePort,
    color: number,
    public durability: number,
  ) {
    const { model, accent } = buildHeldShield(color, { firstPerson: true });
    this.root = model;
    this.accent = accent;
    this.root.scale.setScalar(0.62);
    this.root.visible = false;
  }

  setColor(ink: number) {
    setInk(this.accent, ink);
  }

  equip() {
    this.animation.reset();
    this.animation.firstPerson(this.root);
    this.root.visible = true;
  }

  unequip() {
    this.cancelGuard();
    this.root.visible = false;
  }

  cancelGuard() {
    this.active = false;
  }

  animate(dt: number, frame: WeaponFrame) {
    this.active = this.inputEnabled && !frame.blockFire && frame.fire;
    this.animation.update(this.active, dt);
    this.animation.firstPerson(this.root);
    this.root.position.add(this.recoil.update(dt));
    const rotation = this.recoilRot.update(dt);
    this.root.rotation.x += rotation.x;
    this.root.rotation.z += rotation.z;
  }

  dispose() {
    this.resources.release(this.root);
  }
}
