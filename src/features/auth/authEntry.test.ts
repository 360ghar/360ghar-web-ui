import { entryHref } from './flows';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { startGoogle, takeGoogleNext } from './authEntry';
import { supabase } from './supabase';

vi.mock('./supabase', () => ({ supabase: vi.fn() }));

describe('auth form links', () => {
  it('retains the destination without changing the default route', () => {
    expect(entryHref('/login', 'en', null)).toBe('/login');
    expect(entryHref('/register', 'hi', '')).toBe('/hi/register');
    for (const path of ['/login', '/register'] as const) {
      expect(entryHref(path, 'hi', '/hi/account?tab=favorites')).toBe('/hi' + path + '?next=%2Fhi%2Faccount%3Ftab%3Dfavorites');
      expect(entryHref(path, 'en', 'https://example.org')).toBe(path + '?next=%2F');
      expect(entryHref(path, 'hi', '//example.org')).toBe('/hi' + path + '?next=%2Fhi');
    }
  });
});

describe('starting Google sign-in', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetAllMocks();
  });

  it('uses the localized home if the return path is missing or inaccessible', () => {
    vi.stubGlobal('sessionStorage', { getItem: () => null, removeItem: vi.fn() });
    expect(takeGoogleNext('hi')).toBe('/hi');
    expect(takeGoogleNext('en')).toBe('/');
    vi.stubGlobal('sessionStorage', { getItem: () => { throw new Error('Blocked'); } });
    expect(takeGoogleNext('hi')).toBe('/hi');
  });

  it('consumes the stored path and rejects external destinations', () => {
    const removeItem = vi.fn();
    vi.stubGlobal('sessionStorage', { getItem: vi.fn().mockReturnValueOnce('/hi/account').mockReturnValueOnce('//example.org'), removeItem });
    expect(takeGoogleNext('hi')).toBe('/hi/account');
    expect(removeItem).toHaveBeenCalledWith('oauth:next');
    expect(takeGoogleNext('hi')).toBe('/hi');
  });

  it('allows another attempt when the SDK is missing or rejects', async () => {
    vi.mocked(supabase).mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('Unavailable'));
    expect(await startGoogle('en', null)).toBe(false);
    expect(await startGoogle('en', null)).toBe(false);
  });

  it('handles rejected and returned failures and retries with the localized callback', async () => {
    vi.stubGlobal('window', { location: { origin: 'https://www.example.org' } });
    const setItem = vi.fn();
    vi.stubGlobal('sessionStorage', { setItem });
    const signInWithOAuth = vi.fn()
      .mockRejectedValueOnce(new Error('Unavailable'))
      .mockResolvedValueOnce({ error: new Error('Cancelled') })
      .mockResolvedValueOnce({ error: null });
    vi.mocked(supabase).mockResolvedValue({ auth: { signInWithOAuth } } as unknown as Awaited<ReturnType<typeof supabase>>);
    expect(await startGoogle('hi', '//example.org')).toBe(false);
    expect(setItem).toHaveBeenCalledWith('oauth:next', '/hi');
    expect(await startGoogle('hi', '/hi/account')).toBe(false);
    expect(await startGoogle('hi', '/hi/account')).toBe(true);
    expect(setItem).toHaveBeenLastCalledWith('oauth:next', '/hi/account');
    expect(signInWithOAuth).toHaveBeenLastCalledWith({ provider: 'google', options: { redirectTo: 'https://example.org/hi/auth/callback' } });
  });
});
