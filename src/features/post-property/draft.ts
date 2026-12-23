import { MAX_PHOTOS, STEPS, type FormIn } from './schema';

export const DRAFT = '360ghar:post-draft';
type Draft = { values: Partial<FormIn>; step: number; reach: number };

const stepIndex = (n: unknown) =>
  typeof n === 'number' && Number.isInteger(n) ? Math.max(0, Math.min(n, STEPS.length - 1)) : 0;

/** Older drafts only stored the current step. Consent is never carried across sessions. */
export function readDraft(): Draft | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null') as Partial<Draft> | null;
    if (!draft?.values || typeof draft.values !== 'object' || Array.isArray(draft.values)) return null;
    const step = stepIndex(draft.step);
    const values = draft.values;
    delete values.terms;
    if (Array.isArray(values.images)) {
      values.images = values.images.filter((image) => typeof image === 'string').slice(0, MAX_PHOTOS);
    } else {
      delete values.images;
    }
    if (!Array.isArray(values.amenity_ids)) delete values.amenity_ids;
    return { values, step, reach: Math.max(step, stepIndex(draft.reach)) };
  } catch {
    return null;
  }
}

export function saveDraft({ values, step, reach }: Draft): boolean {
  try {
    sessionStorage.setItem(DRAFT, JSON.stringify({ values: { ...values, terms: undefined }, step, reach }));
    return true;
  } catch {
    return false;
  }
}
