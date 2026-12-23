import { describe, expect, it } from 'vitest';
import { accountTab, accountUrl } from './navigation';

describe('account sections', () => {
  it.each([
    ['favourites', 'favorites'],
    ['my-properties', 'listings'],
    ['change-password', 'security'],
    ['unknown', 'overview'],
    ['constructor', 'overview'],
    ['__proto__', 'overview'],
  ])('resolves %s to %s', (input, expected) => {
    expect(accountTab(new URL('https://360ghar.com/account?tab=' + input))).toBe(expected);
  });

  it('preserves language, other parameters and the hash when switching sections', () => {
    const href = 'https://360ghar.com/hi/account?origin=home#details';
    const visits = accountUrl(href, 'visits');
    expect(visits.href).toBe('https://360ghar.com/hi/account?origin=home&tab=visits#details');
    expect(accountUrl(visits.href, 'overview').href).toBe(href);
  });
});
