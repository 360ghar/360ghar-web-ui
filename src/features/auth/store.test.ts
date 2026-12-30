import { AuthClient } from '@supabase/auth-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Session = { access_token: string; user: { id: string } } | null;
type Listener = (event: string, session: Session) => void;
type AuthProvider = { token: () => Promise<string | null>; refresh: () => Promise<string | null> };

const session = (id: string): Session => ({ access_token: `token-${id}`, user: { id } });
/** What auth-js answers when /token cannot be reached: no session in the answer, but it keeps the stored one. */
const OFFLINE = { name: 'AuthRetryableFetchError', status: 0 };

const sdk = {
  current: null as Session,
  stored: false,
  /** The real SDK, for a test that depends on what it does with an answer. */
  real: null as { auth: InstanceType<typeof AuthClient> } | null,
  listener: (() => undefined) as Listener,
  refreshSession: vi.fn(),
  signOut: vi.fn(async () => ({ error: null })),
};
const resetAnalytics = vi.fn();
let provider: AuthProvider;

vi.mock('./supabase', () => ({
  PROFILE_NAME_KEY: 'profile-name',
  peekStoredUser: () => (sdk.stored ? { id: 'a', name: null, email: null } : null),
  supabase: async () => sdk.real ?? ({
    auth: {
      getSession: async () => ({ data: { session: sdk.current } }),
      refreshSession: sdk.refreshSession,
      signOut: sdk.signOut,
      onAuthStateChange: (fn: Listener) => void (sdk.listener = fn),
    },
  }),
}));
vi.mock('@/lib/analytics', () => ({ identify: vi.fn(), resetAnalytics: () => resetAnalytics() }));
vi.mock('@/lib/customerTouch', () => ({ clearSessionTouch: vi.fn(), recordSession: vi.fn() }));
vi.mock('@/lib/api/client', () => ({
  api: { GET: async (path: string) => ({ path }) },
  call: async (p: Promise<{ path: string }>) => ((await p).path.endsWith('/profile') ? { id: 1, full_name: 'Asha' } : {}),
  setAuthProvider: (p: AuthProvider) => void (provider = p),
}));

function storage() {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const saved = () => [localStorage.getItem('360ghar:chat-v2'), sessionStorage.getItem('360ghar:post-draft'), localStorage.getItem('profile-name')];

/** A page with the account's chat, listing draft and header name in storage. */
async function load(current: Session = session('a'), chat = 'chat') {
  vi.resetModules();
  sdk.current = current;
  sdk.stored = true;
  localStorage.setItem('360ghar:chat-v2', chat);
  sessionStorage.setItem('360ghar:post-draft', 'draft');
  localStorage.setItem('profile-name', '{}');
  const store = await import('./store');
  await store.initAuth();
  return store;
}

beforeEach(() => {
  vi.stubGlobal('localStorage', storage());
  vi.stubGlobal('sessionStorage', storage());
  resetAnalytics.mockClear();
});
afterEach(() => {
  sdk.real = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const signedOut = { status: 'anon', session: null, profile: null, stage: null, profileError: null, heldUser: null };

it.each([
  ['the network is down', OFFLINE],
  ['the auth server limits the rate and the access token is still valid', { name: 'AuthApiError', status: 429 }],
  ['another tab refreshed first', { name: 'AuthRefreshDiscardedError', status: 409 }],
])('keeps the session, the chat and the listing draft when a refresh fails because %s', async (_why, error) => {
  const { useAuthStore } = await load();
  const before = useAuthStore.getState();
  const kept = saved();
  sdk.refreshSession.mockResolvedValue({ data: { session: null }, error });
  expect(await provider.refresh()).toBeNull();
  expect(useAuthStore.getState()).toEqual(before);
  expect(saved()).toEqual(kept);
});

it('keeps the chat and the draft when the first refresh of a page fails for now, and signs in once it works', async () => {
  const { useAuthStore } = await load(null);
  sdk.listener('INITIAL_SESSION', null);
  expect(saved()).toEqual(['chat', 'draft', '{}']);
  sdk.listener('TOKEN_REFRESHED', session('a'));
  await vi.waitFor(() => expect(useAuthStore.getState()).toMatchObject({ status: 'authed', session: session('a'), profile: { id: 1 } }));
});

describe('a page whose first refresh fails for now, with the real chat store', () => {
  const chat = () => JSON.parse(localStorage.getItem('360ghar:chat-v2')!).state;
  async function open() {
    vi.stubGlobal('window', { localStorage });
    const store = await load(null, JSON.stringify({ state: { messages: [], conversationId: 42, owner: 'a' }, version: 2 }));
    const { useChat } = await import('@/features/chat/store');
    sdk.listener('INITIAL_SESSION', null);
    return { ...store, useChat };
  }

  it('keeps the conversation of the account, also after a later refresh works', async () => {
    const { useAuthStore } = await open();
    expect(useAuthStore.getState()).toMatchObject({ status: 'anon', session: null });
    expect(chat()).toEqual({ messages: [], conversationId: 42, owner: 'a' });
    sdk.listener('TOKEN_REFRESHED', session('a'));
    expect(useAuthStore.getState().status).toBe('authed');
    expect(chat()).toEqual({ messages: [], conversationId: 42, owner: 'a' });
  });

  it('forgets the conversation when the session then ends', async () => {
    const { useChat } = await open();
    sdk.listener('SIGNED_OUT', null);
    expect(useChat.getState()).toMatchObject({ conversationId: null, owner: null });
  });

  it('gives nothing of the account to another one that signs in', async () => {
    const { useChat } = await open();
    sdk.listener('SIGNED_IN', session('b'));
    expect(useChat.getState()).toMatchObject({ conversationId: null, owner: 'b' });
    expect(sessionStorage.getItem('360ghar:post-draft')).toBeNull();
  });
});

it.each([
  ['a refresh the server rejects', async () => {
    sdk.refreshSession.mockResolvedValue({ data: { session: null }, error: { name: 'AuthApiError', status: 400 } });
    await provider.refresh();
  }],
  ['a session that ended elsewhere', async () => sdk.listener('SIGNED_OUT', null)],
  ['a stored session the SDK dropped before it reported', async () => {
    sdk.stored = false;
    sdk.listener('INITIAL_SESSION', null);
  }],
  ['the sign-out button', async (store: typeof import('./store')) => store.signOut()],
])('leaves nothing of the account after %s', async (_way, end) => {
  const store = await load();
  await end(store);
  expect(store.useAuthStore.getState()).toEqual(signedOut);
  expect(saved()).toEqual([null, null, null]);
  expect(resetAnalytics).toHaveBeenCalled();
});

it('ends the session on a rate limit once the access token has expired, because the real SDK drops it', async () => {
  vi.resetModules();
  vi.useFakeTimers({ toFake: ['Date'] });
  const stored = { ...session('a'), refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600 };
  localStorage.setItem('sb-test-auth-token', JSON.stringify(stored));
  localStorage.setItem('360ghar:chat-v2', 'chat');
  sdk.stored = true;
  sdk.real = {
    auth: new AuthClient({
      url: 'https://test.supabase.co/auth/v1', storageKey: 'sb-test-auth-token', autoRefreshToken: false, detectSessionInUrl: false, storage: localStorage,
      fetch: async () => new Response(JSON.stringify({ code: 'over_request_rate_limit', message: 'slow down' }), { status: 429, headers: { 'content-type': 'application/json' } }),
    }),
  };
  const { initAuth, useAuthStore } = await import('./store');
  await initAuth();
  expect(await provider.refresh()).toBeNull();
  expect(useAuthStore.getState().status).toBe('authed');
  expect(localStorage.getItem('360ghar:chat-v2')).toBe('chat');

  vi.setSystemTime(Date.now() + 2 * 3600_000);
  expect(await provider.refresh()).toBeNull();
  await vi.waitFor(() => expect(useAuthStore.getState()).toEqual(signedOut));
  expect(localStorage.getItem('sb-test-auth-token')).toBeNull();
  expect(localStorage.getItem('360ghar:chat-v2')).toBeNull();
});

it('returns the new token of a refresh that works', async () => {
  await load();
  sdk.refreshSession.mockResolvedValue({ data: { session: session('a') }, error: null });
  expect(await provider.refresh()).toBe('token-a');
});
