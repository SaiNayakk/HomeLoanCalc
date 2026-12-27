/**
 * One month-by-month simulation for every scenario: prepayments, rate changes
 * and EMI step-ups, alone or together.
 *
 * Rules it keeps:
 * - Prepayments are principal. Total payable = principal + interest + fees,
 *   never principal + interest + prepayments (that double-counts them).
 * - The last month pays only what's left, so the principal column always sums
 *   to exactly the loan amount.
 * - If a rate rise means the EMI no longer covers the month's interest, the EMI
 *   is raised to clear the loan over the remaining tenure, as banks do, instead
 *   of letting the balance grow forever. `emiRaised` says when that happened.
 */

import type {
  AmortizationRow, EMIStepUpScenario, LoanCalculation, LoanInput, PrepaymentOptions, VariableRateScenario,
} from './types';
import { calculateEMI } from './calculator';

export interface SimulationOptions {
  prepayment?: PrepaymentOptions;
  rates?: VariableRateScenario | null;
  stepUp?: EMIStepUpScenario | null;
}

export interface Simulation extends LoanCalculation {
  emiRaised: boolean;
}

const MAX_MONTHS = 600;

/** The EMI without rounding: calculateEMI rounds to paise, and those paise add up to a stray extra month. */
function exactEMI(principal: number, annualRate: number, months: number): number {
  const r = annualRate / 1200;
  if (r === 0) return principal / months;
  const f = Math.pow(1 + r, months);
  return (principal * r * f) / (f - 1);
}
const round2 = (n: number) => Math.round(n * 100) / 100;

/** Parse YYYY-MM or YYYY-MM-DD in local calendar time so UTC offsets never shift the month. */
export function parseCalendarDate(raw: string): Date | null {
  const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(raw.trim());
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3] ?? 1);
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const d = new Date(year, month - 1, day);
    if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return null;
    return d;
  }
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Month number (1 = first EMI) of a calendar date, relative to the first EMI date. */
export function monthIndex(emiStartDate: string | undefined, date: string | undefined): number | null {
  if (!emiStartDate || !date) return null;
  const s = parseCalendarDate(emiStartDate), d = parseCalendarDate(date);
  if (!s || !d) return null;
  return Math.max(1, (d.getFullYear() - s.getFullYear()) * 12 + (d.getMonth() - s.getMonth()) + 1);
}

/** When extra payments fall due, with the dates resolved to month numbers once instead of every month. */
function extraSchedule(input: LoanInput, p: PrepaymentOptions | undefined): (month: number) => number {
  const recurring = p && p.extraEMIEnabled !== false && p.extraEMIMonthly > 0 ? p.extraEMIMonthly : 0;
  const start = recurring ? monthIndex(input.emiStartDate, p!.extraEMIStartDate) ?? 1 : 0;
  const every = Math.max(1, p?.extraEMIFrequencyMonths ?? 1);
  const lump = p && p.lumpSumEnabled !== false ? p.lumpSumPayment : undefined;
  const lumpAt = lump?.amount ? monthIndex(input.emiStartDate, lump.date) ?? lump.month : 0;
  return (month) => {
    let extra = 0;
    if (recurring && month >= start && (month - start) % every === 0) extra += recurring;
    if (lump?.amount && month === lumpAt) extra += lump.amount;
    return extra;
  };
}

interface Totals { firstEMI: number; balance: number; totalInterest: number; totalExtra: number; emiRaised: boolean }

/** Runs the loan month by month up to `lastMonth`, adding a row per month to `schedule` when one is given. */
function run(input: LoanInput, opts: SimulationOptions, lastMonth: number, schedule?: AmortizationRow[]): Totals {
  const { principal, tenureMonths } = input;
  calculateEMI(input); // validates the input
  const firstEMI = exactEMI(principal, input.annualRate, tenureMonths);
  const rateAt = new Map<number, number>();
  for (const c of opts.rates?.changes ?? []) if (c.month >= 1) rateAt.set(Math.round(c.month), c.newRate);
  const extraIn = extraSchedule(input, opts.prepayment);

  let emi = firstEMI;
  let rate = input.annualRate;
  let balance = principal;
  let totalInterest = 0, totalExtra = 0, emiRaised = false;

  for (let month = 1; balance > 0.005 && month <= lastMonth; month++) {
    const remaining = Math.max(1, tenureMonths - (month - 1));
    if (opts.stepUp && opts.stepUp.intervalMonths > 0 && month > 1 && (month - 1) % opts.stepUp.intervalMonths === 0) {
      emi *= 1 + opts.stepUp.stepUpPercentage / 100;
    }
    if (rateAt.has(month) && rateAt.get(month) !== rate) {
      rate = rateAt.get(month)!;
      if (opts.rates?.rateChangeMode === 'reduce-emi') emi = exactEMI(balance, rate, remaining);
    }

    const interest = (balance * rate) / 1200;
    if (emi <= interest + 0.01) {
      emi = exactEMI(balance, rate, Math.max(12, remaining));
      emiRaised = true;
    }
    const regular = Math.min(emi - interest, balance);
    const extra = Math.min(extraIn(month), balance - regular);
    const closing = balance - regular - extra < 0.005 ? 0 : balance - regular - extra;

    totalInterest += interest;
    totalExtra += extra;
    schedule?.push({
      month,
      openingBalance: round2(balance),
      emiPayment: round2(regular + interest),
      principal: round2(regular),
      interest: round2(interest),
      extraPrincipal: round2(extra),
      closingBalance: round2(closing),
      currentRate: rate,
    });
    balance = closing;
  }

  return { firstEMI, balance, totalInterest, totalExtra, emiRaised };
}

export function simulate(input: LoanInput, opts: SimulationOptions = {}): Simulation {
  const schedule: AmortizationRow[] = [];
  const { firstEMI, totalInterest, totalExtra, emiRaised } = run(input, opts, MAX_MONTHS, schedule);
  return {
    input,
    monthlyEMI: round2(firstEMI),
    totalInterest: round2(totalInterest),
    totalPayable: round2(input.principal + totalInterest + (input.processingFees ?? 0)),
    schedule,
    actualTenureMonths: schedule.length,
    totalExtraPayments: round2(totalExtra),
    emiRaised,
  };
}

/** Whether the loan is paid off within `months` (at most 600). Same maths as simulate(), without building the schedule. */
export function clearsWithin(input: LoanInput, opts: SimulationOptions, months: number): boolean {
  return run(input, opts, Math.min(months, MAX_MONTHS)).balance <= 0.005;
}
