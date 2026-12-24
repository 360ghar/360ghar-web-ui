import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { compactPrice, formatDate, formatDateOnly, imageUrl, listingPrice, srcSet } from './format';

describe('format', () => {
  it('uses lakh and crore', () => {
    expect(compactPrice(8_500_000)).toBe('₹85 L');
    expect(compactPrice(12_500_000)).toBe('₹1.25 Cr');
    expect(compactPrice(10_000_000)).toBe('₹1 Cr');
    expect(compactPrice(45_000)).toBe('₹45,000');
    expect(compactPrice(12_500_000, 'hi')).toBe('₹1.25 करोड़');
  });

  it('keeps the zeros of a whole number and picks the unit after rounding', () => {
    expect(compactPrice(1_000_000_000)).toBe('₹100 Cr');
    expect(compactPrice(1_200_000_000)).toBe('₹120 Cr');
    expect(compactPrice(2_500_000_000, 'hi')).toBe('₹250 करोड़');
    expect(compactPrice(1_054_000_000)).toBe('₹105 Cr');
    expect(compactPrice(9_999_000)).toBe('₹99.99 L');
    expect(compactPrice(9_999_999)).toBe('₹1 Cr');
  });

  it('never grows smaller as the price grows, and reads back to the price it shows', async () => {
    const readBack = (text: string) => {
      const [figure, unit] = text.slice(1).split(' ');
      return Number(figure!.replaceAll(',', '')) * (unit === 'Cr' ? 1e7 : unit === 'L' ? 1e5 : 1);
    };
    const price = fc.integer({ min: 1, max: 100_000_000_000 });
    await fc.assert(
      fc.property(price, price, (a, b) => {
        const [low, high] = a < b ? [a, b] : [b, a];
        expect(readBack(compactPrice(low))).toBeLessThanOrEqual(readBack(compactPrice(high)));
        expect(Math.abs(readBack(compactPrice(low)) - low) / low).toBeLessThan(0.0051);
      }),
    );
  });

  it('shows rent per month', () => {
    expect(listingPrice({ purpose: 'rent', base_price: 30000, monthly_rent: 32000, daily_rate: null })).toEqual({
      amount: '₹32,000',
      period: '/month',
    });
  });

  it('reads the price field of the purpose: base_price is neither a rent nor a nightly rate', () => {
    expect(listingPrice({ purpose: 'short_stay', base_price: 30000, monthly_rent: null, daily_rate: 1500 })).toEqual({ amount: '₹1,500', period: '/night' });
    expect(listingPrice({ purpose: 'buy', base_price: 8_500_000, monthly_rent: null, daily_rate: null })).toEqual({ amount: '₹85 L', period: '' });
    expect(listingPrice({ purpose: 'rent', base_price: 30000, monthly_rent: null, daily_rate: null })).toEqual({ amount: 'Price on request', period: '' });
    expect(listingPrice({ purpose: 'short_stay', base_price: 30000, daily_rate: null }, 'hi')).toEqual({ amount: 'कीमत पूछने पर', period: '' });
  });

  it('shows a date-only value as that day in any time zone', () => {
    const opts = { day: 'numeric', month: 'short', year: 'numeric' } as const;
    const was = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try {
      expect(formatDate('2026-10-31T20:00:00Z', 'en', opts)).toBe('1 Nov 2026'); // a timestamp: shown in IST, not the runtime zone
      expect(formatDate('2026-06-21T21:37:47.286723', 'en', opts)).toBe('22 Jun 2026'); // no zone means UTC
      expect(formatDateOnly('2026-11-01', 'en', opts)).toBe('1 Nov 2026'); // a calendar date: the same day everywhere
    } finally {
      if (was === undefined) delete process.env.TZ;
      else process.env.TZ = was;
    }
  });

  it('adds Cloudinary transforms', () => {
    const u = 'https://res.cloudinary.com/x/image/upload/v1/a.jpg';
    expect(imageUrl(u, 640)).toBe('https://res.cloudinary.com/x/image/upload/f_auto,q_auto,c_limit,w_640/v1/a.jpg');
    expect(srcSet(u, [320, 640])).toContain('320w');
    expect(imageUrl('https://example.com/a.jpg', 640)).toBe('https://example.com/a.jpg');
  });
});
