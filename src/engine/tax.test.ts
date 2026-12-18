import { describe, expect, it } from 'vitest';
import { simulate } from './simulate';
import { CESS, financialYear, LIMIT_24B, LIMIT_80C, taxBenefits } from './tax';
import type { AmortizationRow } from './types';

function makeRow(month: number, principal: number, interest: number, extraPrincipal = 0): AmortizationRow {
  return {
    month,
    openingBalance: principal + extraPrincipal,
    emiPayment: principal + interest,
    principal,
    interest,
    extraPrincipal,
    closingBalance: 0,
    currentRate: 8,
  };
}

describe('taxBenefits & financialYear', () => {
  it('computes Indian financial year boundaries (Apr-Mar)', () => {
    expect(financialYear(new Date(2026, 0, 1))).toBe('2025-26');
    expect(financialYear(new Date(2026, 2, 31))).toBe('2025-26');
    expect(financialYear(new Date(2026, 3, 1))).toBe('2026-27');
    expect(financialYear(new Date(2026, 11, 31))).toBe('2026-27');
    expect(financialYear(new Date(1999, 3, 1))).toBe('1999-00');
  });

  it('returns zero deductions and savings under the new regime while preserving paid totals', () => {
    const schedule = [makeRow(1, 100_000, 180_000, 20_000), makeRow(2, 110_000, 170_000, 0)];
    const res = taxBenefits(schedule, '2026-04-01', {
      regime: 'new',
      slabRate: 30,
      used80C: 0,
      borrowers: 1,
    });

    expect(res.years).toHaveLength(1);
    expect(res.years[0]).toEqual({
      fy: '2026-27',
      interest: 350_000,
      principal: 230_000,
      deduction24b: 0,
      deduction80C: 0,
      saving: 0,
    });
    expect(res.totalSaving).toBe(0);
    expect(res.total24b).toBe(0);
    expect(res.total80C).toBe(0);
    expect(res.cappedYears).toBe(0);
  });

  it('applies Section 24(b) ₹2 L cap per borrower and 4% cess across slabs', () => {
    // 1 borrower: interest 260k (capped at 200k), principal 80k (under 150k)
    const schedule = [makeRow(1, 80_000, 260_000)];
    const one = taxBenefits(schedule, '2026-04-01', {
      regime: 'old',
      slabRate: 20,
      used80C: 0,
      borrowers: 1,
    });

    // Hand check: (200,000 + 80,000) * 0.20 * 1.04 = 280,000 * 0.208 = 58,240
    expect(one.years[0].deduction24b).toBe(LIMIT_24B);
    expect(one.years[0].deduction80C).toBe(80_000);
    expect(one.years[0].saving).toBeCloseTo(58_240, 6);
    expect(one.cappedYears).toBe(1);

    // 2 co-borrowers: 260k / 2 = 130k each (< 200k limit each), so full 260k deductible and not capped
    const two = taxBenefits(schedule, '2026-04-01', {
      regime: 'old',
      slabRate: 20,
      used80C: 0,
      borrowers: 2,
    });
    expect(two.years[0].deduction24b).toBe(260_000);
    expect(two.years[0].deduction80C).toBe(80_000);
    expect(two.years[0].saving).toBeCloseTo(340_000 * 0.2 * (1 + CESS), 6);
    expect(two.cappedYears).toBe(0);

    // 2 co-borrowers both exceeding 2L each (450k total -> 225k each -> capped at 400k total)
    const bothCapped = taxBenefits([makeRow(1, 50_000, 450_000)], '2026-04-01', {
      regime: 'old',
      slabRate: 30,
      used80C: 0,
      borrowers: 2,
    });
    expect(bothCapped.years[0].deduction24b).toBe(400_000);
    expect(bothCapped.cappedYears).toBe(1);
    expect(bothCapped.totalSaving).toBeCloseTo(450_000 * 0.3 * 1.04, 6);
  });

  it('caps Section 80C at ₹1.5 L minus existing 80C and includes prepayments', () => {
    // 100k regular principal + 80k prepayment = 180k total principal
    const schedule = [makeRow(1, 100_000, 50_000, 80_000)];

    const fullRoom = taxBenefits(schedule, '2026-05-01', {
      regime: 'old',
      slabRate: 30,
      used80C: 0,
      borrowers: 1,
    });
    expect(fullRoom.years[0].principal).toBe(180_000);
    expect(fullRoom.years[0].deduction80C).toBe(LIMIT_80C);
    expect(fullRoom.years[0].saving).toBeCloseTo((50_000 + 150_000) * 0.3 * 1.04, 6);

    // Partial room: 1,00,000 already used -> only 50,000 left
    const partialRoom = taxBenefits(schedule, '2026-05-01', {
      regime: 'old',
      slabRate: 5,
      used80C: 100_000,
      borrowers: 1,
    });
    expect(partialRoom.years[0].deduction80C).toBe(50_000);
    expect(partialRoom.years[0].saving).toBeCloseTo((50_000 + 50_000) * 0.05 * 1.04, 6);

    // Two co-borrowers with 1,00,000 used each -> 50,000 room each -> 1,00,000 combined
    const twoBorrowers = taxBenefits(schedule, '2026-05-01', {
      regime: 'old',
      slabRate: 30,
      used80C: 100_000,
      borrowers: 2,
    });
    expect(twoBorrowers.years[0].deduction80C).toBe(100_000);

    // Negative used80C does not inflate limit beyond 1.5L
    const negUsed = taxBenefits(schedule, '2026-05-01', {
      regime: 'old',
      slabRate: 30,
      used80C: -20_000,
      borrowers: 1,
    });
    expect(negUsed.years[0].deduction80C).toBe(LIMIT_80C);
  });

  it('splits financial years accurately by EMI start month (Jan, Mar, Apr, Oct)', () => {
    // 14-month loan: predictable uniform rows
    const rows = Array.from({ length: 14 }, (_, i) => makeRow(i + 1, 10_000, 5_000));

    // Starting April 2026: months 1..12 in 2026-27, months 13..14 in 2027-28
    const apr = taxBenefits(rows, '2026-04-01', { regime: 'old', slabRate: 30, used80C: 0, borrowers: 1 });
    expect(apr.years.map((y) => [y.fy, y.interest, y.principal])).toEqual([
      ['2026-27', 60_000, 120_000],
      ['2027-28', 10_000, 20_000],
    ]);

    // Starting January 2026: months 1..3 (Jan-Mar) in 2025-26, months 4..14 (Apr-Feb) in 2026-27
    const jan = taxBenefits(rows, '2026-01-01', { regime: 'old', slabRate: 30, used80C: 0, borrowers: 1 });
    expect(jan.years.map((y) => [y.fy, y.interest, y.principal])).toEqual([
      ['2025-26', 15_000, 30_000],
      ['2026-27', 55_000, 110_000],
    ]);

    // Starting March 2026: 1 month in 2025-26, 12 in 2026-27, 1 in 2027-28
    const mar = taxBenefits(rows, '2026-03-01', { regime: 'old', slabRate: 30, used80C: 0, borrowers: 1 });
    expect(mar.years.map((y) => [y.fy, y.interest, y.principal])).toEqual([
      ['2025-26', 5_000, 10_000],
      ['2026-27', 60_000, 120_000],
      ['2027-28', 5_000, 10_000],
    ]);
  });

  it('handles an empty schedule and matches simulated schedule totals', () => {
    const empty = taxBenefits([], '2026-04-01', { regime: 'old', slabRate: 30, used80C: 0, borrowers: 1 });
    expect(empty).toEqual({ years: [], totalSaving: 0, total24b: 0, total80C: 0, cappedYears: 0 });

    const sim = simulate({ principal: 3_000_000, annualRate: 8, tenureMonths: 24, emiStartDate: '2026-04-01' });
    const summary = taxBenefits(sim.schedule, '2026-04-01', { regime: 'old', slabRate: 30, used80C: 0, borrowers: 1 });
    expect(summary.years).toHaveLength(2);
    expect(summary.years[0].fy).toBe('2026-27');
    expect(summary.years[1].fy).toBe('2027-28');
    const totalInterest = summary.years.reduce((s, y) => s + y.interest, 0);
    const totalPrincipal = summary.years.reduce((s, y) => s + y.principal, 0);
    expect(totalInterest).toBeCloseTo(sim.totalInterest, 1);
    expect(totalPrincipal).toBeCloseTo(3_000_000, 0);
  });
});
