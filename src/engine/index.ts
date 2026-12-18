/**
 * Public API for the financial calculation engine
 * This is the only file React components should import from
 */

export type {
  LoanInput,
  LoanCalculation,
  AmortizationRow,
  EMIResult,
  PrepaymentOptions,
  VariableRateScenario,
  EMIStepUpScenario,
  LoanScenario,
} from './types';

export {
  calculateEMI,
  calculateMonthlyInterest,
  calculatePrincipalPortion,
} from './calculator';

export {
  generateAmortizationSchedule,
  getLoanSummary,
} from './amortization';

export {
  generateScheduleWithPrepayment,
  generateScheduleWithVariableRate,
  generateScheduleWithEMIStepUp,
  calculateRefinance,
} from './prepayment';

export {
  solvePrepaymentForTargetYear,
  type PrepaymentFrequency,
  type TargetPayoffInput,
  type TargetPayoffResult,
} from './solver';

export {
  calculateBalanceTransfer,
  TRANSFER_MIN_NET_SAVINGS,
  TRANSFER_MAX_BREAK_EVEN_MONTHS,
  type BalanceTransferInput,
  type BalanceTransferResult,
  type KeepEmiOption,
  type KeepTenureOption,
  type TransferVerdict,
} from './transfer';
