import { AppError } from "@trustlend/common";
import type pg from "pg";
import type { OnboardingRepo, Organisation, OrgKind, OrgStatus } from "./types";

interface OrgRow {
  id: string;
  name: string;
  kind: OrgKind;
  status: OrgStatus;
  owner_user_id: string;
  declarations_accepted_at: Date;
  created_at: Date;
  decided_at: Date | null;
  decided_by: string | null;
  decision_reason: string | null;
}

const ORG_COLS =
  "id, name, kind, status, owner_user_id, declarations_accepted_at, created_at, decided_at, decided_by, decision_reason";
const UNIQUE_VIOLATION = "23505";
const isUnique = (e: unknown) => typeof e === "object" && e !== null && (e as { code?: string }).code === UNIQUE_VIOLATION;

const toOrg = (r: OrgRow): Organisation => ({
  id: r.id,
  name: r.name,
  kind: r.kind,
  status: r.status,
  ownerUserId: r.owner_user_id,
  declarationsAcceptedAt: r.declarations_accepted_at.toISOString(),
  createdAt: r.created_at.toISOString(),
  decidedAt: r.decided_at ? r.decided_at.toISOString() : null,
  decidedBy: r.decided_by,
  decisionReason: r.decision_reason,
});

export function createPgOnboardingRepo(pool: pg.Pool): OnboardingRepo {
  return {
    async createOrganisation(org: Organisation) {
      try {
        await pool.query(
          `INSERT INTO organisations (id, name, kind, status, owner_user_id, declarations_accepted_at, created_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [org.id, org.name, org.kind, org.status, org.ownerUserId, org.declarationsAcceptedAt, org.createdAt],
        );
      } catch (e) {
        if (isUnique(e)) throw new AppError(409, "CONFLICT", "You already have an organisation");
        throw e;
      }
    },
    async findOrganisation(id: string) {
      const r = await pool.query<OrgRow>(`SELECT ${ORG_COLS} FROM organisations WHERE id = $1`, [id]);
      return r.rows[0] ? toOrg(r.rows[0]) : null;
    },
    async findByOwner(userId: string) {
      const r = await pool.query<OrgRow>(`SELECT ${ORG_COLS} FROM organisations WHERE owner_user_id = $1`, [userId]);
      return r.rows[0] ? toOrg(r.rows[0]) : null;
    },
    async listByStatus(status: OrgStatus, limit: number) {
      const r = await pool.query<OrgRow>(
        `SELECT ${ORG_COLS} FROM organisations WHERE status = $1 ORDER BY created_at LIMIT $2`,
        [status, limit],
      );
      return r.rows.map(toOrg);
    },
    async decide(id, status, decidedBy, reason, at) {
      const r = await pool.query(
        `UPDATE organisations SET status = $2, decided_by = $3, decision_reason = $4, decided_at = $5
         WHERE id = $1 AND status = 'PENDING'`,
        [id, status, decidedBy, reason, at],
      );
      return (r.rowCount ?? 0) > 0;
    },
  };
}
