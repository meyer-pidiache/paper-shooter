import { expect, it, vi } from 'vitest';
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three';
import { SceneResources } from '../../../src/engine/resources.js';
import { RemoteGrapple } from '../../../src/presentation/remote-grapple.js';
import {
  RemoteAnimation,
  remoteAnimationFrame,
} from '../../../src/presentation/characters/remote-animation.js';
import { buildHumanoid } from '../../../src/presentation/models/humanoid.js';
import { RemotePlayer } from '../../../src/gameplay/remote-player.js';
import { EMOTE_FLAG_SHIFT, emoteCode } from '../../../src/domain/emotes.js';
import { INK } from '../../../src/shared/ink.js';
it('projects and retires remote ropes independently without changing borrowed endpoints', () => {
  const scene = new Scene(),
    resources = new SceneResources();
  const first = new RemoteGrapple(scene, resources),
    second = new RemoteGrapple(scene, resources);
  const position = new Vector3(1, 0, 2),
    right = new Vector3(1, 0, 0),
    point = new Vector3(5, 6, 7);
  first.update(true, position, right, point);
  expect(first.rope.visible).toBe(true);
  expect(first.hook.position).toEqual(point);
  expect(first.rope.scale.y).toBeCloseTo(point.distanceTo(new Vector3(1.35, 1.25, 2)));
  expect(point).toEqual(new Vector3(5, 6, 7));
  second.update(true, new Vector3(), right, new Vector3(0, 4, 0));
  const secondPosition = second.rope.position.clone();
  first.hide();
  expect(first.hook.visible).toBe(false);
  first.dispose();
  expect(second.rope.position).toEqual(secondPosition);
  expect(second.rope.parent).toBe(scene);
  second.dispose();
  expect(resources.resourceCount).toBe(0);
});
it('owns remote guard, airborne and slumped poses while leaving the borrowed frame unchanged', () => {
  const resources = new SceneResources();
  const model = buildHumanoid(new MeshBasicMaterial(), new MeshBasicMaterial(), {
    weapon: 'rifle',
    scale: 1,
  });
  resources.track(model.root);
  try {
    const rig = { root: model.root, joints: model.J, face: model.face, tag: new Group() };
    const frame = remoteAnimationFrame(new Vector3(0, 1, 8), new Vector3());
    frame.onGround = false;
    frame.blade = true;
    frame.blocking = true;
    frame.localEye = new Vector3(3, 2, 5);
    const before = JSON.stringify(frame);
    const animation = new RemoteAnimation();
    animation.update(frame, rig, 0.1);
    expect(JSON.stringify(frame)).toBe(before);
    expect(model.J.legL.rotation.x).toBe(-0.5);
    expect(model.J.armR.rotation.z).toBe(-0.8);
    expect(model.face.eyes.visible).toBe(true);
    frame.alive = false;
    const tag = rig.tag.rotation.y;
    animation.update(frame, rig, 0.1);
    expect(model.face.xeyes.visible).toBe(true);
    expect(model.root.rotation.x).toBeGreaterThan(0);
    expect(rig.tag.rotation.y).toBe(tag);
  } finally {
    resources.dispose();
  }
});

it('lets the knockdown pose own the root pitch and recovers to standing afterwards', () => {
  const resources = new SceneResources();
  const model = buildHumanoid(new MeshBasicMaterial(), new MeshBasicMaterial(), {
    weapon: 'rifle',
    scale: 1,
  });
  resources.track(model.root);
  try {
    const rig = { root: model.root, joints: model.J, face: model.face, tag: new Group() };
    const frame = remoteAnimationFrame(new Vector3(), new Vector3());
    frame.knockedDown = true;
    const animation = new RemoteAnimation();
    for (let i = 0; i < 60; i++) animation.update(frame, rig, 1 / 60);
    expect(model.root.rotation.x).toBeCloseTo(0.55, 2);
    frame.knockedDown = false;
    for (let i = 0; i < 60; i++) animation.update(frame, rig, 1 / 60);
    expect(model.root.rotation.x).toBeCloseTo(0, 2);
  } finally {
    resources.dispose();
  }
});

it('lowers a held shield while knocked down so recovery does not snap it back up', () => {
  const resources = new SceneResources();
  const model = buildHumanoid(new MeshBasicMaterial(), new MeshBasicMaterial(), {
    weapon: 'rifle',
    scale: 1,
  });
  resources.track(model.root);
  try {
    const rig = { root: model.root, joints: model.J, face: model.face, tag: new Group() };
    const frame = remoteAnimationFrame(new Vector3(), new Vector3());
    frame.shield = true;
    frame.shieldActive = true;
    const animation = new RemoteAnimation();
    for (let i = 0; i < 60; i++) animation.update(frame, rig, 1 / 60);
    frame.knockedDown = true;
    frame.shieldActive = false;
    for (let i = 0; i < 60; i++) animation.update(frame, rig, 1 / 60);
    frame.knockedDown = false;
    animation.update(frame, rig, 1 / 60);
    expect(model.J.armL.rotation.z).toBeLessThan(-0.4);
  } finally {
    resources.dispose();
  }
});

it('clears emote-only joint transforms before applying knockdown', () => {
  const resources = new SceneResources();
  const model = buildHumanoid(new MeshBasicMaterial(), new MeshBasicMaterial(), {
    weapon: 'rifle',
    scale: 1,
  });
  resources.track(model.root);
  try {
    const rig = { root: model.root, joints: model.J, face: model.face, tag: new Group() };
    const frame = remoteAnimationFrame(new Vector3(), new Vector3());
    frame.emote = 'floss';
    frame.knockedDown = true;
    model.J.gun.visible = false;
    model.J.hips.rotation.y = 1;
    model.J.armL.rotation.z = 1;
    const animation = new RemoteAnimation();
    animation.update(frame, rig, 1 / 60);
    expect(model.J.gun.visible).toBe(true);
    expect(model.J.hips.rotation.y).toBe(0);
    expect(model.J.armL.rotation.z).toBe(0);
  } finally {
    resources.dispose();
  }
});

it('replaces the right-hand weapon with the selected shield and recolors its accent', () => {
  const scene = new Scene();
  const resources = new SceneResources();
  const remote = new RemotePlayer(
    {
      scene,
      resources,
      effects: { debris() {}, blood() {}, bloodPool() {} },
      localEye: () => null,
    },
    'peer',
    'paper',
    0,
    INK.BLUE,
  );
  try {
    const before = resources.resourceCount;
    const state = (weapon: number, blocking: boolean) => [
      0,
      0,
      0,
      0,
      0,
      weapon,
      64 | 16 | (blocking ? 4 : 0),
      100,
      0,
      0,
      0,
    ];
    const rifle = remote.J.gun.children.find((child) => child instanceof Group);
    remote.setShield(5);
    expect(rifle?.parent).toBe(remote.J.gun);
    remote.push(state(4, false), 1);
    remote.update(0.05, 1.1);
    const shield = remote.J.gun.children.find((child) => child instanceof Group);
    expect(shield).toBeDefined();
    expect(shield?.parent).toBe(remote.J.gun);
    expect(rifle?.parent).toBeNull();
    // The rig faces +Z, so its negative-X arm (armL) holds the shield.
    const resting = remote.J.armL.rotation.x;
    remote.push(state(4, true), 1.2);
    remote.update(0.05, 1.2);
    expect(remote.shieldActive).toBe(true);
    expect(remote.blocking).toBe(false);
    expect(remote.J.armL.rotation.x).toBeLessThan(resting);
    remote.setColor('green');
    let recolored = false;
    shield?.traverse((part) => {
      if ('material' in part && (part.material as { inkId?: number }).inkId === INK.GREEN)
        recolored = true;
    });
    expect(recolored).toBe(true);
    remote.push(state(0, true), 1.3);
    expect(remote.shieldDurability).toBe(5);
    expect(remote.shieldActive).toBe(false);
    expect(shield?.parent).toBeNull();
    expect(resources.resourceCount).toBe(before);
  } finally {
    remote.dispose();
    resources.dispose();
  }
});

it('uses the latest snapshot to mount the weapon and raise or lower it while aiming', () => {
  const scene = new Scene();
  const resources = new SceneResources();
  const remote = new RemotePlayer(
    {
      scene,
      resources,
      effects: { debris() {}, blood() {}, bloodPool() {} },
      localEye: () => null,
    },
    'peer',
    'paper',
    0,
    INK.BLUE,
  );
  const snapshot = (weapon: number, flags: number, time: number, pitch = 0.2, dt = 0.25) => {
    remote.push([0, 0, 0, 0.3, pitch, weapon, flags, 100, 0, 0, 0], time);
    remote.update(dt, time + 0.1);
    return remote.J.gun.children.find((child) => child instanceof Group)!;
  };
  const barrelLength = (weapon: Group) =>
    weapon.children.find(
      (part): part is Mesh<CylinderGeometry> =>
        part instanceof Mesh && part.geometry instanceof CylinderGeometry,
    )?.geometry.parameters.height;
  const checkSupport = (weapon: Group) => {
    const receiver = weapon.children.find(
      (part) => part instanceof Mesh && part.geometry instanceof BoxGeometry,
    ) as Mesh<BoxGeometry>;
    const mitten = remote.J.foreL.children.find(
      (part) => part instanceof Mesh && part.geometry instanceof SphereGeometry,
    ) as Mesh<SphereGeometry>;
    receiver.geometry.computeBoundingBox();
    const hand = receiver.worldToLocal(mitten.getWorldPosition(new Vector3()));
    const nearest = receiver.geometry.boundingBox!.clampPoint(hand, new Vector3());
    expect(nearest.distanceTo(hand) * weapon.scale.x).toBeLessThan(
      mitten.geometry.parameters.radius * Math.min(...mitten.scale.toArray()),
    );
  };
  const alive = 64 | 16;
  const aim = 8;
  const gunHeight = () => remote.J.gun.getWorldPosition(new Vector3()).y;
  try {
    const rifle = snapshot(0, alive, 1);
    expect(barrelLength(rifle)).toBe(0.42);
    const carryHeight = gunHeight();
    const firing = 32;
    remote.push([0, 0, 0, 0.3, 0.2, 0, alive | firing, 100, 0, 0, 10], 1.5);
    remote.update(0.15, 1.6);
    expect(remote.aiming).toBe(false);
    expect(gunHeight()).toBeGreaterThan(carryHeight + 0.2);
    expect(remote.J.gun.getWorldDirection(new Vector3()).dot(remote.forward)).toBeGreaterThan(
      0.999,
    );
    expect(snapshot(0, alive | aim, 2)).toBe(rifle);
    expect(gunHeight()).toBeGreaterThan(carryHeight + 0.2);
    expect(remote.J.gun.getWorldDirection(new Vector3()).dot(remote.forward)).toBeGreaterThan(
      0.999,
    );

    const shotgun = snapshot(1, alive | aim | 1, 3, 1.4);
    expect(rifle.parent).toBeNull();
    expect(shotgun).not.toBe(rifle);
    expect(barrelLength(shotgun)).toBe(0.92);
    expect(remote.J.gun.getWorldDirection(new Vector3()).dot(remote.forward)).toBeGreaterThan(
      0.999,
    );

    const sniper = snapshot(2, alive, 4);
    expect(shotgun.parent).toBeNull();
    expect(sniper).not.toBe(shotgun);
    expect(barrelLength(sniper)).toBe(1.25);
    expect(gunHeight()).toBeCloseTo(carryHeight, 1);
    expect(remote.J.gun.getWorldDirection(new Vector3()).dot(remote.forward)).toBeLessThan(0.9);
    checkSupport(sniper);
    expect(snapshot(2, alive | aim, 5, 0.2, 1)).toBe(sniper);
    checkSupport(sniper);
    const aimedHeight = gunHeight();

    const blade = snapshot(3, alive | 4, 6);
    expect(sniper.parent).toBeNull();
    expect(blade).not.toBe(sniper);
    expect(
      blade.children.some(
        (part) =>
          part instanceof Mesh &&
          part.geometry instanceof BoxGeometry &&
          part.geometry.parameters.depth === 1,
      ),
    ).toBe(true);
    expect(remote.J.armR.rotation.z).toBe(-0.8);

    snapshot(3, 0, 7);
    remote.ragdoll();
    const corpseGun = remote.J.gun;
    const respawned = snapshot(2, alive | aim, 8, 0.2, 1 / 60);
    expect(respawned).not.toBe(blade);
    expect(barrelLength(respawned)).toBe(1.25);
    expect(blade.parent).toBe(corpseGun);
    expect(remote.weaponIndex).toBe(2);
    expect(gunHeight()).toBeCloseTo(aimedHeight, 5);
  } finally {
    remote.dispose();
    resources.release(scene);
  }
  expect(resources.resourceCount).toBe(0);
});

it('redraws confirmed player names and releases their textures when the avatar retires', () => {
  const context = { clearRect: vi.fn(), fillText: vi.fn(), strokeText: vi.fn(), font: '' };
  const canvas = { width: 0, height: 0, getContext: () => context };
  vi.stubGlobal('CanvasRenderingContext2D', class {});
  vi.stubGlobal('document', { createElement: () => canvas });
  const resources = new SceneResources();
  const scene = new Scene();
  try {
    const remote = new RemotePlayer(
      {
        scene,
        resources,
        effects: { debris() {}, blood() {}, bloodPool() {} },
        localEye: () => null,
      },
      'peer',
      'paper',
      0,
      INK.BLUE,
    );
    const tagMaterial = (remote.tagG.children[0] as Mesh<PlaneGeometry, ShaderMaterial>).material;
    const texture = tagMaterial.uniforms.uNameMask.value as CanvasTexture;
    const releaseTexture = vi.fn();
    texture.addEventListener('dispose', releaseTexture);
    expect(tagMaterial.uniforms.uInk.value).toBe(INK.BLACK);
    expect(context.font).toBe('700 64px system-ui, sans-serif');
    expect(context.strokeText).toHaveBeenLastCalledWith('paper', 256, 53, 464);
    expect(context.fillText).toHaveBeenLastCalledWith('paper', 256, 53, 464);
    const initialVersion = texture.version;

    remote.name = 'a very long player name';
    expect(remote.name).toBe('a very long pl');
    expect(context.clearRect).toHaveBeenLastCalledWith(0, 0, 512, 106);
    expect(context.strokeText).toHaveBeenLastCalledWith('a very long pl', 256, 53, 464);
    expect(context.fillText).toHaveBeenLastCalledWith('a very long pl', 256, 53, 464);
    expect(texture.version).toBe(initialVersion + 1);
    remote.name = 'a very long pl';
    expect(texture.version).toBe(initialVersion + 1);

    remote.dispose();
    expect(releaseTexture).toHaveBeenCalledOnce();
    expect(resources.resourceCount).toBe(0);
  } finally {
    resources.dispose();
    vi.unstubAllGlobals();
  }
});

it('moves the colored cloth from the forehead to a triangular neckerchief on the torso', () => {
  withRemote((remote) => {
    const head: Mesh<BufferGeometry, ShaderMaterial>[] = [];
    const torso: typeof head = [];
    const collect = (meshes: typeof head) => (part: unknown) => {
      if (
        part instanceof Mesh &&
        part.material instanceof ShaderMaterial &&
        part.material.uniforms.uInk?.value === remote.ink
      )
        meshes.push(part);
    };
    remote.J.headG.traverse(collect(head));
    remote.J.torso.traverse(collect(torso));
    expect(head).toHaveLength(0);
    const collar = torso.find((part) => part.geometry instanceof TorusGeometry);
    const bib = torso.find((part) => part.geometry instanceof ShapeGeometry);
    expect(collar).toBeDefined();
    expect(bib).toBeDefined();
    const bibPosition = bib!.getWorldPosition(new Vector3());
    expect(bibPosition.y).toBeLessThan(collar!.getWorldPosition(new Vector3()).y);
    expect(bibPosition.z).toBeGreaterThan(0);
    expect(bib!.material.uniforms.uInk.value).toBe(INK.BLUE);
    remote.setColor('green');
    expect(remote.mat.inkId).toBe(INK.BLACK);
    expect(bib!.material.uniforms.uInk.value).toBe(INK.GREEN);
  });
});

it('limits celebration audio independently for each peer while applying every emote', () => {
  const celebration = vi.fn();
  withRemote((remote) => {
    const pose = (emote: 'wave' | 'floss' | null, flags = 64) => [
      8,
      1,
      -4,
      0,
      0,
      0,
      flags | (emoteCode(emote) << EMOTE_FLAG_SHIFT),
      100,
    ];
    remote.push(pose('wave'), 0);
    expect(celebration).toHaveBeenCalledWith(new Vector3(8, 1, -4));
    remote.push(pose('floss'), 0.1);
    expect(remote.emote).toBe('floss');
    remote.push(pose(null), 0.2);
    expect(remote.emote).toBeNull();
    remote.push(pose('wave'), 0.99);
    expect(remote.emote).toBe('wave');
    remote.push(pose('wave'), 1);
    expect(celebration).toHaveBeenCalledTimes(1);
    withRemote((other) => other.push(pose('wave'), 0.5), celebration);
    expect(celebration).toHaveBeenCalledTimes(2);
    remote.push(pose('floss'), 1);
    expect(celebration).toHaveBeenCalledTimes(3);
    remote.push(pose('wave', 64 | 2048), 2);
    remote.push(pose('floss', 0), 3);
    expect(celebration).toHaveBeenCalledTimes(3);
  }, celebration);
});

function withRemote(
  check: (remote: RemotePlayer) => void,
  celebration?: (position: Vector3) => void,
) {
  const scene = new Scene();
  const resources = new SceneResources();
  const remote = new RemotePlayer(
    {
      scene,
      celebration,
      resources,
      effects: { debris() {}, blood() {}, bloodPool() {} },
      localEye: () => null,
    },
    'peer',
    'paper',
    0,
    INK.BLUE,
  );
  try {
    check(remote);
  } finally {
    remote.dispose();
    resources.release(scene);
  }
}

function nameTag(remote: RemotePlayer) {
  return (remote.tagG.children[0] as Mesh<PlaneGeometry, ShaderMaterial>).material.uniforms;
}

it('starts with a full health bar on the name tag and no chest heart', () => {
  withRemote((remote) => {
    expect(remote.maxHp).toBe(110);
    expect(remote.hp).toBe(110);
    expect(
      remote.J.torso.children.some(
        (part) =>
          part instanceof Mesh &&
          part.material instanceof ShaderMaterial &&
          'uOutline' in part.material.uniforms,
      ),
    ).toBe(false);
    expect(nameTag(remote).uHealth?.value).toBe(1);
    expect(nameTag(remote).uHealthInk?.value).toBe(INK.BLUE);
  });
});

it.each([
  [55, 0.5],
  [0, 0],
  [110, 1],
])('updates the name tag at %i HP to %f fill without recoloring the name', (hp, fill) => {
  withRemote((remote) => {
    remote.push([0, 0, 0, 0, 0, 0, hp > 0 ? 64 : 0, hp], 1);
    remote.setColor('green');
    expect(remote.hp).toBe(hp);
    const tag = nameTag(remote);
    expect(tag.uHealth?.value).toBe(fill);
    expect(tag.uHealthInk?.value).toBe(INK.GREEN);
    expect(tag.uInk.value).toBe(INK.BLACK);
  });
});

it('rebuilds the name tag at the respawn snapshot’s health', () => {
  withRemote((remote) => {
    const previous = nameTag(remote);
    remote.push([0, 0, 0, 0, 0, 0, 0, 0], 1);
    remote.ragdoll();
    expect(remote.root).toBeNull();
    expect(remote.tagG.visible).toBe(false);
    remote.push([0, 0, 0, 0, 0, 0, 64, 55], 2);
    const rebuilt = nameTag(remote);
    expect(remote.root).not.toBeNull();
    expect(remote.tagG.visible).toBe(true);
    expect(rebuilt).not.toBe(previous);
    expect(remote.hp).toBe(55);
    expect(rebuilt.uHealth?.value).toBe(0.5);
    expect(previous.uHealth?.value).toBe(0);
  });
});
