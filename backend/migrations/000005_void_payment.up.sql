ALTER TABLE payment
  ADD COLUMN voided_at   timestamptz,
  ADD COLUMN voided_by   integer REFERENCES staff,
  ADD COLUMN void_reason text,
  ADD CHECK ((voided_at IS NULL) = (voided_by IS NULL) AND (voided_at IS NULL) = (void_reason IS NULL));
