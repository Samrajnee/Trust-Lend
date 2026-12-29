/**
 * The largest loan whose monthly instalment stays within emiCapPaise. This is the EMI formula turned around:
 * P = EMI * ((1+r)^n - 1) / (r * (1+r)^n). With a zero rate it is EMI times the months.
 */
export function maxPrincipalPaise(emiCapPaise: number, annualRatePercent: number, tenureMonths: number): number {
  if (!Number.isSafeInteger(emiCapPaise) || emiCapPaise < 0) throw new RangeError("emi cap must be a non-negative whole number of paise");
  if (!Number.isInteger(tenureMonths) || tenureMonths < 1 || tenureMonths > 360) throw new RangeError("tenure must be 1 to 360 months");
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0 || annualRatePercent > 100) throw new RangeError("rate must be between 0 and 100 percent");
  if (emiCapPaise === 0) return 0;
  const r = annualRatePercent / 12 / 100;
  if (r === 0) return emiCapPaise * tenureMonths;
  const growth = Math.pow(1 + r, tenureMonths);
  return Math.floor((emiCapPaise * (growth - 1)) / (r * growth));
}