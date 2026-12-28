CREATE TABLE IF NOT EXISTS consents (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL,
  purpose text NOT NULL CHECK (purpose IN ('loan_scoring', 'listing_to_lenders')),
  account_id text,
  aa_handle text,
  duration_days integer NOT NULL CHECK (duration_days IN (7, 30, 90)),
  from_date date,
  to_date date,
  created_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);
CREATE INDEX IF NOT EXISTS consents_user_idx ON consents (user_id, created_at DESC);