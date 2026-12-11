ALTER TABLE enrollment
  ADD COLUMN enrolled_on date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Colombo')::date),
  ADD COLUMN left_on date CHECK (left_on >= enrolled_on);

-- A fee change adds a row, so earlier months keep their old price.
CREATE TABLE course_fee (
  course_id           integer NOT NULL REFERENCES course,
  from_month          date    NOT NULL CHECK (extract(day FROM from_month) = 1),
  monthly_fee_cents   bigint  NOT NULL CHECK (monthly_fee_cents >= 0),
  admission_fee_cents bigint  NOT NULL CHECK (admission_fee_cents >= 0),
  PRIMARY KEY (course_id, from_month)
);

CREATE TABLE payment (
  payment_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_id   bigint  NOT NULL,
  course_id    integer NOT NULL,
  kind         text    NOT NULL CHECK (kind IN ('admission','monthly')),
  fee_month    date,
  amount_cents bigint  NOT NULL CHECK (amount_cents > 0),
  paid_at      timestamptz NOT NULL DEFAULT now(),
  received_by  integer NOT NULL REFERENCES staff,
  FOREIGN KEY (student_id, course_id) REFERENCES enrollment,
  CHECK ((kind = 'monthly') = (fee_month IS NOT NULL))
);
CREATE INDEX ON payment (student_id, course_id);
