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

test('an old place lookup never replaces a newer one, and Escape cancels the lookup that is on its way', async ({ page }) => {
  // Google Places is a stub: the test decides when each lookup answers or fails.
  await page.addInitScript(() => {
    type Lookup = { input: string; resolve: (v: unknown) => void; reject: (e: Error) => void };
    const lookups: Lookup[] = [];
    const fetchAutocompleteSuggestions = ({ input }: { input: string }) => new Promise((resolve, reject) => lookups.push({ input, resolve, reject }));
    const lib = { AutocompleteSuggestion: { fetchAutocompleteSuggestions }, AutocompleteSessionToken: class {} };
    Object.assign(window, { lookups, google: { maps: { importLibrary: async () => lib } } });
  });
  const settle = (input: string, name: string | null) =>
    page.evaluate(
      ([wanted, text]) => {
        const l = (window as unknown as { lookups: { input: string; resolve: (v: unknown) => void; reject: (e: Error) => void }[] }).lookups.find((x) => x.input === wanted)!;
        if (text === null) l.reject(new Error('offline'));
        else l.resolve({ suggestions: [{ placePrediction: { placeId: text, text: { text }, mainText: { text }, secondaryText: { text: 'India' } } }] });
      },
      [input, name] as const,
    );
  const asked = (input: string) => expect.poll(() => page.evaluate((i) => (window as unknown as { lookups: { input: string }[] }).lookups.some((l) => l.input === i), input)).toBe(true);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.home-hero astro-island[ssr]')).toHaveCount(0);
  const field = page.getByRole('search', { name: 'Find a home' }).getByRole('combobox');
  const list = page.getByRole('listbox');
  await field.fill('zzq');
  await asked('zzq');
  await field.fill('zzqx');
  await asked('zzqx');
  await settle('zzqx', 'New Place');
  await expect(list.getByRole('option')).toContainText(['New Place']);
  await settle('zzq', null);
  await page.waitForTimeout(100);
  await expect(list.getByRole('option')).toContainText(['New Place']);
  // The failure above must not switch the lookups off either.
  await field.fill('zzqxy');
  await asked('zzqxy');
  await field.press('Escape');
  await settle('zzqxy', 'Late Place');
  await page.waitForTimeout(100);
  await expect(list).toBeHidden();
  // The words stay: Escape closes the list, it does not empty the field.
  await expect(field).toHaveValue('zzqxy');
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
