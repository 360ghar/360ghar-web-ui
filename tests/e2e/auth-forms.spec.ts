import { expect, test } from '@playwright/test';
import { hydrated, signedIn, watch } from './helpers';

test.beforeEach(async ({ page }) => {
  // No sign-in, registration, verification or outbound messages.
  await page.route(/\/auth\/v1\/|\/api\/v1\//, (r) => r.abort());
  await page.route(/\/api\/v1\/auth\/identifier-status/, (route) => route.fulfill({
    json: { exists: true, verified: true, has_password: true, next_step: 'password' },
  }));
});

test('login announces errors, lets users check a password and clears it when the identifier changes', async ({ page }) => {
  const monitor = watch(page);
  await page.goto('/login', { waitUntil: 'domcontentloaded' });
  await hydrated(page);
  const main = page.getByRole('main');
  const identifier = main.getByLabel('Mobile number or email');
  const submit = main.getByRole('button', { name: 'Continue', exact: true });
  await submit.click();
  await expect(main.locator('[aria-live=polite] .field-error')).toContainText('Enter a 10-digit');
  await identifier.fill('tester@example.com');
  await expect(main.locator('[aria-live=polite] .field-error')).toHaveCount(0);
  await submit.click();
  const password = main.getByLabel('Password', { exact: true });
  await expect(password).toBeFocused();
  await main.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(main.locator('[aria-live=polite] .field-error')).toHaveText('Enter your password.');
  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await password.fill('sample only');
  await main.getByRole('button', { name: 'Show password' }).click();
  await expect(password).toHaveAttribute('type', 'text');
  await expect(password).toHaveClass(/\bph-no-capture\b/);
  await expect(password).toHaveAttribute('autocomplete', 'current-password');
  await main.getByRole('button', { name: 'Change', exact: true }).click();
  await expect(identifier).toHaveValue('tester@example.com');
  await identifier.fill('different@example.com');
  await submit.click();
  await expect(password).toHaveValue('');
  await expect(password).toHaveAttribute('type', 'password');
  await monitor.check();
});

test('registration explains the terms and provides a return path for existing users', async ({ page }) => {
  const monitor = watch(page);
  await page.goto('/register?next=%2Fproperty%2F182', { waitUntil: 'domcontentloaded' });
  await hydrated(page);
  const main = page.getByRole('main');
  const submit = main.getByRole('button', { name: 'Continue', exact: true });
  await submit.click();
  const terms = main.getByRole('checkbox');
  await expect(terms).toHaveAccessibleDescription('Accept the terms to continue.');
  await main.getByLabel('Full name').fill('Test User');
  const id = main.getByLabel('Mobile number or email');
  await id.fill('tester@example.com');
  await terms.check();
  await submit.click();
  const note = main.getByRole('alert');
  await expect(note.getByRole('link', { name: 'Sign in instead' })).toHaveAttribute('href', '/login?next=%2Fproperty%2F182');
  await id.fill('another@example.com');
  await expect(note).toHaveCount(0);
  await monitor.check();
});

test('narrow Hindi registration keeps its fields and form switch accessible', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'specific to narrow phones');
  const monitor = watch(page);
  await page.setViewportSize({ width: 320, height: 780 });
  await page.goto('/hi/register?next=%2Fhi%2Faccount', { waitUntil: 'domcontentloaded' });
  await hydrated(page);
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'अपना अकाउंट बनाएँ' })).toBeVisible();
  await expect(main.getByRole('link', { name: 'साइन इन करें' })).toHaveAttribute('href', '/hi/login?next=%2Fhi%2Faccount');
  await main.locator('button[type=submit]').click();
  await expect(main.getByRole('checkbox')).toHaveAccessibleDescription('आगे बढ़ने के लिए शर्तें मानें।');
  await monitor.check();
});

test('add phone: a double click asks for one code', async ({ page }) => {
  await signedIn(page);
  let updates = 0;
  await page.route(/\/auth\/v1\/user/, async (route) => {
    if (route.request().method() === 'PUT') updates += 1;
    // The code step replaces the form after the first answer, so hold the answer until both clicks are in.
    await new Promise((r) => setTimeout(r, 500));
    await route.fulfill({ json: { id: '00000000-0000-4000-8000-000000000001', email: 'tester@example.com' } });
  });
  await page.goto('/add-phone', { waitUntil: 'domcontentloaded' });
  await hydrated(page);
  const main = page.getByRole('main');
  await main.getByRole('textbox').fill('9876543210');
  await main.getByRole('button', { name: 'Continue', exact: true }).dblclick();
  await expect(main.getByText(/We sent a code to/)).toBeVisible();
  expect(updates).toBe(1);
});

for (const path of ['/login', '/register', '/post-property'])
  test(`${path}: the footer does not jump when the form appears`, async ({ page }) => {
    await page.addInitScript(() => {
      Object.assign(window, { shift: 0 });
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) Object.assign(window, { shift: Reflect.get(window, 'shift') + Reflect.get(entry, 'value') });
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto(path);
    await expect(page.locator('main .skeleton')).toHaveCount(0);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => Reflect.get(window, 'shift'))).toBeLessThan(0.05);
  });
