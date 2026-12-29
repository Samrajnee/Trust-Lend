import type { ScheduleRow } from "@trustlend/finance";

export type Band = "low" | "medium" | "high";
export type PlanType = "equal" | "income_cycle";
export type ApplicationStatus = "PENDING_OFFICER" | "APPROVED" | "REJECTED";

export interface Txn {
  date: string;
  amountPaise: number;
  balancePaise: number;
  category: string;
}
export interface FeaturesResult {
  avgMonthlyIncomePaise: number;
  incomeStability: number;
  surplusRatio: number;
  lowBalanceDays: number;
}
export interface Reason {
  feature: string;
  direction: "up" | "down";
  impact: number;
}
export interface ScoreResult {
  score: number;
  riskBand: Band;
  confidence: number;
  reasons: Reason[];
  needsReview?: boolean;
}
export interface PlanResult {
  affordable: boolean;
  worstShareOfLeftover: number | null;
  totalPayablePaise: number;
  schedule: ScheduleRow[];
}
export interface Assessment {
  features: FeaturesResult;
  score: ScoreResult;
  annualRatePercent: number;
  monthlyLeftoverPaise: number;
  maxAffordableAmountPaise: number;
  plans: Record<PlanType, PlanResult>;
}

export interface Application {
  id: string;
  userId: string;
  consentId: string;
  amountPaise: number;
  tenureMonths: number;
  planType: PlanType;
  status: ApplicationStatus;
  assessment: Assessment;
  decidedBy: string | null;
  decisionReason: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface ApplicationRepo {
  create(application: Application): Promise<void>;
  findById(id: string): Promise<Application | null>;
  listByUser(userId: string): Promise<Application[]>;
  listByStatus(status: ApplicationStatus): Promise<Application[]>;
  /** Decides only if the application is still waiting for an officer. Returns null otherwise. */
  decide(id: string, status: "APPROVED" | "REJECTED", officerId: string, reason: string, at: string): Promise<Application | null>;
}

export interface ConsentGateway {
  statement(consentId: string, correlationId: string, userId: string): Promise<{ userId: string; transactions: Txn[] }>;
}

export interface ScoringGateway {
  features(transactions: Txn[], correlationId: string, userId: string): Promise<FeaturesResult>;
  score(applicantId: string, features: FeaturesResult, correlationId: string, userId: string): Promise<ScoreResult>;
}