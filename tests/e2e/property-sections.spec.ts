import { expect, test } from '@playwright/test';
import { liveHas, watch } from './helpers';

test('property section links jump below the header and gallery modes retain the active photo', async ({ page }) => {
  test.skip(!(await liveHas('/api/v1/properties/182')), 'Listing 182 is unavailable on the live API.');
  const check = watch(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/property/182', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.hc-purpose')).toContainText('For sale');
  const launch = page.getByRole('button', { name: /^Open photo 1 of \d+$/ });
  const count = Number((await launch.getAttribute('aria-label'))?.split(' ').at(-1));
  expect(count).toBeGreaterThan(1);
  const lastPhoto = `${count} of ${count}`;
  await expect(page.locator('astro-island[ssr] .pg')).toHaveCount(0, { timeout: 30_000 });
  await launch.focus();
  await launch.press('Enter');
  const viewer = page.getByRole('dialog', { name: 'Media viewer' });
  await expect(viewer).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(viewer.locator('figcaption')).toHaveText(lastPhoto);
  await viewer.getByRole('button', { name: 'Floor plan' }).click();
  await viewer.getByRole('button', { name: 'Photos', exact: true }).click();
  await expect(viewer.locator('figcaption')).toHaveText(lastPhoto);
  await expect(viewer.locator('[aria-current="true"]')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(launch).toBeFocused();

  const nav = page.getByRole('navigation', { name: 'Property sections' });
  for (const [label, id] of [['Costs', 'prop-money'], ['Amenities', 'prop-amen'], ['Location', 'prop-loc']] as const) {
    const link = nav.getByRole('link', { name: label });
    await expect(link).toHaveAttribute('href', '#' + id);
    await link.click();
    const heading = page.locator('#' + id);
    await expect(heading).toBeInViewport({ ratio: 1 });
    await expect.poll(() => heading.evaluate((h) => h.getBoundingClientRect().top)).toBeGreaterThanOrEqual(64);
  }
  await check.check();
});

test('Hindi short stay shows a localized purpose and links only to rendered sections', async ({ page }) => {
  test.skip(!(await liveHas('/api/v1/properties/181')), 'Listing 181 is unavailable on the live API.');
  const check = watch(page);
  await page.goto('/hi/property/181', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.hc-purpose')).toContainText('कम समय का ठहराव');
  const nav = page.getByRole('navigation', { name: 'प्रॉपर्टी के अनुभाग' });
  await expect(nav.getByRole('link', { name: 'लोकेशन' })).toBeVisible();
  for (const link of await nav.getByRole('link').all()) {
    await expect(page.locator((await link.getAttribute('href'))!)).toBeVisible();
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await check.check();
});
