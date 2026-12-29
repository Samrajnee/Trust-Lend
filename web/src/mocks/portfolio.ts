export type CommitmentStatus = "Held" | "Funded" | "Repaying";

export interface Commitment {
  id: string;
  listing: string;
  amountPaise: number;
  status: CommitmentStatus;
}

export interface Repayment {
  id: string;
  listing: string;
  date: string; // ISO date
  amountPaise: number;
}

export const initialBalancePaise = 2_500_000; // Rs 25,000

export const commitments: Commitment[] = [
  { id: "c-0001", listing: "Low risk, 6 months", amountPaise: 1_000_000, status: "Repaying" },
  { id: "c-0002", listing: "Medium risk, 9 months", amountPaise: 500_000, status: "Funded" },
  { id: "c-0003", listing: "Low risk, 12 months", amountPaise: 750_000, status: "Held" },
  { id: "c-0004", listing: "High risk, 3 months", amountPaise: 250_000, status: "Held" },
];

export const repayments: Repayment[] = [
  { id: "r-0001", listing: "Low risk, 6 months", date: "2026-06-10", amountPaise: 175_000 },
  { id: "r-0002", listing: "Low risk, 6 months", date: "2026-07-10", amountPaise: 175_000 },
  { id: "r-0003", listing: "Low risk, 6 months", date: "2026-08-10", amountPaise: 175_000 },
];