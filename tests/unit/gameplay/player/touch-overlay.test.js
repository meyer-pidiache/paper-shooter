// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { TouchInput } from '../../../../src/platform/touch-input.js';
import { createTouchOverlay } from '../../../../src/platform/touch-overlay.js';
import { normalizeTouchShortcut } from '../../../../src/shared/touch-shortcut.js';

const origin = { x: 200, y: 200 };
let overlay;
let input;
afterEach(() => {
  input?.dispose();
  overlay?.dispose();
});

function setup(shortcut = normalizeTouchShortcut(null)) {
  const getShortcut = vi.fn(() => shortcut);
  overlay = createTouchOverlay(getShortcut);
  const onCancel = vi.fn();
  input = new TouchInput({ ...overlay, onCancel });
  input.setActive(true);
  overlay.setActive(true);
  const root = overlay.root;
  const button = (action) => root.querySelector(`button[data-touch-action="${action}"]`);
  const launcher = button('radial');
  const wheel = root.querySelector('.touch-radial');
  vi.spyOn(launcher, 'getBoundingClientRect').mockReturnValue({
    left: origin.x - 22,
    top: origin.y - 22,
    width: 44,
    height: 44,
  });
  return { root, button, launcher, wheel, onCancel, getShortcut };
}

function touch(type, target, { x, y } = origin, identifier = 1) {
  const event = new TouchEvent(type, {
    bubbles: true,
    cancelable: true,
    changedTouches: [{ target, identifier, clientX: x, clientY: y }],
  });
  target.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
}

function direction(wheel, action, scale = 1) {
  const option = wheel.querySelector(`[data-touch-option="${action}"]`);
  return {
    x: origin.x + scale * parseFloat(option.style.getPropertyValue('--radial-x')),
    y: origin.y + scale * parseFloat(option.style.getPropertyValue('--radial-y')),
  };
}

it('initializes the hidden shortcut as grapple before reading preferences on activation', () => {
  const getShortcut = vi.fn(() => 'grenade');
  overlay = createTouchOverlay(getShortcut);
  const shortcut = overlay.root.querySelector('[data-touch-action="shortcut"]');
  expect(overlay.root.hidden).toBe(true);
  expect(getShortcut).not.toHaveBeenCalled();
  expect(shortcut.getAttribute('aria-label')).toBe('Grapple');
  expect(overlay.identify(shortcut, 0)).toBe('grapple');
});

it('renders only labelled SVG buttons and refreshes the single real shortcut on resume', () => {
  const { root, button, launcher, wheel, getShortcut } = setup();
  expect(
    [...root.querySelectorAll('button')].map((node) => node.dataset.touchAction).sort(),
  ).toEqual(['aim', 'crouch', 'fire', 'jump', 'pause', 'radial', 'score', 'shortcut']);
  for (const control of root.querySelectorAll('button')) {
    expect(control.textContent.trim()).toBe('');
    expect(control.getAttribute('aria-label')).toBeTruthy();
    expect(control.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
  }
  const shortcut = button('shortcut');
  expect(shortcut.getAttribute('aria-label')).toBe('Grapple (shortcut)');
  touch('touchstart', shortcut.querySelector('path'));
  expect(input.sample()).toMatchObject({
    down: new Set(['grapple']),
    pressed: new Set(['grapple']),
  });
  expect(input.sample()).toMatchObject({ down: new Set(['grapple']), pressed: new Set() });
  touch('touchend', shortcut.querySelector('path'));
  expect(input.sample().down).toEqual(new Set());
  touch('touchstart', launcher);
  expect(wheel.querySelector('[data-touch-option="grapple"]')).toBeNull();
  expect(wheel.querySelector('[data-touch-option="grenade"]')).not.toBeNull();
  touch('touchend', launcher);

  const grappleIcon = shortcut.innerHTML;
  getShortcut.mockReturnValue('melee');
  overlay.setActive(true);
  expect(getShortcut).toHaveBeenCalledOnce();
  expect(shortcut.getAttribute('aria-label')).toBe('Grapple (shortcut)');
  for (const [action, label] of [
    ['melee', 'Melee (katana)'],
    ['grenade', 'Grenade'],
  ]) {
    getShortcut.mockReturnValue(action);
    input.setActive(false);
    overlay.setActive(false);
    input.setActive(true);
    overlay.setActive(true);
    expect(shortcut.getAttribute('aria-label')).toBe(`${label} (shortcut)`);
    expect(shortcut.innerHTML).not.toBe(grappleIcon);
    touch('touchstart', shortcut);
    touch('touchend', shortcut);
    expect(input.sample().pressed).toEqual(new Set([action]));
    touch('touchstart', launcher);
    expect(wheel.querySelector(`[data-touch-option="${action}"]`)).toBeNull();
    expect(wheel.querySelector('[data-touch-option="grapple"]')).not.toBeNull();
    touch('touchend', launcher);
  }
});

it('ignores hidden Score targets in solo and restores the hold action online', () => {
  const { root, button } = setup();
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({ left: 0, width: 500 });
  const score = button('score');
  const target = score.querySelector('path');
  expect(score.hidden).toBe(true);
  touch('touchstart', target, { x: 470, y: 30 });
  touch('touchmove', target, { x: 450, y: 55 });
  expect(input.sample()).toMatchObject({ down: new Set(), look: { x: -20, y: 25 } });
  touch('touchend', target, { x: 450, y: 55 });

  overlay.setActive(true, true);
  expect(score.hidden).toBe(false);
  touch('touchstart', target, { x: 470, y: 30 });
  expect(input.sample()).toMatchObject({ down: new Set(['score']), pressed: new Set(['score']) });
  expect(input.sample()).toMatchObject({ down: new Set(['score']), pressed: new Set() });
  touch('touchend', target, { x: 470, y: 30 });
  expect(input.sample().down).toEqual(new Set());
  overlay.setActive(true, false);
  expect(score.hidden).toBe(true);
});

it('anchors the stick at a free left touchdown, keeps one owner, and leaves buttons and look separate', () => {
  const { root, button } = setup();
  vi.spyOn(root, 'getBoundingClientRect').mockReturnValue({ left: 20, top: 10, width: 500 });
  const stick = root.querySelector('.touch-stick');
  expect(stick.dataset.active).toBeUndefined();
  const crouch = button('crouch').querySelector('path');
  touch('touchstart', crouch, { x: 50, y: 260 }, 1);
  expect(input.sample()).toMatchObject({ down: new Set(['crouch']), pressed: new Set(['crouch']) });
  expect(stick.dataset.active).toBeUndefined();
  touch('touchstart', root, { x: 219, y: 210 }, 2);
  expect(stick.dataset.active).toBe('true');
  expect(stick.style.getPropertyValue('--stick-origin-x')).toBe('199px');
  expect(stick.style.getPropertyValue('--stick-origin-y')).toBe('200px');
  expect(input.sample().move).toEqual({ x: 0, y: 0 });
  touch('touchmove', root, { x: 219, y: 160 }, 2);
  touch('touchstart', root, { x: 80, y: 100 }, 3);
  touch('touchmove', root, { x: 80, y: 160 }, 3);
  touch('touchstart', root, { x: 220, y: 130 }, 4);
  touch('touchmove', root, { x: 240, y: 128 }, 4);
  expect(input.sample()).toMatchObject({ move: { x: 0, y: 1 }, look: { x: 20, y: -2 } });
  expect(stick.style.getPropertyValue('--stick-y')).toBe('-24px');
  touch('touchend', root, { x: 80, y: 160 }, 3);
  expect(stick.dataset.active).toBe('true');
  touch('touchend', root, { x: 219, y: 160 }, 2);
  expect(stick.dataset.active).toBeUndefined();
  expect(input.sample().move).toEqual({ x: 0, y: 0 });
  touch('touchstart', root, { x: 80, y: 100 }, 5);
  expect(stick.style.getPropertyValue('--stick-origin-x')).toBe('60px');
  expect(stick.style.getPropertyValue('--stick-origin-y')).toBe('90px');
  touch('touchcancel', root, { x: 80, y: 100 }, 5);
  expect(stick.dataset.active).toBeUndefined();
  expect(stick.style.getPropertyValue('--stick-y')).toBe('0px');
  expect(input.sample()).toMatchObject({
    move: { x: 0, y: 0 },
    down: new Set(),
    pressed: new Set(),
  });
});

it('reflects latched Aim, not a held finger or drag, and clears it on blur', () => {
  const { button } = setup();
  const aim = button('aim');
  expect(aim.getAttribute('aria-pressed')).toBe('false');
  touch('touchstart', aim);
  expect(aim.getAttribute('aria-pressed')).toBe('false');
  touch('touchend', aim);
  expect(aim.getAttribute('aria-pressed')).toBe('true');
  expect(input.sample().down).toEqual(new Set(['aim']));
  touch('touchstart', aim);
  touch('touchmove', aim, { x: origin.x + 20, y: origin.y });
  touch('touchend', aim, { x: origin.x + 20, y: origin.y });
  expect(aim.getAttribute('aria-pressed')).toBe('true');
  expect(input.sample()).toMatchObject({ down: new Set(['aim']), look: { x: 20, y: 0 } });
  window.dispatchEvent(new Event('blur'));
  expect(aim.getAttribute('aria-pressed')).toBe('false');
  expect(input.sample().down).toEqual(new Set());
});

it('previews discrete radial actions without firing, then emits just the released choice', () => {
  const { launcher, wheel } = setup();
  expect(wheel.hidden).toBe(true);
  touch('touchstart', launcher);
  expect(wheel.hidden).toBe(false);
  expect(launcher.getAttribute('aria-expanded')).toBe('true');
  expect(input.sample().down).toEqual(new Set());
  touch('touchmove', launcher, direction(wheel, 'reload'));
  expect(wheel.querySelector('[data-selected]').dataset.touchOption).toBe('reload');
  expect(input.sample()).toMatchObject({
    down: new Set(),
    pressed: new Set(),
    look: { x: 0, y: 0 },
  });
  touch('touchend', launcher, direction(wheel, 'nextWeapon'));
  expect(input.sample()).toMatchObject({
    down: new Set(['nextWeapon']),
    pressed: new Set(['nextWeapon']),
  });
  expect(input.sample().down).toEqual(new Set());
  expect(wheel.hidden).toBe(true);
  expect(launcher.getAttribute('aria-expanded')).toBe('false');
});

it('does not commit a radial tap, return to center, opposite drag, or interrupted release', () => {
  const { launcher, wheel, onCancel } = setup();
  for (const finish of ['tap', 'center', 'opposite', 'touchcancel', 'blur', 'orientationchange']) {
    touch('touchstart', launcher);
    if (finish !== 'tap') touch('touchmove', launcher, direction(wheel, 'dash'));
    if (finish === 'touchcancel') touch(finish, launcher, direction(wheel, 'dash'));
    else if (finish === 'blur' || finish === 'orientationchange')
      window.dispatchEvent(new Event(finish));
    touch('touchend', launcher, finish === 'opposite' ? { x: origin.x, y: origin.y + 70 } : origin);
    expect(wheel.hidden).toBe(true);
    expect(input.sample()).toMatchObject({
      down: new Set(),
      pressed: new Set(),
      look: { x: 0, y: 0 },
    });
  }
  expect(onCancel).toHaveBeenCalledTimes(3);
});

it.each(['grenade', 'grapple'])(
  'holds a radial %s until the owner lifts or is canceled',
  (action) => {
    const { launcher, wheel, button, onCancel } = setup('melee');
    const aim = button('aim');
    touch('touchstart', aim, origin, 2);
    touch('touchend', aim, origin, 2);
    touch('touchstart', launcher);
    const preview = direction(wheel, action, 0.6);
    const commit = direction(wheel, action);
    touch('touchmove', launcher, preview);
    expect(input.sample()).toMatchObject({ down: new Set(['aim']), pressed: new Set(['aim']) });
    touch('touchmove', launcher, commit);
    expect(input.sample()).toMatchObject({
      down: new Set(['aim', action]),
      pressed: new Set([action]),
    });
    touch('touchstart', launcher, origin, 3);
    touch('touchend', launcher, direction(wheel, 'dash'), 3);
    touch('touchmove', launcher, direction(wheel, 'dash'));
    expect(input.sample()).toMatchObject({ down: new Set(['aim', action]), pressed: new Set() });
    touch('touchend', launcher, origin);
    expect(input.sample()).toMatchObject({ down: new Set(['aim']), pressed: new Set() });
    expect(onCancel).not.toHaveBeenCalled();
    touch('touchstart', launcher);
    touch('touchmove', launcher, commit);
    touch('touchcancel', launcher, commit);
    touch('touchend', launcher, commit);
    expect(input.sample()).toMatchObject({ down: new Set(), pressed: new Set() });
    expect(onCancel).toHaveBeenCalledOnce();
    expect(wheel.hidden).toBe(true);
  },
);
