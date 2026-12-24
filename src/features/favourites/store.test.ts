import * as fc from 'fast-check';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const page = (ids: number[], next: string | null) => ({ items: ids.map((id) => ({ id })), next_cursor: next, has_more: next !== null, limit: 2, total: null });

type AuthListener = (s: { status: string; session: { user: { id: string } } | null }, prev: { session: { user: { id: string } } | null }) => void;
let listener: AuthListener | undefined;

async function load(status: 'authed' | 'anon' = 'authed') {
  vi.resetModules();
  vi.doMock('@/features/auth/store', () => ({ initAuth: async () => undefined, useAuthStore: { getState: () => ({ status }), subscribe: (fn: AuthListener) => ((listener = fn), () => undefined) } }));
  return import('./store');
}

beforeEach(() => vi.unstubAllGlobals());
afterEach(() => {
  vi.doUnmock('@/features/auth/store');
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('loadFavourites', () => {
  it('reads every page of liked homes, following next_cursor', async () => {
    const seen: (string | null)[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (req: Request) => {
        const url = new URL(req.url);
        const cursor = url.searchParams.get('cursor');
        seen.push(cursor);
        expect(url.searchParams.get('is_liked')).toBe('true');
        expect(url.searchParams.get('limit')).toBe('100');
        return json(cursor === null ? page([1, 2], 'a') : cursor === 'a' ? page([3, 4], 'b') : page([5], null));
      }),
    );
    const { loadFavourites, useFavourites } = await load();
    await loadFavourites();
    expect(seen).toEqual([null, 'a', 'b']);
    expect([...useFavourites.getState().liked].sort()).toEqual([1, 2, 3, 4, 5]);
    expect(useFavourites.getState().loaded).toBe(true);
  });

  it('does nothing for a signed-out visitor', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const { loadFavourites, useFavourites } = await load('anon');
    await loadFavourites();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(useFavourites.getState().liked.size).toBe(0);
  });
});

describe('toggleFavourite', () => {
  it('sets the heart at once and reverts it when the server says no', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { code: 'X', message: 'no' } }), { status: 500 })));
    const { toggleFavourite, useFavourites } = await load();
    await expect(toggleFavourite(9, true)).rejects.toBeTruthy();
    expect(useFavourites.getState().liked.has(9)).toBe(false);
  });
});

describe('two toggles that both fail', () => {
  const failing = () => new Response(null, { status: 500 });

  it('goes back to what the server holds, not to the first toggle', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => failing()));
    const { toggleFavourite, useFavourites } = await load();
    await Promise.allSettled([toggleFavourite(9, true), toggleFavourite(9, false)]);
    expect(useFavourites.getState().liked.has(9)).toBe(false);
  });

  it('goes back to the first toggle when the server took that one', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(json({})).mockImplementation(async () => failing()));
    const { toggleFavourite, useFavourites } = await load();
    await Promise.allSettled([toggleFavourite(9, true), toggleFavourite(9, false)]);
    expect(useFavourites.getState().liked.has(9)).toBe(true);
  });

  it('ends on what the server last accepted, for any run of toggles and answers', async () => {
    const { toggleFavourite, useFavourites } = await load();
    let id = 100;
    await fc.assert(
      fc.asyncProperty(fc.array(fc.tuple(fc.boolean(), fc.boolean()), { minLength: 1, maxLength: 6 }), async (toggles) => {
        id += 1;
        const answers = toggles.map(([, ok]) => ok);
        vi.stubGlobal('fetch', vi.fn(async () => (answers.shift() ? json({}) : failing())));
        await Promise.allSettled(toggles.map(([on]) => toggleFavourite(id, on)));
        expect(useFavourites.getState().liked.has(id)).toBe(toggles.findLast(([, ok]) => ok)?.[0] ?? false);
      }),
    );
  });
});

describe('a toggle before the liked list has loaded', () => {
  it('goes back to what the server holds, wherever the list arrives between the answers', async () => {
    const { loadFavourites, toggleFavourite, useFavourites } = await load();
    const user = { user: { id: 'a' } };
    const toggles = fc.array(fc.tuple(fc.boolean(), fc.boolean()), { minLength: 1, maxLength: 5 });
    await fc.assert(
      fc.asyncProperty(fc.boolean(), toggles, fc.nat({ max: 5 }), async (held, clicks, at) => {
        // A new sign-in: no list, no toggles.
        listener!({ status: 'anon', session: null }, { session: user });
        const answers: ((r: Response) => void)[] = [];
        vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => answers.push(resolve))));
        const list = loadFavourites();
        await vi.waitFor(() => expect(answers).toHaveLength(1), { interval: 1 });
        const saves = clicks.map(([on]) => toggleFavourite(9, on).catch(() => undefined));
        await vi.waitFor(() => expect(answers).toHaveLength(clicks.length + 1), { interval: 1 });
        for (const [i, [, ok]] of [...clicks, [true, true]].entries()) {
          if (i === Math.min(at, clicks.length)) {
            answers[0]!(json(page(held ? [9] : [], null)));
            await list;
          }
          if (i === clicks.length) break;
          answers[i + 1]!(ok ? json({}) : new Response(null, { status: 500 }));
          await saves[i];
        }
        expect(useFavourites.getState().liked.has(9)).toBe(clicks.findLast(([, ok]) => ok)?.[0] ?? held);
      }),
    );
  });
});

describe('account change', () => {
  it('drops the hearts of the last account when another one signs in or the session ends', async () => {
    const { useFavourites } = await load('anon');
    useFavourites.getState().set(7, true);
    const a = { user: { id: 'a' } };
    listener!({ status: 'anon', session: null }, { session: a });
    expect(useFavourites.getState().liked.size).toBe(0);
    // The first sign-in on a page keeps the hearts the server drew.
    useFavourites.getState().set(8, true);
    listener!({ status: 'anon', session: a }, { session: null });
    expect(useFavourites.getState().liked.has(8)).toBe(true);
    // Another account replaces the first one: its hearts go.
    listener!({ status: 'authed', session: { user: { id: 'b' } } }, { session: a });
    expect(useFavourites.getState().liked.size).toBe(0);
  });
});

describe('delayed favourite responses', () => {
  const first = { user: { id: 'first' } };
  const second = { user: { id: 'second' } };

  it('expires queued actions on sign-out and gives the next sign-in a live signal', async () => {
    const { favouriteSession } = await load();
    const previous = favouriteSession();
    listener!({ status: 'anon', session: null }, { session: first });
    expect(previous.aborted).toBe(true);
    listener!({ status: 'authed', session: second }, { session: null });
    expect(favouriteSession().aborted).toBe(false);
  });

  it.each(['response', 'refresh'])('cancels a previous session’s POST during %s', async (phase) => {
    vi.stubGlobal('window', {});
    vi.stubEnv('PUBLIC_API_BASE', 'https://api.test');
    const { toggleFavourite } = await load();
    const { setAuthProvider } = await import('@/lib/api/client');
    const switchAccount = () => listener!({ status: 'anon', session: null }, { session: first });
    const refresh = vi.fn(async () => {
      if (phase === 'refresh') switchAccount();
      return 'another-token';
    });
    setAuthProvider({ token: async () => 'initial-token', refresh });
    const send = vi.fn(async () => {
      if (phase === 'response') switchAccount();
      return new Response(null, { status: 401 });
    });
    vi.stubGlobal('fetch', send);
    await expect(toggleFavourite(11, true)).rejects.toBeTruthy();
    expect(refresh).toHaveBeenCalledTimes(phase === 'response' ? 0 : 1);
    expect(send).toHaveBeenCalledOnce();
  });

  it('ignores an older failed save after a newer remove and save', async () => {
    let release!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(pending).mockImplementation(async () => json({})));
    const { toggleFavourite, useFavourites } = await load();
    const old = toggleFavourite(11, true);
    await toggleFavourite(11, false);
    await toggleFavourite(11, true);
    release(new Response(null, { status: 500 }));
    await expect(old).rejects.toBeTruthy();
    expect(useFavourites.getState().liked.has(11)).toBe(true);
  });

  it('does not merge an old page or request its cursor after switching accounts', async () => {
    let release!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    const fetchMock = vi.fn().mockReturnValueOnce(pending).mockImplementation(async () => json(page([22], null)));
    vi.stubGlobal('fetch', fetchMock);
    const { loadFavourites, useFavourites } = await load();
    const old = loadFavourites();
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    listener!({ status: 'authed', session: second }, { session: first });
    await loadFavourites();
    release(json(page([11], 'old-cursor')));
    await old;
    expect([...useFavourites.getState().liked]).toEqual([22]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('does not undo a previous account’s failed removal in the new account', async () => {
    let release!: (response: Response) => void;
    const pending = new Promise<Response>((resolve) => { release = resolve; });
    vi.stubGlobal('fetch', vi.fn().mockReturnValueOnce(pending).mockImplementation(async () => json(page([22], null))));
    const { loadFavourites, toggleFavourite, useFavourites } = await load();
    useFavourites.getState().set(11, true);
    const old = toggleFavourite(11, false);
    listener!({ status: 'authed', session: second }, { session: first });
    await loadFavourites();
    release(new Response(null, { status: 500 }));
    await expect(old).rejects.toBeTruthy();
    expect([...useFavourites.getState().liked]).toEqual([22]);
  });
});
