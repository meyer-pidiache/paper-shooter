import { expect, test } from '@playwright/test';

const viewport = { width: 360, height: 640 };
test.use({ viewport, isMobile: true, hasTouch: true, serviceWorkers: 'block' });

test('the floating movement stick stays in bounds without shifting its input origin', async ({
  page,
  context,
  baseURL,
}) => {
  const origin = new URL(baseURL).origin;
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    return url.origin === origin && !url.pathname.startsWith('/api/')
      ? route.continue()
      : route.abort();
  });
  await context.routeWebSocket('**/*', (socket) => socket.close());
  await page.goto('/');
  await page.locator('#soloBtn').tap();
  await expect.poll(() => page.evaluate(() => window.__game.inspect().state)).toBe('play');

  const overlay = page.locator('#touch-controls');
  const stick = overlay.locator('.touch-stick');
  const cdp = await context.newCDPSession(page);
  const dispatch = (type, touchPoints = []) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const move = () =>
    page.evaluate(() => {
      const { input } = window.__game;
      return { ...input.move, sprint: input.down('sprint') };
    });

  // Emulated devices have zero env() insets; override them to exercise nonzero safe areas.
  await page.addStyleTag({
    content: '#touch-controls { --safe-left: 16px; --safe-top: 20px; --safe-bottom: 12px; }',
  });

  for (const { point, center } of [
    { point: { x: 24, y: 320 }, center: { x: 58, y: 320 } },
    { point: { x: 100, y: 24 }, center: { x: 100, y: 62 } },
    { point: { x: 125, y: 627 }, center: { x: 125, y: 586 } },
    { point: { x: 110, y: 320 }, center: { x: 110, y: 320 } },
  ]) {
    await test.step(`touch down at ${point.x},${point.y}`, async () => {
      expect(
        await overlay.evaluate((node, { x, y }) => document.elementFromPoint(x, y) === node, point),
      ).toBe(true);
      await dispatch('touchStart', [{ ...point, id: 1 }]);
      await expect(stick).toHaveCSS('opacity', '1');
      expect(await move()).toEqual({ x: 0, y: 0, sprint: false });
      const box = await stick.boundingBox();
      expect(box).not.toBeNull();
      expect(box.x).toBeGreaterThanOrEqual(16);
      expect(box.y).toBeGreaterThanOrEqual(20);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height - 12);
      expect({ x: box.x + box.width / 2, y: box.y + box.height / 2 }).toEqual(center);

      await dispatch('touchMove', [{ x: point.x + 42, y: point.y, id: 1 }]);
      await expect
        .poll(async () => {
          const { x, y, sprint } = await move();
          return { x, y: Math.abs(y), sprint };
        })
        .toEqual({ x: 1, y: 0, sprint: false });
      await dispatch('touchEnd');
      await expect(stick).toHaveCSS('opacity', '0');
      await expect.poll(move).toEqual({ x: 0, y: 0, sprint: false });
    });
  }
});
