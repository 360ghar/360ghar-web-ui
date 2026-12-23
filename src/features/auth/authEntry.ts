import { localizePath, type Locale } from '@/lib/i18n/locale';
import { safeNext } from './flows';
import { supabase } from './supabase';

const GOOGLE_NEXT = 'oauth:next';

/** Consume the return path once. A missing or blocked store falls back to the localized home. */
export function takeGoogleNext(locale: Locale): string {
  let next: string | null = null;
  try {
    next = sessionStorage.getItem(GOOGLE_NEXT);
    sessionStorage.removeItem(GOOGLE_NEXT);
  } catch {
    // Storage may be blocked during sign-in or on return.
  }
  return safeNext(next, locale);
}

/** A provider error, rejected SDK call or missing configuration must leave the form usable. */
export async function startGoogle(locale: Locale, next: string | null): Promise<boolean> {
  try {
    const sb = await supabase();
    if (!sb) return false;
    try {
      sessionStorage.setItem(GOOGLE_NEXT, safeNext(next, locale));
    } catch {
      // The callback can still finish without a stored return path.
    }
    const origin = window.location.origin.replace('://www.', '://');
    const redirectTo = `${origin}${localizePath('/auth/callback', locale)}`;
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
    return !error;
  } catch {
    return false;
  }
}
