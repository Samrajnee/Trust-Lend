import { apiFetch } from "./api";
import type { Reason } from "@/components/loan/ReasonList";
import type { IncomeBand, PlanMonth } from "@/mocks/plan";

export type Band = "low" | "medium" | "high";
export type PlanType = "equal" | "income_cycle";
export type ApplicationStatus = "PENDING_OFFICER" | "APPROVED" | "REJECTED";
export type ConsentStatus = "ACTIVE" | "EXPIRED" | "REVOKED";

export interface Consent {
  id: string;
  purpose: "loan_scoring" | "listing_to_lenders";
  status: ConsentStatus;
  durationDays: number;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export interface ScheduleRow {
  installmentNo: number;
  dueDate: string;
  emiPaise: number;
  interestPaise: number;
  principalPaise: number;
  balancePaise: number;
}

export interface PlanResult {
  affordable: boolean;
  worstShareOfLeftover: number | null;
  totalPayablePaise: number;
  schedule: ScheduleRow[];
}

export interface ScoreReason {
  feature: string;
  direction: "up" | "down";
  impact: number;
}

export interface Assessment {
  features: {
    avgMonthlyIncomePaise: number;
    incomeStability: number;
    surplusRatio: number;
    lowBalanceDays: number;
  };
  score: {
    applicantId: string;
    score: number;
    riskBand: Band;
    confidence: number;
    reasons: ScoreReason[];
  };
  annualRatePercent: number;
  monthlyLeftoverPaise: number;
  maxAffordableAmountPaise: number;
  plans: Record<PlanType, PlanResult>;
}

export interface Quote {
  amountPaise: number;
  tenureMonths: number;
  assessment: Assessment;
}

export interface Application {
  id: string;
  status: ApplicationStatus;
  amountPaise: number;
  tenureMonths: number;
  planType: PlanType;
  assessment: Assessment;
  decision: { reason: string; decidedAt: string } | null;
  createdAt: string;
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
}

export async function getConsents(): Promise<Consent[]> {
  const res = await apiFetch<{ consents: Consent[] }>("/api/consent/consents");
  return res.consents;
}

export async function getApplications(): Promise<Application[]> {
  const res = await apiFetch<{ applications: Application[] }>("/api/lending/applications");
  return res.applications;
}

/** The newest consent for loan scoring that is still active. The service works out the status from the dates. */
export function activeLoanConsent(consents: Consent[]): Consent | null {
  const active = consents
    .filter((c) => c.purpose === "loan_scoring" && c.status === "ACTIVE")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return active[0] ?? null;
}

export function latestApplication(applications: Application[]): Application | null {
  const sorted = [...applications].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return sorted[0] ?? null;
}

const REASON_TEXT: Record<string, { up: string; down: string }> = {
  incomeStability: {
    up: "Steady monthly income helped your score",
    down: "Uneven monthly income lowered your score",
  },
  lowBalanceDays: {
    up: "Few low-balance days helped your score",
    down: "A few low-balance days lowered your score",
  },
  surplusRatio: {
    up: "Keeping a good share of your income after spending helped your score",
    down: "Keeping only a small share of your income after spending lowered your score",
  },
  avgMonthlyIncomePaise: {
    up: "Your average monthly income helped your score",
    down: "Your average monthly income lowered your score",
  },
};

export function reasonText(reason: ScoreReason): string {
  const known = REASON_TEXT[reason.feature];
  if (known) return known[reason.direction];
  return `${reason.feature} ${reason.direction === "up" ? "raised" : "lowered"} your score`;
}

export function toReasons(reasons: ScoreReason[]): Reason[] {
  return reasons.map((r) => ({ text: reasonText(r), direction: r.direction }));
}

const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthLabel(dueDate: string): string {
  const [year, month] = dueDate.split("-");
  return `${MONTH_NAMES[Number(month) - 1] ?? month} ${year}`;
}

/** Turns a repayment schedule into chart rows. A month is Lean or Peak when its instalment is 15% below or above the average. */
export function toPlanMonths(schedule: ScheduleRow[]): PlanMonth[] {
  if (schedule.length === 0) return [];
  const average = schedule.reduce((sum, row) => sum + row.emiPaise, 0) / schedule.length;
  return schedule.map((row) => {
    const ratio = average > 0 ? row.emiPaise / average : 1;
    const band: IncomeBand = ratio < 0.85 ? "Lean" : ratio > 1.15 ? "Peak" : "Normal";
    return { month: row.dueDate.slice(0, 7), label: monthLabel(row.dueDate), band, instalmentPaise: row.emiPaise };
  });
}
