import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { Student } from "./api";
import type { Course } from "./CourseCard";
import StudentDetail, { today } from "./StudentDetail";

type Due = { student_id: number; name: string; subject: string; balance_cents: number };
type Props = { onAttendance: (courseId: number) => void; onExpired: () => void };

export default function Home({ onAttendance, onExpired }: Props) {
  const [classes, setClasses] = useState<Course[]>([]);
  const [dues, setDues] = useState<Due[]>([]);
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<Student[]>([]);
  const [selected, setSelected] = useState<Student | null>(null);
  const [error, setError] = useState("");

  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) onExpired();
    else setError((e as Error).message);
  }, [onExpired]);

  useEffect(() => {
    if (selected) return; // reload after returning from a student
    const weekday = ((new Date().getDay() + 6) % 7) + 1;
    api<Course[]>("/course-options")
      .then((all) => setClasses(all.filter((c) => c.weekday === weekday)))
      .catch(fail);
    api<Due[]>(`/reports/unpaid?month=${today().slice(0, 7)}`).then(setDues).catch(fail);
  }, [selected, fail]);

  useEffect(() => {
    let stale = false;
    if (!search.trim()) { setFound([]); return; }
    api<Student[]>(`/students?q=${encodeURIComponent(search)}`)
      .then((list) => { if (!stale) setFound(list.slice(0, 8)); })
      .catch(fail);
    return () => { stale = true; };
  }, [search, fail]);

  if (selected) {
    return <StudentDetail student={selected} onBack={() => setSelected(null)} onExpired={onExpired} />;
  }

  return (
    <main>
      <h2>Today</h2>
      {error && <p className="error">{error}</p>}
      <input type="search" placeholder="Find a student by name" autoFocus value={search}
        onChange={(e) => setSearch(e.target.value)} />
      {found.map((s) => (
        <div key={s.id}><button onClick={() => setSelected(s)}>{s.name}</button></div>
      ))}

      <h3>Today’s classes</h3>
      {classes.length === 0 && <p>No classes today.</p>}
      {classes.map((c) => (
        <div className="card line" key={c.id}>
          <span><strong>{c.start_time} {c.subject}</strong>, {c.grade}, {c.teacher}, {c.room}</span>
          <button onClick={() => onAttendance(c.id)}>Take attendance</button>
        </div>
      ))}

      <h3>Fees due this month</h3>
      {dues.length === 0 ? <p>Nothing due.</p> : (
        <table>
          <thead><tr><th>Student</th><th>Class</th><th>Due</th></tr></thead>
          <tbody>
            {dues.map((d) => (
              <tr key={`${d.student_id}-${d.subject}`}>
                <td>{d.name}</td><td>{d.subject}</td>
                <td>Rs. {(d.balance_cents / 100).toLocaleString("en-LK")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  );
}
