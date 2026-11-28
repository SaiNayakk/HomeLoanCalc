import { monthIndex, simulate, type Simulation, type SimulationOptions } from '../engine/simulate';
import type { LoanInput, PrepaymentOptions } from '../engine/types';
import type { PlanState } from './state';

export interface SimulatedPlan {
  input: LoanInput;
  options: SimulationOptions;
  base: Simulation;
  plan: Simulation;
  planned: boolean;
}

export interface PlanSnapshot {
  state: PlanState;
  sim: Simulation;
}

export interface PlanComparison {
  /** Positive means Plan B saves interest vs baseline; negative means Plan B costs more. */
  interestSaved: number;
  /** Positive means Plan B finishes earlier in months; negative means longer. */
  tenureMonthsSaved: number;
  /** Positive means Plan B has a higher initial monthly EMI; negative means lower. */
  emiDiff: number;
  /** Positive means Plan B has lower total payable vs baseline. */
  payableDiff: number;
  isUnchanged: boolean;
}

export function loanInputFromState(s: PlanState): LoanInput {
  return {
    principal: s.amount,
    annualRate: s.rate,
    tenureMonths: s.years * 12,
    processingFees: s.fees,
    emiStartDate: `${s.start}-01`,
  };
}

export function simulationOptionsFromState(s: PlanState, input: LoanInput): {
  options: SimulationOptions;
  planned: boolean;
} {
  const prepayment: PrepaymentOptions = {
    extraEMIMonthly: s.extra,
    extraEMIFrequencyMonths: s.every,
    extraEMIStartDate: `${s.extraFrom}-01`,
    lumpSumEnabled: s.lump > 0,
    lumpSumPayment: s.lump > 0 ? { month: 1, amount: s.lump, date: `${s.lumpAt}-01` } : undefined,
  };
  const rates = s.ratesOn && s.changes.length
    ? {
        rateChangeMode: s.rateMode,
        changes: s.changes.map((c) => ({
          month: monthIndex(input.emiStartDate, `${c.at}-01`) ?? 1,
          newRate: c.rate,
        })),
      }
    : null;
  const stepUp = s.stepOn && s.stepPct > 0
    ? { stepUpPercentage: s.stepPct, intervalMonths: s.stepYears * 12 }
    : null;

  const planned = s.extra > 0 || s.lump > 0 || !!rates || !!stepUp;
  return {
    options: { prepayment, rates, stepUp },
    planned,
  };
}

export function simulatePlan(s: PlanState): SimulatedPlan {
  const input = loanInputFromState(s);
  const { options, planned } = simulationOptionsFromState(s, input);
  const base = simulate(input);
  const plan = planned ? simulate(input, options) : base;
  return { input, options, base, plan, planned };
}

export function comparePlans(baseline: PlanSnapshot, current: PlanSnapshot): PlanComparison {
  const interestSaved = Math.round((baseline.sim.totalInterest - current.sim.totalInterest) * 100) / 100;
  const tenureMonthsSaved = baseline.sim.actualTenureMonths - current.sim.actualTenureMonths;
  const emiDiff = Math.round((current.sim.monthlyEMI - baseline.sim.monthlyEMI) * 100) / 100;
  const payableDiff = Math.round((baseline.sim.totalPayable - current.sim.totalPayable) * 100) / 100;
  const sameStart = baseline.state.start === current.state.start;
  const isUnchanged = interestSaved === 0 && tenureMonthsSaved === 0 && emiDiff === 0 && payableDiff === 0 && sameStart;

  return {
    interestSaved,
    tenureMonthsSaved,
    emiDiff,
    payableDiff,
    isUnchanged,
  };
}
