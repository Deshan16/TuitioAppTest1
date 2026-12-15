import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import CheckIn from "./CheckIn";
import { openSession, sortSessions, timing } from "./sessions";
import type { SessionInfo } from "./sessions";
import { today } from "./StudentDetail";
import "./pages.css";

type Due = { student_id: number; name: string; subject: string; balance_cents: number };

export default function Overview({ onExpired }: { onExpired: () => void }) {
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [dues, setDues] = useState<Due[]>([]);
  const [now, setNow] = useState(new Date());
  const [error, setError] = useState("");

  const load = useCallback(() => {
    const fail = (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) onExpired();
      else setError((e as Error).message);
    };
    api<SessionInfo[]>(`/sessions?date=${today()}`).then((l) => setSessions(sortSessions(l, new Date()))).catch(fail);
    api<Due[]>(`/reports/unpaid?month=${today().slice(0, 7)}`).then(setDues).catch(fail);
  }, [onExpired]);

  useEffect(() => {
    load();
    const t = setInterval(() => { setNow(new Date()); load(); }, 30000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <>
      <h3 className="section">Student check-in</h3>
      <CheckIn onExpired={onExpired} />

      <h3 className="section">Today’s classes</h3>
      {error && <p className="error">{error}</p>}
      {sessions.length === 0 && <p>No classes today.</p>}
      <div className="sess-list">
        {sessions.map((s) => (
          <button key={s.course_id} className={`sess-row ${s.status}`}
            disabled={s.status === "cancelled"}
            onClick={() => openSession(s.course_id, today(), `${s.subject} · ${s.grade}`).catch((e) => setError(String(e)))}>
            <span className="sess-time">{s.start_time}<small>{s.end_time}</small></span>
            <span className="sess-main">
              <strong>{s.subject} · {s.grade}</strong>
              <small>{s.teacher} · {s.room}{s.moved && " · time changed by teacher"}</small>
            </span>
            <span className="sess-state">
              {timing(s, now)}
              <small>{s.present} / {s.enrolled} present</small>
            </span>
          </button>
        ))}
      </div>

      <h3 className="section">Fees due this month</h3>
      {dues.length === 0 ? <p>Nothing due.</p> : (
        <table>
          <thead><tr><th>Student</th><th>Class</th><th>Due</th></tr></thead>
          <tbody>
            {dues.slice(0, 8).map((d) => (
              <tr key={`${d.student_id}-${d.subject}`}>
                <td>{d.name}</td><td>{d.subject}</td>
                <td>Rs. {(d.balance_cents / 100).toLocaleString("en-LK")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
