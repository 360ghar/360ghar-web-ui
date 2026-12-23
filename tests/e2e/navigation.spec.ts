import { expect, test } from '@playwright/test';

test('short desktop menus scroll independently and release focus on resize', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 440 });
  await page.goto('/about-us');
  const hub = page.locator('[data-menu]').first();
  await hub.locator('summary').press('Enter');
  const watchlist = hub.locator('a[href="/account/watchlist"]');
  await watchlist.focus();
  await expect(watchlist).toBeInViewport({ ratio: 1 });
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(hub.locator('summary')).toBeFocused();

  await hub.locator('summary').press('Enter');
  await page.setViewportSize({ width: 768, height: 640 });
  const button = page.locator('[data-menu-open]');
  await expect(button).toBeFocused();
  await expect(hub).not.toHaveAttribute('open');
  await button.press('Enter');
  const dialog = page.locator('[data-mobile-menu]');
  await expect(dialog).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 640 });
  await expect(dialog).toBeHidden();
  await expect(page.locator('.top-link').first()).toBeFocused();
});

test('Hindi mobile navigation fits alongside the install action and preserves the query', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/hi/about-us?q=sector');
  await page.evaluate(() => window.dispatchEvent(new Event('beforeinstallprompt')));
  const bar = page.locator('.header-bar');
  const install = page.locator('[data-install]');
  const button = page.locator('[data-menu-open]');
  await expect(install).toBeInViewport({ ratio: 1 });
  await expect(button).toBeInViewport({ ratio: 1 });
  expect(await bar.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  const installBox = (await install.boundingBox())!;
  const searchBox = (await bar.locator('.search-button').boundingBox())!;
  const menuBox = (await button.boundingBox())!;
  expect(installBox.x + installBox.width).toBeLessThanOrEqual(searchBox.x);
  expect(searchBox.x + searchBox.width).toBeLessThanOrEqual(menuBox.x);
  expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(320);
  await button.click();
  const dialog = page.locator('[data-mobile-menu]');
  await expect(dialog.getByRole('link', { name: 'मैप सर्च' })).toHaveAttribute('href', '/hi/map-location');
  await dialog.locator('.mobile-group summary').first().press('Enter');
  const language = dialog.getByRole('link', { name: 'English' });
  await expect(language).toHaveAttribute('href', '/about-us?q=sector');
  await expect(language).toBeInViewport({ ratio: 1 });
  expect(await dialog.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await page.keyboard.press('Escape');
  await expect(button).toBeFocused();
});

test.describe('native desktop navigation', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 1280, height: 720 } });

  test('opening another group replaces the first without a script', async ({ page }) => {
    await page.goto('/about-us');
    const triggers = page.locator('[data-menu] summary');
    await triggers.first().click();
    await triggers.last().click();
    await expect(page.locator('[data-menu][open]')).toHaveCount(1);
    await expect(page.locator('[data-menu][open] a[href="/tools"]')).toBeVisible();
  });
});
