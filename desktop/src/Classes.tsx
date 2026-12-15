import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { Student } from "./api";
import type { Course } from "./CourseCard";
import StudentDetail from "./StudentDetail";
import "./pages.css";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function ClassDetail({ course, onBack, onExpired }: { course: Course; onBack: () => void; onExpired: () => void }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [found, setFound] = useState<Student[]>([]);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Student | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) onExpired();
    else setError((e as Error).message);
  }, [onExpired]);

  useEffect(() => {
    api<Student[]>(`/courses/${course.id}/students`).then(setStudents).catch(fail);
  }, [course.id, version, fail]);

  useEffect(() => {
    let stale = false;
    if (!search.trim()) { setFound([]); return; }
    api<Student[]>(`/students?q=${encodeURIComponent(search)}`)
      .then((l) => { if (!stale) setFound(l.slice(0, 6)); }).catch(fail);
    return () => { stale = true; };
  }, [search, fail]);

  async function enroll(s: Student) {
    setError("");
    try {
      await api("/enrollments", { student_id: s.id, course_id: course.id });
      setSearch("");
      setVersion((v) => v + 1);
    } catch (e) {
      fail(e);
    }
  }

  if (open) return <StudentDetail student={open} onExpired={onExpired} onBack={() => setOpen(null)} />;

  return (
    <>
      <p><button onClick={onBack}>← All classes</button></p>
      <div className="card">
        <h3>{course.subject} · {course.grade}</h3>
        <p>{DAYS[course.weekday - 1]} · {course.start_time} for {course.duration} min</p>
        <p>{course.teacher} · {course.room} · {students.length} students</p>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="toolbar">
        <input type="search" placeholder="Add a student to this class: search by name" value={search}
          onChange={(e) => setSearch(e.target.value)} />
      </div>
      {found.filter((f) => !students.some((s) => s.id === f.id)).map((f) => (
        <div key={f.id}><button onClick={() => enroll(f)}>Enroll {f.name}</button></div>
      ))}
      <table>
        <thead><tr><th>Card no.</th><th>Name</th><th>Mobile</th></tr></thead>
        <tbody>
          {students.map((s) => (
            <tr key={s.id} className="clickable" onClick={() => setOpen(s)}>
              <td>{s.id}</td><td>{s.name}</td><td>{s.mobiles.join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {students.length === 0 && <p>No students in this class yet.</p>}
    </>
  );
}

export default function Classes({ onExpired }: { onExpired: () => void }) {
  const [courses, setCourses] = useState<Course[]>([]);
  const [filter, setFilter] = useState("");
  const [open, setOpen] = useState<Course | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Course[]>("/course-options").then(setCourses).catch((e) => {
      if (e instanceof ApiError && e.status === 401) onExpired();
      else setError(e.message);
    });
  }, [onExpired]);

  if (open) return <ClassDetail course={open} onBack={() => setOpen(null)} onExpired={onExpired} />;

  const q = filter.toLowerCase();
  const shown = courses.filter((c) =>
    `${c.subject} ${c.grade} ${c.teacher} ${c.room}`.toLowerCase().includes(q));

  return (
    <>
      <div className="toolbar">
        <input type="search" placeholder="Search by subject, grade, teacher or hall" value={filter}
          onChange={(e) => setFilter(e.target.value)} />
      </div>
      {error && <p className="error">{error}</p>}
      <table>
        <thead><tr><th>Class</th><th>Teacher</th><th>Day</th><th>Time</th><th>Hall</th></tr></thead>
        <tbody>
          {shown.map((c) => (
            <tr key={c.id} className="clickable" onClick={() => setOpen(c)}>
              <td>{c.subject} · {c.grade}</td><td>{c.teacher}</td>
              <td>{DAYS[c.weekday - 1]}</td><td>{c.start_time}</td><td>{c.room}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length === 0 && <p>No classes found.</p>}
    </>
  );
}
