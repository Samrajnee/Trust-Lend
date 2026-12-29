import { addMonthsClamped } from "./dates";

export interface ScheduleRow {
  installmentNo: number;
  dueDate: string;
  emiPaise: number;
  interestPaise: number;
  principalPaise: number;
  balancePaise: number;
}

export interface LoanTerms {
  principalPaise: number;
  annualRatePercent: number;
  tenureMonths: number;
  firstDueDate: string;
}

export function checkLoan(principalPaise: number, annualRatePercent: number, tenureMonths: number): void {
  if (!Number.isSafeInteger(principalPaise) || principalPaise <= 0) throw new RangeError("principal must be a positive whole number of paise");
  if (!Number.isInteger(tenureMonths) || tenureMonths < 1 || tenureMonths > 360) throw new RangeError("tenure must be 1 to 360 months");
  if (!Number.isFinite(annualRatePercent) || annualRatePercent < 0 || annualRatePercent > 100) throw new RangeError("rate must be between 0 and 100 percent");
  if (principalPaise < tenureMonths) throw new RangeError("principal is too small for this tenure");
}

/** Monthly instalment in whole paise: P * r * (1+r)^n / ((1+r)^n - 1). With a zero rate, the principal is split evenly. */
export function calculateEmiPaise(principalPaise: number, annualRatePercent: number, tenureMonths: number): number {
  checkLoan(principalPaise, annualRatePercent, tenureMonths);
  const r = annualRatePercent / 12 / 100;
  if (r === 0) return Math.round(principalPaise / tenureMonths);
  const growth = Math.pow(1 + r, tenureMonths);
  return Math.round((principalPaise * r * growth) / (growth - 1));
}

/** Equal-instalment schedule. The last row clears whatever balance is left, so the loan ends at exactly 0. */
export function buildSchedule(terms: LoanTerms): ScheduleRow[] {
  const { principalPaise, annualRatePercent, tenureMonths, firstDueDate } = terms;
  const emi = calculateEmiPaise(principalPaise, annualRatePercent, tenureMonths);
  const r = annualRatePercent / 12 / 100;
  const rows: ScheduleRow[] = [];
  let balance = principalPaise;
  for (let i = 1; i <= tenureMonths; i++) {
    const interest = Math.round(balance * r);
    let principal = i === tenureMonths ? balance : emi - interest;
    if (principal > balance) principal = balance;
    balance -= principal;
    rows.push({
      installmentNo: i,
      dueDate: addMonthsClamped(firstDueDate, i - 1),
      emiPaise: principal + interest,
      interestPaise: interest,
      principalPaise: principal,
      balancePaise: balance,
    });
  }
  return rows;
}