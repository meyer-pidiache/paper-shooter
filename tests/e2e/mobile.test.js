import { expect, test } from '@playwright/test';

const profiles = {
  portrait: { width: 360, height: 640 },
  'short landscape': { width: 640, height: 320 },
};
const controls = '#touch-controls';
const action = (name) => `${controls} [data-touch-action="${name}"]`;
const inspect = (page) => page.evaluate(() => window.__game.inspect());

async function center(locator, id) {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return { id, x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
}

async function startSolo(page) {
  await expect(page.locator(controls)).toBeHidden();
  await page.locator('#soloBtn').tap();
  await expect.poll(() => inspect(page)).toMatchObject({ mode: 'solo', state: 'play', wave: 1 });
  await expect(page.locator(controls)).toBeVisible();
}

async function assertTargets(overlay) {
  const targets = await overlay.locator('button, [data-touch-move]').evaluateAll((elements) =>
    elements.map((element) => {
      const { left, top, right, bottom, width, height } = element.getBoundingClientRect();
      return {
        name: element.dataset.touchAction ?? 'stick',
        left,
        top,
        right,
        bottom,
        width,
        height,
        label: element.getAttribute('aria-label'),
        icon: !!element.querySelector('svg[aria-hidden="true"]'),
        hittable: element.contains(document.elementFromPoint(left + width / 2, top + height / 2)),
      };
    }),
  );
  const viewport = overlay.page().viewportSize();
  expect(targets.map(({ name }) => name).sort()).toEqual([
    'aim',
    'crouch',
    'fire',
    'jump',
    'pause',
    'radial',
    'score',
    'shortcut',
    'sprint',
    'stick',
  ]);
  for (const [index, target] of targets.entries()) {
    expect(target.width, target.name).toBeGreaterThanOrEqual(44);
    expect(target.height, target.name).toBeGreaterThanOrEqual(44);
    expect(target.left, target.name).toBeGreaterThanOrEqual(0);
    expect(target.top, target.name).toBeGreaterThanOrEqual(0);
    expect(target.right, target.name).toBeLessThanOrEqual(viewport.width);
    expect(target.bottom, target.name).toBeLessThanOrEqual(viewport.height);
    expect(target.hittable, target.name).toBe(true);
    if (target.name !== 'stick') {
      expect(target.label, target.name).toBeTruthy();
      expect(target.icon, target.name).toBe(true);
    }
    for (const other of targets.slice(index + 1)) {
      const overlap =
        target.left < other.right &&
        target.right > other.left &&
        target.top < other.bottom &&
        target.bottom > other.top;
      expect(overlap, `${target.name} overlaps ${other.name}`).toBe(false);
    }
  }
  for (const name of ['sprint', 'crouch', 'stick']) {
    expect(targets.find((target) => target.name === name).right).toBeLessThan(viewport.width / 2);
  }
  for (const name of ['fire', 'aim', 'jump', 'radial', 'shortcut']) {
    expect(targets.find((target) => target.name === name).left).toBeGreaterThan(viewport.width / 2);
  }
  expect(
    await overlay.evaluate((node) =>
      [0.35, 0.5, 0.65].every(
        (x) => document.elementFromPoint(innerWidth * x, innerHeight * 0.5) === node,
      ),
    ),
    'the center look lane stays clear',
  ).toBe(true);
}

async function gameInput(page) {
  return page.evaluate(() => {
    const { input, player } = window.__game;
    return {
      x: player.body.pos.x,
      z: player.body.pos.z,
      yaw: player.yaw,
      pitch: player.pitch,
      ammo: player.weapon.mag,
      move: Math.hypot(input.move.x, input.move.y),
      fire: input.down('fire'),
      aim: input.down('aim'),
      grenade: input.down('grenade'),
      charge: player.grenadeSystem.charge,
      grenades: player.grenades,
    };
  });
}

const viewportState = (page) =>
  page.evaluate(() => ({
    scroll: [scrollX, scrollY, visualViewport.offsetLeft, visualViewport.offsetTop],
    scale: visualViewport.scale,
    locked: !!document.pointerLockElement,
  }));

function dispatch(cdp, type, touchPoints = []) {
  return cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
}

async function mockLobbyTransport(page) {
  // Replace the transport only; the browser bindings, screens and lobby commands still run.
  await page.evaluate(() => {
    const { net, lobby } = window.__game;
    const calls = [];
    window.__mobileLobbyCalls = calls;
    net.host = async ({ isPublic }) => {
      calls.push(['host', isPublic]);
      Object.assign(net, { id: 'mobile', code: 'PAPER', isHost: true, isPublic });
    };
    net.listLobbies = async () => {
      calls.push(['list']);
      return {
        rows: [
          { code: 'INK42', hostName: 'Ink', players: 1, max: 10, inMatch: false, full: false },
        ],
        incomplete: false,
      };
    };
    net.join = async (code) => {
      calls.push(['join', code]);
      Object.assign(net, { id: 'mobile', code, isHost: false, isPublic: code === 'INK42' });
      lobby.hostId = 'host';
      lobby.players.set('host', { name: 'Ink' });
    };
  });
}

for (const [profile, viewport] of Object.entries(profiles)) {
  test.describe(profile, () => {
    test.use({
      viewport,
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
      serviceWorkers: 'block',
    });

    test.beforeEach(async ({ page, context, baseURL }) => {
      const origin = new URL(baseURL).origin;
      await context.route('**/*', (route) => {
        const url = new URL(route.request().url());
        return url.origin === origin && !url.pathname.startsWith('/api/')
          ? route.continue()
          : route.abort();
      });
      await context.routeWebSocket('**/*', (socket) => socket.close());
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'PAPER SHOOTER' })).toBeVisible();
    });

    test('solo move, look, aim and fire together; pause, settings and resume by touch', async ({
      page,
      context,
    }) => {
      await startSolo(page);
      const overlay = page.locator(controls);
      await assertTargets(overlay);
      const cdp = await context.newCDPSession(page);
      const stick = await center(overlay.locator('[data-touch-move]'), 1);
      const look = { id: 2, x: Math.round(viewport.width / 2), y: 95 };
      const before = await gameInput(page);
      const screen = await viewportState(page);
      expect(screen).toMatchObject({ scale: 1, locked: false });

      await dispatch(cdp, 'touchStart', [stick, look]);
      const moved = [
        { ...stick, y: stick.y - 48 },
        { ...look, x: look.x + 45, y: look.y + 22 },
      ];
      await dispatch(cdp, 'touchMove', moved);
      await expect
        .poll(async () => {
          const state = await gameInput(page);
          return Math.hypot(state.x - before.x, state.z - before.z);
        })
        .toBeGreaterThan(0.2);
      await expect
        .poll(async () => Math.abs((await gameInput(page)).yaw - before.yaw))
        .toBeGreaterThan(0.01);
      expect(Math.abs((await gameInput(page)).pitch - before.pitch)).toBeGreaterThan(0.01);

      const aim = await center(page.locator(action('aim')), 3);
      const fire = await center(page.locator(action('fire')), 4);
      await dispatch(cdp, 'touchStart', [...moved, aim, fire]);
      await expect.poll(() => gameInput(page)).toMatchObject({ move: 1, aim: true, fire: true });
      await expect.poll(async () => (await gameInput(page)).ammo).toBeLessThan(before.ammo);
      expect(await viewportState(page)).toEqual(screen);
      await dispatch(cdp, 'touchEnd');
      await expect.poll(() => gameInput(page)).toMatchObject({ move: 0, aim: false, fire: false });

      const launcher = page.locator(action('radial'));
      await dispatch(cdp, 'touchStart', [await center(launcher, 1)]);
      const nextWeapon = await center(overlay.locator('[data-touch-option="nextWeapon"]'), 1);
      await dispatch(cdp, 'touchMove', [nextWeapon]);
      await expect(overlay.locator('[data-selected]')).toHaveAttribute(
        'data-touch-option',
        'nextWeapon',
      );
      await expect.poll(() => inspect(page)).toMatchObject({ weapon: 'rifle' });
      await dispatch(cdp, 'touchEnd');
      await expect.poll(() => inspect(page)).toMatchObject({ weapon: 'shotgun' });
      await page.locator(action('pause')).tap();
      await expect(page.getByRole('heading', { name: 'PAUSED' })).toBeVisible();
      await expect.poll(() => inspect(page)).toMatchObject({ state: 'pause' });
      await expect(overlay).toBeHidden();
      await page.getByRole('button', { name: 'Settings & Controls' }).tap();
      const settings = page.getByRole('dialog', { name: 'Settings & Controls' });
      await expect(settings).toBeVisible();
      expect(
        await settings
          .locator('.settings-scroll')
          .evaluate((node) => node.scrollWidth - node.clientWidth),
      ).toBe(0);
      await settings.getByRole('button', { name: 'Control guide' }).tap();
      await expect(settings.getByText('PS5 CONTROLLER')).toBeVisible();
      await settings.getByRole('button', { name: 'Close' }).tap();
      await expect(settings).toBeHidden();
      await expect.poll(() => inspect(page)).toMatchObject({ state: 'pause' });
      await page.locator('.panel .go').tap();
      await expect(overlay).toBeVisible();
      await expect.poll(() => inspect(page)).toMatchObject({ state: 'play', weapon: 'shotgun' });
      expect(await viewportState(page)).toMatchObject({ locked: false });
    });

    test('fire and aim can steer while held without scrolling', async ({ page, context }) => {
      await startSolo(page);
      const cdp = await context.newCDPSession(page);
      const screen = await viewportState(page);
      for (const name of ['fire', 'aim']) {
        const start = await center(page.locator(action(name)), 1);
        const before = await gameInput(page);
        await dispatch(cdp, 'touchStart', [start]);
        await expect.poll(() => gameInput(page)).toMatchObject({ [name]: true });
        await dispatch(cdp, 'touchMove', [{ ...start, x: start.x - 50, y: start.y - 35 }]);
        await expect
          .poll(async () => Math.abs((await gameInput(page)).yaw - before.yaw))
          .toBeGreaterThan(0.01);
        const during = await gameInput(page);
        expect(Math.abs(during.pitch - before.pitch)).toBeGreaterThan(0.01);
        expect(during[name]).toBe(true);
        if (name === 'fire') expect(during.ammo).toBeLessThan(before.ammo);
        await dispatch(cdp, 'touchEnd');
        await expect.poll(() => gameInput(page)).toMatchObject({ [name]: false });
      }
      expect(await viewportState(page)).toEqual(screen);
    });

    test('radial choices are directional and cancel-safe; the grenade shortcut charges until lift', async ({
      page,
      context,
    }) => {
      await startSolo(page);
      const cdp = await context.newCDPSession(page);
      const overlay = page.locator(controls);
      const launcher = page.locator(action('radial'));
      const wheel = overlay.locator('.touch-radial');
      const start = await center(launcher, 1);
      const before = await gameInput(page);
      await launcher.tap();
      await expect(wheel).toBeHidden();
      await dispatch(cdp, 'touchStart', [start]);
      await expect(wheel).toBeVisible();
      const options = wheel.locator('[data-touch-option]');
      await expect(options).toHaveCount(5);
      await expect(wheel.locator('[data-touch-option="grenade"]')).toHaveCount(0);
      const bounds = await options.evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().toJSON()),
      );
      for (const [index, item] of bounds.entries()) {
        expect(item.width).toBeGreaterThanOrEqual(44);
        expect(item.height).toBeGreaterThanOrEqual(44);
        expect(item.left).toBeGreaterThanOrEqual(0);
        expect(item.top).toBeGreaterThanOrEqual(0);
        expect(item.right).toBeLessThanOrEqual(viewport.width);
        expect(item.bottom).toBeLessThan(start.y);
        for (const other of bounds.slice(index + 1)) {
          const distance = Math.hypot(item.x - other.x, item.y - other.y);
          expect(distance, 'radial icon circles do not overlap').toBeGreaterThanOrEqual(44);
        }
      }
      const nextWeapon = await center(wheel.locator('[data-touch-option="nextWeapon"]'), 1);
      await dispatch(cdp, 'touchMove', [nextWeapon]);
      await expect(wheel.locator('[data-selected]')).toHaveAttribute(
        'data-touch-option',
        'nextWeapon',
      );
      await dispatch(cdp, 'touchCancel');
      await expect(wheel).toBeHidden();
      expect(await inspect(page)).toMatchObject({ weapon: 'rifle' });

      await dispatch(cdp, 'touchStart', [start]);
      const melee = await center(wheel.locator('[data-touch-option="melee"]'), 1);
      await dispatch(cdp, 'touchMove', [melee]);
      await dispatch(cdp, 'touchEnd');
      await expect.poll(() => inspect(page)).toMatchObject({ weapon: 'katana' });

      const shortcut = page.locator(action('shortcut'));
      await expect(shortcut).toHaveAccessibleName('Grenade (shortcut)');
      const grenade = await center(shortcut, 1);
      await dispatch(cdp, 'touchStart', [grenade]);
      await expect.poll(async () => (await gameInput(page)).charge).toBeGreaterThan(0.1);
      expect(await gameInput(page)).toMatchObject({ grenade: true, grenades: before.grenades });
      await dispatch(cdp, 'touchCancel');
      await expect
        .poll(() => gameInput(page))
        .toMatchObject({ grenade: false, charge: 0, grenades: before.grenades });
      await dispatch(cdp, 'touchStart', [grenade]);
      await expect.poll(async () => (await gameInput(page)).charge).toBeGreaterThan(0.1);
      await dispatch(cdp, 'touchEnd');
      await expect
        .poll(() => gameInput(page))
        .toMatchObject({ grenade: false, charge: 0, grenades: before.grenades - 1 });
    });

    test('touch cancel, blur and orientation change clear held gameplay input', async ({
      page,
      context,
    }) => {
      await startSolo(page);
      const cdp = await context.newCDPSession(page);
      const stick = await center(page.locator(`${controls} [data-touch-move]`), 1);
      const aim = await center(page.locator(action('aim')), 2);
      for (const event of ['touchCancel', 'blur', 'orientationchange']) {
        await test.step(event, async () => {
          await dispatch(cdp, 'touchStart', [stick, aim]);
          await dispatch(cdp, 'touchMove', [{ ...stick, y: stick.y - 48 }, aim]);
          await expect.poll(() => gameInput(page)).toMatchObject({ move: 1, aim: true });
          if (event === 'touchCancel') {
            await dispatch(cdp, event);
          } else {
            // Chromium mobile emulation does not physically rotate or background the device.
            await page.evaluate((type) => window.dispatchEvent(new Event(type)), event);
          }
          await expect.poll(() => gameInput(page)).toMatchObject({ move: 0, aim: false });
          if (event !== 'touchCancel') await dispatch(cdp, 'touchEnd');
          await expect.poll(() => inspect(page)).toMatchObject({ state: 'play' });
        });
      }
    });

    for (const width of profile === 'short landscape' ? [viewport.width, 480] : []) {
      test(`held online score keeps all player stats clear of touch controls at ${width}×${viewport.height}`, async ({
        page,
        context,
      }, testInfo) => {
        await page.setViewportSize({ width, height: viewport.height });
        // Seed a full lobby via the same game hook as the desktop scoreboard test.
        await page.evaluate(() => {
          const app = window.__game;
          app.net.id = 'peer-10';
          for (let index = 1; index <= 10; index++) {
            const id = `peer-${index}`;
            const name = `Player ${index}`;
            app.lobby.players.set(id, { name });
            app.scores.set(id, { name, kills: index, deaths: 10 });
          }
          app.startMatch(false, 0);
        });
        await expect.poll(() => inspect(page)).toMatchObject({ mode: 'ffa', state: 'play' });
        await expect(page.locator(controls)).toBeVisible();
        const board = page.locator('#board');
        await expect(board).toBeHidden();

        const cdp = await context.newCDPSession(page);
        await dispatch(cdp, 'touchStart', [await center(page.locator(action('score')), 1)]);
        await expect(board).toBeVisible();
        const stats = board.locator('.name + span');
        await expect(stats).toHaveCount(10);
        await expect(board.locator('.me')).toContainText('10 kills · 10 deaths');
        const intersections = await board.evaluate((node, root) => {
          const boardBounds = node.getBoundingClientRect();
          return Array.from(document.querySelectorAll(`${root} button, ${root} [data-touch-move]`))
            .filter((element) => {
              const target = element.getBoundingClientRect();
              return (
                boardBounds.left < target.right &&
                boardBounds.right > target.left &&
                boardBounds.top < target.bottom &&
                boardBounds.bottom > target.top
              );
            })
            .map((element) => element.getAttribute('aria-label'));
        }, controls);
        expect(intersections, 'scoreboard overlaps touch controls').toEqual([]);
        expect(
          await board.evaluate((node) => ({
            horizontal: node.scrollWidth - node.clientWidth,
            vertical: node.scrollHeight - node.clientHeight,
          })),
        ).toEqual({ horizontal: 0, vertical: 0 });
        await page.screenshot({ path: testInfo.outputPath('score-held.png') });
        await dispatch(cdp, 'touchEnd');
        await expect(board).toBeHidden();
      });
    }

    test('create a private lobby, browse and join, then enter a lobby code by touch', async ({
      page,
      context,
    }) => {
      await mockLobbyTransport(page);
      await page.locator('#onlineBtn').tap();
      await page.locator('#createFlow summary').tap();
      const privateLobby = page.getByRole('radio', { name: /Private/ });
      await privateLobby.tap();
      await expect(privateLobby).toBeChecked();
      await page.locator('#createBtn').tap();
      const lobby = page.getByRole('heading', { name: 'LOBBY', exact: true });
      const lobbyCode = page.locator('#online .row .code');
      await expect(lobby).toBeVisible();
      await expect(lobbyCode).toHaveText('PAPER');
      await expect(page.getByRole('button', { name: 'Share invite link' })).toBeVisible();
      await page.locator('#leaveBtn').tap();

      await page.locator('#browseFlow summary').tap();
      const row = page.locator('#lobbyRows .lobbyrow').filter({ hasText: "Ink's lobby" });
      await expect(row).toContainText('INK42');
      await row.getByRole('button', { name: 'JOIN' }).tap();
      await expect(lobby).toBeVisible();
      await expect(lobbyCode).toHaveText('INK42');
      await page.locator('#leaveBtn').tap();

      await page.locator('#joinFlow summary').tap();
      const code = page.getByRole('textbox', { name: 'Lobby code' });
      await expect(code).toHaveAttribute('enterkeyhint', 'go');
      await code.tap();
      await expect(code).toBeFocused();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Input.insertText', { text: 'paper' });
      await expect(code).toHaveValue('paper');
      await page.locator('#joinBtn').tap();
      await expect(lobby).toBeVisible();
      await expect(lobbyCode).toHaveText('PAPER');
      expect(await page.evaluate(() => window.__mobileLobbyCalls)).toEqual([
        ['host', false],
        ['list'],
        ['join', 'INK42'],
        ['join', 'PAPER'],
      ]);
      await page.locator('#leaveBtn').tap();
      await page.locator('#backBtn').tap();
      await expect(page.getByRole('heading', { name: 'PAPER SHOOTER' })).toBeVisible();
      await expect(page.locator(controls)).toBeHidden();
    });
  });
}
