import { addMonthsClamped } from "./dates";
import { checkLoan, type ScheduleRow } from "./emi";

export interface SeasonalTerms {
  principalPaise: number;
  annualRatePercent: number;
  /** One positive weight per month. A bigger weight means a bigger instalment that month. */
  weights: number[];
  firstDueDate: string;
}

/** Turns monthly incomes into plan weights. Lean months never drop below floorRatio times the average. */
export function planWeights(monthlyIncomePaise: number[], floorRatio = 0.4): number[] {
  if (monthlyIncomePaise.length === 0 || !monthlyIncomePaise.every((x) => Number.isFinite(x) && x >= 0)) {
    throw new RangeError("incomes must be a non-empty list of non-negative numbers");
  }
  const mean = monthlyIncomePaise.reduce((a, b) => a + b, 0) / monthlyIncomePaise.length;
  if (mean === 0) return monthlyIncomePaise.map(() => 1);
  return monthlyIncomePaise.map((x) => Math.max(x, floorRatio * mean));
}

/**
 * A repayment plan whose instalments follow the weights (higher in peak months, lower in lean months)
 * and still end at exactly zero. The scale k solves: P(1+r)^n = k * sum(w_i * (1+r)^(n-i)).
 */
export function buildSeasonalPlan(terms: SeasonalTerms): ScheduleRow[] {
  const { principalPaise, annualRatePercent, weights, firstDueDate } = terms;
  const n = weights.length;
  checkLoan(principalPaise, annualRatePercent, n >= 1 ? n : 0);
  if (!weights.every((w) => Number.isFinite(w) && w > 0)) throw new RangeError("every weight must be a positive number");
  const r = annualRatePercent / 12 / 100;
  const growth = Math.pow(1 + r, n);
  let denominator = 0;
  for (let i = 1; i <= n; i++) denominator += weights[i - 1] * Math.pow(1 + r, n - i);
  const k = (principalPaise * growth) / denominator;

  const rows: ScheduleRow[] = [];
  let balance = principalPaise;
  for (let i = 1; i <= n; i++) {
    const interest = Math.round(balance * r);
    let instalment = i === n ? balance + interest : Math.round(k * weights[i - 1]);
    if (instalment > balance + interest) instalment = balance + interest;
    const principal = instalment - interest;
    if (principal < 0) throw new RangeError("weights are too uneven for this rate and tenure");
    balance -= principal;
    rows.push({
      installmentNo: i,
      dueDate: addMonthsClamped(firstDueDate, i - 1),
      emiPaise: instalment,
      interestPaise: interest,
      principalPaise: principal,
      balancePaise: balance,
    });
  }
  return rows;
}