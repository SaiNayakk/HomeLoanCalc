import { describe, expect, it } from 'vitest';
import {
  calculateRefinance,
  generateScheduleWithEMIStepUp,
  generateScheduleWithPrepayment,
  generateScheduleWithVariableRate,
} from './prepayment';
import { monthIndex, simulate } from './simulate';

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Independent closed-form monthly EMI: P * r * (1+r)^n / ((1+r)^n - 1). */
function closedFormEMI(principal: number, annualRate: number, months: number): number {
  const r = annualRate / 1200;
  if (r === 0) return principal / months;
  const f = (1 + r) ** months;
  return (principal * r * f) / (f - 1);
}

describe('simulate & prepayment edge cases', () => {
  it('handles 0% interest rate across multi-year tenure and with prepayments', () => {
    const input = { principal: 1_200_000, annualRate: 0, tenureMonths: 120 };
    const sim = simulate(input);

    expect(sim.monthlyEMI).toBe(10_000);
    expect(sim.totalInterest).toBe(0);
    expect(sim.totalPayable).toBe(1_200_000);
    expect(sim.actualTenureMonths).toBe(120);
    expect(sim.emiRaised).toBe(false);
    expect(sim.schedule.every((r) => r.interest === 0 && r.principal === 10_000)).toBe(true);
    expect(sim.schedule.at(-1)!.closingBalance).toBe(0);

    const prepaid = simulate(input, { prepayment: { extraEMIMonthly: 10_000, extraEMIFrequencyMonths: 1 } });
    expect(prepaid.actualTenureMonths).toBe(60);
    expect(prepaid.totalInterest).toBe(0);
    expect(prepaid.totalExtraPayments).toBe(600_000);
    expect(prepaid.totalPayable).toBe(1_200_000);
  });

  it('handles 1-month tenure accurately (with interest and at 0%)', () => {
    const input = { principal: 200_000, annualRate: 12, tenureMonths: 1, processingFees: 1_500 };
    const sim = simulate(input);

    // Hand math: r = 1% per month -> interest = 2,000, principal = 200,000, EMI = 202,000
    expect(sim.monthlyEMI).toBe(202_000);
    expect(sim.actualTenureMonths).toBe(1);
    expect(sim.totalInterest).toBe(2_000);
    expect(sim.totalPayable).toBe(203_500);
    expect(sim.schedule[0]).toEqual({
      month: 1,
      openingBalance: 200_000,
      emiPayment: 202_000,
      principal: 200_000,
      interest: 2_000,
      extraPrincipal: 0,
      closingBalance: 0,
      currentRate: 12,
    });

    const zeroOne = simulate({ principal: 50_000, annualRate: 0, tenureMonths: 1 });
    expect(zeroOne.monthlyEMI).toBe(50_000);
    expect(zeroOne.totalInterest).toBe(0);
    expect(zeroOne.actualTenureMonths).toBe(1);
    expect(zeroOne.schedule[0].closingBalance).toBe(0);
  });

  it('handles 40-year tenure (480 months) accurately against closed-form formula', () => {
    const input = { principal: 5_000_000, annualRate: 8.4, tenureMonths: 480 };
    const sim = simulate(input);
    const emi = closedFormEMI(input.principal, input.annualRate, input.tenureMonths);
    const expectedTotalInterest = emi * 480 - input.principal;

    expect(sim.monthlyEMI).toBeCloseTo(emi, 2);
    expect(sim.actualTenureMonths).toBe(480);
    expect(sim.emiRaised).toBe(false);
    expect(sim.schedule.at(-1)!.closingBalance).toBe(0);
    expect(sum(sim.schedule.map((r) => r.principal))).toBeCloseTo(input.principal, 0);
    expect(sim.totalInterest).toBeCloseTo(expectedTotalInterest, 0);
    expect(sim.totalPayable).toBeCloseTo(input.principal + expectedTotalInterest, 0);
  });

  it('caps a lump sum larger than the remaining balance in month 1 and mid-loan', () => {
    const input = { principal: 500_000, annualRate: 12, tenureMonths: 60 };
    // Month 1: r = 1%, interest = 5,000, exact EMI ≈ 11,122.22 -> regular principal ≈ 6,122.22
    const m1 = simulate(input, {
      prepayment: { extraEMIMonthly: 0, lumpSumEnabled: true, lumpSumPayment: { month: 1, amount: 2_000_000 } },
    });
    const emi1 = closedFormEMI(500_000, 12, 60);
    const expectedReg1 = emi1 - 5_000;
    const expectedExtra1 = 500_000 - expectedReg1;

    expect(m1.actualTenureMonths).toBe(1);
    expect(m1.totalInterest).toBe(5_000);
    expect(m1.totalExtraPayments).toBeCloseTo(expectedExtra1, 2);
    expect(m1.schedule[0].closingBalance).toBe(0);
    expect(m1.schedule[0].principal + m1.schedule[0].extraPrincipal).toBeCloseTo(500_000, 2);

    // Mid-loan at month 12
    const m12 = simulate(input, {
      prepayment: { extraEMIMonthly: 0, lumpSumEnabled: true, lumpSumPayment: { month: 12, amount: 5_000_000 } },
    });
    expect(m12.actualTenureMonths).toBe(12);
    expect(m12.schedule[11].closingBalance).toBe(0);
    expect(sum(m12.schedule.map((r) => r.principal + r.extraPrincipal))).toBeCloseTo(500_000, 0);
  });

  it('combines EMI step-up and recurring extra EMI accurately', () => {
    const input = { principal: 5_000_000, annualRate: 8.0, tenureMonths: 240 };
    const stepUpOnly = generateScheduleWithEMIStepUp(input, { stepUpPercentage: 10, intervalMonths: 12 });
    const extraOnly = generateScheduleWithPrepayment(input, { extraEMIMonthly: 5_000, extraEMIFrequencyMonths: 1 });
    const combined = generateScheduleWithEMIStepUp(
      input,
      { stepUpPercentage: 10, intervalMonths: 12 },
      { extraEMIMonthly: 5_000, extraEMIFrequencyMonths: 1 },
    );

    expect(combined.actualTenureMonths).toBeLessThan(stepUpOnly.actualTenureMonths);
    expect(combined.actualTenureMonths).toBeLessThan(extraOnly.actualTenureMonths);
    expect(combined.totalInterest).toBeLessThan(stepUpOnly.totalInterest);
    expect(combined.totalInterest).toBeLessThan(extraOnly.totalInterest);

    // Month 1..12: base EMI + 5,000 extra; Month 13..24: 1.1x EMI + 5,000 extra
    const baseEmi = closedFormEMI(input.principal, input.annualRate, input.tenureMonths);
    expect(combined.schedule[0].emiPayment).toBeCloseTo(baseEmi, 2);
    expect(combined.schedule[0].extraPrincipal).toBe(5_000);
    expect(combined.schedule[12].emiPayment).toBeCloseTo(baseEmi * 1.1, 2);
    expect(combined.schedule[12].extraPrincipal).toBe(5_000);
    expect(combined.schedule[24].emiPayment).toBeCloseTo(baseEmi * 1.1 * 1.1, 2);

    expect(sum(combined.schedule.map((r) => r.principal + r.extraPrincipal))).toBeCloseTo(input.principal, 0);
    expect(combined.totalPayable).toBeCloseTo(input.principal + combined.totalInterest, 2);
  });

  it('handles mid-loan rate changes (cut and hike) in reduce-emi mode', () => {
    const input = { principal: 2_000_000, annualRate: 9.0, tenureMonths: 120 };
    const baseEmi = closedFormEMI(input.principal, input.annualRate, input.tenureMonths);

    // Rate cut from 9% to 7% at month 25
    const cut = generateScheduleWithVariableRate(input, {
      rateChangeMode: 'reduce-emi',
      changes: [{ month: 25, newRate: 7.0 }],
    });
    expect(cut.actualTenureMonths).toBe(120);
    expect(cut.schedule[23].emiPayment).toBeCloseTo(baseEmi, 2);
    expect(cut.schedule[24].currentRate).toBe(7.0);
    // Independent check of recalculated EMI using remaining 96 months on month-24 closing balance
    const balAt24 = cut.schedule[23].closingBalance;
    const expectedNewEmiCut = closedFormEMI(balAt24, 7.0, 96);
    expect(cut.schedule[24].emiPayment).toBeCloseTo(expectedNewEmiCut, 1);
    expect(cut.schedule[24].emiPayment).toBeLessThan(baseEmi);
    expect(sum(cut.schedule.map((r) => r.principal))).toBeCloseTo(input.principal, 0);

    // Rate hike from 9% to 11% at month 25
    const hike = generateScheduleWithVariableRate(input, {
      rateChangeMode: 'reduce-emi',
      changes: [{ month: 25, newRate: 11.0 }],
    });
    expect(hike.actualTenureMonths).toBe(120);
    const balAt24Hike = hike.schedule[23].closingBalance;
    const expectedNewEmiHike = closedFormEMI(balAt24Hike, 11.0, 96);
    expect(hike.schedule[24].emiPayment).toBeCloseTo(expectedNewEmiHike, 1);
    expect(hike.schedule[24].emiPayment).toBeGreaterThan(baseEmi);
    expect(sum(hike.schedule.map((r) => r.principal))).toBeCloseTo(input.principal, 0);
  });

  it('handles mid-loan rate changes (cut and hike) in reduce-tenure mode', () => {
    const input = { principal: 2_000_000, annualRate: 9.0, tenureMonths: 120 };
    const base = simulate(input);

    // Moderate rate cut keeps EMI and reduces tenure
    const cut = generateScheduleWithVariableRate(input, {
      rateChangeMode: 'reduce-tenure',
      changes: [{ month: 13, newRate: 7.0 }],
    });
    expect(cut.actualTenureMonths).toBeLessThan(120);
    expect(cut.totalInterest).toBeLessThan(base.totalInterest);
    expect(cut.schedule[12].emiPayment).toBeCloseTo(base.monthlyEMI, 2);
    expect(sum(cut.schedule.map((r) => r.principal))).toBeCloseTo(input.principal, 0);

    // Moderate rate hike keeps EMI and extends tenure without raising EMI
    const modHike = simulate(input, {
      rates: { rateChangeMode: 'reduce-tenure', changes: [{ month: 13, newRate: 10.5 }] },
    });
    expect(modHike.emiRaised).toBe(false);
    expect(modHike.actualTenureMonths).toBeGreaterThan(120);
    expect(modHike.totalInterest).toBeGreaterThan(base.totalInterest);
    expect(sum(modHike.schedule.map((r) => r.principal))).toBeCloseTo(input.principal, 0);
  });

  it('computes monthIndex consistently without UTC shift', () => {
    expect(monthIndex('2026-04-01', '2026-04-01')).toBe(1);
    expect(monthIndex('2026-04-01', '2026-04-15')).toBe(1);
    expect(monthIndex('2026-04-01', '2026-05-01')).toBe(2);
    expect(monthIndex('2026-04-01', '2027-04-01')).toBe(13);
    expect(monthIndex('2026-04-01', '2026-02-01')).toBe(1);
    expect(monthIndex(undefined, '2026-04-01')).toBeNull();
    expect(monthIndex('2026-04-01', 'not-a-date')).toBeNull();
  });

  it('refinances mid-loan without dropping the refinance month', () => {
    const input = { principal: 1_200_000, annualRate: 9.0, tenureMonths: 24 };
    const orig = simulate(input);
    const refi = calculateRefinance(orig, 7.0, 12);

    expect(refi.actualTenureMonths).toBe(24);
    expect(refi.schedule).toHaveLength(24);
    expect(refi.schedule.map((r) => r.month)).toEqual(Array.from({ length: 24 }, (_, i) => i + 1));
    // Month 13 opens with exact closing balance of month 12
    expect(refi.schedule[12].openingBalance).toBeCloseTo(refi.schedule[11].closingBalance, 2);
    expect(refi.schedule[12].currentRate).toBe(7.0);
    expect(refi.schedule.at(-1)!.closingBalance).toBe(0);
    expect(sum(refi.schedule.map((r) => r.principal))).toBeCloseTo(input.principal, 0);
    expect(refi.totalInterest).toBeLessThan(orig.totalInterest);
  });
});
