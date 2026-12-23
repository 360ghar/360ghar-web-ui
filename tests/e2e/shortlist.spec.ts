import { expect, test } from '@playwright/test';
import { axe, hydrated, liveHas, signedIn, watch } from './helpers';

test('saved homes keep comparison controls reachable and clear external picks', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const w = watch(page);
  await signedIn(page);
  await page.addInitScript(() => localStorage.setItem('360ghar:compare', JSON.stringify({ state: { ids: [77] }, version: 1 })));
  const items = [182, 181, 180, 179].map((id) => ({
    id, title: `A long apartment name in Gurugram ${id}`, purpose: 'buy', property_type: 'apartment',
    bedrooms: 2, bathrooms: 2, base_price: 7000000, area_sqft: 1000, locality: 'Sector 56', city: 'Gurugram',
    main_image_url: '/assets/images/thumbs/project-img1.webp',
  }));
  await page.route(/\/api\/v1\/swipes/, (route) => route.fulfill({ json: { items, limit: 12, next_cursor: null, has_more: false, total: items.length } }));
  await page.goto('/account?tab=favorites');
  await hydrated(page);
  await page.getByRole('button', { name: 'Remove from comparison: Home #77' }).click();
  const check = page.getByRole('checkbox', { name: /^Compare/ });
  await check.nth(1).check();
  await check.nth(2).check();
  await expect(page.getByRole('link', { name: 'Compare 2 homes' })).toHaveAttribute('href', '/compare?ids=181,180');
  await expect(page.locator('.shortlist-bar')).toBeInViewport({ ratio: 1 });
  await expect(page.locator('.shortlist-pick')).toHaveCount(2);
  await page.getByRole('button', { name: 'Clear picks' }).click();
  await expect(check.nth(1)).not.toBeChecked();
  await expect(page.locator('.shortlist-grid article')).toHaveCount(4);
  await expect(page.getByRole('button', { name: 'Compare homes' })).toBeDisabled();
  await w.check();
});

async function requireComparisonHomes(ids: number[]) {
  const available = await Promise.all(ids.map((id) => liveHas(`/api/v1/properties/${id}`)));
  test.skip(available.includes(false), 'One or more comparison listings are unavailable on the live API.');
}

test('compare keeps two mobile listings visible, labels fixed and mixed prices unranked', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'Specific to narrow comparison layouts');
  const w = watch(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await requireComparisonHomes([182, 181, 180, 179]);
  await page.goto('/compare?ids=182,181,180,179');
  const scroller = page.locator('.cmp-scroll');
  const cols = page.locator('thead th[scope="col"]');
  await expect(cols).toHaveCount(4);
  const label = page.locator('tbody tr').first().locator('th');
  const x = (await label.boundingBox())!.x;
  await expect(cols.nth(1)).toBeInViewport({ ratio: 0.99 });
  await expect(page.locator('tbody tr').first().locator('[data-best]')).toHaveCount(0);
  await scroller.press('ArrowRight');
  await expect(page.locator('.cmp-range')).toHaveText('2–3');
  await page.getByRole('button', { name: 'Next home' }).click();
  await expect(page.locator('.cmp-range')).toHaveText('3–4');
  await expect(cols.last()).toBeInViewport({ ratio: 0.99 });
  expect((await label.boundingBox())!.x).toBeCloseTo(x, 0);
  await page.getByRole('button', { name: 'Previous home' }).click();
  await expect(page.locator('.cmp-range')).toHaveText('2–3');
  await w.check();

  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/hi/compare?ids=182,181');
  await expect(cols).toHaveCount(2);
  await expect(cols.last()).toBeInViewport({ ratio: 0.99 });
  expect(await scroller.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await w.check();
  await axe(page);
});

test.describe('comparison without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('supports the difference toggle and removing a column', async ({ page }) => {
    await requireComparisonHomes([182, 181, 180]);
    await page.goto('/compare?ids=182,181,180');
    await expect(page.locator('thead th[scope="col"]')).toHaveCount(3);
    await page.getByLabel('Show only differences').check();
    await expect(page.locator('tbody tr[data-same]:visible')).toHaveCount(0);
    await page.getByRole('link', { name: /^Remove/ }).first().click();
    await expect(page).toHaveURL(/compare\?ids=181,180$/);
    await expect(page.locator('thead th[scope="col"]')).toHaveCount(2);
  });
});
