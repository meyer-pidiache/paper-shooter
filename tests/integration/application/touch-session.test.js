// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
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
});

function setup() {
  fixture = applicationFixture();
  fixture.input.usingGamepad = false;
  fixture.canvas.requestPointerLock = vi.fn().mockResolvedValue(undefined);
  return fixture;
}
function pointerDown(target, pointerType, button = 0) {
  const event = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, button });
  Object.defineProperty(event, 'pointerType', { value: pointerType });
  target.dispatchEvent(event);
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

it('plays solo with simultaneous touch movement, look and fire, then resumes through the menu', () => {
  const { app, game, player, input, canvas, frame } = setup();
  const start = document.querySelector('#soloBtn');
  expect(touch('touchstart', start, 1)).toBe(false);
  pointerDown(start, 'touch');
  start.click();
  expect(game.state).toBe('play');
  expect(active()).toBe(true);
  expect(overlay().hidden).toBe(false);
  expect(canvas.requestPointerLock).not.toHaveBeenCalled();
  for (const action of [
    'fire',
    'aim',
    'jump',
    'sprint',
    'crouch',
    'dash',
    'grapple',
    'melee',
    'grenade',
    'nextWeapon',
    'reload',
    'pause',
    'score',
  ])
    button(action);

  const stick = overlay().querySelector('[data-touch-move]');
  const initialYaw = player.yaw;
  touch('touchstart', stick, 1, 40, 220);
  touch('touchmove', stick, 1, 40, 170);
  touch('touchstart', overlay(), 2, 140, 100);
  touch('touchmove', overlay(), 2, 170, 100);
  touch('touchstart', button('fire'), 3);
  frame();
  expect(input.move.y).toBeGreaterThan(0);
  expect(player.yaw).not.toBe(initialYaw);
  expect(player.firing).toBe(true);
  touch('touchend', button('fire'), 3);
  expect(touch('touchcancel', overlay(), 2)).toBe(true);
  frame();
  expect(input.move).toEqual({ x: 0, y: 0 });
  expect(Math.hypot(input.look.x, input.look.y)).toBe(0);
  expect(input.down('fire')).toBe(false);
  tap(button('nextWeapon'));
  frame();
  expect(player.weapon.kind).toBe('shotgun');

  touch('touchstart', stick, 1, 40, 220);
  touch('touchmove', stick, 1, 40, 170);
  tap(button('pause'), 4);
  frame();
  expect(game).toMatchObject({ state: 'pause', menu: true });
  expect(active()).toBe(false);
  expect(overlay().hidden).toBe(true);
  expect(touch('touchstart', document.querySelector('.go'), 1)).toBe(false);
  document.querySelector('.go').click();
  expect(game).toMatchObject({ state: 'play', menu: false });
  expect(active()).toBe(true);
  frame();
  expect(input.move).toEqual({ x: 0, y: 0 });
  expect(canvas.requestPointerLock).not.toHaveBeenCalled();
  app.session.toMainMenu();
  expect(active()).toBe(false);
  app.dispose();
  expect(overlay()).toBeNull();
});

it('cancels a held grenade on orientation change but throws on a normal release', () => {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true })),
  );
  const { app, canvas, input, player, frame } = setup();
  app.session.begin();
  expect(active()).toBe(true);
  expect(canvas.requestPointerLock).not.toHaveBeenCalled();
  const grenade = button('grenade');
  const stock = player.grenades;
  touch('touchstart', grenade, 1);
  frame(0.05, 5);
  expect(input.down('grenade')).toBe(true);
  window.dispatchEvent(new Event('orientationchange'));
  frame();
  expect(input.down('grenade')).toBe(false);
  expect(player.grenades).toBe(stock);
  touch('touchstart', grenade, 2);
  frame(0.05, 5);
  touch('touchend', grenade, 2);
  frame();
  expect(player.grenades).toBe(stock - 1);
});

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

    touch('touchstart', button('score'), 1);
    frame();
    expect(hud.el.board.hidden).toBe(false);
    touch('touchend', button('score'), 1);
    frame();
    expect(hud.el.board.hidden).toBe(true);
    tap(button('pause'));
    frame();
    expect(game).toMatchObject({ state: 'play', menu: true });
    expect(active()).toBe(false);
    document.querySelector('.go').click();
    expect(active()).toBe(true);
    expect(input.pointerLocked).toBe(false);
    app.session.playerDied();
    expect(active()).toBe(true);
    app.session.finishMatch({ id: 'host', name: 'Host' });
    expect(active()).toBe(false);
    app.session.toLobbyScreen();
    expect(game.state).toBe('lobby');
    expect(active()).toBe(false);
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
  touch('touchstart', aim, 2);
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
