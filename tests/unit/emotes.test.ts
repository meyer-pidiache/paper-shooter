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
} from '../../src/domain/emotes.js';
import { encodeLocal, type LocalSnapshotSource } from '../../src/domain/player-snapshots.js';
import { isGamePayload } from '../../src/network/game-messages.js';
import { applyEmotePose } from '../../src/presentation/characters/emote-animation.js';
import { FrameInteraction } from '../../src/application/frame-interaction.js';
import { DEFAULT_KEY_BINDINGS, normalizeKeyBindings } from '../../src/shared/key-bindings.js';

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
    look.y = 0.25; // negative dy -> top slice (wave)
    interaction.update('play', true, 0.016);
    expect(setWheelOpen).toHaveBeenCalledWith(true);
    expect(setEmoteWheel).toHaveBeenLastCalledWith(true, 0, expect.any(Number), expect.any(Number));

    holdingEmote = false;
    look.x = 0;
    look.y = 0;
    interaction.update('play', true, 0.016);
    expect(setWheelOpen).toHaveBeenLastCalledWith(false);
    expect(setEmoteWheel).toHaveBeenLastCalledWith(false, -1, 0, 0);
    expect(start).toHaveBeenCalledWith('wave');
    expect(stop).not.toHaveBeenCalled();
  });
});
