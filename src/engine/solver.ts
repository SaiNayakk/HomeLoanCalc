/**
 * Pure reverse prepayment solver: finds the recurring extra payment needed
 * to pay off a loan by a target year.
 */

import type { LoanInput, PrepaymentOptions } from './types';
import { simulate, type Simulation, type SimulationOptions } from './simulate';

export type PrepaymentFrequency = 1 | 3 | 6 | 12;

export interface TargetPayoffInput {
  input: LoanInput;
  /** Desired payoff year from the first EMI (e.g., 10 means within 120 months). */
  targetYears: number;
  /** How often the extra payment is made (1 = monthly, 3 = quarterly, 6 = half-yearly, 12 = yearly). */
  frequencyMonths?: PrepaymentFrequency;
  /** Existing simulation options (rate changes, step-ups, lump sum, extraEMIStartDate). */
  options?: SimulationOptions;
}

export type TargetPayoffResult =
  | {
      status: 'already-met';
      targetMonths: number;
      requiredExtra: 0;
      frequencyMonths: PrepaymentFrequency;
      resultingTenureMonths: number;
      interestSaved: number;
      baseline: Simulation;
      simulation: Simulation;
    }
  | {
      status: 'solved';
      targetMonths: number;
      requiredExtra: number;
      frequencyMonths: PrepaymentFrequency;
      resultingTenureMonths: number;
      interestSaved: number;
      baseline: Simulation;
      simulation: Simulation;
    }
  | {
      status: 'impossible';
      reason: 'invalid-target' | 'unreachable';
      targetMonths: number;
      frequencyMonths: PrepaymentFrequency;
      baseline: Simulation;
    };

function buildOptions(
  base: SimulationOptions | undefined,
  extraEMIMonthly: number,
  frequencyMonths: PrepaymentFrequency,
): SimulationOptions {
  const prepayment: PrepaymentOptions = {
    ...base?.prepayment,
    extraEMIEnabled: extraEMIMonthly > 0,
    extraEMIMonthly,
    extraEMIFrequencyMonths: frequencyMonths,
  };
  return {
    ...base,
    prepayment,
  };
}

/**
 * Solve for the smallest whole-rupee recurring prepayment at `frequencyMonths`
 * that clears the loan within `targetYears` (i.e. `actualTenureMonths <= targetMonths`).
 */
export function solvePrepaymentForTargetYear({
  input,
  targetYears,
  frequencyMonths = 1,
  options,
}: TargetPayoffInput): TargetPayoffResult {
  const baseline = simulate(input, buildOptions(options, 0, frequencyMonths));

  if (!Number.isFinite(targetYears) || targetYears <= 0) {
    return {
      status: 'impossible',
      reason: 'invalid-target',
      targetMonths: 0,
      frequencyMonths,
      baseline,
    };
  }

  const targetMonths = Math.round(targetYears * 12);
  if (targetMonths < 1) {
    return {
      status: 'impossible',
      reason: 'invalid-target',
      targetMonths: 0,
      frequencyMonths,
      baseline,
    };
  }

  if (baseline.actualTenureMonths <= targetMonths) {
    return {
      status: 'already-met',
      targetMonths,
      requiredExtra: 0,
      frequencyMonths,
      resultingTenureMonths: baseline.actualTenureMonths,
      interestSaved: 0,
      baseline,
      simulation: baseline,
    };
  }

  // Paying slightly more than full principal in one prepayment clears the loan
  // immediately on the first active prepayment month; if that still misses the
  // target (for instance when extraEMIStartDate is after targetMonths), it's unreachable.
  const maxExtra = Math.ceil(input.principal * 1.1) + 1000;
  const maxSim = simulate(input, buildOptions(options, maxExtra, frequencyMonths));
  if (maxSim.actualTenureMonths > targetMonths) {
    return {
      status: 'impossible',
      reason: 'unreachable',
      targetMonths,
      frequencyMonths,
      baseline,
    };
  }

  let lo = 1;
  let hi = maxExtra;
  let best = maxExtra;
  let bestSim = maxSim;

  while (lo <= hi) {
    const mid = Math.floor((lo + hi) / 2);
    const sim = simulate(input, buildOptions(options, mid, frequencyMonths));
    if (sim.actualTenureMonths <= targetMonths) {
      best = mid;
      bestSim = sim;
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  const interestSaved = Math.max(0, Math.round((baseline.totalInterest - bestSim.totalInterest) * 100) / 100);

  return {
    status: 'solved',
    targetMonths,
    requiredExtra: best,
    frequencyMonths,
    resultingTenureMonths: bestSim.actualTenureMonths,
    interestSaved,
    baseline,
    simulation: bestSim,
  };
}
