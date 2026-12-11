import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import type { Student } from "./api";
import EditStudent from "./EditStudent";
import CourseCard, { courseLabel } from "./CourseCard";
import type { Course } from "./CourseCard";

type Props = { student: Student; onBack: () => void; onExpired: () => void };

export const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD

export default function StudentDetail({ student, onBack, onExpired }: Props) {
  const [info, setInfo] = useState(student);
  const [mine, setMine] = useState<Course[]>([]);
  const [all, setAll] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState("");
  const [joined, setJoined] = useState(today);
  const [month, setMonth] = useState(() => today().slice(0, 7));
  const [error, setError] = useState("");

  const fail = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) onExpired();
    else setError((err as Error).message);
  }, [onExpired]);

  const load = useCallback(() => {
    api<Course[]>(`/students/${student.id}/courses`).then(setMine).catch(fail);
  }, [student.id, fail]);

  useEffect(() => {
    load();
    api<Course[]>("/course-options").then(setAll).catch(fail);
  }, [load, fail]);

  async function enroll() {
    setError("");
    try {
      await api("/enrollments", { student_id: student.id, course_id: Number(courseId), enrolled_on: joined });
      setCourseId("");
      load();
    } catch (err) {
      fail(err);
    }
  }

  return (
    <main>
      <p><button onClick={onBack}>← Back</button></p>
      <h2>{info.name}</h2>
      <EditStudent student={info} onSaved={setInfo} fail={fail} />
      <div className="row">
        <select value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="">Choose a class…</option>
          {all.filter((c) => !mine.some((m) => m.id === c.id && !m.left_on)).map((c) => (
            <option key={c.id} value={c.id}>{courseLabel(c)}</option>
          ))}
        </select>
        <input type="date" value={joined} onChange={(e) => setJoined(e.target.value)} />
        <button disabled={!courseId} onClick={enroll}>Enroll</button>
      </div>
      {error && <p className="error">{error}</p>}
      <label>Fee month <input type="month" value={month}
        onChange={(e) => e.target.value && setMonth(e.target.value)} /></label>
      {mine.map((c) => (
        <CourseCard key={`${c.id}-${month}`} studentId={student.id} course={c} month={month} fail={fail} onChanged={load} />
      ))}
      {mine.length === 0 && <p>Not enrolled in any class.</p>}
    </main>
  );
}
