import { expect, test } from '@playwright/test';
import { axe, hydrated, watch } from './helpers';

// These interactions only require the filter UI, independent of available inventory.
test.beforeEach(async ({ page }) => {
  await page.route(/\/api\/v1\/properties\?/, (route) =>
    route.fulfill({ json: { items: [], total: 0, next_cursor: null, has_more: false, limit: 12 } }),
  );
});

test('a pending keyword and an immediate bedroom change both survive Back and Forward', async ({ page }, info) => {
  const w = watch(page);
  await page.clock.install();
  await page.goto('/properties?purpose=rent');
  await hydrated(page);
  const desktop = info.project.name === 'desktop';
  const bedroom = desktop
    ? page.locator('.results-side').getByRole('radio', { name: '2 BHK' })
    : page.getByRole('group', { name: 'Quick filters' }).getByRole('button', { name: '2 BHK' });
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  await page.getByRole('combobox', { name: 'Where' }).fill('testxyz');
  await bedroom.click();
  await page.clock.runFor(500);
  await page.clock.resume();
  await expect(page).toHaveURL(/purpose=rent&q=testxyz&bedrooms_min=2&bedrooms_max=2/);
  await page.goto('/properties?purpose=buy');
  await hydrated(page);
  await page.goBack();
  await hydrated(page);
  await expect(page.getByRole('combobox', { name: 'Where' })).toHaveValue('testxyz');
  await expect(page.locator('.results-chip')).toHaveCount(3);
  await page.goForward();
  await hydrated(page);
  await expect(page.locator('.results-chip')).toHaveText('Buy');
  await w.check();
});

test('advanced filters are visible, removable and localized', async ({ page }) => {
  const w = watch(page);
  await page.goto('/hi/properties?property_type=builder_floor&area_min=800&floor_number_max=5&q=' + 'x'.repeat(180));
  await hydrated(page);
  await expect(page.locator('.results-chip')).toHaveCount(4);
  const sizes = await page.locator('.results-chip').evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().height));
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
  await expect(page.locator('.results-chips')).toContainText('बिल्डर फ़्लोर');
  await page.getByRole('button', { name: /फ़िल्टर हटाएँ: 800\+ वर्ग फ़ुट/ }).click();
  await expect(page).not.toHaveURL(/area_min/);
  await expect(page.locator('.results-chip')).toHaveCount(3);
  await w.check();
  await axe(page);
});

test('save and copy include an edit before the debounce fires', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.clock.install();
  await page.goto('/properties?purpose=rent');
  await hydrated(page);
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now() + 1000)));
  const field = page.getByRole('combobox', { name: 'Where' });
  await field.fill('parkview');
  await page.getByRole('button', { name: 'Save search' }).click();
  const saved = await page.evaluate(() => localStorage.getItem('360ghar:saved-searches'));
  expect(JSON.parse(saved ?? '[]')[0].url).toEqual('/properties?purpose=rent&q=parkview');
  await field.fill('lakeside');
  await page.getByRole('button', { name: 'Copy link to this search' }).click();
  await page.clock.resume();
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toEqual(new URL('/properties?purpose=rent&q=lakeside', page.url()).href);
});
