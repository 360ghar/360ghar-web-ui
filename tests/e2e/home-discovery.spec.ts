import { expect, test } from '@playwright/test';

test('home suggestions stay in view and support keyboard selection after Escape', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.home-hero astro-island[ssr]')).toHaveCount(0);
  const field = page.getByRole('search', { name: 'Find a home' }).getByRole('combobox');
  await field.focus();
  const list = page.getByRole('listbox');
  await expect(list).toBeInViewport({ ratio: 1 });
  await field.press('Escape');
  await expect(list).toBeHidden();
  await field.press('ArrowDown');
  await expect(list).toBeVisible();
  const options = list.getByRole('option');
  const count = await options.count();
  expect(count).toBeGreaterThan(1);
  for (let i = 0; i < count; i++) await field.press('ArrowDown');
  await expect(options.last()).toHaveAttribute('aria-selected', 'true');
  await expect(options.last()).toBeInViewport({ ratio: 1 });
  const label = await options.last().innerText();
  await field.press('Enter');
  await expect(field).toHaveValue(label.split('\n')[0]!);
  await expect(list).toBeHidden();
});

test.describe('home discovery with JavaScript disabled', () => {
  test.use({ javaScriptEnabled: false });

  for (const prefix of ['', '/hi']) {
    test(`localized shortcuts and reward layout on ${prefix || '/'}`, async ({ page }) => {
      await page.goto(prefix || '/', { waitUntil: 'domcontentloaded' });
      const search = page.locator('.home-hero').getByRole('search');
      for (const path of ['/localities', '/map-location']) {
        const link = search.locator(`a[href="${prefix}${path}"]`);
        await expect(link).toBeInViewport({ ratio: 1 });
        expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      await page.evaluate(() => document.fonts.ready);
      const reward = page.locator('.refer-num').last();
      await expect(reward).toHaveText(prefix ? '₹10,000 तक' : 'Up to ₹10,000');
      expect(await reward.evaluate((el) => el.getBoundingClientRect().right)).toBeLessThanOrEqual(page.viewportSize()!.width);
    });
  }
});
