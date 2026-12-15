-- Test data for DEVELOPMENT databases only. Do not run on real data.
-- Run:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f dev-seed.sql
-- Dates are relative to today (Sri Lanka time), so it can be run on any day.

DO $seed$
DECLARE
  today_lk    date := (now() AT TIME ZONE 'Asia/Colombo')::date;
  prev_month  date := date_trunc('month', (now() AT TIME ZONE 'Asia/Colombo') - interval '1 month')::date;
  start_month date := date_trunc('month', (now() AT TIME ZONE 'Asia/Colombo') - interval '3 months')::date;
  grade_names text[] := ARRAY['Grade 9', 'Grade 10', 'Grade 11', 'A/L Commerce'];
  student_names text[] := ARRAY[
    'Kasun Perera', 'Nethmi Silva', 'Dinesh Fernando', 'Sanduni Jayasinghe', 'Tharindu Bandara',
    'Hiruni Wickramasinghe', 'Supun Rathnayake', 'Ishara Gunawardena', 'Chamara Dissanayake',
    'Maleesha Karunaratne', 'Lahiru Senanayake', 'Thilini Abeysekara', 'Kavindu Herath',
    'Piumi Samarasinghe', 'Nuwan Jayawardena', 'Amaya Ranasinghe', 'Yasiru Wijesinghe',
    'Dilshan Mendis', 'Sachini Weerasinghe', 'Ravindu Amarasinghe', 'Oshadi Liyanage',
    'Ashen Gamage', 'Menaka Pathirana', 'Janith Kodithuwakku'];
  admin_id     int;
  first_course int;
  demo_course  int;
  demo_ts      timestamp;
  demo_start   time;
  seeded       bigint[] := '{}';
  sid          bigint;
  gid          int;
  rec          record;
  i            int;
BEGIN
  IF EXISTS (SELECT 1 FROM student WHERE student_name = student_names[1]) THEN
    RAISE EXCEPTION 'Test data is already loaded. Run dev-reset.sql first.';
  END IF;
  IF (SELECT count(*) FROM student) > 50 THEN
    RAISE EXCEPTION 'This database has many students. Refusing to add test data.';
  END IF;
  SELECT staff_id INTO admin_id FROM staff WHERE role = 'admin' AND is_active ORDER BY staff_id LIMIT 1;
  IF admin_id IS NULL THEN
    RAISE EXCEPTION 'Create an admin account first (go run ./cmd/createadmin).';
  END IF;

  -- Basics
  INSERT INTO grade (grade_name) SELECT unnest(grade_names) ON CONFLICT DO NOTHING;
  INSERT INTO subject (subject_name)
    VALUES ('Mathematics'), ('Science'), ('English'), ('Commerce'), ('ICT') ON CONFLICT DO NOTHING;
  INSERT INTO class_room (class_room_name)
    VALUES ('Hall A'), ('Hall B'), ('Hall C'), ('Hall D') ON CONFLICT DO NOTHING;
  INSERT INTO teacher (teacher_name)
    SELECT n FROM unnest(ARRAY['Nimal Perera', 'Kamani Silva', 'Ruwan Fernando',
                               'Dilini Jayawardena', 'Samanthi Wickramasinghe']) n
    WHERE NOT EXISTS (SELECT 1 FROM teacher t WHERE t.teacher_name = n);
  INSERT INTO teacher_mobile_number
    SELECT t.teacher_id, '0712300' || lpad(t.teacher_id::text, 3, '0')
    FROM teacher t
    WHERE t.teacher_name IN ('Nimal Perera', 'Kamani Silva', 'Ruwan Fernando',
                             'Dilini Jayawardena', 'Samanthi Wickramasinghe')
    ON CONFLICT DO NOTHING;

  -- Weekly classes. Several run at the same time in different halls with different teachers.
  SELECT coalesce(max(course_id), 0) INTO first_course FROM course;
  FOR rec IN SELECT * FROM (VALUES
    ('Mathematics', 'Grade 10',     'Nimal Perera',       'Hall A', 1, '15:30', 120),
    ('Science',     'Grade 10',     'Kamani Silva',       'Hall B', 1, '15:30', 120),
    ('Commerce',    'A/L Commerce', 'Ruwan Fernando',     'Hall A', 1, '18:00',  90),
    ('Mathematics', 'Grade 11',     'Nimal Perera',       'Hall A', 2, '15:30', 120),
    ('English',     'Grade 9',      'Dilini Jayawardena', 'Hall B', 2, '15:30', 120),
    ('ICT',         'Grade 10',     'Ruwan Fernando',     'Hall C', 3, '16:00',  90),
    ('Science',     'Grade 11',     'Kamani Silva',       'Hall B', 4, '15:30', 120),
    ('Mathematics', 'Grade 9',      'Nimal Perera',       'Hall A', 4, '16:00',  90),
    ('English',     'Grade 10',     'Dilini Jayawardena', 'Hall A', 5, '15:00', 120),
    ('Commerce',    'A/L Commerce', 'Ruwan Fernando',     'Hall B', 5, '15:30',  90),
    ('Mathematics', 'Grade 11',     'Nimal Perera',       'Hall B', 6, '08:00', 150),
    ('Science',     'Grade 9',      'Kamani Silva',       'Hall C', 6, '08:30', 120),
    ('Commerce',    'A/L Commerce', 'Ruwan Fernando',     'Hall B', 6, '13:00', 120),
    ('English',     'Grade 11',     'Dilini Jayawardena', 'Hall B', 7, '09:00', 120)
  ) AS v(subject, grade, teacher, room, weekday, start_at, minutes) LOOP
    BEGIN
      INSERT INTO course (subject_id, grade_id, teacher_id, class_room_id, start_time, duration, weekday)
      SELECT s.subject_id, g.grade_id, t.teacher_id, r.class_room_id,
             rec.start_at::time, rec.minutes, rec.weekday
      FROM subject s, grade g, teacher t, class_room r
      WHERE s.subject_name = rec.subject AND g.grade_name = rec.grade
        AND t.teacher_name = rec.teacher AND r.class_room_name = rec.room;
    EXCEPTION WHEN exclusion_violation THEN
      RAISE NOTICE 'Skipped a class that clashes with existing data: %', rec;
    END;
  END LOOP;

  -- A class today that starts in about 20 minutes, to try check-in and Start class.
  demo_ts := (now() AT TIME ZONE 'Asia/Colombo') + interval '20 minutes';
  IF demo_ts::date = today_lk AND extract(hour FROM demo_ts) < 22 THEN
    demo_start := (date_trunc('hour', demo_ts)
                   + ceil(extract(minute FROM demo_ts) / 5) * 5 * interval '1 minute')::time;
    BEGIN
      INSERT INTO course (subject_id, grade_id, teacher_id, class_room_id, start_time, duration, weekday)
      SELECT s.subject_id, g.grade_id, t.teacher_id, r.class_room_id, demo_start, 90,
             extract(isodow FROM today_lk)::int
      FROM subject s, grade g, teacher t, class_room r
      WHERE s.subject_name = 'Mathematics' AND g.grade_name = 'Grade 10'
        AND t.teacher_name = 'Samanthi Wickramasinghe' AND r.class_room_name = 'Hall D';
    EXCEPTION WHEN exclusion_violation THEN
      RAISE NOTICE 'Could not add the demo class for today.';
    END;
  END IF;
  SELECT course_id INTO demo_course FROM course
    WHERE course_id > first_course AND start_time = demo_start
      AND weekday = extract(isodow FROM today_lk) AND class_room_id =
        (SELECT class_room_id FROM class_room WHERE class_room_name = 'Hall D');

  -- Fees: set 3 months ago. Grade 10 Mathematics gets a price rise this month.
  INSERT INTO course_fee
    SELECT co.course_id, start_month,
           100 * CASE s.subject_name WHEN 'Mathematics' THEN 3000 WHEN 'Science' THEN 2800
                                     WHEN 'English' THEN 2500 WHEN 'Commerce' THEN 3500 ELSE 2500 END,
           100 * CASE s.subject_name WHEN 'ICT' THEN 500 ELSE 1000 END
    FROM course co JOIN subject s USING (subject_id)
    WHERE co.course_id > first_course
    ON CONFLICT DO NOTHING;
  INSERT INTO course_fee
    SELECT co.course_id, date_trunc('month', today_lk)::date, 350000, 100000
    FROM course co
    JOIN subject s USING (subject_id)
    JOIN grade g USING (grade_id)
    WHERE co.course_id > first_course AND s.subject_name = 'Mathematics' AND g.grade_name = 'Grade 10'
    ON CONFLICT DO NOTHING;

  -- Students, 6 in each grade. Every 3rd has a second (parent) number.
  FOR i IN 1..24 LOOP
    SELECT grade_id INTO gid FROM grade WHERE grade_name = grade_names[1 + (i - 1) % 4];
    INSERT INTO student (student_name, grade_id) VALUES (student_names[i], gid)
      RETURNING student_id INTO sid;
    seeded := seeded || sid;
    INSERT INTO student_mobile_number
      VALUES (sid, '07' || (1 + i % 8)::text || lpad((1234567 + i * 7919)::text, 7, '0'));
    IF i % 3 = 0 THEN
      INSERT INTO student_mobile_number
        VALUES (sid, '07' || (1 + (i + 3) % 8)::text || lpad((7654321 - i * 4421)::text, 7, '0'));
    END IF;
  END LOOP;

  -- Every student joins all classes of their grade. Students whose id divides by 7
  -- joined 6 days ago (admission fee due). The last student left 10 days ago.
  INSERT INTO enrollment (student_id, course_id, enrolled_on)
  SELECT st.student_id, co.course_id,
         CASE WHEN st.student_id % 7 = 0 THEN today_lk - 6 ELSE start_month END
  FROM student st JOIN course co ON co.grade_id = st.grade_id
  WHERE st.student_id = ANY (seeded) AND co.course_id > first_course AND co.is_active;
  UPDATE enrollment SET left_on = today_lk - 10 WHERE student_id = seeded[24];

  -- A class already cancelled for tomorrow (to see "Students to inform").
  INSERT INTO session (course_id, class_room_id, session_date, start_time, end_time, status, note)
  SELECT co.course_id, co.class_room_id, today_lk + 1, co.start_time,
         co.start_time + make_interval(mins => co.duration), 'cancelled', 'Teacher unavailable'
  FROM course co
  WHERE co.course_id > first_course AND co.course_id <> coalesce(demo_course, 0)
    AND co.weekday = extract(isodow FROM today_lk + 1)
  ORDER BY co.course_id LIMIT 1;

  -- Eight weeks of finished classes. Teachers start 5-10 minutes after the timetable.
  INSERT INTO session (course_id, class_room_id, session_date, start_time, end_time, status,
                       actual_start_time, actual_end_time)
  SELECT co.course_id, co.class_room_id, d::date, co.start_time,
         co.start_time + make_interval(mins => co.duration), 'completed',
         (d + co.start_time + make_interval(mins => 5 + (co.course_id + extract(day FROM d)::int) % 6))
           AT TIME ZONE 'Asia/Colombo',
         (d + co.start_time + make_interval(mins => co.duration - 5 + co.course_id % 11))
           AT TIME ZONE 'Asia/Colombo'
  FROM course co
  CROSS JOIN generate_series((today_lk - 56)::timestamp, (today_lk - 1)::timestamp, interval '1 day') d
  WHERE co.course_id > first_course AND co.course_id <> coalesce(demo_course, 0)
    AND co.is_active AND extract(isodow FROM d) = co.weekday
  ON CONFLICT DO NOTHING;

  -- Two of them were cancelled in the past.
  UPDATE session SET status = 'cancelled', note = 'Teacher unwell',
                     actual_start_time = NULL, actual_end_time = NULL
  WHERE session_id IN (SELECT session_id FROM session
                       WHERE course_id > first_course AND status = 'completed'
                         AND session_date BETWEEN today_lk - 30 AND today_lk - 8
                       ORDER BY session_date DESC LIMIT 2);

  -- Attendance. Most students attend well; students whose id divides by 6 rarely come,
  -- which gives half-fee and no-fee months. Some arrivals are late.
  INSERT INTO attendance (student_id, session_id, marked_at, marked_by, status)
  SELECT e.student_id, s.session_id, (s.session_date + s.start_time) AT TIME ZONE 'Asia/Colombo',
         admin_id,
         CASE WHEN (e.student_id % 6 = 0 AND x.h % 10 < 8)
                OR (e.student_id % 6 <> 0 AND x.h % 10 = 0) THEN 'absent'
              WHEN x.h % 10 = 1 THEN 'late'
              ELSE 'present' END
  FROM session s
  JOIN enrollment e ON e.course_id = s.course_id AND e.enrolled_on <= s.session_date
                   AND (e.left_on IS NULL OR e.left_on >= s.session_date)
  CROSS JOIN LATERAL (SELECT ((e.student_id * 31 + s.session_id * 17) % 97)::int AS h) x
  WHERE s.status = 'completed' AND s.course_id > first_course AND e.student_id = ANY (seeded);

  -- Admission fees: paid by everyone except the recent joiners.
  INSERT INTO payment (student_id, course_id, kind, amount_cents, paid_at, received_by)
  SELECT e.student_id, e.course_id, 'admission', f.fee,
         e.enrolled_on::timestamp AT TIME ZONE 'Asia/Colombo', admin_id
  FROM enrollment e
  CROSS JOIN LATERAL (SELECT admission_fee_cents AS fee FROM course_fee cf
                      WHERE cf.course_id = e.course_id AND cf.from_month <= e.enrolled_on
                      ORDER BY cf.from_month DESC LIMIT 1) f
  WHERE e.student_id = ANY (seeded) AND e.student_id % 7 <> 0 AND f.fee > 0;

  -- Last month's fees (same rule as the app): about 70% of students paid, the rest still owe.
  INSERT INTO payment (student_id, course_id, kind, fee_month, amount_cents, paid_at, received_by)
  SELECT q.student_id, q.course_id, 'monthly', prev_month, q.due,
         ((prev_month + 27)::timestamp + time '17:00') AT TIME ZONE 'Asia/Colombo', admin_id
  FROM (
    SELECT e.student_id, e.course_id,
           CASE WHEN n.cnt = 0 THEN 0 WHEN n.cnt <= 2 THEN f.fee / 2 ELSE f.fee END AS due
    FROM enrollment e
    CROSS JOIN LATERAL (SELECT count(*) AS cnt FROM attendance a JOIN session s USING (session_id)
                        WHERE a.student_id = e.student_id AND s.course_id = e.course_id
                          AND a.status <> 'absent' AND s.status <> 'cancelled'
                          AND s.session_date >= prev_month
                          AND s.session_date < prev_month + interval '1 month') n
    CROSS JOIN LATERAL (SELECT monthly_fee_cents AS fee FROM course_fee cf
                        WHERE cf.course_id = e.course_id AND cf.from_month <= prev_month
                        ORDER BY cf.from_month DESC LIMIT 1) f
    WHERE e.student_id = ANY (seeded) AND e.student_id % 10 < 7
  ) q
  WHERE q.due > 0;

  -- One of those payments was entered wrongly and cancelled.
  UPDATE payment SET voided_at = now(), voided_by = admin_id,
                     void_reason = 'Entered wrong amount (test data)'
  WHERE payment_id = (SELECT min(payment_id) FROM payment WHERE kind = 'monthly');

  -- A few admission payments taken today, so the daily report has rows.
  INSERT INTO payment (student_id, course_id, kind, amount_cents, received_by)
  SELECT e.student_id, e.course_id, 'admission', f.fee, admin_id
  FROM enrollment e
  CROSS JOIN LATERAL (SELECT admission_fee_cents AS fee FROM course_fee cf
                      WHERE cf.course_id = e.course_id AND cf.from_month <= e.enrolled_on
                      ORDER BY cf.from_month DESC LIMIT 1) f
  WHERE e.student_id = ANY (seeded) AND e.student_id % 7 = 0 AND f.fee > 0
  ORDER BY e.student_id, e.course_id LIMIT 3;

  -- A front desk login for testing roles: frontdesk / frontdesk-test
  BEGIN
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    INSERT INTO staff (username, password_hash, role)
    VALUES ('frontdesk', crypt('frontdesk-test', gen_salt('bf', 10)), 'front_desk')
    ON CONFLICT (username) DO NOTHING;
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'Could not create the front desk account: %', SQLERRM;
  END;

  RAISE NOTICE 'Done. Students: 24. Card numbers: %', seeded;
  IF demo_course IS NOT NULL THEN
    RAISE NOTICE 'Demo class today (Mathematics, Grade 10, Hall D) starts at %', demo_start;
  END IF;
END
$seed$;
