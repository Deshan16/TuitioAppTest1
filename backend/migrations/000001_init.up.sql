CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE teacher (
  teacher_id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  teacher_name text NOT NULL CHECK (btrim(teacher_name) <> '')
);
CREATE TABLE teacher_mobile_number (
  teacher_id    integer NOT NULL REFERENCES teacher ON DELETE CASCADE,
  mobile_number text    NOT NULL,
  PRIMARY KEY (teacher_id, mobile_number)
);
CREATE TABLE subject (
  subject_id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject_name text NOT NULL UNIQUE
);
CREATE TABLE grade (
  grade_id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  grade_name text NOT NULL UNIQUE
);
CREATE TABLE class_room (
  class_room_id   integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  class_room_name text NOT NULL UNIQUE
);
CREATE TABLE staff (
  staff_id      integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  username      text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role          text NOT NULL CHECK (role IN ('admin','front_desk','teacher')),
  teacher_id    integer UNIQUE REFERENCES teacher,
  CHECK ((role = 'teacher') = (teacher_id IS NOT NULL))
);
CREATE TABLE course (
  course_id     integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subject_id    integer  NOT NULL REFERENCES subject,
  grade_id      integer  NOT NULL REFERENCES grade,
  teacher_id    integer  NOT NULL REFERENCES teacher,
  class_room_id integer  NOT NULL REFERENCES class_room,
  start_time    time     NOT NULL,
  duration      smallint NOT NULL CHECK (duration BETWEEN 1 AND 720), -- minutes
  weekday       smallint NOT NULL CHECK (weekday BETWEEN 1 AND 7),    -- 1 = Monday
  is_active     boolean  NOT NULL DEFAULT true,
  EXCLUDE USING gist (class_room_id WITH =, weekday WITH =,
    int4range((extract(hour FROM start_time)*60 + extract(minute FROM start_time))::int,
              (extract(hour FROM start_time)*60 + extract(minute FROM start_time))::int + duration) WITH &&)
    WHERE (is_active),
  EXCLUDE USING gist (teacher_id WITH =, weekday WITH =,
    int4range((extract(hour FROM start_time)*60 + extract(minute FROM start_time))::int,
              (extract(hour FROM start_time)*60 + extract(minute FROM start_time))::int + duration) WITH &&)
    WHERE (is_active)
);
CREATE TABLE student (
  student_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  student_name text    NOT NULL CHECK (btrim(student_name) <> ''),
  grade_id     integer NOT NULL REFERENCES grade
);
CREATE TABLE student_mobile_number (
  student_id    bigint NOT NULL REFERENCES student ON DELETE CASCADE,
  mobile_number text   NOT NULL,
  PRIMARY KEY (student_id, mobile_number)
);
CREATE TABLE enrollment (
  student_id bigint  NOT NULL REFERENCES student,
  course_id  integer NOT NULL REFERENCES course,
  PRIMARY KEY (student_id, course_id)
);
CREATE TABLE session (
  session_id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  course_id         integer NOT NULL REFERENCES course,
  class_room_id     integer NOT NULL REFERENCES class_room,
  session_date      date NOT NULL,
  start_time        time NOT NULL,
  end_time          time NOT NULL,
  actual_start_time timestamptz,
  actual_end_time   timestamptz,
  status            text NOT NULL DEFAULT 'scheduled'
                    CHECK (status IN ('scheduled','ongoing','completed','cancelled')),
  note              text,
  CHECK (end_time > start_time),
  UNIQUE (course_id, session_date),
  EXCLUDE USING gist (class_room_id WITH =,
    tsrange(session_date + start_time, session_date + end_time) WITH &&)
    WHERE (status <> 'cancelled')
);
CREATE TABLE attendance (
  student_id bigint NOT NULL REFERENCES student,
  session_id bigint NOT NULL REFERENCES session,
  marked_at  timestamptz NOT NULL DEFAULT now(),
  marked_by  integer NOT NULL REFERENCES staff,
  status     text NOT NULL CHECK (status IN ('present','absent','late')),
  PRIMARY KEY (student_id, session_id)
);
CREATE INDEX ON student (grade_id);
CREATE INDEX ON enrollment (course_id);
CREATE INDEX ON attendance (session_id);
