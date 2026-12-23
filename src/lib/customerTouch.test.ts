import { describe, expect, it } from 'vitest';
import { landing } from './customerTouch';

describe('campaign attribution', () => {
  it('keeps campaign labels without retaining sensitive parameters or slugs', () => {
    const url = new URL('https://360ghar.com/hi/property/123?utm_source=launch&utm_campaign=delhi&token=secret&ref=9999999999&utm_term=me@example.org');
    expect(landing(url, '')).toEqual({ landing: 'property', source: 'launch', campaign: 'delhi' });
  });

  it('restricts referral signals to known channels', () => {
    const url = new URL('https://360ghar.com/');
    expect(landing(url, 'https://www.google.co.in/?q=private').source).toBe('google.co.in');
    expect(landing(url, 'https://fakegoogle.co.in/').source).toBe('External');
    expect(landing(url, 'https://360ghar.com/account').source).toBe('Unknown');
  });
});
