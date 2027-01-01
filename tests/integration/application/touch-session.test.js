// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest';
import { browserPreferences, TOUCH_SHORTCUT_KEY } from '../../../src/platform/preferences.js';
import { applicationFixture } from '../../support/application.js';

let fixture;
beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  fixture?.app.dispose();
  fixture = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(options) {
  fixture = applicationFixture('district', options);
  fixture.input.usingGamepad = false;
  fixture.canvas.requestPointerLock = vi.fn().mockResolvedValue(undefined);
  return fixture;
}
function pointerDown(target, pointerType, button = 0) {
  const event = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  target.dispatchEvent(event);
}
function connectGamepad() {
  const pad = {
    index: 0,
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
  };
  const original = Object.getOwnPropertyDescriptor(navigator, 'getGamepads');
  Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad] });
  onTestFinished(() => {
    if (original) Object.defineProperty(navigator, 'getGamepads', original);
    else Reflect.deleteProperty(navigator, 'getGamepads');
  });
  return pad;
}
function overlay() {
  return document.querySelector('#touch-controls');
}
function touch(type, target, identifier, clientX = 0, clientY = 0) {
  const event = new TouchEvent(type, {
    bubbles: true,
    cancelable: true,
    changedTouches: [{ target, identifier, clientX, clientY }],
  });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}
function button(action) {
  const target = overlay().querySelector(`[data-touch-action="${action}"]`);
  expect(target).toBeInstanceOf(HTMLButtonElement);
  return target;
}
function tap(target, id = 1) {
  expect(touch('touchstart', target, id)).toBe(true);
  expect(touch('touchend', target, id)).toBe(true);
}
function active() {
  return document.body.classList.contains('touch-playing');
}

function mockBrowserPreferences() {
  const values = new Map([['paper_music', '0']]);
  vi.spyOn(window, 'localStorage', 'get').mockReturnValue({
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  });
  return browserPreferences();
}

function dragToRadialOption(action, id) {
  const launcher = button('radial');
  vi.spyOn(launcher, 'getBoundingClientRect').mockReturnValue({
    left: 178,
    top: 178,
    width: 44,
    height: 44,
  });
  expect(touch('touchstart', launcher, id, 200, 200)).toBe(true);
  const option = overlay().querySelector(`[data-touch-option="${action}"]`);
  expect(option).not.toBeNull();
  const x = 200 + parseFloat(option.style.getPropertyValue('--radial-x'));
  const y = 200 + parseFloat(option.style.getPropertyValue('--radial-y'));
  expect(touch('touchmove', launcher, id, x, y)).toBe(true);
  return () => expect(touch('touchend', launcher, id, x, y)).toBe(true);
}

it('plays solo with simultaneous touch movement, look and fire, then resumes with the updated shortcut', () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true })),
  );
  const { app, game, player, input, canvas, frame } = setup({
    preferences: mockBrowserPreferences(),
  });
  const start = document.querySelector('#soloBtn');
  expect(touch('touchstart', start, 1)).toBe(false);
  pointerDown(start, 'touch');
  start.click();
  expect(game.state).toBe('play');
  expect(active()).toBe(true);
  expect(overlay().hidden).toBe(false);
  expect(canvas.requestPointerLock).not.toHaveBeenCalled();
  for (const action of ['fire', 'aim', 'jump', 'crouch', 'radial', 'pause']) button(action);
  expect(overlay().querySelector('[data-touch-action="sprint"]')).toBeNull();
  expect(button('score').hidden).toBe(true);
  const grapple = button('shortcut');
  expect(grapple.getAttribute('aria-label')).toBe('Grapple (shortcut)');
  expect(touch('touchstart', grapple, 6)).toBe(true);
  frame();
  expect(input.down('grapple')).toBe(true);
  expect(input.down('grenade')).toBe(false);
  expect(touch('touchend', grapple, 6)).toBe(true);
  frame();
  expect(input.down('grapple')).toBe(false);

  const playfield = overlay();
  vi.spyOn(playfield, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 800 });
  const initialYaw = player.yaw;
  touch('touchstart', playfield, 1, 40, 220);
  touch('touchmove', playfield, 1, 40, 170);
  touch('touchstart', playfield, 2, 400, 100);
  touch('touchmove', playfield, 2, 430, 100);
  tap(button('aim'), 7);
  touch('touchstart', button('fire'), 3);
  frame();
  expect(input.move.y).toBeGreaterThan(0);
  expect(player.yaw).not.toBe(initialYaw);
  expect(player.firing).toBe(true);
  expect(input.down('aim')).toBe(true);
  expect(button('aim').getAttribute('aria-pressed')).toBe('true');
  touch('touchend', button('fire'), 3);
  expect(touch('touchcancel', playfield, 2)).toBe(true);
  frame();
  expect(input.move).toEqual({ x: 0, y: 0 });
  expect(Math.hypot(input.look.x, input.look.y)).toBe(0);
  expect(input.down('fire')).toBe(false);
  expect(input.down('aim')).toBe(false);
  expect(button('aim').getAttribute('aria-pressed')).toBe('false');
  const releaseWeapon = dragToRadialOption('nextWeapon', 5);
  frame();
  expect(player.weapon.kind).toBe('rifle');
  releaseWeapon();
  frame();
  expect(player.weapon.kind).toBe('shotgun');

  touch('touchstart', playfield, 1, 40, 220);
  touch('touchmove', playfield, 1, 40, 170);
  tap(button('aim'), 7);
  tap(button('pause'), 4);
  frame();
  expect(game).toMatchObject({ state: 'pause', menu: true });
  expect(active()).toBe(false);
  expect(overlay().hidden).toBe(true);
  expect(touch('touchstart', document.querySelector('.go'), 1)).toBe(false);
  const shortcutSetting = document.querySelector('#setTouchShortcut');
  expect(shortcutSetting.value).toBe('grapple');
  shortcutSetting.value = 'melee';
  shortcutSetting.dispatchEvent(new Event('change'));
  document.querySelector('.go').click();
  expect(game).toMatchObject({ state: 'play', menu: false });
  expect(active()).toBe(true);
  frame();
  expect(input.move).toEqual({ x: 0, y: 0 });
  expect(input.down('aim')).toBe(false);
  expect(button('aim').getAttribute('aria-pressed')).toBe('false');
  expect(button('score').hidden).toBe(true);
  expect(canvas.requestPointerLock).not.toHaveBeenCalled();
  const shortcut = button('shortcut');
  expect(shortcut.getAttribute('aria-label')).toBe('Melee (katana) (shortcut)');
  tap(shortcut, 6);
  frame();
  expect(player.weapon.kind).toBe('katana');
  expect(player.weapon.cooldown).toBeGreaterThan(0);
  app.session.toMainMenu();
  expect(active()).toBe(false);
  app.dispose();
  expect(overlay()).toBeNull();
});

it('auto-sprints from the stick without bypassing aim or crouch', () => {
  const { app, input, player, frame } = setup();
  pointerDown(document.querySelector('#soloBtn'), 'touch');
  app.session.begin();
  const field = overlay();
  vi.spyOn(field, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 800 });
  touch('touchstart', field, 1, 100, 220);
  touch('touchmove', field, 1, 100, 195);
  frame();
  expect(player._sprinting).toBe(false);
  touch('touchmove', field, 1, 100, 170);
  frame();
  expect(input.down('sprint')).toBe(true);
  expect(player._sprinting).toBe(true);

  tap(button('aim'), 2);
  frame();
  expect(player._aiming).toBe(true);
  expect(player._sprinting).toBe(false);
  tap(button('aim'), 2);
  frame();
  expect(player._sprinting).toBe(true);

  player.body.onGround = true;
  touch('touchstart', button('crouch'), 3);
  frame();
  expect(player.crouching).toBe(true);
  expect(player._sprinting).toBe(false);
  touch('touchend', button('crouch'), 3);
  frame();
  expect(player._sprinting).toBe(true);
  touch('touchend', field, 1, 100, 170);
  frame();
  expect(input.down('sprint')).toBe(false);
  expect(player._sprinting).toBe(false);
});

it('does not carry held touch sprint into forward gamepad movement without L3', () => {
  const { app, input, player, frame } = setup();
  const pad = connectGamepad();
  pointerDown(document.querySelector('#soloBtn'), 'touch');
  app.session.begin();
  const field = overlay();
  vi.spyOn(field, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 800 });
  touch('touchstart', field, 1, 100, 220);
  touch('touchmove', field, 1, 100, 170);
  frame();
  expect(input.usingGamepad).toBe(false);
  expect(input.down('sprint')).toBe(true);
  expect(player._sprinting).toBe(true);

  touch('touchend', field, 1, 100, 170);
  pad.axes[1] = -1;
  frame();
  expect(input.usingGamepad).toBe(true);
  expect(input.move.y).toBe(1);
  expect(input.down('sprint')).toBe(false);
  expect(player._sprinting).toBe(false);
});

it('preserves gamepad-only L3 toggle, aim suppression, and reset when movement stops', () => {
  const { app, input, player, frame } = setup();
  const pad = connectGamepad();
  app.session.begin();
  pad.axes[1] = -1;
  frame();
  expect(input.usingGamepad).toBe(true);
  expect(player._sprinting).toBe(false);
  pad.buttons[10].pressed = true;
  frame();
  expect(player._sprinting).toBe(true);
  pad.buttons[10].pressed = false;
  frame();
  expect(input.down('sprint')).toBe(false);
  expect(player._sprinting).toBe(true);
  pad.buttons[6].pressed = true;
  frame();
  expect(player._aiming).toBe(true);
  expect(player._sprinting).toBe(false);
  pad.buttons[6].pressed = false;
  frame();
  expect(player._sprinting).toBe(true);
  pad.buttons[10].pressed = true;
  frame();
  expect(player._sprinting).toBe(false);
  pad.buttons[10].pressed = false;
  frame();
  pad.buttons[10].pressed = true;
  frame();
  expect(player._sprinting).toBe(true);
  pad.buttons[10].pressed = false;
  pad.axes[1] = 0;
  frame();
  expect(player._sprinting).toBe(false);
  pad.axes[1] = -1;
  frame();
  expect(player._sprinting).toBe(false);
});

it('preserves keyboard sprint only while Shift is held', () => {
  const { app, input, player, frame } = setup();
  const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
  app.session.begin();
  key('keydown', 'KeyW');
  frame();
  expect(input.move.y).toBe(1);
  expect(player._sprinting).toBe(false);
  key('keydown', 'ShiftLeft');
  frame();
  expect(input.usingGamepad).toBe(false);
  expect(player._sprinting).toBe(true);
  key('keyup', 'ShiftLeft');
  frame();
  expect(input.move.y).toBe(1);
  expect(player._sprinting).toBe(false);
  key('keyup', 'KeyW');
});

it('uses the current shortcut on resume when browser storage is full', () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true })),
  );
  const preferences = mockBrowserPreferences();
  preferences.write(TOUCH_SHORTCUT_KEY, 'grenade');
  const { app, game, player, frame } = setup({ preferences });
  app.session.begin();
  expect(button('shortcut').getAttribute('aria-label')).toBe('Grenade (shortcut)');
  app.session.pause();
  const write = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
    throw new DOMException('Storage full', 'QuotaExceededError');
  });

  const select = document.querySelector('#setTouchShortcut');
  expect(select.value).toBe('grenade');
  select.value = 'melee';
  select.dispatchEvent(new Event('change'));
  expect(write).toHaveBeenCalledWith('paper_touchShortcut', 'melee');
  expect(preferences.read(TOUCH_SHORTCUT_KEY)).toBe('grenade');

  document.querySelector('.go').click();
  expect(game).toMatchObject({ state: 'play', menu: false });
  const shortcut = button('shortcut');
  expect(shortcut.getAttribute('aria-label')).toBe('Melee (katana) (shortcut)');
  const stock = player.grenades;
  tap(shortcut);
  frame();
  expect(player.weapon.kind).toBe('katana');
  expect(player.weapon.cooldown).toBeGreaterThan(0);
  expect(player.grenades).toBe(stock);

  const radial = button('radial');
  expect(touch('touchstart', radial, 2)).toBe(true);
  expect(overlay().querySelector('[data-touch-option="melee"]')).toBeNull();
  expect(overlay().querySelector('[data-touch-option="grenade"]')).not.toBeNull();
  expect(touch('touchend', radial, 2)).toBe(true);
});

it.each(['shortcut', 'radial'])(
  'charges a grenade from the %s, cancels on rotation, and throws on lift',
  (source) => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true })),
    );
    const preferences = mockBrowserPreferences();
    if (source === 'shortcut') preferences.write(TOUCH_SHORTCUT_KEY, 'grenade');
    const { app, canvas, input, player, frame } = setup({ preferences });
    app.session.begin();
    expect(active()).toBe(true);
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
    function holdGrenade(id) {
      if (source === 'radial') return dragToRadialOption('grenade', id);
      const shortcut = button('shortcut');
      expect(shortcut.getAttribute('aria-label')).toBe('Grenade (shortcut)');
      expect(touch('touchstart', shortcut, id)).toBe(true);
      return () => expect(touch('touchend', shortcut, id)).toBe(true);
    }
    const stock = player.grenades;
    const interruptedRelease = holdGrenade(1);
    frame(0.05, 5);
    expect(input.down('grenade')).toBe(true);
    expect(player.grenadeSystem.charge).toBeGreaterThan(0);
    window.dispatchEvent(new Event('orientationchange'));
    interruptedRelease();
    frame();
    expect(input.down('grenade')).toBe(false);
    expect(player.grenadeSystem.charge).toBe(0);
    expect(player.grenades).toBe(stock);

    const release = holdGrenade(2);
    frame(0.05, 5);
    expect(input.down('grenade')).toBe(true);
    expect(player.grenadeSystem.charge).toBeGreaterThan(0);
    expect(player.grenades).toBe(stock);
    release();
    frame();
    expect(input.down('grenade')).toBe(false);
    expect(player.grenadeSystem.charge).toBe(0);
    expect(player.grenades).toBe(stock - 1);
  },
);

it.each(['host', 'late join'])(
  'keeps touch enabled in an online match (%s) without a lock prompt',
  (entry) => {
    const { app, game, input, canvas, hud, net, lobby, frame } = setup();
    pointerDown(document.querySelector('#onlineBtn'), 'touch');
    net.id = entry === 'host' ? 'host' : 'guest';
    net.isHost = entry === 'host';
    lobby.players.set('host', { name: 'Host' });
    lobby.players.set('guest', { name: 'Guest' });
    app.session.enterLobby();
    if (entry === 'host') document.querySelector('#startBtn').click();
    else app.session.startMatch(true);
    vi.advanceTimersByTime(300);
    expect(game).toMatchObject({ state: 'play', mode: 'ffa', menu: false });
    expect(active()).toBe(true);
    expect(canvas.requestPointerLock).not.toHaveBeenCalled();
    document.dispatchEvent(new Event('pointerlockchange'));
    expect(game.menu).toBe(false);

    function checkScoreHold() {
      const score = button('score');
      expect(score.hidden).toBe(false);
      expect(touch('touchstart', score, 1)).toBe(true);
      frame();
      expect(hud.el.board.hidden).toBe(false);
      expect(touch('touchend', score, 1)).toBe(true);
      frame();
      expect(hud.el.board.hidden).toBe(true);
    }
    checkScoreHold();
    tap(button('pause'));
    frame();
    expect(game).toMatchObject({ state: 'play', menu: true });
    expect(active()).toBe(false);
    document.querySelector('.go').click();
    expect(active()).toBe(true);
    expect(input.pointerLocked).toBe(false);
    checkScoreHold();
    const field = overlay();
    vi.spyOn(field, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 800 });
    tap(button('aim'), 7);
    touch('touchstart', button('fire'), 8);
    touch('touchstart', field, 9, 40, 220);
    touch('touchmove', field, 9, 40, 170);
    frame();
    expect(input.down('aim')).toBe(true);
    expect(input.down('fire')).toBe(true);
    expect(input.move.y).toBe(1);
    app.session.playerDied();
    expect(active()).toBe(true);
    touch('touchmove', field, 9, 40, 140);
    frame();
    expect(input.down('aim')).toBe(false);
    expect(input.down('fire')).toBe(false);
    expect(input.move).toEqual({ x: 0, y: 0 });
    expect(field.querySelector('.touch-stick').dataset.active).toBeUndefined();
    expect(button('aim').getAttribute('aria-pressed')).toBe('false');
    frame(0.05, 52);
    expect(game.state).toBe('dying');
    expect(game.respawnT).toBeLessThanOrEqual(0);
    vi.spyOn(performance, 'now').mockReturnValue(game.respawnArm + 20);
    tap(button('aim'), 10);
    frame();
    expect(game.state).toBe('play');
    expect(active()).toBe(true);
    frame();
    expect(input.down('aim')).toBe(false);
    expect(button('aim').getAttribute('aria-pressed')).toBe('false');
    app.session.finishMatch({ id: 'host', name: 'Host' });
    expect(active()).toBe(false);
    app.session.toLobbyScreen();
    expect(game.state).toBe('lobby');
    expect(active()).toBe(false);
    app.session.toMainMenu();
    document.querySelector('#soloBtn').click();
    expect(active()).toBe(true);
    expect(button('score').hidden).toBe(true);
  },
);

it('hands touch play to a real primary mouse press but not to touch compatibility clicks', () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false })),
  );
  const { game, input, canvas, frame } = setup();
  const start = document.querySelector('#soloBtn');
  pointerDown(start, 'touch');
  start.click();
  const playfield = overlay();
  expect(active()).toBe(true);
  expect(canvas.requestPointerLock).not.toHaveBeenCalled();

  pointerDown(playfield, 'touch');
  tap(playfield);
  for (const type of ['mousedown', 'mouseup', 'click'])
    playfield.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
  pointerDown(playfield, 'mouse', 2);
  expect(active()).toBe(true);
  expect(canvas.requestPointerLock).not.toHaveBeenCalled();

  const aim = button('aim');
  tap(aim, 2);
  frame();
  expect(input.down('aim')).toBe(true);
  pointerDown(playfield, 'mouse');
  expect(canvas.requestPointerLock).toHaveBeenCalledOnce();
  expect(game).toMatchObject({ state: 'play', menu: false });
  expect(active()).toBe(false);
  expect(playfield.hidden).toBe(true);
  expect(input.touchActive).toBe(false);
  frame();
  expect(input.down('aim')).toBe(false);

  document.dispatchEvent(new Event('pointerlockchange'));
  expect(game.state).toBe('pause');
  document.querySelector('.go').click();
  expect(game.state).toBe('play');
  expect(active()).toBe(false);
  expect(canvas.requestPointerLock).toHaveBeenCalledTimes(2);
});

it('preserves the desktop pointer lock request, loss pause, and online click-to-play fallback', () => {
  const { app, canvas, game, hud } = setup();
  const start = document.querySelector('#soloBtn');
  pointerDown(start, 'mouse');
  start.click();
  expect(canvas.requestPointerLock).toHaveBeenCalledOnce();
  expect(active()).toBe(false);
  document.dispatchEvent(new Event('pointerlockchange'));
  expect(game.state).toBe('pause');
  app.session.startMatch(true);
  expect(canvas.requestPointerLock).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(300);
  expect(game).toMatchObject({ state: 'play', mode: 'ffa', menu: true });
  expect(hud.el.panel.textContent).toContain('MATCH ON');
  expect(active()).toBe(false);
});
