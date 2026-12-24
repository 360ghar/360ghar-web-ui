import { beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from 'zustand';

type S = { status: 'anon' | 'authed'; session: { user: { id: string } } | null };
const store = create<S>(() => ({ status: 'anon', session: null }));
const watchlist = vi.fn();
const addToWatchlist = vi.fn();
const removeFromWatchlist = vi.fn();

vi.mock('@/features/auth/store', () => ({ initAuth: () => Promise.resolve(), useAuthStore: store }));
vi.mock('./api', () => ({ watchlist: () => watchlist(), addToWatchlist: (body: unknown) => addToWatchlist(body), removeFromWatchlist: (id: number) => removeFromWatchlist(id) }));

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('watchlist state', () => {
  beforeEach(() => {
    vi.resetModules();
    watchlist.mockReset();
    store.setState({ status: 'anon', session: null });
  });

  it('loads the new account after a sign-in on a page that already loaded as anon', async () => {
    const m = await import('./watchlistState');
    await m.loadSaved();
    expect(m.savedState(7)).toBe('not-saved');
    watchlist.mockResolvedValue([{ project_id: 7 }]);
    store.setState({ status: 'authed', session: { user: { id: 'b' } } });
    await flush();
    expect(m.savedState(7)).toBe('saved');
  });

  it('ignores a load that answers after the account changed', async () => {
    store.setState({ status: 'authed', session: { user: { id: 'a' } } });
    let answer!: (v: { project_id: number }[]) => void;
    watchlist.mockReturnValueOnce(new Promise((r) => (answer = r)));
    const m = await import('./watchlistState');
    void m.loadSaved();
    await flush();
    watchlist.mockResolvedValue([]);
    store.setState({ status: 'authed', session: { user: { id: 'b' } } });
    await flush();
    answer([{ project_id: 9 }]);
    await flush();
    expect(m.savedState(9)).toBe('not-saved');
  });

  it('flips at once and flips back when the server says no', async () => {
    const m = await import('./watchlistState');
    addToWatchlist.mockRejectedValue(new Error('no'));
    const saving = m.toggleSaved(7, true);
    expect(m.savedState(7)).toBe('saved');
    await expect(saving).rejects.toThrow('no');
    expect(addToWatchlist).toHaveBeenCalledWith({ project_id: 7 });
    expect(m.savedState(7)).toBe('not-saved');
  });

  it('does not write a failed removal into the list of the account that signed in since', async () => {
    store.setState({ status: 'authed', session: { user: { id: 'a' } } });
    watchlist.mockResolvedValue([{ project_id: 7 }]);
    const m = await import('./watchlistState');
    await m.loadSaved();
    let refuse!: (e: Error) => void;
    removeFromWatchlist.mockReturnValue(new Promise((_, reject) => (refuse = reject)));
    const removing = m.toggleSaved(7, false);
    watchlist.mockResolvedValue([]);
    store.setState({ status: 'authed', session: { user: { id: 'b' } } });
    await flush();
    refuse(new Error('late'));
    await expect(removing).rejects.toThrow('late');
    expect(m.savedState(7)).toBe('not-saved');
  });
});
