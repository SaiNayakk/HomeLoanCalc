import { describe, expect, it } from 'vitest';
import { simulate } from '../engine/simulate';
import { byLoanYear, findInflectionYear } from './years';

describe('findInflectionYear', () => {
  it('finds the first year where principal paid exceeds interest paid on a standard 20-year loan', () => {
    const sim = simulate({ principal: 5_000_000, annualRate: 7.5, tenureMonths: 240, emiStartDate: '2026-10-05' });
    const years = byLoanYear(sim.schedule, '2026-10');
    const inflection = findInflectionYear(years);

    expect(inflection).not.toBeNull();
    expect(inflection!.yearNumber).toBe(inflection!.index + 1);
    expect(inflection!.row.principal + inflection!.row.extra).toBeGreaterThan(inflection!.row.interest);
    for (let i = 0; i < inflection!.index; i++) {
      expect(years[i].principal + years[i].extra).toBeLessThanOrEqual(years[i].interest);
    }
  });

  it('moves the inflection year earlier when prepayments are added', () => {
    const plain = byLoanYear(
      simulate({ principal: 5_000_000, annualRate: 8.5, tenureMonths: 240, emiStartDate: '2026-10-05' }).schedule,
      '2026-10',
    );
    const prepaid = byLoanYear(
      simulate(
        { principal: 5_000_000, annualRate: 8.5, tenureMonths: 240, emiStartDate: '2026-10-05' },
        { prepayment: { extraEMIMonthly: 20_000, extraEMIFrequencyMonths: 1 } },
      ).schedule,
      '2026-10',
    );

    const plainInflection = findInflectionYear(plain)!;
    const prepaidInflection = findInflectionYear(prepaid)!;
    expect(prepaidInflection.yearNumber).toBeLessThan(plainInflection.yearNumber);
  });

  it('returns Year 1 when principal exceeds interest from the start, and null for empty/never', () => {
    const short = byLoanYear(
      simulate({ principal: 1_000_000, annualRate: 6, tenureMonths: 36, emiStartDate: '2026-10-05' }).schedule,
      '2026-10',
    );
    expect(findInflectionYear(short)?.yearNumber).toBe(1);
    expect(findInflectionYear([])).toBeNull();
    expect(
      findInflectionYear([
        { label: '2026', principal: 100, extra: 0, interest: 500, balance: 900 },
        { label: '2027', principal: 200, extra: 0, interest: 200, balance: 700 },
      ]),
    ).toBeNull();
  });
});
