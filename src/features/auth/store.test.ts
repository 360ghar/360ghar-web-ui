import { afterEach, beforeEach, expect, it, vi } from 'vitest';

type Session = { access_token: string; user: { id: string } } | null;
type Listener = (event: string, session: Session) => void;
type AuthProvider = { token: () => Promise<string | null>; refresh: () => Promise<string | null> };

const session = (id: string): Session => ({ access_token: `token-${id}`, user: { id } });
/** What supabase-js answers when /token cannot be reached: no session in the answer, but it keeps the stored one. */
const OFFLINE = { name: 'AuthRetryableFetchError', status: 0 };

const sdk = {
  current: null as Session,
  stored: false,
  listener: (() => undefined) as Listener,
  refreshSession: vi.fn(),
  signOut: vi.fn(async () => ({ error: null })),
};
const resetAnalytics = vi.fn();
let provider: AuthProvider;

vi.mock('./supabase', () => ({
  PROFILE_NAME_KEY: 'profile-name',
  peekStoredUser: () => (sdk.stored ? { name: null, email: null } : null),
  supabase: async () => ({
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
async function load(current: Session = session('a')) {
  vi.resetModules();
  sdk.current = current;
  sdk.stored = true;
  localStorage.setItem('360ghar:chat-v2', 'chat');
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
afterEach(() => vi.unstubAllGlobals());

const signedOut = { status: 'anon', session: null, profile: null, stage: null, profileError: null };

it.each([
  ['the network is down', OFFLINE],
  ['the auth server limits the rate', { name: 'AuthApiError', status: 429 }],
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

it('returns the new token of a refresh that works', async () => {
  await load();
  sdk.refreshSession.mockResolvedValue({ data: { session: session('a') }, error: null });
  expect(await provider.refresh()).toBe('token-a');
});
