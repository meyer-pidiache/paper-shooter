import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import {
  EMOTES,
  EMOTE_FLAG_SHIFT,
  decodeEmoteFlags,
  emoteByCode,
  emoteById,
  emoteCode,
  pickEmoteSlice,
} from '../../../../src/domain/emotes.js';
import { encodeLocal, type LocalSnapshotSource } from '../../../../src/domain/player-snapshots.js';
import { isGamePayload } from '../../../../src/network/game-messages.js';
import { applyEmotePose } from '../../../../src/presentation/characters/emote-animation.js';
import { LocalEmoteBody } from '../../../../src/presentation/characters/local-emote-body.js';
import { FrameInteraction } from '../../../../src/application/frame-interaction.js';
import { DEFAULT_KEY_BINDINGS, normalizeKeyBindings } from '../../../../src/shared/key-bindings.js';
import { INK } from '../../../../src/shared/ink.js';

function snapshotSource(): LocalSnapshotSource {
  return {
    body: { pos: { x: 0, y: 1, z: 0 }, vel: { x: 0, y: 0, z: 0 }, onGround: true },
    yaw: 0,
    pitch: 0,
    crouching: false,
    sliding: false,
    isBlocking: false,
    _aiming: false,
    alive: true,
    parryWindow: false,
    knockedDown: false,
    hp: 100,
  };
}

function makeJoints() {
  const g = () => new THREE.Group();
  return {
    hips: g(),
    torso: g(),
    headG: g(),
    armL: g(),
    armR: g(),
    foreL: g(),
    foreR: g(),
    legL: g(),
    legR: g(),
    shinL: g(),
    shinR: g(),
    gun: g(),
    shieldG: null,
  };
}

describe('emotes', () => {
  it('binds KeyE to emote without conflicting with existing bindings', () => {
    expect(DEFAULT_KEY_BINDINGS.emote.keys).toEqual(['KeyE']);
    expect(normalizeKeyBindings(DEFAULT_KEY_BINDINGS).emote.keys).toEqual(['KeyE']);
  });

  it('migrates the legacy Katana slot without replacing the new emote binding', () => {
    const bindings = normalizeKeyBindings({
      ...DEFAULT_KEY_BINDINGS,
      emote: undefined,
      slot4: { keys: ['Digit4'], mouse: [] },
      slot5: { keys: ['KeyH'], mouse: [] },
    });
    expect(bindings.slot4.keys).toEqual(['Digit4', 'KeyH']);
    expect(bindings.emote.keys).toEqual(['KeyE']);
  });

  it('migrates a pre-emote save to an available legacy emote key', () => {
    const bindings = normalizeKeyBindings({
      forward: { keys: ['KeyW'], mouse: [] },
      back: { keys: ['KeyS'], mouse: [] },
      left: { keys: ['KeyA'], mouse: [] },
      right: { keys: ['KeyD'], mouse: [] },
      jump: { keys: ['Space'], mouse: [] },
      sprint: { keys: ['ShiftLeft'], mouse: [] },
      crouch: { keys: ['ControlLeft'], mouse: [] },
      dash: { keys: ['KeyX'], mouse: [] },
      fire: { keys: [], mouse: [0] },
      aim: { keys: [], mouse: [2] },
      grapple: { keys: ['KeyQ', 'KeyE'], mouse: [1, 3] },
      melee: { keys: ['KeyF'], mouse: [4] },
      reload: { keys: ['KeyR'], mouse: [] },
      grenade: { keys: ['KeyG'], mouse: [] },
      slot1: { keys: ['Digit1'], mouse: [] },
      slot2: { keys: ['Digit2'], mouse: [] },
      slot3: { keys: ['Digit3'], mouse: [] },
      slot4: { keys: ['Digit4'], mouse: [] },
      pause: { keys: ['Escape'], mouse: [] },
      confirm: { keys: ['Enter'], mouse: [] },
      score: { keys: ['Tab'], mouse: [] },
      music: { keys: ['KeyM'], mouse: [] },
    });
    expect(bindings.grapple.keys).toEqual(['KeyQ', 'KeyE']);
    expect(bindings.emote.keys).toEqual(['KeyH']);
  });

  it('round-trips every emote through player snapshot flags and wire validation', () => {
    for (const emote of EMOTES) {
      expect(emoteById(emote.id)).toBe(emote);
      expect(emoteByCode(emote.code)).toBe(emote);
      expect(emoteCode(emote.id)).toBe(emote.code);
      const packet = encodeLocal({ ...snapshotSource(), knockedDown: true, emote: emote.id }, 0);
      expect(decodeEmoteFlags(packet[6])).toBe(emote.id);
      expect(packet[6] & 4096).toBe(4096);
      expect(isGamePayload('ps', packet)).toBe(true);
    }
    const invalidCodePacket = encodeLocal(snapshotSource(), 0);
    invalidCodePacket[6] |= 7 << EMOTE_FLAG_SHIFT;
    expect(isGamePayload('ps', invalidCodePacket)).toBe(false);
  });

  it('picks radial wheel slices clockwise from top and respects deadzone', () => {
    expect(pickEmoteSlice(0, 0)).toBe(-1);
    expect(pickEmoteSlice(10, 10)).toBe(-1);
    expect(pickEmoteSlice(0, -60)).toBe(0); // top -> wave
    expect(pickEmoteSlice(55, -30)).toBe(1); // top-right -> floss
    expect(pickEmoteSlice(55, 30)).toBe(2); // bottom-right -> take-the-l
    expect(pickEmoteSlice(0, 60)).toBe(3); // bottom -> default-dance
    expect(pickEmoteSlice(-55, 30)).toBe(4); // bottom-left -> orange-justice
    expect(pickEmoteSlice(-55, -30)).toBe(5); // top-left -> dab
  });

  it('poses humanoid joints and stows weapon for every emote', () => {
    const root = new THREE.Group();
    const joints = makeJoints();
    for (const emote of EMOTES) {
      joints.gun.visible = true;
      applyEmotePose(emote.id, 0.45, root, joints);
      expect(joints.gun.visible).toBe(false);
      expect(Number.isFinite(joints.hips.position.y)).toBe(true);
      expect(Number.isFinite(joints.armR.rotation.x)).toBe(true);
    }
  });

  it('uses the selected color only on the local emote neckerchief', () => {
    const scene = new THREE.Scene();
    const resources = { track: vi.fn(), release: vi.fn() };
    const body = new LocalEmoteBody(scene, resources, 'blue');
    let bibInk: unknown;
    const bodyInks: number[] = [];
    const inspect = () => {
      bibInk = undefined;
      bodyInks.length = 0;
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh) || !(object.material instanceof THREE.ShaderMaterial))
          return;
        if (object.material.uniforms.uFill?.value === 0)
          bodyInks.push(object.material.uniforms.uInk.value);
        if (object.geometry instanceof THREE.ShapeGeometry)
          bibInk = object.material.uniforms.uInk.value;
      });
    };

    body.update('wave', 0, new THREE.Vector3(), 0, true);
    inspect();
    expect(new Set(bodyInks)).toEqual(new Set([INK.BLACK]));
    expect(bibInk).toBe(INK.BLUE);
    body.setColor('green');
    inspect();
    expect(new Set(bodyInks)).toEqual(new Set([INK.BLACK]));
    expect(bibInk).toBe(INK.GREEN);
    body.dispose();
  });

  it('opens the emote wheel while holding E and triggers the selected emote on release', () => {
    let holdingEmote = false;
    const look = { x: 0, y: 0 };
    const start = vi.fn();
    const stop = vi.fn();
    const setWheelOpen = vi.fn();
    const setEmoteWheel = vi.fn();
    const interaction = new FrameInteraction({
      input: {
        usingGamepad: false,
        pointerLocked: true,
        look,
        pressed: () => false,
        down: (action) => action === 'emote' && holdingEmote,
        exitLock: () => {},
      },
      hud: { tip: () => {}, setBoard: () => {}, setEmoteWheel },
      emote: {
        preference: () => 'wheel',
        alive: () => true,
        active: () => false,
        start,
        stop,
        setWheelOpen,
      },
      online: () => false,
      menuOpen: () => false,
      settingsOpen: () => false,
      screenClick: () => {},
      resume: () => {},
      pause: () => {},
      toggleMusic: () => true,
      boardVisible: () => false,
      boardHTML: () => '',
    });

    holdingEmote = true;
    look.x = 0;
    look.y = 0;
    interaction.update('play', true, 0.016);
    expect(setWheelOpen).toHaveBeenCalledWith(true);
    expect(setEmoteWheel).toHaveBeenLastCalledWith(true, -1, 0, 0);

    holdingEmote = false;
    look.x = 0;
    look.y = 0.25;
    interaction.update('play', true, 0.016);
    expect(setWheelOpen).toHaveBeenLastCalledWith(false);
    expect(setEmoteWheel).toHaveBeenLastCalledWith(false, -1, 0, 0);
    expect(start).toHaveBeenCalledWith('wave');
    expect(stop).not.toHaveBeenCalled();
  });

  it('stops an active emote when menu or settings blocks interaction', () => {
    const stop = vi.fn();
    let menuOpen = true;
    const interaction = new FrameInteraction({
      input: {
        usingGamepad: false,
        pointerLocked: true,
        pressed: () => false,
        down: () => false,
        exitLock: () => {},
      },
      hud: { tip: () => {}, setBoard: () => {} },
      emote: {
        preference: () => 'wheel',
        alive: () => true,
        active: () => true,
        start: () => {},
        stop,
        setWheelOpen: () => {},
      },
      online: () => false,
      menuOpen: () => menuOpen,
      settingsOpen: () => false,
      screenClick: () => {},
      resume: () => {},
      pause: () => {},
      toggleMusic: () => true,
      boardVisible: () => false,
      boardHTML: () => '',
    });

    interaction.update('play', true, 0.016);
    expect(stop).toHaveBeenCalledOnce();
    menuOpen = false;
    interaction.update('play', true, 0.016);
    expect(stop).toHaveBeenCalledOnce();
  });
});
