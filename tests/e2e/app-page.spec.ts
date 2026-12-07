/** /app: official badges only for live stores, the OS notice on a phone, the Smart App Banner on FlatMates pages only. */
import { expect, test } from '@playwright/test';
import { axe, backendDown, hydrated } from './helpers';

const PLAY_GHAR = /play\.google\.com\/store\/apps\/details\?id=com\.the360ghar\.ghar360$/;
const PLAY_FLAT = /play\.google\.com\/store\/apps\/details\?id=com\.the360ghar\.flatmates360$/;
const IOS_GHAR = 'https://apps.apple.com/in/app/360-ghar/id6794866216';
const IOS_FLAT = 'https://apps.apple.com/in/app/360-flatmates/id6771899300';

test('/app lists Google Play and App Store badges for both apps', async ({ page }) => {
  await page.goto('/app');
  const main = page.locator('main');
  await expect(main.getByRole('link', { name: 'Get 360Ghar on Google Play' })).toHaveAttribute('href', PLAY_GHAR);
  await expect(main.getByRole('link', { name: 'Get 360 Flatmates on Google Play' })).toHaveAttribute('href', PLAY_FLAT);
  await expect(main.getByRole('link', { name: 'Download 360 Flatmates on the App Store' })).toHaveAttribute('href', IOS_FLAT);
  await expect(main.getByRole('link', { name: 'Download 360Ghar on the App Store' })).toHaveAttribute('href', IOS_GHAR);
  await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveAttribute('content', 'app-id=6771899300');
  await expect(main.locator('img[src$="app-store.svg"]')).toHaveCount(2);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /Get 360Ghar and 360 Flatmates on Google Play and the App Store/);
});

test('/hi/app links to 360Ghar on the App Store and describes both stores', async ({ page }) => {
  await page.goto('/hi/app');
  await expect(page.locator('main').getByRole('link', { name: '360Ghar App Store पर डाउनलोड करें' })).toHaveAttribute('href', IOS_GHAR);
  await expect(page.locator('meta[name="description"]')).toHaveAttribute('content', /दोनों Google Play और App Store पर उपलब्ध हैं/);
});

for (const [path, home] of [['/app', '/'], ['/hi/app', '/hi']] as const) {
  test(`${path} keeps its download links usable when the backend is down`, async ({ page }) => {
    await backendDown(page);
    // Exercise each link without depending on an external storefront or starting an install.
    const storeUrl = /^https:\/\/(?:play\.google\.com|apps\.apple\.com)\//;
    await page.route(storeUrl, (route) => route.fulfill({ contentType: 'text/html', body: '<title>Store link verified</title>' }));
    await page.goto(path);
    await hydrated(page);
    await axe(page);

    const main = page.locator('main');
    const badges = main.locator('a[data-store]');
    await expect(badges).toHaveCount(4);
    for (let i = 0; i < 4; i++) {
      const badge = badges.nth(i);
      const href = await badge.getAttribute('href');
      expect(href).toMatch(storeUrl);
      await badge.click();
      await expect(page).toHaveURL(href!);
      await page.goto(path);
    }

    await main.locator('.crumbs').getByRole('link').click();
    await expect(page).toHaveURL((url) => url.pathname.replace(/\/$/, '') === home.replace(/\/$/, ''));
  });
}

test('the home page has no Smart App Banner', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="apple-itunes-app"]')).toHaveCount(0);
});

test('an iPhone sees the store notice', async ({ browser }) => {
  const ctx = await browser.newContext({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148', viewport: { width: 390, height: 800 } });
  const page = await ctx.newPage();
  await page.goto('/app');
  await hydrated(page);
  await expect(page.getByRole('status').filter({ hasText: 'You are on an iPhone or iPad' })).toContainText('Both apps are on the App Store');
  await ctx.close();
});
