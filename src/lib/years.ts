import type { AmortizationRow } from '../engine/types';
import { monthDate } from './format';

export interface YearRow { label: string; principal: number; extra: number; interest: number; balance: number }

export interface InflectionYear {
  /** 0-based index into the YearRow array */
  index: number;
  /** 1-based loan year number (e.g. 9 for Year 9) */
  yearNumber: number;
  row: YearRow;
}

/** Loan years (12 EMIs each, from the first EMI), labelled by the calendar year they start in. */
export function byLoanYear(schedule: AmortizationRow[], start: string): YearRow[] {
  const out: YearRow[] = [];
  schedule.forEach((r, i) => {
    const k = Math.floor(i / 12);
    out[k] ??= { label: String(monthDate(start, k * 12).getFullYear()), principal: 0, extra: 0, interest: 0, balance: 0 };
    out[k].principal += r.principal;
    out[k].extra += r.extraPrincipal;
    out[k].interest += r.interest;
    out[k].balance = r.closingBalance;
  });
  return out;
}

/** First loan year where total principal paid (regular + prepaid) exceeds interest paid. */
export function findInflectionYear(years: YearRow[]): InflectionYear | null {
  const index = years.findIndex((y) => y.principal + y.extra > y.interest);
  if (index === -1) return null;
  return { index, yearNumber: index + 1, row: years[index] };
}
