import { useState } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';
import { applyFieldErrors } from '@/lib/api/errors';
import type { Locale } from '@/lib/i18n/locale';
import { sendFormspree } from './formspree';
import { shared } from './text';

/**
 * Sends a form to Formspree and keeps its result: `sent`, or `fail`, the banner text. A message about a field of
 * the form goes under that field instead of into the banner.
 */
export function useFormspree<T extends FieldValues>(locale: Locale, endpoint: string, form: Pick<UseFormReturn<T>, 'setError' | 'getValues' | 'reset'>) {
  const x = shared(locale);
  const [sent, setSent] = useState(false);
  const [fail, setFail] = useState<string | null>(null);

  /** Returns true when the form shows as sent. Pass null when a bot filled the hidden field: it looks sent, nothing is posted. */
  const send = async (data: Record<string, string | boolean> | null): Promise<boolean> => {
    setFail(null);
    const r = data ? await sendFormspree(endpoint, data) : { ok: true as const };
    if (r.ok) {
      form.reset();
      setSent(true);
      return true;
    }
    if (!applyFieldErrors(r, form).length) {
      const reason = r.network ? x.network : r.message || Object.values(r.fields).join(' ');
      setFail(`${x.notSent} ${reason} ${x.tryAgain}`.replace(/\s+/g, ' '));
    }
    return false;
  };

  return { sent, fail, send, again: () => setSent(false) };
}
