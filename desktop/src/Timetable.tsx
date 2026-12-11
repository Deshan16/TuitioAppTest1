import { useEffect, useState } from "react";
import { api } from "./api";
import type { Course } from "./CourseCard";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function period(c: Course) {
  const [h, m] = c.start_time.split(":").map(Number);
  const end = h * 60 + m + c.duration;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${c.start_time} – ${pad(Math.floor(end / 60) % 24)}:${pad(end % 60)}`;
}

export default function Timetable() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Course[]>("/course-options").then(setCourses).catch((e) => setError(e.message));
  }, []);

  const periods = [...new Set(courses.map(period))].sort();

  return (
    <main>
      <h2>Weekly timetable</h2>
      {error && <p className="error">{error}</p>}
      <div className="scroll">
        <table className="timetable">
          <thead><tr><th>Time</th>{DAYS.map((d) => <th key={d}>{d}</th>)}</tr></thead>
          <tbody>
            {periods.map((p) => (
              <tr key={p}>
                <th>{p}</th>
                {DAYS.map((d, i) => (
                  <td key={d}>
                    {courses.filter((c) => c.weekday === i + 1 && period(c) === p).map((c) => (
                      <div className="slot" key={c.id}>
                        <strong>{c.subject}</strong><br />{c.grade}<br />{c.teacher}<br />{c.room}
                      </div>
                    ))}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </main>
  );
}
