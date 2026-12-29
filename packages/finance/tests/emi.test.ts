import { describe, expect, it } from "vitest";
import { addMonthsClamped, buildSchedule, calculateEmiPaise } from "../src";

const LAKH = 10_000_000; // Rs 1,00,000 in paise

describe("calculateEmiPaise", () => {
  it("gives Rs 8,884.88 for Rs 1,00,000 at 12% over 12 months", () => {
    expect(calculateEmiPaise(LAKH, 12, 12)).toBe(888_488);
  });
  it("splits evenly at a zero rate", () => {
    expect(calculateEmiPaise(12_000_000, 0, 12)).toBe(1_000_000);
  });
  it("rejects invalid input", () => {
    expect(() => calculateEmiPaise(0, 12, 12)).toThrow(RangeError);
    expect(() => calculateEmiPaise(-5, 12, 12)).toThrow(RangeError);
    expect(() => calculateEmiPaise(100.5, 12, 12)).toThrow(RangeError);
    expect(() => calculateEmiPaise(LAKH, 12, 0)).toThrow(RangeError);
    expect(() => calculateEmiPaise(LAKH, -1, 12)).toThrow(RangeError);
    expect(() => calculateEmiPaise(5, 12, 12)).toThrow(RangeError);
  });
});

describe("buildSchedule", () => {
  const rows = buildSchedule({ principalPaise: LAKH, annualRatePercent: 12, tenureMonths: 12, firstDueDate: "2027-02-05" });

  it("has the right first row", () => {
    expect(rows).toHaveLength(12);
    expect(rows[0]).toEqual({
      installmentNo: 1,
      dueDate: "2027-02-05",
      emiPaise: 888_488,
      interestPaise: 100_000,
      principalPaise: 788_488,
      balancePaise: 9_211_512,
    });
  });
  it("repays exactly the loan and ends at zero", () => {
    expect(rows.reduce((a, r) => a + r.principalPaise, 0)).toBe(LAKH);
    expect(rows.at(-1)?.balancePaise).toBe(0);
  });
  it("uses only whole paise", () => {
    for (const r of rows) {
      for (const v of [r.emiPaise, r.interestPaise, r.principalPaise, r.balancePaise]) expect(Number.isInteger(v)).toBe(true);
    }
  });
  it("keeps the last instalment close to the others", () => {
    expect(Math.abs(rows.at(-1)!.emiPaise - 888_488)).toBeLessThan(100);
  });
  it("works with a zero rate", () => {
    const zero = buildSchedule({ principalPaise: 1_200_000, annualRatePercent: 0, tenureMonths: 12, firstDueDate: "2027-01-10" });
    expect(zero.every((r) => r.interestPaise === 0)).toBe(true);
    expect(zero.at(-1)?.balancePaise).toBe(0);
  });
});

describe("addMonthsClamped", () => {
  it("clamps to the end of a short month without drifting", () => {
    expect(addMonthsClamped("2027-01-31", 0)).toBe("2027-01-31");
    expect(addMonthsClamped("2027-01-31", 1)).toBe("2027-02-28");
    expect(addMonthsClamped("2027-01-31", 2)).toBe("2027-03-31");
    expect(addMonthsClamped("2028-01-31", 1)).toBe("2028-02-29");
  });
  it("rolls over the year", () => {
    expect(addMonthsClamped("2026-11-15", 3)).toBe("2027-02-15");
  });
  it("rejects bad dates", () => {
    expect(() => addMonthsClamped("2027-02-30", 1)).toThrow(RangeError);
    expect(() => addMonthsClamped("27-02-01", 1)).toThrow(RangeError);
  });
});