import { expect, test } from '@playwright/test';

test('a private lobby link opens Join with Code in a fresh tab', async ({ page, context }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: async (text) => (window.copiedInvite = text) },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: /PLAY ONLINE/ }).click();
  await page.getByText('CREATE A GAME', { exact: true }).click();
  // Isolate the browser flow from public signaling; transport privacy is exercised in integration.
  await page.evaluate(() => {
    const { net } = window.__game;
    net.host = async () => {
      net.id = 'host';
      net.aliasCode = 'ABCDE-2';
      net.code = 'ABCDE-3';
      net.isHost = true;
      net.isPublic = false;
      return net.code;
    };
  });
  await page.getByRole('radio', { name: /Private/ }).check();
  await page.getByRole('button', { name: 'CREATE LOBBY' }).click();
  await expect(page.locator('.selectable-code')).toHaveText('ABCDE');
  await expect(page.locator('.selectable-code')).toHaveCSS('user-select', 'all');
  await page.getByRole('button', { name: 'Copy code' }).click();
  await expect(page.getByRole('status')).toHaveText('Code copied.');
  expect(await page.evaluate(() => window.copiedInvite)).toBe('ABCDE');
  await page.getByRole('button', { name: 'Share invite link' }).click();
  await expect(page.getByRole('status')).toHaveText('Invite link copied.');
  const link = await page.evaluate(() => window.copiedInvite);
  expect(link).toBe(new URL('/#invite=ABCDE', page.url()).href);

  // Release the active host lobby before loading a second game renderer in this context.
  await page.close();
  const guest = await context.newPage();
  await guest.goto(link);
  await expect(guest.getByRole('heading', { name: 'PLAY ONLINE' })).toBeVisible();
  await expect(guest.getByRole('textbox', { name: 'Lobby code' })).toBeVisible();
  await expect(guest.getByRole('textbox', { name: 'Lobby code' })).toHaveValue('ABCDE');
  await expect(guest.getByRole('button', { name: 'JOIN', exact: true })).toBeEnabled();
  await expect(guest.locator('#status')).toBeEmpty();
  await guest.close();
});
