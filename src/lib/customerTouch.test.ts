import { describe, expect, it, vi } from 'vitest';
import { landing, isAuthReturn, hasAttribution, recordSession, clearSessionTouch } from './customerTouch';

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

it('recognizes OAuth and token callbacks', () => {
  for (const path of ['/auth/callback', '/?code=abc', '/#access_token=secret']) {
    expect(isAuthReturn(new URL('https://example.org' + path))).toBe(true);
  }
});
it('discards formatted phone numbers', () => {
  expect(landing(new URL('https://example.org/?ref=%2B91-98765-43210'), '')).not.toHaveProperty('referral');
});

it('accepts login landing campaigns and discards free-text search terms', () => {
  const login = new URL('https://example.org/login?utm_source=instagram&utm_term=home+near+work');
  expect(isAuthReturn(login)).toBe(false);
  expect(landing(login, '')).toEqual({ source: 'instagram', landing: 'login' });
});

it('distinguishes a campaign without a source from ordinary internal navigation', () => {
  expect(hasAttribution(landing(new URL('https://example.org/?utm_campaign=winter'), ''))).toBe(true);
  expect(hasAttribution(landing(new URL('https://example.org/search'), ''))).toBe(false);
});

it('recognizes external arrivals without explicit campaign tags', () => {
  const page = new URL('https://example.org/property/123');
  expect(hasAttribution(landing(page, 'https://www.google.com/'))).toBe(true);
  expect(hasAttribution(landing(page, 'https://example.org/search'))).toBe(false);
});

it('scopes delivered sessions to the restored account after navigation', async () => {
  const saved = new Map<string, string>();
  vi.stubEnv('PROD', true);
  vi.stubGlobal('window', {});
  vi.stubGlobal('navigator', {});
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => saved.set(key, value),
    removeItem: (key: string) => saved.delete(key),
  });
  vi.stubGlobal('crypto', { subtle: { digest: async (_name: string, bytes: Uint8Array) => bytes } });
  try {
    const send = vi.fn().mockResolvedValue(undefined);
    await recordSession('first', send);
    await recordSession('first', send);
    expect(send).toHaveBeenCalledTimes(1);
    await recordSession('second', send);
    expect(send).toHaveBeenCalledTimes(2);
    clearSessionTouch();
    expect(saved.size).toBe(0);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});

it('drops seven-digit numbers and sentences from campaign labels', () => {
  const url = new URL('https://example.org/?ref=555-1234&utm_campaign=ad5551234&utm_content=Alice+Smith+needs+a+room');
  expect(landing(url, '')).toEqual({landing: 'Home',source: 'Unknown'});
});
