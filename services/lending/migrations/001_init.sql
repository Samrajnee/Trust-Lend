CREATE TABLE IF NOT EXISTS applications (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  consent_id uuid NOT NULL,
  amount_paise bigint NOT NULL CHECK (amount_paise > 0),
  tenure_months integer NOT NULL CHECK (tenure_months BETWEEN 1 AND 360),
  plan_type text NOT NULL CHECK (plan_type IN ('equal', 'income_cycle')),
  status text NOT NULL CHECK (status IN ('PENDING_OFFICER', 'APPROVED', 'REJECTED')),
  assessment jsonb NOT NULL,
  decided_by uuid,
  decision_reason text,
  decided_at timestamptz,
  created_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS applications_user_idx ON applications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS applications_status_idx ON applications (status, created_at);