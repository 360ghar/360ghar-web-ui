import { expect, test } from '@playwright/test';
import { hydrated, watch } from './helpers';

// Local development and CI prefix the API with /dev-api.
const isListing = (url: URL) => /\/api\/v1\/properties(?:\/cards)?$/.test(url.pathname);

test('locality buy and rent keep their locked filters after hydration', async ({ page }, info) => {
  const w = watch(page);
  await page.route(isListing, (route) =>
    route.fulfill({ json: { items: [], total: 0, next_cursor: null, has_more: false, limit: 12 } }));
  for (const purpose of ['buy', 'rent']) {
    const path = '/locality/sector-56-gurgaon/' + purpose;
    await page.goto(path);
    await hydrated(page);
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', 'https://360ghar.com' + path);
    await expect(page.locator('header a[href="/hi' + path + '"]').first()).toBeAttached();
    const bedroom = info.project.name === 'desktop'
      ? page.locator('.results-side').getByRole('radio', { name: '2 BHK' })
      : page.getByRole('group', { name: 'Quick filters' }).getByRole('button', { name: '2 BHK' });
    const lookup = page.waitForRequest((r) => {
      const url = new URL(r.url());
      return isListing(url) && url.searchParams.get('bedrooms_min') === '2' && url.searchParams.get('bedrooms_max') === '2';
    });
    await bedroom.click();
    const query = new URL((await lookup).url()).searchParams;
    expect(query.get('purpose')).toBe(purpose);
    expect(query.get('locality')).toBe('Sector 56');
    expect(new URL(page.url()).pathname).toBe(path);
    await w.check();
    await page.goto('/hi' + path);
    await hydrated(page);
    await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN');
    await expect(page.locator('header a[href="' + path + '"]').first()).toBeAttached();
    await w.check();
  }
});
