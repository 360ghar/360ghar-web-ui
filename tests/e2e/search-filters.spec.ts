import { expect, test } from '@playwright/test';
import { PROPERTY_TYPES } from '../../src/lib/api/enums';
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

for (const copy of [
  { path: '/properties', group: 'Property type', more: 'Show all 15 types', less: 'Show fewer types', condo: 'Condo', warehouse: 'Warehouse', pg: 'PG', sharing: 'PG and flatmates' },
  { path: '/hi/properties', group: 'प्रॉपर्टी का प्रकार', more: 'सभी 15 प्रकार दिखाएँ', less: 'कम प्रकार दिखाएँ', condo: 'कॉन्डो', warehouse: 'गोदाम', pg: 'पीजी', sharing: 'पीजी और फ़्लैटमेट' },
]) {
  test(`type choices keep focus, selections and the draft on ${copy.path}`, async ({ page }, info) => {
    const w = watch(page);
    const desktop = info.project.name === 'desktop';
    await page.goto(copy.path);
    await hydrated(page);
    const form = desktop ? page.locator('.results-side') : page.getByRole('dialog');
    const open = page.locator('.results-filter-btn');
    if (!desktop) await open.click();

    const group = form.getByRole('group', { name: copy.group, exact: true });
    const option = (name: string) => group.getByRole('button', { name, exact: true });
    const toggle = group.locator('button[aria-expanded]');
    const choices = group.locator('button[aria-pressed]');
    await expect(choices).toHaveCount(4);
    await expect(toggle).toHaveAccessibleName(copy.more);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const region = group.locator(`[id="${await toggle.getAttribute('aria-controls')}"]`);
    await expect(region).toHaveCount(1);
    await expect(region).toBeHidden();
    await toggle.press('Enter');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAccessibleName(copy.less);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(choices).toHaveCount(15);
    await expect(region).toBeVisible();
    await expect(region.locator('button')).toHaveCount(11);
    await page.keyboard.press('Tab');
    await expect(option(copy.condo)).toBeFocused();
    await option(copy.warehouse).click();
    await option(copy.pg).click();
    await expect(form.getByRole('group', { name: copy.sharing })).toBeVisible();
    await toggle.press('Space');
    await expect(toggle).toBeFocused();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(region).toBeHidden();
    await expect(region.locator('button')).toHaveCount(0);
    await expect(choices).toHaveCount(6);
    await expect(option(copy.warehouse)).toHaveAttribute('aria-pressed', 'true');
    await option(copy.pg).press('Space');
    await expect(toggle).toBeFocused();
    await expect(form.getByRole('group', { name: copy.sharing })).toHaveCount(0);
    await expect(choices).toHaveCount(5);
    if (!desktop) {
      await expect(page).not.toHaveURL(/property_type=/);
      await form.locator('.sheet-foot .btn-primary').click();
      await expect(form).toBeHidden();
      await expect(open).toBeFocused();
    }
    await expect(page).toHaveURL(/\?property_type=warehouse$/);
    await page.reload();
    await hydrated(page);
    if (!desktop) await open.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(option(copy.warehouse)).toHaveAttribute('aria-pressed', 'true');
    await w.check();
  });
}

test('deselecting from an all-selected link keeps keyboard focus on the same type', async ({ page }, info) => {
  const query = new URLSearchParams();
  for (const type of PROPERTY_TYPES) query.append('property_type', type);
  await page.goto(`/properties?${query}`);
  await hydrated(page);
  const desktop = info.project.name === 'desktop';
  if (!desktop) await page.locator('.results-filter-btn').click();
  const form = desktop ? page.locator('.results-side') : page.getByRole('dialog');
  const group = form.getByRole('group', { name: 'Property type', exact: true });
  const toggle = group.locator('button[aria-expanded]');
  const warehouse = group.getByRole('button', { name: 'Warehouse', exact: true });
  await expect(toggle).toHaveCount(0);
  await expect(warehouse).toHaveAttribute('aria-pressed', 'true');
  await warehouse.press('Space');
  await expect(warehouse).toBeFocused();
  await expect(warehouse).toHaveAttribute('aria-pressed', 'false');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await toggle.press('Enter');
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(warehouse).toHaveCount(0);
  await expect(group.locator('button[aria-pressed="true"]')).toHaveCount(PROPERTY_TYPES.length - 1);
});
