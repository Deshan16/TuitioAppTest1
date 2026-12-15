import { useEffect, useState } from "react";
import { api } from "./api";
import type { Course } from "./CourseCard";
import "./timetable.css";

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const PX = 1.2; // pixels per minute

const startOf = (c: Course) => {
  const [h, m] = c.start_time.split(":").map(Number);
  return h * 60 + m;
};
const endOf = (c: Course) => startOf(c) + c.duration;
const clock = (min: number) =>
  `${String(Math.floor(min / 60) % 24).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

// Gives overlapping classes their own side-by-side lane.
function layout(day: Course[]) {
  const placed: { c: Course; lane: number; lanes: number }[] = [];
  let group: typeof placed = [];
  let ends: number[] = []; // when each lane becomes free
  let groupEnd = 0;
  const close = () => group.forEach((p) => (p.lanes = ends.length));
  for (const c of [...day].sort((a, b) => startOf(a) - startOf(b))) {
    if (startOf(c) >= groupEnd) {
      close();
      group = [];
      ends = [];
    }
    let lane = ends.findIndex((end) => end <= startOf(c));
    if (lane < 0) lane = ends.length;
    ends[lane] = endOf(c);
    groupEnd = Math.max(groupEnd, endOf(c));
    const p = { c, lane, lanes: 1 };
    group.push(p);
    placed.push(p);
  }
  close();
  return placed;
}

export default function Timetable() {
  const [courses, setCourses] = useState<Course[]>([]);
  const [open, setOpen] = useState(0);
  const [error, setError] = useState("");

  useEffect(() => {
    api<Course[]>("/course-options").then(setCourses).catch((e) => setError(e.message));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (courses.length === 0) return <p>No classes yet.</p>;

  const from = Math.floor(Math.min(...courses.map(startOf)) / 60) * 60;
  const to = Math.ceil(Math.max(...courses.map(endOf)) / 60) * 60;
  const hours = Array.from({ length: (to - from) / 60 + 1 }, (_, i) => from + i * 60);
  const height = (to - from) * PX;

  return (
    <div className="tt" onKeyDown={(e) => e.key === "Escape" && setOpen(0)}>
      <div className="tt-times">
        <div className="tt-head" />
        <div className="tt-body" style={{ height }}>
          {hours.map((h) => <span key={h} style={{ top: (h - from) * PX }}>{clock(h)}</span>)}
        </div>
      </div>
      {DAYS.map((day, i) => {
        const placed = layout(courses.filter((c) => c.weekday === i + 1));
        const lanes = Math.max(1, ...placed.map((p) => p.lanes));
        return (
          <div className="tt-day" key={day} style={{ flex: `${lanes} 0 ${Math.max(120, lanes * 90)}px` }}>
            <div className="tt-head">{day}</div>
            <div className="tt-body" style={{ height }}>
              {placed.map(({ c, lane, lanes }) => {
                const isOpen = open === c.id;
                // Open boxes near the right edge grow leftwards.
                const side = !isOpen ? { left: `${(lane / lanes) * 100}%`, width: `${100 / lanes}%` }
                  : i >= 4 ? { right: 0 } : { left: 0 };
                return (
                  <button key={c.id} aria-expanded={isOpen}
                    className={`tt-event ${isOpen ? "open" : ""}`}
                    style={{ top: (startOf(c) - from) * PX, height: c.duration * PX, ...side }}
                    onClick={() => setOpen(isOpen ? 0 : c.id)}>
                    <strong>{c.subject}</strong>
                    <span>{c.room}</span>
                    {isOpen && (
                      <>
                        <span>{c.start_time} – {clock(endOf(c))}</span>
                        <span>{c.grade}</span>
                        <span>{c.teacher}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
