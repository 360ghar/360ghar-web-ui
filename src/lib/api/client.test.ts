import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './errors';
import { api, attempt, call, multipart, timeoutMs } from './client';

const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
/** A list response: every list route sends the five CursorPage keys. */
const page = <T,>(items: T[]) => ({ items, next_cursor: null, has_more: false, limit: 20, total: null });

afterEach(() => vi.unstubAllGlobals());

describe('api client', () => {
  it('returns data on success', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ok(page([{ id: 1, title: 'Gym' }]))));
    const data = await call(api.GET('/api/v1/amenities'));
    expect(data.items).toHaveLength(1);
    expect(data.has_more).toBe(false);
  });

  it('retries a GET on 503, then succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(ok(page([])));
    vi.stubGlobal('fetch', fetchMock);
    await call(api.GET('/api/v1/amenities'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('waits for a short Retry-After before it retries a GET', async () => {
    vi.useFakeTimers();
    try {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('busy', { status: 503, headers: { 'retry-after': '2' } }))
        .mockResolvedValueOnce(ok(page([])));
      vi.stubGlobal('fetch', fetchMock);
      const done = call(api.GET('/api/v1/amenities'));
      await vi.advanceTimersByTimeAsync(1_900);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(200);
      await done;
      expect(fetchMock).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not retry when Retry-After is longer than a retry can wait, and keeps the value on the error', async () => {
    const body = { error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests' } };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(body), { status: 429, headers: { 'content-type': 'application/json', 'retry-after': '60' } }));
    vi.stubGlobal('fetch', fetchMock);
    const r = await attempt(api.GET('/api/v1/amenities'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(r.error).toMatchObject({ status: 429, code: 'RATE_LIMIT_EXCEEDED', kind: 'rate_limited', retryAfter: 60 });
  });

  it('sends browser calls to the dev proxy when PUBLIC_API_BASE is not set in dev', async () => {
    vi.stubEnv('PUBLIC_API_BASE', undefined);
    vi.stubGlobal('window', {});
    vi.resetModules();
    try {
      const browser = await import('./client');
      expect(browser.apiUrl('/api/v1/amenities')).toBe('/dev-api/api/v1/amenities');
    } finally {
      vi.unstubAllEnvs();
      vi.resetModules();
    }
  });

  it('throws a network ApiError when the backend is down', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('fetch failed'))));
    const r = await attempt(api.GET('/api/v1/amenities'));
    expect(r.data).toBeNull();
    expect(r.error).toBeInstanceOf(ApiError);
    expect(r.error?.kind).toBe('network');
  });

  it('serialises arrays as repeated keys', async () => {
    const fetchMock = vi.fn(async (_req: Request) => ok({ items: [] }));
    vi.stubGlobal('fetch', fetchMock);
    await call(api.GET('/api/v1/properties', { params: { query: { property_type: ['apartment', 'villa'], limit: 12 } } }));
    const url = new URL(fetchMock.mock.calls[0]![0].url);
    expect(url.searchParams.getAll('property_type')).toEqual(['apartment', 'villa']);
    expect(url.pathname).toBe('/api/v1/properties');
  });

  /** A `caches.default` stand-in: a Map keyed by URL that keeps the stored Cache-Control. */
  const stubEdgeCache = () => {
    const store = new Map<string, Response>();
    vi.stubGlobal('caches', {
      default: {
        match: vi.fn(async (url: string) => store.get(url)?.clone()),
        put: vi.fn(async (url: string, res: Response) => void store.set(url, res)),
      },
    });
    return store;
  };

  it('serves a repeated server GET from the edge cache', async () => {
    const store = stubEdgeCache();
    const fetchMock = vi.fn(async () => ok(page([{ id: 1, title: 'Gym' }])));
    vi.stubGlobal('fetch', fetchMock);
    await call(api.GET('/api/v1/amenities'));
    const again = await call(api.GET('/api/v1/amenities'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(again.items).toHaveLength(1);
    expect([...store.values()][0]!.headers.get('cache-control')).toBe('public, max-age=300');
  });

  it.each([[300, 0, 15], [20, 11, 9], [300, 15, 15]])('reserves freshness for the origin and isolate on manifests (%i, age %i)', async (ttl, age, expected) => {
    const store = stubEdgeCache();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ items: [], truncated: false }, {
      headers: { 'cache-control': 'public, max-age=' + ttl, age: String(age) },
    })));
    const original = await api.GET('/api/v1/content/manifest');
    expect(original.response.headers.get('age')).toBe(String(age));
    const hit = await api.GET('/api/v1/content/manifest');
    expect(store.size).toBe(1);
    expect(hit.response.headers.get('cache-control')).toBe('public, max-age=' + expected);
    expect(hit.response.headers.has('age')).toBe(false);
  });

  it('does not store server errors, no-store responses or writes in the edge cache', async () => {
    const store = stubEdgeCache();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('boom', { status: 500 })));
    await attempt(api.GET('/api/v1/amenities'));
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(page([])), { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } })));
    await call(api.GET('/api/v1/amenities'));
    vi.stubGlobal('fetch', vi.fn(async () => ok({})));
    await call(api.POST('/api/v1/swipes', { body: { property_id: 1, is_liked: true } }));
    expect(store.size).toBe(0);
  });

  it('does not edge-cache browser GETs', async () => {
    const store = stubEdgeCache();
    vi.stubGlobal('window', {});
    vi.stubEnv('PUBLIC_API_BASE', 'https://api.360ghar.com');
    vi.resetModules();
    const browser = await import('./client');
    const fetchMock = vi.fn(async () => ok(page([])));
    vi.stubGlobal('fetch', fetchMock);
    await browser.call(browser.api.GET('/api/v1/amenities'));
    await browser.call(browser.api.GET('/api/v1/amenities'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(store.size).toBe(0);
    vi.unstubAllEnvs();
  });

  it('does not retry a POST', async () => {
    const fetchMock = vi.fn(async () => new Response('busy', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(call(api.POST('/api/v1/swipes', { body: { property_id: 1, is_liked: true } }))).rejects.toBeInstanceOf(ApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('sends multipart bodies as FormData, without a JSON content type', async () => {
    const fetchMock = vi.fn(async (_req: Request) => ok({ data: {}, provider_used: 'agnes' }));
    vi.stubGlobal('fetch', fetchMock);
    const form = new FormData();
    form.append('image', new File(['x'], 'plan.png', { type: 'image/png' }));
    await call(api.POST('/api/v1/vastu/analyze', multipart(form)));
    const req = fetchMock.mock.calls[0]![0];
    expect(req.headers.get('content-type')).toMatch(/^multipart\/form-data; boundary=/);
    expect((await req.formData()).get('image')).toBeInstanceOf(File);
  });

  it('reads a blob when asked', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Blob(['png']), { status: 200, headers: { 'content-type': 'image/png' } })));
    const blob = await call(api.GET('/api/v1/data-hub/jamabandi/captcha', { parseAs: 'blob' }));
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.size).toBe(3);
  });

  it('times out after the per-request timeoutMs', async () => {
    vi.stubGlobal('fetch', vi.fn((_req: Request, init?: RequestInit) => new Promise((_, reject) => init?.signal?.addEventListener('abort', () => reject(init.signal?.reason)))));
    const r = await attempt(api.GET('/api/v1/amenities', timeoutMs(20)));
    expect(r.error?.kind).toBe('timeout');
  });

  it('adds the bearer token and retries a multipart POST once after a 401', async () => {
    vi.resetModules();
    vi.stubGlobal('window', {});
    vi.stubEnv('PUBLIC_API_BASE', 'https://api.test');
    const client = await import('./client');
    client.setAuthProvider({ token: async () => 'old', refresh: async () => 'fresh' });
    const seen: { auth: string | null; files: number }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (req: Request) => {
        seen.push({ auth: req.headers.get('authorization'), files: (await req.formData()).getAll('files').length });
        return seen.length === 1 ? new Response('{}', { status: 401 }) : ok({ items: [] });
      }),
    );
    const form = new FormData();
    form.append('files', new File(['x'], 'a.png', { type: 'image/png' }));
    await client.call(client.api.POST('/api/v1/upload/batch', client.multipart(form)));
    vi.unstubAllEnvs();
    expect(seen).toEqual([
      { auth: 'Bearer old', files: 1 },
      { auth: 'Bearer fresh', files: 1 },
    ]);
  });

  it('notes a no-store response, which keeps its data out of browser storage', async () => {
    vi.resetModules();
    vi.stubGlobal('window', {});
    vi.stubEnv('PUBLIC_API_BASE', 'https://api.test');
    const client = await import('./client');
    expect(client.sawNoStore()).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => ok(page([]))));
    await client.call(client.api.GET('/api/v1/amenities'));
    expect(client.sawNoStore()).toBe(false);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(page([])), { status: 200, headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } })));
    await client.call(client.api.GET('/api/v1/amenities'));
    vi.unstubAllEnvs();
    expect(client.sawNoStore()).toBe(true);
  });
});

describe('SSR caching and deadlines', () => {
  it('never reads or writes a shared entry with credentials', async () => {
    const cache = { match: vi.fn(), put: vi.fn() };
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal('fetch', vi.fn(async () => ok(page([]))));
    for (const key of ['authorization', 'cookie']) {
      await call(api.GET('/api/v1/amenities', { headers: { [key]: 'test' } }));
    }
    expect(cache.match).not.toHaveBeenCalled();
    expect(cache.put).not.toHaveBeenCalled();
  });

  it.each(['no-store', 'private', 'no-cache', 'public, max-age=0', 'set-cookie'])('skips shared writes for %s', async (directive) => {
    const cache = { match: vi.fn(async () => undefined), put: vi.fn(async () => undefined) };
    vi.stubGlobal('caches', { default: cache });
    vi.stubGlobal('fetch', vi.fn(async () => {
      const response = ok(page([]));
      response.headers.set(directive === 'set-cookie' ? 'set-cookie' : 'cache-control', directive);
      return response;
    }));
    await call(api.GET('/api/v1/amenities'));
    expect(cache.put).not.toHaveBeenCalled();
  });

  it('does not sleep beyond the remaining SSR retry budget', async () => {
    const fetch = vi.fn(async () => new Response('busy', { status: 503, headers: { 'retry-after': '2' } }));
    vi.stubGlobal('fetch', fetch);
    vi.useFakeTimers();
    try {
      const done = vi.fn();
      const result = attempt(api.GET('/api/v1/amenities', timeoutMs(100))).then(done);
      await vi.advanceTimersByTimeAsync(0);
      expect(done).toHaveBeenCalledWith(expect.objectContaining({ error: expect.objectContaining({ status: 503 }) }));
      expect(fetch).toHaveBeenCalledTimes(1);
      await result;
    } finally {
      vi.useRealTimers();
    }
  });
});
