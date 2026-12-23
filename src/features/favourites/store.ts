/**
 * Favourites (the backend calls them "liked swipes"). One module store for all
 * islands. Toggling is optimistic: the heart changes at once, and reverts with
 * a toast if the server says no.
 */
import { create } from 'zustand';
import { api, call } from '@/lib/api/client';
import { initAuth, useAuthStore } from '@/features/auth/store';
import { collectPages } from '@/lib/api/pages';

type FavState = {
  liked: Set<number>;
  loaded: boolean;
  set: (id: number, on: boolean) => void;
};

export const useFavourites = create<FavState>((set) => ({
  liked: new Set(),
  loaded: false,
  set: (id, on) =>
    set((s) => {
      const next = new Set(s.liked);
      if (on) next.add(id);
      else next.delete(id);
      return { liked: next };
    }),
}));

let loading: Promise<void> | null = null;
// A cursor, delayed response or optimistic rollback belongs to one sign-in only.
let account = new AbortController();
/** A queued Undo must expire with the session that created it. */
export const favouriteSession = () => account.signal;
/** Hearts toggled by the user on this page: a late server snapshot must not undo them. */
const mutated = new Map<number, { on: boolean }>();

// Another account signed in, or the session ended: the last account's hearts are not theirs.
useAuthStore.subscribe((s, prev) => {
  const was = prev.session?.user.id;
  if (!was || was === s.session?.user.id) return;
  account.abort();
  account = new AbortController();
  loading = null;
  mutated.clear();
  useFavourites.setState({ liked: new Set(), loaded: false });
  if (s.status === 'authed') void loadFavourites();
});

/** Loads the signed-in user's liked ids once per page (SSR pages are anonymous and cached). */
export function loadFavourites(): Promise<void> {
  loading ??= (async () => {
    const { signal } = account;
    await initAuth();
    if (signal.aborted) return;
    if (useAuthStore.getState().status !== 'authed') {
      loading = null;
      return;
    }
    try {
      // Every liked home, not only the first 100: follow next_cursor until has_more is false.
      const homes = await collectPages(async (cursor) => {
        signal.throwIfAborted();
        return call(api.GET('/api/v1/swipes', {
          signal, params: { query: { is_liked: true, limit: 100, ...(cursor ? { cursor } : {}) } },
        }));
      });
      if (signal.aborted) return;
      const ids = homes.map((p) => p.id);
      useFavourites.setState((s) => {
        const liked = new Set([...s.liked, ...ids]);
        for (const [id, { on }] of mutated) {
          if (on) liked.add(id);
          else liked.delete(id);
        }
        return { liked, loaded: true };
      });
    } catch {
      // Allow the next mount to retry without clearing a newer session’s request.
      if (!signal.aborted) loading = null;
    }
  })();
  return loading;
}

export async function toggleFavourite(id: number, on: boolean): Promise<void> {
  const { signal } = account;
  const { set } = useFavourites.getState();
  const operation = { on };
  mutated.set(id, operation);
  set(id, on);
  try {
    await call(api.POST('/api/v1/swipes', { signal, body: { property_id: id, is_liked: on } }));
  } catch (error) {
    if (!signal.aborted && mutated.get(id) === operation) {
      mutated.set(id, { on: !on });
      set(id, !on);
    }
    throw error;
  }
}
