import { buildSchedule, buildSeasonalPlan, maxPrincipalPaise, planWeights, type ScheduleRow } from "@trustlend/finance";
import type { Assessment, Band, FeaturesResult, PlanResult, ScoreResult, Txn } from "./types";

export const POLICY = {
  maxShareOfLeftover: 0.4,
  minAmountPaise: 1_000_000,
  maxAmountPaise: 50_000_000,
  minTenureMonths: 3,
  maxTenureMonths: 24,
};

/** Risk-based pricing: the annual interest rate for each risk band. */
export const RATE_BY_BAND: Record<Band, number> = { low: 12, medium: 16, high: 22 };

/** Credits per calendar month, oldest month first. */
export function monthlyIncomes(transactions: Txn[]): number[] {
  const byMonth = new Map<string, number>();
  for (const t of transactions) {
    const month = t.date.slice(0, 7);
    const sofar = byMonth.get(month) ?? 0;
    byMonth.set(month, t.amountPaise > 0 ? sofar + t.amountPaise : sofar);
  }
  return [...byMonth.keys()].sort().map((k) => byMonth.get(k) ?? 0);
}

function summarize(schedule: ScheduleRow[], leftoverFor: (index: number) => number): PlanResult {
  let affordable = true;
  let worst: number | null = null;
  for (let i = 0; i < schedule.length; i++) {
    const emi = schedule[i].emiPaise;
    const leftover = leftoverFor(i);
    if (leftover <= 0) {
      affordable = false;
      continue;
    }
    const share = emi / leftover;
    if (worst === null || share > worst) worst = share;
    if (emi > Math.floor(leftover * POLICY.maxShareOfLeftover)) affordable = false;
  }
  return {
    affordable,
    worstShareOfLeftover: worst,
    totalPayablePaise: schedule.reduce((a, r) => a + r.emiPaise, 0),
    schedule,
  };
}

export interface AssessInput {
  transactions: Txn[];
  features: FeaturesResult;
  score: ScoreResult;
  amountPaise: number;
  tenureMonths: number;
  firstDueDate: string;
}

/**
 * Prices the loan from the risk band and builds two repayment plans.
 * Leftover cash = average monthly income times the surplus ratio. A plan is affordable when every instalment
 * stays within 40% of that month's leftover. The income-cycle plan repeats the observed monthly income
 * pattern (a prototype heuristic) so instalments are higher in strong months and lower in lean ones.
 */
export function assess(input: AssessInput): Assessment {
  const { transactions, features, score, amountPaise, tenureMonths, firstDueDate } = input;
  const rate = RATE_BY_BAND[score.riskBand];
  const surplus = Math.max(features.surplusRatio, 0);
  const leftover = Math.floor(features.avgMonthlyIncomePaise * surplus);
  const cap = Math.floor(leftover * POLICY.maxShareOfLeftover);
  const incomes = monthlyIncomes(transactions);

  const equalSchedule = buildSchedule({ principalPaise: amountPaise, annualRatePercent: rate, tenureMonths, firstDueDate });
  const equal = summarize(equalSchedule, () => leftover);

  const base = incomes.length > 0 ? planWeights(incomes) : [1];
  const weights = Array.from({ length: tenureMonths }, (_, i) => base[i % base.length]);
  const cycleSchedule = buildSeasonalPlan({ principalPaise: amountPaise, annualRatePercent: rate, weights, firstDueDate });
  const income_cycle = summarize(cycleSchedule, (i) =>
    incomes.length > 0 ? Math.floor(incomes[i % incomes.length] * surplus) : 0,
  );

  return {
    features,
    score,
    annualRatePercent: rate,
    monthlyLeftoverPaise: leftover,
    maxAffordableAmountPaise: cap > 0 ? maxPrincipalPaise(cap, rate, tenureMonths) : 0,
    plans: { equal, income_cycle },
  };
}