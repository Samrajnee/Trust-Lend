export type Purpose = "loan_scoring" | "listing_to_lenders";

export interface Consent {
  id: string;
  userId: string;
  purpose: Purpose;
  accountId: string | null;
  aaHandle: string | null;
  durationDays: number;
  fromDate: string | null;
  toDate: string | null;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
}

export type ConsentStatus = "ACTIVE" | "EXPIRED" | "REVOKED";

/** Status is worked out from the dates, so there is no background job and no stale value. */
export function statusOf(c: Consent, now: Date): ConsentStatus {
  if (c.revokedAt) return "REVOKED";
  if (now.getTime() >= Date.parse(c.expiresAt)) return "EXPIRED";
  return "ACTIVE";
}

export interface ConsentRepo {
  create(consent: Consent): Promise<void>;
  findById(id: string): Promise<Consent | null>;
  listByUser(userId: string): Promise<Consent[]>;
  markRevoked(id: string, at: string): Promise<void>;
}

export interface SimGateway {
  createConsent(
    input: { accountId: string; purpose: string; fromDate: string; toDate: string; expiresAt: string },
    correlationId: string,
    userId: string,
  ): Promise<{ consentHandle: string }>;
  approve(handle: string, correlationId: string, userId: string): Promise<void>;
  revoke(handle: string, correlationId: string, userId: string): Promise<void>;
  getData(handle: string, correlationId: string, userId: string): Promise<{ transactions: unknown[] }>;
}