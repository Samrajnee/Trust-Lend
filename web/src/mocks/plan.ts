export type IncomeBand = "Lean" | "Normal" | "Peak";

export interface PlanMonth {
  month: string; // YYYY-MM
  label: string; // shown in the table
  band: IncomeBand;
  instalmentPaise: number;
}

export const loanPrincipalPaise = 6_000_000; // Rs 60,000
export const monthlyLeftoverPaise = 1_000_000; // Rs 10,000 of cash left after living costs

const LEAN = 350_000;
const NORMAL = 550_000;
const PEAK = 750_000;

export const planMonths: PlanMonth[] = [
  { month: "2026-07", label: "Jul 2026", band: "Lean", instalmentPaise: LEAN },
  { month: "2026-08", label: "Aug 2026", band: "Lean", instalmentPaise: LEAN },
  { month: "2026-09", label: "Sep 2026", band: "Normal", instalmentPaise: NORMAL },
  { month: "2026-10", label: "Oct 2026", band: "Peak", instalmentPaise: PEAK },
  { month: "2026-11", label: "Nov 2026", band: "Peak", instalmentPaise: PEAK },
  { month: "2026-12", label: "Dec 2026", band: "Peak", instalmentPaise: PEAK },
  { month: "2027-01", label: "Jan 2027", band: "Normal", instalmentPaise: NORMAL },
  { month: "2027-02", label: "Feb 2027", band: "Normal", instalmentPaise: NORMAL },
  { month: "2027-03", label: "Mar 2027", band: "Normal", instalmentPaise: NORMAL },
  { month: "2027-04", label: "Apr 2027", band: "Normal", instalmentPaise: NORMAL },
  { month: "2027-05", label: "May 2027", band: "Lean", instalmentPaise: LEAN },
  { month: "2027-06", label: "Jun 2027", band: "Normal", instalmentPaise: NORMAL },
];