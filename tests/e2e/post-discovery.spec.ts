import { expect, test } from '@playwright/test';
import { backendDown, hydrated } from './helpers';

test.beforeEach(async ({ page }) => {
  await backendDown(page);
});

test('all property types are reachable with a keyboard and uncommon choices survive reload', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/post-property');
  await hydrated(page);
  const next = page.getByRole('button', { name: 'Continue' });
  await expect(next).toBeInViewport({ ratio: 1 });
  await next.click();
  await expect(page.getByRole('radio', { name: 'Apartment' })).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Builder floor' })).toBeChecked();
  await page.getByRole('button', { name: /Plot, office/ }).press('Enter');
  const types = page.getByRole('radio');
  await expect(types).toHaveCount(15);
  await expect(types.nth(6)).toBeFocused();
  await page.getByRole('radio', { name: 'Warehouse' }).click();
  await page.reload();
  await hydrated(page);
  await expect(page.getByRole('radio', { name: 'Warehouse' })).toBeChecked();
  await expect(page.getByRole('radio', { name: 'Warehouse' })).toBeVisible();

  await next.click();
  await expect(page.getByRole('heading', { name: /Step 2/ })).toBeFocused();
  await page.getByLabel('Full address').fill('Tower B, Sector 56');
  await page.getByLabel('Locality or sector').fill('Sector 56');
  await page.getByLabel('Locality or sector').press('Enter');
  await page.getByLabel('Bathrooms').fill('2');
  await page.getByRole('button', { name: 'Go back to What' }).click();
  await page.getByRole('radio', { name: 'Builder floor' }).click();
  await page.reload();
  await hydrated(page);
  await page.getByRole('button', { name: 'Details' }).click();
  await expect(page.getByLabel('Bathrooms')).toHaveValue('2');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByLabel('Full address')).toHaveValue('Tower B, Sector 56');
});

test('Hindi validation and blocked tab storage show actionable messages', async ({ page }) => {
  await page.addInitScript(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === '360ghar:post-draft') throw new DOMException('Storage unavailable', 'QuotaExceededError');
      setItem.call(this, key, value);
    };
  });
  await page.goto('/hi/post-property');
  await hydrated(page);
  await page.getByRole('button', { name: 'आगे बढ़ें' }).click();
  await expect(page.getByText('प्रॉपर्टी का प्रकार चुनें।', { exact: true })).toBeVisible();
  await page.getByRole('radio', { name: 'बिल्डर फ़्लोर' }).click();
  await expect(page.locator('.post-draft')).toContainText('ड्राफ़्ट सेव नहीं हुआ।');
  await expect(page.getByText('ड्राफ़्ट इसी टैब में सेव है')).toHaveCount(0);
});
