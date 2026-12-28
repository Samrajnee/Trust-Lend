import type pg from "pg";
import type { Consent, ConsentRepo, Purpose } from "./types";

interface Row {
  id: string;
  user_id: string;
  purpose: Purpose;
  account_id: string | null;
  aa_handle: string | null;
  duration_days: number;
  from_date: string | null;
  to_date: string | null;
  created_at: Date;
  expires_at: Date;
  revoked_at: Date | null;
}

const COLS =
  "id, user_id, purpose, account_id, aa_handle, duration_days, from_date::text AS from_date, to_date::text AS to_date, created_at, expires_at, revoked_at";

const toConsent = (r: Row): Consent => ({
  id: r.id,
  userId: r.user_id,
  purpose: r.purpose,
  accountId: r.account_id,
  aaHandle: r.aa_handle,
  durationDays: r.duration_days,
  fromDate: r.from_date,
  toDate: r.to_date,
  createdAt: r.created_at.toISOString(),
  expiresAt: r.expires_at.toISOString(),
  revokedAt: r.revoked_at ? r.revoked_at.toISOString() : null,
});

export function createPgConsentRepo(pool: pg.Pool): ConsentRepo {
  return {
    async create(c) {
      await pool.query(
        `INSERT INTO consents (id, user_id, purpose, account_id, aa_handle, duration_days, from_date, to_date, created_at, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
        [c.id, c.userId, c.purpose, c.accountId, c.aaHandle, c.durationDays, c.fromDate, c.toDate, c.createdAt, c.expiresAt],
      );
    },
    async findById(id) {
      const r = await pool.query<Row>(`SELECT ${COLS} FROM consents WHERE id = $1`, [id]);
      return r.rows[0] ? toConsent(r.rows[0]) : null;
    },
    async listByUser(userId) {
      const r = await pool.query<Row>(`SELECT ${COLS} FROM consents WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100`, [userId]);
      return r.rows.map(toConsent);
    },
    async markRevoked(id, at) {
      await pool.query("UPDATE consents SET revoked_at = $2 WHERE id = $1 AND revoked_at IS NULL", [id, at]);
    },
  };
}