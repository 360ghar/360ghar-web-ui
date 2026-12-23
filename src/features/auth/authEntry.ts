import { localizePath, type Locale } from '@/lib/i18n/locale';
import { safeNext } from './flows';
import { supabase } from './supabase';

/** A provider error, rejected SDK call or missing configuration must leave the form usable. */
export async function startGoogle(locale: Locale, next: string | null): Promise<boolean> {
  try {
    const sb = await supabase();
    if (!sb) return false;
    try {
      sessionStorage.setItem('oauth:next', safeNext(next, locale));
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
