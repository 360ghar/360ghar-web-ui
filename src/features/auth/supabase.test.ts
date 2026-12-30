import { afterEach, describe, expect, it, vi } from 'vitest';
import { PROFILE_NAME_KEY, peekStoredUser, supabase } from './supabase';

const store = new Map<string, string>();
const ls = {
  get length() {
    return store.size;
  },
  key: (i: number) => [...store.keys()][i] ?? null,
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
Object.defineProperty(globalThis, 'localStorage', { value: ls, configurable: true });

const session = (id: string) => JSON.stringify({ refresh_token: 'r', user: { id, email: 'a@b.co', user_metadata: { full_name: 'Sign Up Name' } } });

describe('peekStoredUser (header name)', () => {
  afterEach(() => store.clear());

  it('uses the sign-up name when no profile name is known', () => {
    store.set('sb-x-auth-token', session('u1'));
    expect(peekStoredUser()).toEqual({ id: 'u1', name: 'Sign Up Name', email: 'a@b.co' });
  });

  it('prefers the profile name of the same user', () => {
    store.set('sb-x-auth-token', session('u1'));
    store.set(PROFILE_NAME_KEY, JSON.stringify({ uid: 'u1', name: 'Asha Verma' }));
    expect(peekStoredUser()?.name).toBe('Asha Verma');
  });

  it('ignores a profile name left by another user', () => {
    store.set('sb-x-auth-token', session('u2'));
    store.set(PROFILE_NAME_KEY, JSON.stringify({ uid: 'u1', name: 'Asha Verma' }));
    expect(peekStoredUser()?.name).toBe('Sign Up Name');
  });
});

it('reads and refreshes the session that supabase-js stored', async () => {
  vi.stubGlobal('window', {});
  vi.stubGlobal('document', {});
  vi.stubEnv('PUBLIC_SUPABASE_URL', 'https://abc.supabase.co');
  vi.stubEnv('PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'key');
  const user = { id: 'u1' };
  store.set('sb-abc-auth-token', JSON.stringify({ access_token: 'old', refresh_token: 'r1', expires_at: 1, user }));
  const fetch = vi.fn(async (..._: [string, RequestInit]) => Response.json({ access_token: 'new', refresh_token: 'r2', token_type: 'bearer', expires_in: 3600, user }));
  vi.stubGlobal('fetch', fetch);
  const sb = (await supabase())!;
  expect((await sb.auth.getSession()).data.session?.access_token).toBe('new');
  const [url, init] = fetch.mock.calls[0]!;
  expect(url).toBe('https://abc.supabase.co/auth/v1/token?grant_type=refresh_token');
  expect(new Headers(init.headers).get('apikey')).toBe('key');
  expect(new Headers(init.headers).get('authorization')).toBe('Bearer key');
  expect(JSON.parse(store.get('sb-abc-auth-token')!)).toMatchObject({ access_token: 'new', refresh_token: 'r2' });
  await sb.auth.stopAutoRefresh();
  store.clear();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
