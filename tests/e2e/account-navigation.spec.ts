import { expect, test } from '@playwright/test';
import { hydrated, signedIn } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.route(/\/api\/v1\//, (route) => route.abort());
  await signedIn(page);
  const empty = { items: [], total: 0, has_more: false, next_cursor: null, limit: 20 };
  await page.route(/\/api\/v1\/(swipes|properties\/me|visits\/upcoming)/, (route) => route.fulfill({ json: empty }));
});

test('account section shortcuts, keyboard and browser history agree', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route(/\/api\/v1\/visits\/upcoming/, (route) => route.fulfill({
    json: { items: [{ id: 1, scheduled_date: '2030-09-15T08:30:00Z', status: 'confirmed', created_at: '2026-09-01T11:30:00Z', property_id: 7 }], total: 1, next_cursor: null, has_more: false },
  }));
  await page.goto('/account?from=home');
  await hydrated(page);
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  for (const name of ['Overview', 'Saved homes', 'Visits', 'My listings']) {
    await expect(tab(name)).toBeInViewport({ ratio: 0.99 });
  }
  await page.getByRole('button', { name: /See all.*Visits/ }).click();
  await expect(tab('Visits')).toBeFocused();
  await expect(page).toHaveURL(/account\?from=home&tab=visits$/);
  const switches = page.locator('[data-header] a[hreflang="hi"]');
  await expect(switches).toHaveCount(2);
  for (const link of await switches.all()) await expect(link).toHaveAttribute('href', '/hi/account?from=home&tab=visits');
  await page.goBack();
  await expect(page).toHaveURL(/account\?from=home$/);
  await expect(tab('Overview')).toBeFocused();
  await expect(switches.first()).toHaveAttribute('href', '/hi/account?from=home');
  await page.goForward();
  await expect(tab('Visits')).toBeFocused();
  await page.keyboard.press('End');
  await expect(tab('Security')).toBeFocused();
  await expect(tab('Security')).toBeInViewport({ ratio: 0.99 });
  await page.keyboard.press('Home');
  await expect(tab('Overview')).toBeFocused();
});

test('Hindi account opens a legacy deep link in view on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto('/hi/account?tab=change-password');
  await hydrated(page);
  const security = page.getByRole('tab', { name: 'सुरक्षा' });
  await expect(security).toHaveAttribute('aria-selected', 'true');
  await expect(security).toBeInViewport({ ratio: 0.99 });
  await expect(page).toHaveURL(/hi\/account\?tab=security$/);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  await expect(page.locator('[data-header] a[hreflang="en"]').first()).toHaveAttribute('href', '/account?tab=security');
  const picker = page.getByRole('combobox', { name: 'सभी सेक्शन' });
  await expect(picker.getByRole('option')).toHaveCount(9);
  await picker.selectOption('overview');
  await expect(page.getByRole('tab', { name: 'सारांश' })).toBeInViewport({ ratio: 0.99 });
  await expect(page.getByRole('tab', { name: 'सेव किए घर' })).toBeInViewport({ ratio: 0.99 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});
