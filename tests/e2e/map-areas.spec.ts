import { expect, test } from '@playwright/test';
import { axe, hydrated, watch } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.route(/maps\.googleapis\.com/, (route) => route.abort('connectionfailed'));
});

test('keyboard users can pick a clustered locality and clear the filter without leaving the map', async ({ page }, info) => {
  const w = watch(page);
  await page.goto('/map-location');
  await hydrated(page);
  const map = page.getByRole('region', { name: 'Paper map of the homes' });
  const picker = map.getByRole('combobox', { name: 'Filter by map area' });
  await expect(picker).toBeVisible();
  await expect(map).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });
  const cluster = map.getByRole('button', { name: /Zoom in$/ }).first();
  await cluster.press('Enter');
  await expect(picker).toBeFocused();
  const names = await picker.evaluate((el: HTMLSelectElement) => Array.from(el.options, (o) => o.value).slice(1));
  expect(names.length).toBeGreaterThan(1);
  await picker.press('End');
  const name = names.at(-1)!;
  await expect(page).toHaveURL((url) => url.searchParams.get('locality') === name);
  await expect(page.getByRole('button', { name: `Remove filter: ${name}` })).toBeVisible();
  await expect(picker).toHaveValue(name);
  await picker.press('Home');
  await expect(page).not.toHaveURL(/locality=/);
  await expect(page.locator('.results-chip')).toHaveCount(0);
  const toggle = page.getByRole('button', { name: 'Map view' });
  if (info.project.name !== 'phone') {
    await page.getByRole('button', { name: 'List view' }).click();
    await toggle.click();
    await expect(map).toBeVisible();
    await toggle.click();
    await expect(page.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true');
  } else {
    await toggle.click();
    await expect(map).toHaveCount(0);
    await toggle.click();
    await expect(map).toBeVisible();
  }
  await w.check();
});

test('Hindi map fits the phone with the mapped count and native area picker', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'Fixed phone layout');
  const w = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/hi/map-location');
  await hydrated(page);
  const map = page.getByRole('region', { name: 'घरों का पेपर मैप' });
  await expect(map.getByRole('combobox', { name: 'मैप पर इलाका चुनें' })).toBeVisible();
  await expect(map).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });
  await expect(map.locator('.pmap-count')).toBeInViewport({ ratio: 1 });
  const sheet = (await map.locator('.pmap-sheet').boundingBox())!;
  for (const tag of await map.locator('.pmap-tag').all()) {
    const bounds = (await tag.boundingBox())!;
    expect(bounds.height).toBeGreaterThanOrEqual(44);
    expect(bounds.x).toBeGreaterThanOrEqual(sheet.x);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(sheet.x + sheet.width);
  }
  await w.check();
  await axe(page);
});

test('a failed map request retains list markers and offers a retry', async ({ page }) => {
  await page.route(/\/api\/v1\/properties\?.*limit=100/, (route) => route.fulfill({ status: 400, json: {} }));
  await page.goto('/map-location');
  await hydrated(page);
  const map = page.getByRole('region', { name: 'Paper map of the homes' });
  const retry = map.getByRole('button', { name: 'Retry map' });
  await expect(retry).toBeVisible({ timeout: 15_000 });
  await expect(map.locator('.pmap-tag').first()).toBeVisible();
  await page.unroute(/\/api\/v1\/properties\?.*limit=100/);
  await retry.click();
  await expect(map).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });
  await expect(retry).toHaveCount(0);
});
