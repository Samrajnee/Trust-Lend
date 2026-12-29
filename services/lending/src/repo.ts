import type pg from "pg";
import type { Application, ApplicationRepo, ApplicationStatus, Assessment, PlanType } from "./types";

interface Row {
  id: string;
  user_id: string;
  consent_id: string;
  amount_paise: string;
  tenure_months: number;
  plan_type: PlanType;
  status: ApplicationStatus;
  assessment: Assessment;
  decided_by: string | null;
  decision_reason: string | null;
  decided_at: Date | null;
  created_at: Date;
}

const toApplication = (r: Row): Application => ({
  id: r.id,
  userId: r.user_id,
  consentId: r.consent_id,
  amountPaise: Number(r.amount_paise),
  tenureMonths: r.tenure_months,
  planType: r.plan_type,
  status: r.status,
  assessment: r.assessment,
  decidedBy: r.decided_by,
  decisionReason: r.decision_reason,
  decidedAt: r.decided_at ? r.decided_at.toISOString() : null,
  createdAt: r.created_at.toISOString(),
});

export function createPgApplicationRepo(pool: pg.Pool): ApplicationRepo {
  return {
    async create(a) {
      await pool.query(
        `INSERT INTO applications (id, user_id, consent_id, amount_paise, tenure_months, plan_type, status, assessment, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9)`,
        [a.id, a.userId, a.consentId, a.amountPaise, a.tenureMonths, a.planType, a.status, JSON.stringify(a.assessment), a.createdAt],
      );
    },
    async findById(id) {
      const r = await pool.query<Row>("SELECT * FROM applications WHERE id = $1", [id]);
      return r.rows[0] ? toApplication(r.rows[0]) : null;
    },
    async listByUser(userId) {
      const r = await pool.query<Row>("SELECT * FROM applications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100", [userId]);
      return r.rows.map(toApplication);
    },
    async listByStatus(status) {
      const r = await pool.query<Row>("SELECT * FROM applications WHERE status = $1 ORDER BY created_at ASC LIMIT 200", [status]);
      return r.rows.map(toApplication);
    },
    async decide(id, status, officerId, reason, at) {
      const r = await pool.query<Row>(
        `UPDATE applications SET status = $2, decided_by = $3, decision_reason = $4, decided_at = $5
         WHERE id = $1 AND status = 'PENDING_OFFICER' RETURNING *`,
        [id, status, officerId, reason, at],
      );
      return r.rows[0] ? toApplication(r.rows[0]) : null;
    },
  };
}