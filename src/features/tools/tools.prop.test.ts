/** Property tests for the calculators: money, areas, dates and words add up for every input the forms allow. */
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { daysBetween, isDate } from '@/lib/dates';
import { convertCarpet } from './area/mofa';
import { carpetAreas } from './area/carpet';
import { UNITS, convert } from './area/units';
import { balanceAfter, emi, prepayment, schedule, summary } from './emi/math';
import { PORTALS, checkListingUrl } from './fake-listing/rules';
import { estimateLoanScenario } from './loan/math';
import { batch, formatReceiptDate, fyMonths, numberToWords, rupeesInWords } from './rent-receipt/receipt';
import { NORTH, scoreStats, zoneAt, zoneOf, zoneSummary } from './vastu/logic';

const close = (a: number, b: number, scale: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(Math.max(1, Math.abs(scale)) * 1e-6);

describe('home loan', () => {
  const loan = fc.record({ amount: fc.integer({ min: 100_000, max: 100_000_000 }), rate: fc.double({ min: 0, max: 30, noNaN: true }), years: fc.integer({ min: 1, max: 30 }) });

  it('the EMIs repay exactly the loan, and the balance only falls, to zero', () => {
    return fc.assert(
      fc.property(loan, ({ amount, rate, years }) => {
        const rows = schedule(amount, rate, years);
        const s = summary(amount, rate, years);
        expect(rows).toHaveLength(years);
        close(rows.reduce((a, r) => a + r.principal, 0), amount, amount);
        close(rows.reduce((a, r) => a + r.interest, 0), s.totalInterest, s.totalPayment);
        rows.forEach((r, i) => expect(r.balance).toBeLessThan(rows[i - 1]?.balance ?? amount));
        expect(rows.at(-1)!.balance).toBeLessThan(1);
        expect(s.totalPayment).toBeGreaterThanOrEqual(amount * (1 - 1e-9));
      }),
    );
  });

  it('a lump sum never makes the loan longer or dearer, and nothing is paid twice', () => {
    return fc.assert(
      fc.property(loan, fc.double({ min: 0, max: 1.2, noNaN: true }), fc.double({ min: 0, max: 1, noNaN: true }), ({ amount, rate, years }, part, when) => {
        const month = Math.max(1, Math.round(when * (years * 12 - 1)));
        const lump = Math.round(balanceAfter(amount, rate, years, month) * part);
        const p = prepayment(amount, rate, years, lump, month);
        if (lump <= 0) return void expect(p).toBeNull();
        const base = summary(amount, rate, years);
        expect(p!.newMonths).toBeLessThanOrEqual(base.months);
        expect(p!.newMonths).toBeGreaterThanOrEqual(month);
        expect(p!.newTotalInterest).toBeLessThanOrEqual(base.totalInterest + base.totalPayment * 1e-6);
        const rows = schedule(amount, rate, years, { amount: lump, afterMonth: month });
        close(rows.reduce((a, r) => a + r.principal + r.extra, 0), amount, amount);
      }),
    );
  });

  it('the loan a person can take has the EMI they can pay', () => {
    const person = fc.record({ income: fc.integer({ min: 0, max: 5_000_000 }), emis: fc.integer({ min: 0, max: 500_000 }), expenses: fc.integer({ min: 0, max: 500_000 }), rate: fc.double({ min: 0, max: 20, noNaN: true }), tenure: fc.integer({ min: 1, max: 30 }) });
    return fc.assert(
      fc.property(person, (i) => {
        const s = estimateLoanScenario(i);
        expect(s.maxEmi).toBeLessThanOrEqual(i.income / 2);
        close(emi(s.maxLoan, i.rate, i.tenure * 12), s.maxEmi, s.maxEmi);
      }),
    );
  });
});

describe('areas', () => {
  it('convert there and back unchanged, between every pair of units', () => {
    const lost = UNITS.flatMap((a) => UNITS.filter((b) => [0.01, 1, 1234.5, 9e6].some((v) => Math.abs(convert(convert(v, a, b), b, a) - v) > v * 1e-12)).map((b) => `${a} ${b}`));
    expect(lost).toEqual([]);
  });

  it('carpet, walls and common space add up to the super area', () => {
    return fc.assert(
      fc.property(fc.integer({ min: 0, max: 100_000 }), fc.integer({ min: 0, max: 60 }), fc.integer({ min: 0, max: 30 }), (area, loading, walls) => {
        const a = carpetAreas(area, loading, walls);
        close(a.carpet + a.walls + a.common, area, area);
        close(a.carpet + a.loading, area, area);
        expect(Math.min(a.carpet, a.walls, a.common, a.loading)).toBeGreaterThanOrEqual(-1e-9);
      }),
    );
  });

  it('MOFA carpet is never larger than RERA carpet', () => {
    return fc.assert(
      fc.property(fc.integer({ min: 1, max: 100_000 }), fc.double({ min: 0, max: 100, noNaN: true }), (area, uplift) => {
        expect(convertCarpet(area, 'mofa_to_rera', uplift).delta).toBeGreaterThanOrEqual(0);
        expect(convertCarpet(area, 'rera_to_mofa', uplift).delta).toBeLessThanOrEqual(0);
      }),
    );
  });
});

describe('rent receipts', () => {
  const SMALL = 'Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' ');
  const TENS = '- - Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.split(' ');
  /** Reads the words back as a number, as a person would. */
  function read(words: string): number {
    let total = 0;
    let part = 0;
    for (const w of words.split(' ')) {
      if (w === 'and') continue;
      if (w === 'Crore') [total, part] = [(total + part) * 1e7, 0];
      else if (w === 'Lakh') [total, part] = [total + part * 1e5, 0];
      else if (w === 'Thousand') [total, part] = [total + part * 1e3, 0];
      else if (w === 'Hundred') part *= 100;
      else part += SMALL.includes(w) ? SMALL.indexOf(w) : TENS.includes(w) ? TENS.indexOf(w) * 10 : NaN;
    }
    return total + part;
  }

  it('spell every amount the form takes so that it reads back as the same number', () => {
    const wrong: number[] = [];
    for (let n = 0; n <= 100_000; n++) if (read(numberToWords(n)) !== n) wrong.push(n);
    expect(wrong).toEqual([]);
    return fc.assert(
      fc.property(fc.integer({ min: 1, max: 999_999_999 }), (n) => {
        expect(read(numberToWords(n))).toBe(n);
        expect(rupeesInWords(n)).toBe(`Rupees ${numberToWords(n)} Only`);
      }),
    );
  });

  it('cover a whole financial year, day after day, with no gap', () => {
    const wrong: number[] = [];
    for (let fy = 1990; fy <= 2100; fy++) {
      const year = batch('RR-A', fy);
      const joined = year.every((r, i) => isDate(r.start) && isDate(r.end) && r.date === r.end && (i === 0 || daysBetween(year[i - 1]!.end, r.start) === 1));
      if (!joined || year.length !== 12 || new Set(year.map((r) => r.number)).size !== 12 || year[0]!.start !== `${fy}-04-01` || year[11]!.end !== `${fy + 1}-03-31` || fyMonths(fy)[0]!.m !== 4) wrong.push(fy);
    }
    expect(wrong).toEqual([]);
  });

  it('print the day that was typed, in every year from 1 to 9999', () => {
    const day = fc.tuple(fc.integer({ min: 1, max: 9999 }), fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 31 })).map(([y, m, d]) => [y, m, d, `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`] as const);
    const months = 'January February March April May June July August September October November December'.split(' ');
    return fc.assert(
      fc.property(day, ([y, m, d, iso]) => {
        if (isDate(iso)) expect(formatReceiptDate(iso)).toBe(`${String(d).padStart(2, '0')} ${months[m - 1]} ${y}`);
      }),
    );
  });
});

describe('Vastu plan', () => {
  it('puts each of the nine zones in one place, with north on the chosen side', () => {
    const side = { up: [0, 1], right: [1, 2], down: [2, 1], left: [1, 0], unknown: [0, 1] } as const;
    const clockwise = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const ring = [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2], [2, 1], [2, 0], [1, 0]] as const;
    for (const north of NORTH) {
      expect(zoneAt(side[north][0], side[north][1], north)).toBe('N');
      expect(zoneAt(1, 1, north)).toBe('C');
      // Clockwise on the picture is clockwise on the compass.
      const seen = ring.map(([r, c]) => zoneAt(r, c, north));
      const from = seen.indexOf('N' as never);
      expect([...seen.slice(from), ...seen.slice(0, from)]).toEqual(clockwise);
    }
  });

  it('loses no room, and shows the worst status of a zone', () => {
    const status = fc.constantFrom('excellent', 'good', 'neutral', 'concerning', 'problematic', 'constructor', 'new');
    const direction = fc.constantFrom('North', 'north-east', 'NE', 'Centre', 'somewhere', '', '__proto__');
    const rows = fc.array(fc.record({ room: fc.string({ minLength: 1 }), direction, status }), { maxLength: 8 });
    return fc.assert(
      fc.property(rows, (analysis) => {
        const { zones, other } = zoneSummary([], analysis);
        expect(Object.values(zones).reduce((n, z) => n + z.rooms.length, other.length)).toBe(analysis.length);
        expect(other).toHaveLength(analysis.filter((a) => zoneOf(a.direction) === null).length);
        const order = ['excellent', 'good', 'neutral', 'concerning', 'problematic'];
        for (const z of Object.values(zones)) expect(order.indexOf(z.status ?? '')).toBe(Math.max(-1, ...z.rooms.map((r) => order.indexOf(r.status ?? ''))));
        const n = scoreStats(analysis);
        expect(n.good + n.attention).toBeLessThanOrEqual(n.rooms);
      }),
    );
  });
});

describe('listing link check', () => {
  it('never throws, and calls a link a portal only when the portal owns the address', () => {
    const host = fc.oneof(fc.domain(), fc.tuple(fc.constantFrom('', 'www.', 'a.', 'x-'), fc.constantFrom(...PORTALS.map((p) => p.domain), '360ghar.com'), fc.constantFrom('', '.evil.io', '-offers.com', '.')).map((p) => p.join('')));
    const link = fc.oneof(fc.string(), fc.tuple(fc.constantFrom('', 'https://', 'http://', 'https://99acres.com@'), host, fc.constantFrom('', '/a?b=99acres.com')).map((p) => p.join('')));
    return fc.assert(
      fc.property(link, (raw) => {
        const c = checkListingUrl(raw);
        if (c.kind !== 'portal' && c.kind !== 'ours') return;
        const domain = c.kind === 'ours' ? '360ghar.com' : PORTALS.find((p) => p.key === c.portal)!.domain;
        const real = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`).hostname.replace(/\.$/, '');
        expect(`.${real}`.endsWith(`.${domain}`)).toBe(true);
      }),
      { numRuns: 500 },
    );
  });
});
