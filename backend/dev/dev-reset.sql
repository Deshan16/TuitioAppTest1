-- Deletes ALL classes, students, attendance and payments. Keeps staff accounts.
-- DEVELOPMENT ONLY:  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f dev-reset.sql
TRUNCATE attendance, session, payment, enrollment, course_fee, course,
         student_mobile_number, student, teacher_mobile_number, teacher,
         class_room, subject, grade
  RESTART IDENTITY CASCADE;
