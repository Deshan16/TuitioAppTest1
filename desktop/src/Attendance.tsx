import { useEffect, useState } from "react";
import { api } from "./api";
import { courseLabel } from "./CourseCard";
import type { Course } from "./CourseCard";
import { today } from "./StudentDetail";

type Entry = { id: number; name: string; present: boolean };

export default function Attendance({ initial }: { initial: number }) {
  const [classes, setClasses] = useState<Course[]>([]);
  const [courseId, setCourseId] = useState(initial);
  const [date, setDate] = useState(today);
  const [roll, setRoll] = useState<Entry[]>([]);
  const [message, setMessage] = useState("");

  useEffect(() => {
    api<Course[]>("/course-options").then(setClasses).catch((e) => setMessage(e.message));
  }, []);

  useEffect(() => {
    let stale = false;
    setRoll([]);
    setMessage("");
    if (!courseId) return;
    api<Entry[]>(`/courses/${courseId}/roll?date=${date}`)
      .then((r) => { if (!stale) setRoll(r); })
      .catch((e) => { if (!stale) setMessage(e.message); });
    return () => { stale = true; };
  }, [courseId, date]);

  const set = (match: (e: Entry) => boolean, present: boolean) => {
    setMessage("");
    setRoll((r) => r.map((e) => (match(e) ? { ...e, present } : e)));
  };

  async function save() {
    try {
      await api(`/courses/${courseId}/roll`, {
        date,
        students: roll.map((e) => e.id),
        present: roll.filter((e) => e.present).map((e) => e.id),
      });
      setMessage("Attendance saved");
    } catch (e) {
      setMessage((e as Error).message);
    }
  }

  return (
    <main>
      <h2>Attendance</h2>
      <div className="row">
        <select value={courseId} onChange={(e) => setCourseId(Number(e.target.value))}>
          <option value={0}>Choose a class…</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{courseLabel(c)}</option>)}
        </select>
        <input type="date" value={date} max={today()}
          onChange={(e) => e.target.value && setDate(e.target.value)} />
      </div>
      {roll.length > 0 && (
        <>
          <div className="row">
            <button onClick={() => set(() => true, true)}>Tick all</button>
            <span>{roll.filter((e) => e.present).length} of {roll.length} present</span>
          </div>
          {roll.map((s) => (
            <label className="card tick" key={s.id}>
              <input type="checkbox" checked={s.present}
                onChange={(e) => set((x) => x.id === s.id, e.target.checked)} />
              {s.name}
            </label>
          ))}
          <button onClick={save}>Save attendance</button>
        </>
      )}
      {courseId > 0 && roll.length === 0 && <p>No students to show.</p>}
      {message && <p>{message}</p>}
    </main>
  );
}
