import { describe, expect, it } from 'vitest';
import {
  calculateBalanceTransfer,
  TRANSFER_MAX_BREAK_EVEN_MONTHS,
  TRANSFER_MIN_NET_SAVINGS,
} from './transfer';

function assertAllFinite(obj: unknown): void {
  if (typeof obj === 'number') {
    expect(Number.isFinite(obj)).toBe(true);
    return;
  }
  if (obj && typeof obj === 'object') {
    for (const val of Object.values(obj)) {
      assertAllFinite(val);
    }
  }
}

describe('calculateBalanceTransfer', () => {
  it('computes both options, break-even, and verdict for the standard Indian scenario', () => {
    // ₹40 L, 9.0% -> 8.4%, 15 years left, ₹25,000 costs
    const res = calculateBalanceTransfer({
      outstandingBalance: 4_000_000,
      currentRate: 9.0,
      remainingYears: 15,
      newRate: 8.4,
      switchingCosts: 25_000,
    });

    expect(res.valid).toBe(true);
    expect(res.remainingMonths).toBe(180);
    expect(Math.round(res.currentEMI)).toBe(40_571);

    // Keep tenure: lower EMI (~₹39,155), ~₹1,415/mo savings, break-even ceil(25000 / 1415.32) = 18 months
    expect(Math.round(res.keepTenure.monthlyEMI)).toBe(39_155);
    expect(Math.round(res.keepTenure.emiDifference)).toBe(1_415);
    expect(res.keepTenure.tenureMonths).toBe(180);
    expect(res.keepTenure.grossInterestSaved).toBeGreaterThan(250_000);
    expect(res.keepTenure.netInterestSaved).toBeCloseTo(
      res.keepTenure.grossInterestSaved - 25_000,
      2,
    );
    expect(res.breakEvenMonths).toBe(18);

    // Keep same EMI: finishes 12 months earlier (168 vs 180) and saves even more interest
    expect(res.keepEmi.monthlyEMI).toBe(res.currentEMI);
    expect(res.keepEmi.tenureMonths).toBe(168);
    expect(res.keepEmi.monthsSaved).toBe(12);
    expect(res.keepEmi.emiRaised).toBe(false);
    expect(res.keepEmi.netInterestSaved).toBeGreaterThan(res.keepTenure.netInterestSaved);

    expect(res.verdict).toBe('worth-it');
    expect(res.reason).toContain('18 months');
  });

  it('handles 0% new rate and 0% current rate cleanly', () => {
    // 6% -> 0% on ₹12 L over 10 years, ₹20,000 costs
    const zeroNew = calculateBalanceTransfer({
      outstandingBalance: 1_200_000,
      currentRate: 6.0,
      remainingYears: 10,
      newRate: 0,
      switchingCosts: 20_000,
    });

    expect(zeroNew.valid).toBe(true);
    expect(zeroNew.keepTenure.monthlyEMI).toBe(10_000);
    expect(zeroNew.keepTenure.totalInterest).toBe(0);
    expect(Math.round(zeroNew.keepTenure.emiDifference)).toBe(3_322);
    expect(zeroNew.breakEvenMonths).toBe(7); // ceil(20000 / 3322.46) = 7
    expect(zeroNew.keepEmi.totalInterest).toBe(0);
    expect(zeroNew.keepEmi.tenureMonths).toBe(91); // ceil(1200000 / 13322.46) = 91
    expect(zeroNew.keepEmi.monthsSaved).toBe(29);
    expect(zeroNew.verdict).toBe('worth-it');

    // 0% -> 0%
    const bothZero = calculateBalanceTransfer({
      outstandingBalance: 1_200_000,
      currentRate: 0,
      remainingYears: 10,
      newRate: 0,
      switchingCosts: 10_000,
    });

    expect(bothZero.valid).toBe(true);
    expect(bothZero.keepTenure.emiDifference).toBe(0);
    expect(bothZero.keepEmi.monthsSaved).toBe(0);
    expect(bothZero.breakEvenMonths).toBeNull();
    expect(bothZero.verdict).toBe('not-worth-it');
  });

  it('returns not-worth-it and never breaks even when newRate >= currentRate', () => {
    const equal = calculateBalanceTransfer({
      outstandingBalance: 3_000_000,
      currentRate: 8.5,
      remainingYears: 10,
      newRate: 8.5,
      switchingCosts: 15_000,
    });
    expect(equal.keepTenure.emiDifference).toBe(0);
    expect(equal.keepTenure.netInterestSaved).toBe(-15_000);
    expect(equal.keepEmi.monthsSaved).toBe(0);
    expect(equal.breakEvenMonths).toBeNull();
    expect(equal.verdict).toBe('not-worth-it');

    const higher = calculateBalanceTransfer({
      outstandingBalance: 3_000_000,
      currentRate: 8.5,
      remainingYears: 10,
      newRate: 9.2,
      switchingCosts: 15_000,
    });
    expect(higher.keepTenure.emiDifference).toBeLessThan(0);
    expect(higher.keepTenure.netInterestSaved).toBeLessThan(0);
    expect(higher.keepEmi.monthsSaved).toBeLessThan(0);
    expect(higher.breakEvenMonths).toBeNull();
    expect(higher.verdict).toBe('not-worth-it');

    // Steeply higher rate that triggers EMI raise in simulate()
    const steep = calculateBalanceTransfer({
      outstandingBalance: 3_000_000,
      currentRate: 8.0,
      remainingYears: 15,
      newRate: 15.0,
      switchingCosts: 10_000,
    });
    expect(steep.keepEmi.emiRaised).toBe(true);
    expect(steep.keepEmi.monthlyEMI).toBeGreaterThan(steep.currentEMI);
    expect(steep.breakEvenMonths).toBeNull();
    expect(steep.verdict).toBe('not-worth-it');
    assertAllFinite(steep);
  });

  it('classifies marginal and cost-exceeded cases using documented thresholds', () => {
    // Small net savings (< ₹50,000) despite quick break-even
    const smallNet = calculateBalanceTransfer({
      outstandingBalance: 1_500_000,
      currentRate: 9.0,
      remainingYears: 10,
      newRate: 8.4,
      switchingCosts: 10_000,
    });
    expect(smallNet.keepTenure.netInterestSaved).toBeGreaterThan(0);
    expect(smallNet.keepTenure.netInterestSaved).toBeLessThan(TRANSFER_MIN_NET_SAVINGS);
    expect(smallNet.breakEvenMonths).not.toBeNull();
    expect(smallNet.breakEvenMonths!).toBeLessThanOrEqual(TRANSFER_MAX_BREAK_EVEN_MONTHS);
    expect(smallNet.verdict).toBe('marginal');

    // Slow break-even (> 24 months) despite > ₹50,000 net savings
    const slowBreakEven = calculateBalanceTransfer({
      outstandingBalance: 4_000_000,
      currentRate: 9.0,
      remainingYears: 15,
      newRate: 8.8,
      switchingCosts: 25_000,
    });
    expect(slowBreakEven.keepTenure.netInterestSaved).toBeGreaterThanOrEqual(TRANSFER_MIN_NET_SAVINGS);
    expect(slowBreakEven.breakEvenMonths).toBeGreaterThan(TRANSFER_MAX_BREAK_EVEN_MONTHS);
    expect(slowBreakEven.verdict).toBe('marginal');

    // Switching costs exceed gross savings -> never breaks even
    const neverBreaksEven = calculateBalanceTransfer({
      outstandingBalance: 1_000_000,
      currentRate: 9.0,
      remainingYears: 5,
      newRate: 8.4,
      switchingCosts: 25_000,
    });
    expect(neverBreaksEven.keepTenure.netInterestSaved).toBeLessThan(0);
    expect(neverBreaksEven.breakEvenMonths).toBeNull();
    expect(neverBreaksEven.verdict).toBe('not-worth-it');

    // Zero switching costs -> breaks even in 0 months
    const zeroCosts = calculateBalanceTransfer({
      outstandingBalance: 1_500_000,
      currentRate: 9.0,
      remainingYears: 10,
      newRate: 8.0,
      switchingCosts: 0,
    });
    expect(zeroCosts.breakEvenMonths).toBe(0);
    expect(zeroCosts.verdict).toBe('worth-it');
  });

  it('handles tiny balances and invalid inputs without NaN or Infinity', () => {
    for (const tiny of [0.001, 1, 100]) {
      const res = calculateBalanceTransfer({
        outstandingBalance: tiny,
        currentRate: 9.0,
        remainingYears: 15,
        newRate: 8.4,
        switchingCosts: 0,
      });
      expect(res.valid).toBe(true);
      assertAllFinite(res);
    }

    const invalids = [
      { outstandingBalance: 0, currentRate: 9, remainingYears: 15, newRate: 8.4, switchingCosts: 25_000 },
      { outstandingBalance: -500_000, currentRate: 9, remainingYears: 15, newRate: 8.4, switchingCosts: 25_000 },
      { outstandingBalance: Number.NaN, currentRate: 9, remainingYears: 15, newRate: 8.4, switchingCosts: 25_000 },
      { outstandingBalance: Number.POSITIVE_INFINITY, currentRate: 9, remainingYears: 15, newRate: 8.4, switchingCosts: 25_000 },
      { outstandingBalance: 4_000_000, currentRate: -1, remainingYears: 15, newRate: 8.4, switchingCosts: 25_000 },
      { outstandingBalance: 4_000_000, currentRate: 9, remainingYears: 0, newRate: 8.4, switchingCosts: 25_000 },
      { outstandingBalance: 4_000_000, currentRate: 9, remainingYears: 15, newRate: -0.5, switchingCosts: 25_000 },
      { outstandingBalance: 4_000_000, currentRate: 9, remainingYears: 15, newRate: 8.4, switchingCosts: -100 },
    ];

    for (const bad of invalids) {
      const res = calculateBalanceTransfer(bad);
      expect(res.valid).toBe(false);
      expect(res.breakEvenMonths).toBeNull();
      expect(res.verdict).toBe('not-worth-it');
      assertAllFinite(res);
    }
  });
});
