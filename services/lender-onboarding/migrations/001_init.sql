CREATE TABLE IF NOT EXISTS organisations (
  id uuid PRIMARY KEY,
  name text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('bank', 'institution', 'individual')),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'VERIFIED', 'REJECTED')),
  owner_user_id uuid NOT NULL UNIQUE,
  declarations_accepted_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL,
  decided_at timestamptz,
  decided_by uuid,
  decision_reason text
);
CREATE INDEX IF NOT EXISTS organisations_status_idx ON organisations (status, created_at);
