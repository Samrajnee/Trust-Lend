import { describe, expect, it } from "vitest";
import { affordability, buildSeasonalPlan, calculateEmiPaise, planWeights, splitPaise } from "../src";

const LAKH = 10_000_000;

describe("buildSeasonalPlan", () => {
  it("matches the equal-instalment EMI when every weight is equal", () => {
    const plan = buildSeasonalPlan({ principalPaise: LAKH, annualRatePercent: 12, weights: Array(12).fill(1), firstDueDate: "2027-02-05" });
    const emi = calculateEmiPaise(LAKH, 12, 12);
    for (const row of plan.slice(0, 11)) expect(Math.abs(row.emiPaise - emi)).toBeLessThanOrEqual(1);
  });
  it("charges more in heavy months and less in light ones, and still ends at zero", () => {
    const weights = [3, 1, 1, 1, 3, 1, 1, 1, 3, 1, 1, 1];
    const plan = buildSeasonalPlan({ principalPaise: LAKH, annualRatePercent: 12, weights, firstDueDate: "2027-02-05" });
    expect(plan[0].emiPaise).toBeGreaterThan(plan[1].emiPaise);
    expect(plan[0].emiPaise / plan[1].emiPaise).toBeGreaterThan(2.9);
    expect(plan[0].emiPaise / plan[1].emiPaise).toBeLessThan(3.1);
    expect(plan.reduce((a, r) => a + r.principalPaise, 0)).toBe(LAKH);
    expect(plan.at(-1)?.balancePaise).toBe(0);
    for (const r of plan) expect(r.principalPaise).toBeGreaterThanOrEqual(0);
  });
  it("works at a zero rate", () => {
    const plan = buildSeasonalPlan({ principalPaise: 1_200_000, annualRatePercent: 0, weights: [2, 1, 1], firstDueDate: "2027-01-01" });
    expect(plan.map((r) => r.emiPaise)).toEqual([600_000, 300_000, 300_000]);
  });
  it("rejects bad weights", () => {
    expect(() => buildSeasonalPlan({ principalPaise: LAKH, annualRatePercent: 12, weights: [], firstDueDate: "2027-01-01" })).toThrow(RangeError);
    expect(() => buildSeasonalPlan({ principalPaise: LAKH, annualRatePercent: 12, weights: [1, 0, 1], firstDueDate: "2027-01-01" })).toThrow(RangeError);
    expect(() => buildSeasonalPlan({ principalPaise: LAKH, annualRatePercent: 12, weights: [1, -2], firstDueDate: "2027-01-01" })).toThrow(RangeError);
  });
});

describe("planWeights", () => {
  it("lifts lean months to the floor", () => {
    expect(planWeights([100, 0, 100, 100])).toEqual([100, 30, 100, 100]);
  });
  it("uses equal weights when there is no income at all", () => {
    expect(planWeights([0, 0, 0])).toEqual([1, 1, 1]);
  });
  it("rejects empty or negative input", () => {
    expect(() => planWeights([])).toThrow(RangeError);
    expect(() => planWeights([100, -1])).toThrow(RangeError);
  });
});

describe("splitPaise", () => {
  it("divides 100 paise three ways without losing any", () => {
    expect(splitPaise(100, [1, 1, 1])).toEqual([34, 33, 33]);
  });
  it("gives the extra paisa to the earlier entry on a tie", () => {
    expect(splitPaise(3, [1, 1])).toEqual([2, 1]);
  });
  it("always adds up to the total", () => {
    const parts = splitPaise(1_234_567, [5_000_000, 3_000_000, 2_000_000]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(1_234_567);
    expect(parts[0]).toBeGreaterThan(parts[1]);
    expect(parts[1]).toBeGreaterThan(parts[2]);
  });
  it("gives nothing to a zero weight", () => {
    expect(splitPaise(500, [0, 1])).toEqual([0, 500]);
  });
  it("rejects bad input", () => {
    expect(() => splitPaise(-1, [1])).toThrow(RangeError);
    expect(() => splitPaise(10, [])).toThrow(RangeError);
    expect(() => splitPaise(10, [0, 0])).toThrow(RangeError);
    expect(() => splitPaise(10, [1.5, 2])).toThrow(RangeError);
  });
});

describe("affordability", () => {
  it("allows an instalment up to 40% of leftover cash", () => {
    const ok = affordability({ emiPaise: 400_000, monthlyLeftoverPaise: 1_000_000 });
    expect(ok.affordable).toBe(true);
    expect(ok.maxEmiPaise).toBe(400_000);
    const no = affordability({ emiPaise: 400_001, monthlyLeftoverPaise: 1_000_000 });
    expect(no.affordable).toBe(false);
  });
  it("refuses when there is no leftover cash", () => {
    const r = affordability({ emiPaise: 1, monthlyLeftoverPaise: 0 });
    expect(r.affordable).toBe(false);
    expect(r.shareOfLeftover).toBeNull();
  });
  it("rejects bad input", () => {
    expect(() => affordability({ emiPaise: 1.5, monthlyLeftoverPaise: 100 })).toThrow(RangeError);
    expect(() => affordability({ emiPaise: 1, monthlyLeftoverPaise: 100, maxShare: 0 })).toThrow(RangeError);
  });
});