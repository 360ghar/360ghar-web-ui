import { expect, test } from '@playwright/test';

for (const prefix of ['', '/hi']) {
  test(`account entry retains the saved homes destination across forms (${prefix || 'en'})`, async ({ page }) => {
    const next = prefix + '/account?tab=favorites';
    await page.goto(next, { waitUntil: 'domcontentloaded' });
    for (const path of ['/register', '/login', '/register']) {
      const link = page.locator(`main a[href^="${prefix}${path}"]`).first();
      const href = prefix + path + '?next=' + encodeURIComponent(next);
      await expect(link).toHaveAttribute('href', href, { timeout: 30_000 });
      await link.click();
      await expect(page).toHaveURL(href);
    }
  });
}
