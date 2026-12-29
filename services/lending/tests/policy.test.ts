import { calculateEmiPaise } from "@trustlend/finance";
import { describe, expect, it } from "vitest";
import { assess, monthlyIncomes } from "../src/policy";
import type { FeaturesResult, ScoreResult, Txn } from "../src/types";

const month = (m: string, credit: number): Txn[] => [
  { date: `2026-${m}-05`, amountPaise: credit, balancePaise: credit, category: "salary" },
  { date: `2026-${m}-10`, amountPaise: -1000, balancePaise: credit - 1000, category: "other" },
];
const steady: Txn[] = ["06", "07", "08", "09", "10", "11"].flatMap((m) => month(m, 5_000_000));
const features = (over: Partial<FeaturesResult> = {}): FeaturesResult => ({
  avgMonthlyIncomePaise: 5_000_000,
  incomeStability: 1,
  surplusRatio: 0.4,
  lowBalanceDays: 0,
  ...over,
});
const score = (band: "low" | "medium" | "high" = "medium"): ScoreResult => ({ score: 720, riskBand: band, confidence: 0.82, reasons: [] });
const base = { transactions: steady, features: features(), score: score(), amountPaise: 5_000_000, tenureMonths: 12, firstDueDate: "2027-01-29" };

describe("monthlyIncomes", () => {
  it("adds up credits per month, ignores debits, and sorts oldest first", () => {
    const txns = [...month("07", 3_000_000), ...month("06", 5_000_000)];
    expect(monthlyIncomes(txns)).toEqual([5_000_000, 3_000_000]);
  });
});

describe("assess", () => {
  it("prices by risk band", () => {
    expect(assess({ ...base, score: score("low") }).annualRatePercent).toBe(12);
    expect(assess({ ...base, score: score("medium") }).annualRatePercent).toBe(16);
    expect(assess({ ...base, score: score("high") }).annualRatePercent).toBe(22);
  });

  it("finds a modest loan affordable on both plans and ends the schedule at zero", () => {
    const a = assess(base);
    expect(a.monthlyLeftoverPaise).toBe(2_000_000);
    for (const plan of [a.plans.equal, a.plans.income_cycle]) {
      expect(plan.affordable).toBe(true);
      expect(plan.schedule).toHaveLength(12);
      expect(plan.schedule.at(-1)?.balancePaise).toBe(0);
    }
    expect(a.plans.equal.schedule[0].dueDate).toBe("2027-01-29");
  });

  it("refuses a loan that is too large and suggests how much is affordable", () => {
    const a = assess({ ...base, amountPaise: 50_000_000 });
    expect(a.plans.equal.affordable).toBe(false);
    expect(a.plans.equal.worstShareOfLeftover).toBeGreaterThan(0.4);
    const suggested = a.maxAffordableAmountPaise;
    expect(suggested).toBeGreaterThan(0);
    expect(suggested).toBeLessThan(50_000_000);
    expect(calculateEmiPaise(suggested, 16, 12)).toBeLessThanOrEqual(800_001);
  });

  it("is never affordable with no income or no surplus", () => {
    const a = assess({ ...base, features: features({ avgMonthlyIncomePaise: 0, surplusRatio: 0 }) });
    expect(a.plans.equal.affordable).toBe(false);
    expect(a.plans.income_cycle.affordable).toBe(false);
    expect(a.maxAffordableAmountPaise).toBe(0);
  });

  it("makes the income-cycle plan follow the income pattern", () => {
    const uneven = [5_000_000, 1_000_000, 5_000_000, 1_000_000, 5_000_000, 1_000_000].flatMap((c, i) =>
      month(String(6 + i).padStart(2, "0"), c),
    );
    const a = assess({ ...base, transactions: uneven, features: features({ avgMonthlyIncomePaise: 3_000_000 }), score: score("low") });
    const s = a.plans.income_cycle.schedule;
    expect(s[0].emiPaise).toBeGreaterThan(s[1].emiPaise);
    expect(s.at(-1)?.balancePaise).toBe(0);
    expect(s.reduce((x, r) => x + r.principalPaise, 0)).toBe(5_000_000);
  });
});