import { afterEach, expect, it, vi } from 'vitest';
import { readDraft, saveDraft } from './draft';

afterEach(() => vi.unstubAllGlobals());

it('restores old drafts without storing agreement to terms', () => {
  let raw = JSON.stringify({ values: { property_type: 'loft', terms: true }, step: 3 });
  vi.stubGlobal('sessionStorage', { getItem: () => raw, setItem: (_key: string, value: string) => { raw = value; } });
  expect(readDraft()).toEqual({ values: { property_type: 'loft' }, step: 3, reach: 3 });
  expect(saveDraft({ values: { title: 'Listing', terms: true }, step: 1, reach: 4 })).toBe(true);
  expect(JSON.parse(raw)).toEqual({ values: { title: 'Listing' }, step: 1, reach: 4 });
});

it('rejects unreadable drafts and clamps stale step indices', () => {
  let raw = '{';
  vi.stubGlobal('sessionStorage', { getItem: () => raw });
  expect(readDraft()).toBeNull();
  raw = JSON.stringify({ values: {}, step: -2, reach: 10 });
  expect(readDraft()).toEqual({ values: {}, step: 0, reach: 5 });
});
