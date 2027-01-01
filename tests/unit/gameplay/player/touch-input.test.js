// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { TouchInput } from '../../../../src/platform/touch-input.js';

let adapter;
afterEach(() => {
  adapter?.dispose();
  vi.restoreAllMocks();
});

function setup() {
  const root = document.createElement('div');
  const move = root.appendChild(document.createElement('div'));
  const fire = root.appendChild(document.createElement('button'));
  const aim = root.appendChild(document.createElement('button'));
  const jump = root.appendChild(document.createElement('button'));
  const onCancel = vi.fn();
  const identify = (target) =>
    target === move
      ? 'move'
      : target === fire
        ? 'fire'
        : target === aim
          ? 'aim'
          : target === jump
            ? 'jump'
            : 'look';
  adapter = new TouchInput({ root, identify, onCancel });
  const send = (type, target, points) => {
    const event = new TouchEvent(type, {
      bubbles: true,
      cancelable: true,
      changedTouches: points.map(([identifier, clientX, clientY]) => ({
        identifier,
        clientX,
        clientY,
        target,
      })),
    });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return { root, move, fire, aim, jump, send, onCancel };
}

it('keeps independent joystick, look, fire and aim contacts by identifier', () => {
  const { root, move, fire, aim, send } = setup();
  expect(send('touchstart', root, [[9, 100, 100]])).toBe(false);
  expect(adapter.sample().activity).toBe(false);
  adapter.setActive(true);
  expect(send('touchstart', move, [[1, 10, 10]])).toBe(true);
  send('touchstart', root, [[2, 100, 100]]);
  send('touchstart', fire, [
    [3, 75, 75],
    [4, 75, 75],
  ]);
  send('touchstart', aim, [[5, 125, 75]]);
  send('touchend', aim, [[5, 125, 75]]);
  send('touchmove', move, [[1, 110, -90]]);
  send('touchmove', root, [[2, 115, 98]]);
  expect(send('touchmove', root, [[2, 130, 95]])).toBe(true);
  const frame = adapter.sample();
  expect(frame.move.x).toBeCloseTo(Math.SQRT1_2);
  expect(frame.move.y).toBeCloseTo(Math.SQRT1_2);
  expect(frame.look).toEqual({ x: 30, y: -5 });
  expect(frame.activity).toBe(true);
  expect(frame.down).toEqual(new Set(['fire', 'aim', 'sprint']));
  expect(frame.pressed).toEqual(new Set(['fire', 'aim']));
  expect(adapter.sample()).toMatchObject({ look: { x: 0, y: 0 }, pressed: new Set() });
  expect(send('touchend', fire, [[3, 75, 75]])).toBe(true);
  expect(adapter.sample().down).toEqual(new Set(['fire', 'aim', 'sprint']));
  send('touchend', fire, [[4, 75, 75]]);
  send('touchend', move, [[1, 110, -90]]);
  expect(adapter.sample()).toMatchObject({ move: { x: 0, y: 0 }, down: new Set(['aim']) });
});

it('holds sprint only while the stick is strongly extended within the forward cone', () => {
  const { move, send } = setup();
  adapter.setActive(true);
  send('touchstart', move, [[1, 100, 100]]);
  expect(adapter.sample().down.has('sprint')).toBe(false);
  for (const [dx, dy, sprint] of [
    [0, -36, false],
    [0, -37, true],
    [30, -30, true],
    [-30, -30, true],
    [40, -20, false],
    [42, 0, false],
    [0, 42, false],
    [0, -42, true],
  ]) {
    send('touchmove', move, [[1, 100 + dx, 100 + dy]]);
    expect(adapter.sample().down.has('sprint'), `stick at (${dx}, ${dy})`).toBe(sprint);
    expect(adapter.sample().down.has('sprint')).toBe(sprint);
  }
  send('touchend', move, [[1, 100, 58]]);
  expect(adapter.sample()).toMatchObject({ move: { x: 0, y: 0 }, down: new Set() });

  // A flick that ends before the frame must not leave a sprint command pending.
  send('touchstart', move, [[2, 100, 100]]);
  send('touchmove', move, [[2, 100, 58]]);
  send('touchend', move, [[2, 100, 58]]);
  expect(adapter.sample()).toMatchObject({ down: new Set(), pressed: new Set() });
});

it('lets Fire steer while Aim is touched and hands off without a jump or an aim toggle', () => {
  const { fire, aim, send } = setup();
  adapter.setActive(true);
  send('touchstart', aim, [[3, 100, 150]]);
  send('touchstart', fire, [[1, 100, 100]]);
  send('touchmove', fire, [[1, 110, 99]]);
  send('touchmove', aim, [[3, 120, 155]]);
  expect(adapter.sample()).toMatchObject({
    look: { x: 10, y: -1 },
    down: new Set(['fire']),
    pressed: new Set(['fire']),
  });
  send('touchend', fire, [[1, 110, 99]]);
  send('touchmove', aim, [[3, 117, 152]]);
  expect(adapter.sample()).toMatchObject({
    look: { x: -3, y: -3 },
    down: new Set(),
    pressed: new Set(),
  });
  send('touchmove', aim, [[3, 100, 150]]);
  send('touchend', aim, [[3, 100, 150]]);
  expect(adapter.sample().down).toEqual(new Set());
});

it('toggles Aim only on a tap and leaves Fire held when Aim is toggled off', () => {
  const { aim, fire, send } = setup();
  adapter.setActive(true);
  send('touchstart', aim, [[1, 100, 100]]);
  send('touchmove', aim, [[1, 103, 101]]);
  expect(adapter.sample()).toMatchObject({
    look: { x: 0, y: 0 },
    down: new Set(),
    pressed: new Set(),
  });
  send('touchend', aim, [[1, 103, 101]]);
  expect(adapter.sample()).toMatchObject({ down: new Set(['aim']), pressed: new Set(['aim']) });
  send('touchstart', aim, [[2, 100, 100]]);
  send('touchend', aim, [[2, 120, 100]]);
  expect(adapter.sample()).toMatchObject({ down: new Set(['aim']), pressed: new Set() });
  send('touchstart', fire, [[3, 100, 150]]);
  expect(adapter.sample()).toMatchObject({
    down: new Set(['aim', 'fire']),
    pressed: new Set(['fire']),
  });
  send('touchstart', aim, [[4, 100, 100]]);
  send('touchend', aim, [[4, 100, 100]]);
  expect(adapter.sample()).toMatchObject({ down: new Set(['fire']), pressed: new Set() });
  send('touchend', fire, [[3, 100, 150]]);
  expect(adapter.sample().down).toEqual(new Set());
});

it.each([
  ['aim', 'button'],
  ['aim', 'playfield'],
  ['fire', 'button'],
  ['fire', 'playfield'],
])('prioritizes playfield drag over %s with the %s contact first', (action, first) => {
  const { root, send, [action]: button } = setup();
  adapter.setActive(true);
  const startButton = () => send('touchstart', button, [[1, 100, 100]]);
  const startPlayfield = () => send('touchstart', root, [[2, 20, 20]]);
  if (first === 'button') {
    startButton();
    startPlayfield();
  } else {
    startPlayfield();
    startButton();
  }
  send('touchmove', button, [[1, 110, 99]]);
  expect(adapter.sample()).toMatchObject({
    look: { x: 0, y: 0 },
    down: action === 'fire' ? new Set(['fire']) : new Set(),
    pressed: action === 'fire' ? new Set(['fire']) : new Set(),
  });
  expect(send('touchmove', root, [[2, 50, 80]])).toBe(true);
  expect(adapter.sample()).toMatchObject({
    look: { x: 30, y: 60 },
    down: action === 'fire' ? new Set(['fire']) : new Set(),
    pressed: new Set(),
  });
  send('touchend', root, [[2, 50, 80]]);
  send('touchmove', button, [[1, 113, 97]]);
  expect(adapter.sample()).toMatchObject({
    look: { x: 3, y: -2 },
    down: action === 'fire' ? new Set(['fire']) : new Set(),
    pressed: new Set(),
  });
  send('touchend', button, [[1, 113, 97]]);
  expect(adapter.sample().down).toEqual(new Set());
});

it('delivers each fast tap for one sample even when lifted between samples', () => {
  const { jump, send } = setup();
  adapter.setActive(true);
  for (let i = 0; i < 2; i++) {
    send('touchstart', jump, [[i, 75, 75]]);
    send('touchend', jump, [[i, 75, 75]]);
    expect(adapter.sample()).toMatchObject({ down: new Set(['jump']), pressed: new Set(['jump']) });
  }
  expect(adapter.sample()).toMatchObject({ down: new Set(), pressed: new Set() });
});

it.each(['touchcancel', 'hidden', 'blur', 'pagehide', 'orientationchange', 'disable', 'dispose'])(
  'clears latched Aim, held contacts, pending presses and look on %s',
  (cause) => {
    const { root, move, fire, aim, jump, send, onCancel } = setup();
    adapter.setActive(true);
    send('touchstart', move, [[1, 10, 10]]);
    send('touchmove', move, [[1, 10, -40]]);
    send('touchstart', fire, [[2, 70, 70]]);
    send('touchstart', aim, [[5, 80, 80]]);
    send('touchend', aim, [[5, 80, 80]]);
    expect(adapter.sample().down).toEqual(new Set(['fire', 'aim', 'sprint']));
    send('touchstart', aim, [[6, 80, 80]]);
    send('touchstart', root, [[3, 100, 100]]);
    send('touchmove', root, [[3, 115, 98]]);
    send('touchstart', jump, [[4, 75, 75]]);
    send('touchend', jump, [[4, 75, 75]]);

    if (cause === 'touchcancel') expect(send(cause, root, [[3, 115, 98]])).toBe(true);
    else if (cause === 'hidden') {
      vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
    } else if (cause === 'disable') adapter.setActive(false);
    else if (cause === 'dispose') adapter.dispose();
    else window.dispatchEvent(new Event(cause));

    expect(onCancel).toHaveBeenCalledOnce();
    send('touchmove', move, [[1, 80, 80]]);
    send('touchend', aim, [[6, 80, 80]]);
    expect(adapter.sample()).toEqual({
      move: { x: 0, y: 0 },
      look: { x: 0, y: 0 },
      down: new Set(),
      pressed: new Set(),
      activity: false,
    });
    if (cause === 'disable' || cause === 'dispose') {
      expect(send('touchstart', fire, [[5, 70, 70]])).toBe(false);
    }
  },
);
