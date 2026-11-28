import { describe, expect, it } from 'vitest';
import { defaults } from './state';
import { comparePlans, simulatePlan } from './plan';

describe('plan comparison', () => {
  it('reports zero differences when baseline and Plan B match', () => {
    const s = defaults();
    const sim = simulatePlan(s).plan;
    const cmp = comparePlans({ state: s, sim }, { state: { ...s }, sim });
    expect(cmp.isUnchanged).toBe(true);
    expect(cmp.interestSaved).toBe(0);
    expect(cmp.tenureMonthsSaved).toBe(0);
    expect(cmp.emiDiff).toBe(0);
  });

  it('computes positive interest and tenure savings when Plan B prepays or lowers rate', () => {
    const baseState = defaults();
    const planBState = { ...baseState, extra: 10_000 };
    const baseSim = simulatePlan(baseState).plan;
    const planBSim = simulatePlan(planBState).plan;

    const cmp = comparePlans({ state: baseState, sim: baseSim }, { state: planBState, sim: planBSim });
    expect(cmp.isUnchanged).toBe(false);
    expect(cmp.interestSaved).toBeGreaterThan(0);
    expect(cmp.tenureMonthsSaved).toBeGreaterThan(0);
    expect(cmp.payableDiff).toBeCloseTo(cmp.interestSaved, 1);
  });

  it('computes negative savings when Plan B has a higher rate or longer tenure', () => {
    const baseState = defaults();
    const planBState = { ...baseState, rate: 9.5, years: 25 };
    const baseSim = simulatePlan(baseState).plan;
    const planBSim = simulatePlan(planBState).plan;

    const cmp = comparePlans({ state: baseState, sim: baseSim }, { state: planBState, sim: planBSim });
    expect(cmp.isUnchanged).toBe(false);
    expect(cmp.interestSaved).toBeLessThan(0);
    expect(cmp.tenureMonthsSaved).toBeLessThan(0);
    expect(cmp.emiDiff).not.toBe(0);
  });
});
