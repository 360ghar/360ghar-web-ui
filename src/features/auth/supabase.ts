/**
 * Lazy Supabase auth client. The SDK loads only when an island needs auth, and
 * it is auth-js alone: supabase-js adds a database, storage and realtime client
 * that this site never calls, and is more than twice the size.
 * Options match the old site, so the stored session (default storage key)
 * still works and signed-in users stay signed in after the switch.
 */
import type { AuthClient } from '@supabase/auth-js';

type Supabase = { auth: InstanceType<typeof AuthClient> };
let client: Promise<Supabase | null> | null = null;

export function supabase(): Promise<Supabase | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  client ??= import('@supabase/auth-js').then(({ AuthClient }) => {
    const url = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined;
    const key = import.meta.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY as string | undefined;
    if (!url || !key) {
      console.warn('[auth] PUBLIC_SUPABASE_URL or PUBLIC_SUPABASE_PUBLISHABLE_KEY is missing.');
      return null;
    }
    const { origin, hostname } = new URL(url);
    return {
      auth: new AuthClient({
        url: `${origin}/auth/v1`,
        headers: { apikey: key, Authorization: `Bearer ${key}` },
        storageKey: `sb-${hostname.split('.')[0]}-auth-token`,
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        // /auth/callback exchanges the code itself (avoids a double exchange).
        detectSessionInUrl: false,
      }),
    };
  });
  return client;
}

/** Last profile name from the backend, per user (written by the auth store). */
export const PROFILE_NAME_KEY = '360ghar:profile-name';

/**
 * Reads the stored session without loading the SDK. Used by the header to
 * show "Sign in" or the user's name with no extra JavaScript. The name comes
 * from the backend profile when the auth store has seen it (the account page
 * shows that name too), else from the Supabase sign-up metadata.
 */
export function peekStoredUser(): { id: string | null; name: string | null; email: string | null } | null {
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || !/^sb-.+-auth-token$/.test(k)) continue;
      const raw = JSON.parse(localStorage.getItem(k) ?? 'null') as {
        refresh_token?: string;
        user?: { id?: string; email?: string; user_metadata?: { full_name?: string; name?: string } };
      } | null;
      if (!raw?.refresh_token) return null;
      const meta = raw.user?.user_metadata;
      const saved = JSON.parse(localStorage.getItem(PROFILE_NAME_KEY) ?? 'null') as { uid?: string; name?: string } | null;
      const profileName = saved?.uid && saved.uid === raw.user?.id ? saved.name : null;
      return { id: raw.user?.id ?? null, name: profileName || meta?.full_name || meta?.name || null, email: raw.user?.email ?? null };
    }
  } catch {
    return null;
  }
  return null;
}
