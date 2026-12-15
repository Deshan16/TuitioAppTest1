-- Teacher logins for testing the teacher app (run after dev-seed.sql).
-- Passwords are "teacher-test". Development only.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
INSERT INTO staff (username, password_hash, role, teacher_id)
SELECT v.username, crypt('teacher-test', gen_salt('bf', 10)), 'teacher', t.teacher_id
FROM (VALUES ('nimal', 'Nimal Perera'), ('kamani', 'Kamani Silva'), ('dilini', 'Dilini Jayawardena')) v(username, name)
JOIN teacher t ON t.teacher_name = v.name
ON CONFLICT (username) DO NOTHING;
