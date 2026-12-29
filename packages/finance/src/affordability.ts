export interface AffordabilityResult {
  affordable: boolean;
  /** The largest instalment allowed: maxShare of the monthly leftover cash. */
  maxEmiPaise: number;
  /** Instalment divided by leftover cash, or null when there is no leftover cash. */
  shareOfLeftover: number | null;
}

export function affordability(input: { emiPaise: number; monthlyLeftoverPaise: number; maxShare?: number }): AffordabilityResult {
  const { emiPaise, monthlyLeftoverPaise } = input;
  const maxShare = input.maxShare ?? 0.4;
  if (!Number.isSafeInteger(emiPaise) || emiPaise < 0) throw new RangeError("emi must be a non-negative whole number of paise");
  if (!Number.isSafeInteger(monthlyLeftoverPaise)) throw new RangeError("leftover must be a whole number of paise");
  if (!(maxShare > 0 && maxShare <= 1)) throw new RangeError("maxShare must be above 0 and at most 1");
  const maxEmiPaise = monthlyLeftoverPaise > 0 ? Math.floor(monthlyLeftoverPaise * maxShare) : 0;
  return {
    affordable: emiPaise <= maxEmiPaise,
    maxEmiPaise,
    shareOfLeftover: monthlyLeftoverPaise > 0 ? emiPaise / monthlyLeftoverPaise : null,
  };
}