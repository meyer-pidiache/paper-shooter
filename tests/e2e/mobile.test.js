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
        hittable: element.contains(document.elementFromPoint(left + width / 2, top + height / 2)),
      };
    }),
  );
  const viewport = overlay.page().viewportSize();
  expect(targets.map(({ name }) => name).sort()).toEqual([
    'aim',
    'crouch',
    'dash',
    'fire',
    'grapple',
    'grenade',
    'jump',
    'melee',
    'nextWeapon',
    'pause',
    'reload',
    'score',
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
    for (const other of targets.slice(index + 1)) {
      const overlap =
        target.left < other.right &&
        target.right > other.left &&
        target.top < other.bottom &&
        target.bottom > other.top;
      expect(overlap, `${target.name} overlaps ${other.name}`).toBe(false);
    }
  }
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

      await page.locator(action('nextWeapon')).tap();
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

    if (profile === 'short landscape') {
      test('held online score keeps all player stats clear of touch controls', async ({
        page,
        context,
      }, testInfo) => {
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
        const intersections = await stats.evaluateAll((elements, root) => {
          const zones = Array.from(
            document.querySelectorAll(`${root} .touch-actions, ${root} [data-touch-move]`),
            (zone) => zone.getBoundingClientRect(),
          );
          return elements
            .filter((element) => {
              const stat = element.getBoundingClientRect();
              return zones.some(
                (zone) =>
                  stat.left < zone.right &&
                  stat.right > zone.left &&
                  stat.top < zone.bottom &&
                  stat.bottom > zone.top,
              );
            })
            .map((element) => element.textContent);
        }, controls);
        expect(intersections, 'scoreboard stats covered by touch controls').toEqual([]);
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
