import type { Listing } from "@/components/lender/ListingCard";

// Money is integer paise. Rates are basis points a year (1050 = 10.5%).
export const listings: Listing[] = [
  {
    id: "b1f3c5d2-8a41-4e7b-9c0d-2f6a1e3b7a01",
    band: "low",
    amountPaise: 12_000_000,
    tenureMonths: 12,
    rateBps: 1050,
    fundedPaise: 7_800_000,
    reasons: ["Steady monthly income", "Few low-balance days", "Fits your low risk choice"],
  },
  {
    id: "c2a4d6e3-9b52-4f8c-8d1e-3a7b2f4c8b02",
    band: "low",
    amountPaise: 6_000_000,
    tenureMonths: 6,
    rateBps: 950,
    fundedPaise: 1_500_000,
    reasons: ["Short tenure", "Steady monthly income"],
  },
  {
    id: "d3b5e7f4-0c63-4a9d-9e2f-4b8c3a5d9c03",
    band: "medium",
    amountPaise: 9_000_000,
    tenureMonths: 12,
    rateBps: 1275,
    fundedPaise: 3_600_000,
    reasons: ["Income steady in most months", "Rate is within your range", "Mid-sized amount"],
  },
  {
    id: "e4c6f8a5-1d74-4bae-8f30-5c9d4b6eac04",
    band: "medium",
    amountPaise: 15_000_000,
    tenureMonths: 18,
    rateBps: 1350,
    fundedPaise: 9_000_000,
    reasons: ["Income rises in festival months", "Spread over 18 months"],
  },
  {
    id: "f5d7a9b6-2e85-4cbf-9041-6dae5c7fbd05",
    band: "high",
    amountPaise: 7_500_000,
    tenureMonths: 9,
    rateBps: 1800,
    fundedPaise: 750_000,
    reasons: ["Rate is above your minimum", "Short tenure", "Some low-balance days"],
  },
  {
    id: "a6e8bac7-3f96-4dc0-8152-7ebf6d80ce06",
    band: "high",
    amountPaise: 4_000_000,
    tenureMonths: 6,
    rateBps: 1950,
    fundedPaise: 3_900_000,
    reasons: ["Almost fully funded", "Rate is above your minimum"],
  },
];