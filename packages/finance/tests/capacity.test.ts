import { describe, expect, it } from "vitest";
import { calculateEmiPaise, maxPrincipalPaise } from "../src";

describe("maxPrincipalPaise", () => {
  it("inverts the EMI formula to within a couple of rupees", () => {
    const emi = calculateEmiPaise(10_000_000, 12, 12);
    expect(Math.abs(maxPrincipalPaise(emi, 12, 12) - 10_000_000)).toBeLessThan(200);
  });
  it("is the instalment times the months at a zero rate", () => {
    expect(maxPrincipalPaise(100_000, 0, 12)).toBe(1_200_000);
  });
  it("is zero when nothing can be paid", () => {
    expect(maxPrincipalPaise(0, 16, 12)).toBe(0);
  });
  it("rejects bad input", () => {
    expect(() => maxPrincipalPaise(-1, 12, 12)).toThrow(RangeError);
    expect(() => maxPrincipalPaise(1000, 12, 0)).toThrow(RangeError);
    expect(() => maxPrincipalPaise(1000, 101, 12)).toThrow(RangeError);
  });
});