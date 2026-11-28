import { describe, expect, it } from 'vitest';
import { solvePrepaymentForTargetYear } from './solver';
import { simulate } from './simulate';

const base = {
  principal: 5_000_000,
  annualRate: 7.5,
  tenureMonths: 240,
  emiStartDate: '2026-10-05',
};

describe('solvePrepaymentForTargetYear', () => {
  it('finds the minimum monthly prepayment needed to finish by target year', () => {
    const res = solvePrepaymentForTargetYear({
      input: base,
      targetYears: 12,
      frequencyMonths: 1,
    });

    expect(res.status).toBe('solved');
    if (res.status !== 'solved') return;

    expect(res.targetMonths).toBe(144);
    expect(res.resultingTenureMonths).toBeLessThanOrEqual(144);
    expect(res.requiredExtra).toBeGreaterThan(0);
    expect(res.interestSaved).toBeGreaterThan(0);

    // One rupee less must fail to hit the target month count.
    const oneLess = simulate(base, {
      prepayment: { extraEMIMonthly: res.requiredExtra - 1, extraEMIFrequencyMonths: 1 },
    });
    expect(oneLess.actualTenureMonths).toBeGreaterThan(144);
  });

  it('supports yearly, quarterly, and half-yearly prepayment frequencies', () => {
    for (const freq of [3, 6, 12] as const) {
      const res = solvePrepaymentForTargetYear({
        input: base,
        targetYears: 10,
        frequencyMonths: freq,
      });
      expect(res.status).toBe('solved');
      if (res.status !== 'solved') continue;

      expect(res.frequencyMonths).toBe(freq);
      expect(res.resultingTenureMonths).toBeLessThanOrEqual(120);

      const oneLess = simulate(base, {
        prepayment: { extraEMIMonthly: res.requiredExtra - 1, extraEMIFrequencyMonths: freq },
      });
      expect(oneLess.actualTenureMonths).toBeGreaterThan(120);
    }
  });

  it('returns already-met when the target tenure is already satisfied', () => {
    const sameOrLonger = solvePrepaymentForTargetYear({
      input: base,
      targetYears: 20,
      frequencyMonths: 1,
    });
    expect(sameOrLonger.status).toBe('already-met');
    if (sameOrLonger.status === 'already-met') {
      expect(sameOrLonger.requiredExtra).toBe(0);
      expect(sameOrLonger.interestSaved).toBe(0);
      expect(sameOrLonger.resultingTenureMonths).toBe(240);
    }

    // Also already met when an existing lump sum shortens tenure below target.
    const withLump = solvePrepaymentForTargetYear({
      input: base,
      targetYears: 15,
      frequencyMonths: 1,
      options: {
        prepayment: {
          extraEMIMonthly: 0,
          lumpSumEnabled: true,
          lumpSumPayment: { month: 6, amount: 2_500_000 },
        },
      },
    });
    expect(withLump.status).toBe('already-met');
  });

  it('returns impossible for invalid targets (zero, negative, non-finite)', () => {
    for (const bad of [0, -5, Number.NaN, Number.POSITIVE_INFINITY]) {
      const res = solvePrepaymentForTargetYear({
        input: base,
        targetYears: bad,
        frequencyMonths: 1,
      });
      expect(res.status).toBe('impossible');
      if (res.status === 'impossible') {
        expect(res.reason).toBe('invalid-target');
      }
    }
  });

  it('returns impossible when prepayments start after the target year', () => {
    const res = solvePrepaymentForTargetYear({
      input: base,
      targetYears: 3,
      frequencyMonths: 1,
      options: {
        prepayment: {
          extraEMIMonthly: 0,
          extraEMIStartDate: '2031-10-01', // year 6, after year 3 target
        },
      },
    });

    expect(res.status).toBe('impossible');
    if (res.status === 'impossible') {
      expect(res.reason).toBe('unreachable');
    }
  });

  it('handles zero interest rate and very large principals cleanly', () => {
    const zeroRate = solvePrepaymentForTargetYear({
      input: { principal: 1_200_000, annualRate: 0, tenureMonths: 120 },
      targetYears: 5,
      frequencyMonths: 1,
    });
    expect(zeroRate.status).toBe('solved');
    if (zeroRate.status === 'solved') {
      expect(zeroRate.requiredExtra).toBe(10_000);
      expect(zeroRate.resultingTenureMonths).toBe(60);
      expect(zeroRate.interestSaved).toBe(0);
    }

    const huge = solvePrepaymentForTargetYear({
      input: { principal: 999_999_999, annualRate: 8.5, tenureMonths: 240 },
      targetYears: 10,
      frequencyMonths: 12,
    });
    expect(huge.status).toBe('solved');
    if (huge.status === 'solved') {
      expect(huge.resultingTenureMonths).toBeLessThanOrEqual(120);
    }
  });
});
