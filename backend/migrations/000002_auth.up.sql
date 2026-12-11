CREATE TABLE staff_token (
  token_hash bytea PRIMARY KEY,
  staff_id   integer NOT NULL REFERENCES staff ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX ON staff_token (staff_id);
