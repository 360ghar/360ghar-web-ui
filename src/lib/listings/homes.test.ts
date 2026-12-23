import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('shares the inventory, follows cursors, keeps address and photos, and deduplicates IDs', async () => {
  const { localityHomes } = await import('./homes');
  const urls: URL[] = [];
  vi.stubGlobal('fetch', async (request: Request) => {
    const url = new URL(request.url);
    urls.push(url);
    const next = !url.searchParams.has('cursor');
    return Response.json({
      items: (next ? [1] : [1, 2]).map((id) => ({ id, full_address: 'Street 5', images: [{ caption: 'Facade' }] })),
      limit: 100, total: null, next_cursor: next ? 'next' : null, has_more: next,
    });
  });
  const [a, b] = await Promise.all([localityHomes(), localityHomes()]);
  expect(a).toBe(b);
  expect(a.map((p) => p.id)).toEqual([1, 2]);
  expect(a[0]).toMatchObject({ full_address: 'Street 5', images: [{ caption: 'Facade' }] });
  expect(urls.map((u) => u.searchParams.get('cursor'))).toEqual([null, 'next']);
  expect(urls.every((u) => u.pathname.endsWith('/locality-inventory'))).toBe(true);
});

it.each([404, 422, 500])('falls back to full listings only when the compact route is absent (%i)', async (status) => {
  const { localityHomes } = await import('./homes');
  const mock = vi.fn(async (request: Request) => request.url.includes('locality-inventory')
    ? Response.json({}, { status }) : Response.json({ items: [{ id: 11 }], has_more: false }));
  vi.stubGlobal('fetch', mock);
  if (status === 500) await expect(localityHomes()).rejects.toMatchObject({ status });
  else expect(await localityHomes()).toEqual([{ id: 11 }]);
  expect(mock).toHaveBeenCalledTimes(status === 500 ? 1 : 2);
});
