/**
 * Home-loan balance transfer calculator.
 * Compares staying with the current lender against switching to a lower rate,
 * modelling both keeping the same EMI (shorter tenure) and keeping the tenure (lower EMI).
 */

import { simulate } from './simulate';
import type { LoanInput } from './types';

/** Net keep-tenure savings (in ₹) below which switching is treated as marginal. */
export const TRANSFER_MIN_NET_SAVINGS = 50_000;

/** Break-even duration (in months) beyond which switching is treated as marginal. */
export const TRANSFER_MAX_BREAK_EVEN_MONTHS = 24;

/** Matches MAX_MONTHS in simulate.ts so every simulated loan amortizes to zero. */
const MAX_REMAINING_MONTHS = 600;

const round2 = (n: number): number => {
  const r = Math.round(n * 100) / 100;
  return r === 0 ? 0 : r;
};

export interface BalanceTransferInput {
  /** Outstanding loan balance in ₹. */
  outstandingBalance: number;
  /** Current annual interest rate in % (e.g. 9.0). */
  currentRate: number;
  /** Remaining tenure in years (e.g. 15). */
  remainingYears: number;
  /** New lender's annual interest rate in % (e.g. 8.4). */
  newRate: number;
  /** One-time switching costs: processing fee, legal, valuation, etc. in ₹. */
  switchingCosts: number;
}

export type TransferVerdict = 'worth-it' | 'marginal' | 'not-worth-it';

export interface KeepEmiOption {
  /** Monthly EMI paid after switching (matches current EMI unless raised to cover interest). */
  monthlyEMI: number;
  /** Actual payoff tenure in months. */
  tenureMonths: number;
  /** Months saved vs remaining tenure (negative if new rate extends tenure). */
  monthsSaved: number;
  /** Total interest payable after switching. */
  totalInterest: number;
  /** Gross interest saved vs staying with current lender. */
  grossInterestSaved: number;
  /** Interest saved net of switching costs. */
  netInterestSaved: number;
  /** True if the new rate exceeded the old EMI and forced an EMI increase. */
  emiRaised: boolean;
}

export interface KeepTenureOption {
  /** New monthly EMI over the same remaining tenure. */
  monthlyEMI: number;
  /** Monthly EMI savings (current EMI minus new EMI; negative if new EMI is higher). */
  emiDifference: number;
  /** Payoff tenure in months. */
  tenureMonths: number;
  /** Total interest payable after switching. */
  totalInterest: number;
  /** Gross interest saved vs staying with current lender. */
  grossInterestSaved: number;
  /** Interest saved net of switching costs. */
  netInterestSaved: number;
}

export interface BalanceTransferResult {
  valid: boolean;
  remainingMonths: number;
  currentEMI: number;
  currentTotalInterest: number;
  switchingCosts: number;
  keepEmi: KeepEmiOption;
  keepTenure: KeepTenureOption;
  /** Months until cumulative keep-tenure EMI savings cover switching costs, or null ("never"). */
  breakEvenMonths: number | null;
  verdict: TransferVerdict;
  reason: string;
}

function invalidResult(switchingCosts: number): BalanceTransferResult {
  const safeCosts = Number.isFinite(switchingCosts) && switchingCosts >= 0 ? round2(switchingCosts) : 0;
  return {
    valid: false,
    remainingMonths: 0,
    currentEMI: 0,
    currentTotalInterest: 0,
    switchingCosts: safeCosts,
    keepEmi: {
      monthlyEMI: 0,
      tenureMonths: 0,
      monthsSaved: 0,
      totalInterest: 0,
      grossInterestSaved: 0,
      netInterestSaved: 0,
      emiRaised: false,
    },
    keepTenure: {
      monthlyEMI: 0,
      emiDifference: 0,
      tenureMonths: 0,
      totalInterest: 0,
      grossInterestSaved: 0,
      netInterestSaved: 0,
    },
    breakEvenMonths: null,
    verdict: 'not-worth-it',
    reason: 'Enter a positive balance, valid rates, and remaining tenure.',
  };
}

function decideVerdict(
  newRate: number,
  currentRate: number,
  keepTenureNetSaved: number,
  breakEvenMonths: number | null,
): { verdict: TransferVerdict; reason: string } {
  if (newRate >= currentRate) {
    return {
      verdict: 'not-worth-it',
      reason: 'New rate is not lower than your current rate.',
    };
  }
  if (keepTenureNetSaved <= 0 || breakEvenMonths === null) {
    return {
      verdict: 'not-worth-it',
      reason: 'Switching costs exceed the interest saved at your current tenure.',
    };
  }

  const smallNetSavings = keepTenureNetSaved < TRANSFER_MIN_NET_SAVINGS;
  const slowBreakEven = breakEvenMonths > TRANSFER_MAX_BREAK_EVEN_MONTHS;

  if (smallNetSavings && slowBreakEven) {
    return {
      verdict: 'marginal',
      reason: 'Net keep-tenure savings are under ₹50,000 and break-even takes over 24 months.',
    };
  }
  if (smallNetSavings) {
    return {
      verdict: 'marginal',
      reason: 'Net keep-tenure savings are under ₹50,000.',
    };
  }
  if (slowBreakEven) {
    return {
      verdict: 'marginal',
      reason: `Break-even takes ${breakEvenMonths} months (beyond 24 months).`,
    };
  }

  return {
    verdict: 'worth-it',
    reason:
      breakEvenMonths === 0
        ? 'No switching costs — you save from the first month.'
        : `Breaks even in ${breakEvenMonths} month${breakEvenMonths === 1 ? '' : 's'} with solid net savings.`,
  };
}

/**
 * Evaluate a home-loan balance transfer for both "keep same EMI" and "keep tenure" options.
 *
 * Verdict thresholds:
 * - "not-worth-it": new rate >= current rate, or net keep-tenure savings <= 0 (never breaks even).
 * - "marginal": net keep-tenure savings < ₹50,000 OR break-even > 24 months.
 * - "worth-it": net keep-tenure savings >= ₹50,000 AND break-even <= 24 months.
 */
export function calculateBalanceTransfer(input: BalanceTransferInput): BalanceTransferResult {
  const { outstandingBalance, currentRate, remainingYears, newRate, switchingCosts } = input;
  const rawMonths = Math.round(remainingYears * 12);

  if (
    !Number.isFinite(outstandingBalance) ||
    outstandingBalance <= 0 ||
    !Number.isFinite(currentRate) ||
    currentRate < 0 ||
    !Number.isFinite(newRate) ||
    newRate < 0 ||
    !Number.isFinite(remainingYears) ||
    remainingYears <= 0 ||
    rawMonths < 1 ||
    !Number.isFinite(switchingCosts) ||
    switchingCosts < 0
  ) {
    return invalidResult(switchingCosts);
  }

  const remainingMonths = Math.min(MAX_REMAINING_MONTHS, rawMonths);
  const costs = round2(switchingCosts);

  const currentLoan: LoanInput = {
    principal: outstandingBalance,
    annualRate: currentRate,
    tenureMonths: remainingMonths,
  };

  const currentSim = simulate(currentLoan);
  const keepTenureSim = simulate({
    principal: outstandingBalance,
    annualRate: newRate,
    tenureMonths: remainingMonths,
  });
  const keepEmiSim = simulate(currentLoan, {
    rates: {
      changes: [{ month: 1, newRate }],
      rateChangeMode: 'reduce-tenure',
    },
  });

  const emiDifference = round2(currentSim.monthlyEMI - keepTenureSim.monthlyEMI);
  const keepTenureGross = round2(currentSim.totalInterest - keepTenureSim.totalInterest);
  const keepTenureNet = round2(keepTenureGross - costs);

  const keepEmiGross = round2(currentSim.totalInterest - keepEmiSim.totalInterest);
  const keepEmiNet = round2(keepEmiGross - costs);
  const monthsSaved = currentSim.actualTenureMonths - keepEmiSim.actualTenureMonths;
  const keepEmiMonthly = keepEmiSim.emiRaised
    ? (keepEmiSim.schedule[0]?.emiPayment ?? currentSim.monthlyEMI)
    : currentSim.monthlyEMI;

  let breakEvenMonths: number | null = null;
  if (newRate < currentRate && emiDifference > 0 && keepTenureNet > 0) {
    const months = Math.ceil(costs / emiDifference);
    if (months <= remainingMonths) {
      breakEvenMonths = months;
    }
  }

  const { verdict, reason } = decideVerdict(newRate, currentRate, keepTenureNet, breakEvenMonths);

  return {
    valid: true,
    remainingMonths,
    currentEMI: currentSim.monthlyEMI,
    currentTotalInterest: currentSim.totalInterest,
    switchingCosts: costs,
    keepEmi: {
      monthlyEMI: keepEmiMonthly,
      tenureMonths: keepEmiSim.actualTenureMonths,
      monthsSaved,
      totalInterest: keepEmiSim.totalInterest,
      grossInterestSaved: keepEmiGross,
      netInterestSaved: keepEmiNet,
      emiRaised: keepEmiSim.emiRaised,
    },
    keepTenure: {
      monthlyEMI: keepTenureSim.monthlyEMI,
      emiDifference,
      tenureMonths: keepTenureSim.actualTenureMonths,
      totalInterest: keepTenureSim.totalInterest,
      grossInterestSaved: keepTenureGross,
      netInterestSaved: keepTenureNet,
    },
    breakEvenMonths,
    verdict,
    reason,
  };
}
