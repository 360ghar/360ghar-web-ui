/** A simple, illustrative loan scenario using a fixed 50% income-share assumption. */
import { emi } from '../emi/math';

const INCOME_SHARE = 0.5;

type LoanInput = { income: number; emis: number; expenses: number; rate: number; tenure: number };
export type LoanScenario = { incomeShare: number; maxEmi: number; maxLoan: number };

export function estimateLoanScenario(i: LoanInput): LoanScenario {
  const maxEmi = Math.max(Math.max(i.income - i.expenses, 0) * INCOME_SHARE - i.emis, 0);
  if (!(maxEmi > 0)) return { incomeShare: INCOME_SHARE, maxEmi: 0, maxLoan: 0 };
  // EMI for ₹1 of loan; the loan is the EMI divided by it (handles a 0% rate too).
  const perRupee = emi(1, i.rate, Math.round(i.tenure * 12));
  return { incomeShare: INCOME_SHARE, maxEmi, maxLoan: perRupee > 0 ? maxEmi / perRupee : 0 };
}
