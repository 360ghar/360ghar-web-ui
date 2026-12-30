import * as fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyFieldErrors } from '@/lib/api/errors';
import { amountRequired, defaults, fieldNames, parseDraft, requestDraft, schemaFor, toFields } from './draft';

const good = {
  landlord_name: 'Sunita Gupta', landlord_address: 'A-1, DLF Phase 1', tenant_name: 'Rahul Sharma', tenant_address: 'B-2, Sector 57',
  property_address: 'Flat 402, Gurugram', city: 'Gurugram', state: 'Haryana', monthly_rent: '25000', security_deposit: '75000', start_date: '2026-11-01',
  duration_months: '11', rent_due_day: '5', lock_in_months: '0', notice_period_days: '30', annual_increase_percent: '5', furnished: 'false', maintenance_by: 'tenant', additional_terms: '',
};

describe('schemaFor', () => {
  it('accepts a full rent agreement form', () => {
    expect(schemaFor('rent_agreement').safeParse(good).success).toBe(true);
  });
  it('rejects empty required fields, bad numbers, short text and out-of-range values', () => {
    const s = schemaFor('rent_agreement');
    expect(s.safeParse({ ...good, tenant_name: '' }).success).toBe(false);
    expect(s.safeParse({ ...good, tenant_name: 'R' }).success).toBe(false);
    expect(s.safeParse({ ...good, monthly_rent: '12abc' }).success).toBe(false);
    expect(s.safeParse({ ...good, monthly_rent: '2500.5' }).success).toBe(false);
    expect(s.safeParse({ ...good, duration_months: '99' }).success).toBe(false);
    expect(s.safeParse({ ...good, rent_due_day: '29' }).success).toBe(false);
    expect(s.safeParse({ ...good, notice_period_days: '3' }).success).toBe(false);
    expect(s.safeParse({ ...good, maintenance_by: 'bank' }).success).toBe(false);
  });
  it('lets a legal notice leave the optional amount, date and facts empty', () => {
    const ok = { ...defaults('legal_notice'), property_address: 'Flat 1', sender_name: 'Ab', sender_address: 'Sector 1', recipient_name: 'Cd', recipient_address: 'Sector 2' };
    expect(schemaFor('legal_notice').safeParse(ok).success).toBe(true);
  });
  /** The first message under each field, as the form shows it. */
  const problems = (kind: 'rent_agreement' | 'legal_notice', values: Record<string, string>) =>
    Object.fromEntries((schemaFor(kind).safeParse(values).error?.issues ?? []).reverse().map((x) => [x.path.join('.'), x.message]));
  it('refuses a lock-in longer than the term, at the lock-in field', async () => {
    await fc.assert(
      fc.property(fc.integer({ min: 0, max: 24 }), fc.integer({ min: 1, max: 60 }), (lock, term) => {
        expect(problems('rent_agreement', { ...good, lock_in_months: String(lock), duration_months: String(term) })).toEqual(lock > term ? { lock_in_months: 'lockIn' } : {});
      }),
    );
    // An empty term has its own message; the lock-in is not wrong yet.
    expect(problems('rent_agreement', { ...good, lock_in_months: '6', duration_months: '' })).toEqual({ duration_months: 'required' });
  });
  it('refuses the characters the backend refuses, in every text field', async () => {
    const refused = [...'<>{}', '\u0000', '\u000b', '\r', '\u007f'];
    await fc.assert(
      fc.property(fc.constantFrom('landlord_name', 'tenant_address', 'city', 'additional_terms'), fc.constantFrom(...refused), (name, c) => {
        expect(problems('rent_agreement', { ...good, [name]: `Sector${c}57` })).toEqual({ [name]: 'chars' });
      }),
    );
    expect(problems('rent_agreement', { ...good, additional_terms: 'No pets.\nRent "in advance" & on time (5%), ₹500 [late fee]\tपालतू नहीं' })).toEqual({});
  });
});

describe('toFields', () => {
  it('sends numbers as numbers, the furnished choice as a boolean, and drops empty values', () => {
    expect(toFields('rent_agreement', { ...good, furnished: 'true' })).toMatchObject({ monthly_rent: 25000, duration_months: 11, furnished: true, maintenance_by: 'tenant' });
    expect('additional_terms' in toFields('rent_agreement', good)).toBe(false);
    expect(toFields('legal_notice', { ...defaults('legal_notice'), amount: '', facts: ' text ' })).toMatchObject({ facts: 'text', compliance_days: 15, notice_type: 'security_deposit_refund' });
    expect('amount' in toFields('legal_notice', { amount: '' })).toBe(false);
  });
});

describe('amountRequired', () => {
  it('asks for an amount only for unpaid rent and a deposit refund', () => {
    expect(amountRequired('legal_notice', { notice_type: 'rent_arrears', amount: '' })).toBe(true);
    expect(amountRequired('legal_notice', { notice_type: 'security_deposit_refund', amount: '5000' })).toBe(false);
    expect(amountRequired('legal_notice', { notice_type: 'vacate_premises', amount: '' })).toBe(false);
    expect(amountRequired('rent_agreement', { amount: '' })).toBe(false);
  });
});

describe('parseDraft', () => {
  it('reads sections as clauses and keeps the disclaimer', () => {
    expect(parseDraft({ kind: 'rent_agreement', title: 'Agreement', sections: [{ heading: '1. Term', body: 'Eleven months.' }, { heading: 'x', body: '' }], disclaimer: 'Fixed.', narrative_source: 'template' })).toEqual({
      title: 'Agreement',
      clauses: [{ heading: '1. Term', text: 'Eleven months.' }],
      disclaimer: 'Fixed.',
    });
  });
  it('keeps the original text only when the model reworded it', () => {
    const sections = [{ heading: 'A', body: 'B' }];
    expect(parseDraft({ title: 'T', sections, narrative_source: 'model', original_text: 'my words' })?.original).toBe('my words');
    expect(parseDraft({ title: 'T', sections, narrative_source: 'template', original_text: 'my words' })?.original).toBeUndefined();
  });
  it('gives null when there is nothing to show', () => {
    expect(parseDraft({})).toBeNull();
    expect(parseDraft(null)).toBeNull();
    expect(parseDraft({ sections: [] })).toBeNull();
  });
});

describe('requestDraft', () => {
  afterEach(() => vi.unstubAllGlobals());
  const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => Response.json(body, { status })));

  it('reports a 422 as invalid details, with each message at its form field', async () => {
    answer(422, {
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed',
        details: { fields: [{ field: 'body.rent_agreement.fields.start_date', msg: 'Value error, start_date must be between 2000 and 2100', type: 'value_error' }] },
      },
    });
    const r = await requestDraft('rent_agreement', toFields('rent_agreement', good));
    expect(r).toMatchObject({ failure: 'invalid' });
    const setError = vi.fn();
    applyFieldErrors((r as { error: unknown }).error, { setError, getValues: (() => good) as never }, { map: fieldNames('rent_agreement') });
    expect(setError.mock.calls).toEqual([['start_date', { message: 'start_date must be between 2000 and 2100' }]]);
  });
  it('keeps the other failures apart', async () => {
    for (const [status, failure] of [[429, 'rate'], [404, 'unavailable'], [503, 'unavailable'], [500, 'failed']] as const) {
      answer(status, {});
      expect(await requestDraft('rent_agreement', {})).toMatchObject({ failure });
    }
    answer(200, { title: 'T', sections: [] });
    expect(await requestDraft('rent_agreement', {})).toMatchObject({ failure: 'failed' });
  });
});
