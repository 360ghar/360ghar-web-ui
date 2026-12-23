import { expect, test } from '@playwright/test';
import { axe, hydrated, watch } from './helpers';

// Two different localities at one point always merge, regardless of viewport
// or live inventory. A distant third locality makes zooming observable.
const homes = ['Sector 55', 'Sector 56', 'Palam Vihar'].map((locality, i) => ({
  id: 1001 + i, title: `Apartment in ${locality}`, property_type: 'apartment', purpose: 'rent',
  base_price: 32000, monthly_rent: 32000, locality, city: 'Gurugram',
  latitude: i === 2 ? 28.51 : 28.42, longitude: i === 2 ? 77.04 : 77.10,
}));

test.beforeEach(async ({ page }) => {
  await page.route(/maps\.googleapis\.com/, (route) => route.abort('connectionfailed'));
  await page.route(/\/api\/v1\/properties\?/, (route) => {
    const params = new URL(route.request().url()).searchParams;
    const locality = params.get('locality');
    const items = locality ? homes.filter((home) => home.locality === locality) : homes;
    return route.fulfill({ json: { items, limit: Number(params.get('limit')), total: items.length, has_more: false, next_cursor: null } });
  });
});

test('keyboard users can pick a clustered locality and clear the filter without leaving the map', async ({ page }, info) => {
  const w = watch(page);
  await page.goto('/map-location');
  await hydrated(page);
  const map = page.getByRole('region', { name: 'Paper map of the homes' });
  const picker = map.getByRole('combobox', { name: 'Filter by map area' });
  await expect(picker).toBeVisible();
  await expect(map).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });
  const cluster = map.getByRole('button', { name: /Zoom in$/ });
  await cluster.press('Enter');
  await expect(picker).toBeFocused();
  await expect(picker.getByRole('option')).toHaveCount(3); // Placeholder and the two clustered sectors.
  await picker.press('End');
  const name = 'Sector 56';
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
  await expect(map.locator('.pmap-tag')).toHaveCount(2);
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
  await page.goto('/map-location');
  await hydrated(page);
  const map = page.getByRole('region', { name: 'Paper map of the homes' });
  const picker = map.getByRole('combobox', { name: 'Filter by map area' });
  await expect(picker.getByRole('option')).toHaveCount(4);
  await expect(map).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });
  // Change the area so the list is fetched on the client too. Only the first
  // map request for the new area fails. Retry uses the shared fixture.
  await page.route(/\/api\/v1\/properties\?.*limit=100/, (route) => route.fulfill({ status: 400, json: {} }), { times: 1 });
  await picker.selectOption('Sector 56');
  const retry = map.getByRole('button', { name: 'Retry map' });
  await expect(retry).toBeVisible({ timeout: 15_000 });
  await expect(map.locator('.pmap-tag')).toContainText('Sector 56');
  await retry.click();
  await expect(map).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });
  await expect(retry).toHaveCount(0);
});
