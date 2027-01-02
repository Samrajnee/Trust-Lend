export type OrgKind = "bank" | "institution" | "individual";
export type OrgStatus = "PENDING" | "VERIFIED" | "REJECTED";

export interface Organisation {
  id: string;
  name: string;
  kind: OrgKind;
  status: OrgStatus;
  ownerUserId: string;
  declarationsAcceptedAt: string;
  createdAt: string;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionReason: string | null;
}

export interface OnboardingRepo {
  /** Saves the organisation. Throws 409 if the owner already has one. */
  createOrganisation(org: Organisation): Promise<void>;
  findOrganisation(id: string): Promise<Organisation | null>;
  findByOwner(userId: string): Promise<Organisation | null>;
  listByStatus(status: OrgStatus, limit: number): Promise<Organisation[]>;
  /** Only works while the organisation is PENDING. Returns false when it was not. */
  decide(id: string, status: "VERIFIED" | "REJECTED", decidedBy: string, reason: string, at: string): Promise<boolean>;
}
