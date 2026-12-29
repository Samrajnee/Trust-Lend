/**
 * Splits a total among weights in whole paise using the largest-remainder method, so the parts add up to
 * the total exactly. Weights are whole numbers (for example each lender's committed paise).
 * Ties go to the earlier entry.
 */
export function splitPaise(totalPaise: number, weights: number[]): number[] {
  if (!Number.isSafeInteger(totalPaise) || totalPaise < 0) throw new RangeError("total must be a non-negative whole number of paise");
  if (weights.length === 0 || !weights.every((w) => Number.isSafeInteger(w) && w >= 0)) {
    throw new RangeError("weights must be non-negative whole numbers");
  }
  const sum = weights.reduce((a, w) => a + BigInt(w), 0n);
  if (sum === 0n) throw new RangeError("weights must not all be zero");
  const total = BigInt(totalPaise);
  const parts = weights.map((w, i) => {
    const num = total * BigInt(w);
    return { i, floor: num / sum, rem: num % sum };
  });
  let left = total - parts.reduce((a, p) => a + p.floor, 0n);
  const order = [...parts].sort((a, b) => (a.rem === b.rem ? a.i - b.i : a.rem > b.rem ? -1 : 1));
  const out = parts.map((p) => p.floor);
  for (let j = 0; left > 0n; j++, left--) out[order[j].i] += 1n;
  return out.map(Number);
}