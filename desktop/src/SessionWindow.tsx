import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { emit, listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { api, ApiError, setToken } from "./api";
import { clock, timing } from "./sessions";
import type { SessionInfo } from "./sessions";
import "./App.css";
import "./screens.css";
import "./pages.css";
import "./checkin.css";

type Entry = { id: number; name: string; present: boolean };
type Result = {
  student_id: number; name: string; grade: string; status: string; already: boolean;
  this_month_cents: number; last_month_cents: number; admission_cents: number;
};

const rs = (c: number) => `Rs. ${(c / 100).toLocaleString("en-LK")}`;

export default function SessionWindow({ courseId, date }: { courseId: number; date: string }) {
  const [ready, setReady] = useState(false);
  const [info, setInfo] = useState<SessionInfo | null>(null);
  const [roll, setRoll] = useState<Entry[]>([]);
  const [card, setCard] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [now, setNow] = useState(new Date());
  const input = useRef<HTMLInputElement>(null);

  // The main window holds the login. Ask it for the token, and close when it signs out.
  useEffect(() => {
    const label = getCurrentWindow().label;
    const subs = [
      listen<{ label: string; token: string }>("session-auth", (e) => {
        if (e.payload.label === label) { setToken(e.payload.token); setReady(true); }
      }),
      listen("session-signout", () => getCurrentWindow().close()),
    ];
    Promise.all(subs).then(() => emit("session-ready", { label }));
    return () => { subs.forEach((s) => s.then((off) => off())); };
  }, []);

  const fail = useCallback((e: unknown) => {
    setError(e instanceof ApiError && e.status === 401
      ? "Your login expired. Sign in again in the main window and reopen this class."
      : (e as Error).message);
  }, []);

  const load = useCallback(async () => {
    try {
      const [all, entries] = await Promise.all([
        api<SessionInfo[]>(`/sessions?date=${date}`),
        api<Entry[]>(`/courses/${courseId}/roll?date=${date}`),
      ]);
      setInfo(all.find((s) => s.course_id === courseId) ?? null);
      setRoll(entries);
    } catch (e) {
      fail(e);
    }
  }, [courseId, date, fail]);

  useEffect(() => {
    if (!ready) return;
    load();
    const t = setInterval(() => { setNow(new Date()); load(); }, 15000);
    return () => clearInterval(t);
  }, [ready, load]);

  async function act(action: string, minutes?: number) {
    setError("");
    try {
      await api(`/courses/${courseId}/sessions/${date}`, { action, minutes });
    } catch (e) {
      fail(e);
    }
    load();
  }

  async function checkIn(e: FormEvent) {
    e.preventDefault();
    if (!card) return;
    setError("");
    setResult(null);
    try {
      setResult(await api<Result>(`/courses/${courseId}/sessions/${date}/checkin`, { card: Number(card) }));
    } catch (err) {
      fail(err);
    }
    setCard("");
    input.current?.focus();
    load();
  }

  async function toggle(s: Entry) {
    try {
      await api(`/courses/${courseId}/roll`, { date, students: [s.id], present: s.present ? [] : [s.id] });
    } catch (e) {
      fail(e);
    }
    load();
  }

  if (!ready) return <div className="swin"><p>Connecting…</p></div>;
  if (!info) return <div className="swin">{error ? <p className="error">{error}</p> : <p>Loading…</p>}</div>;

  return (
    <div className="swin">
      <h2>{info.subject} · {info.grade}</h2>
      <p className="timing">{timing(info, now)}</p>
      <dl className="facts">
        <dt>Teacher</dt><dd>{info.teacher}</dd>
        <dt>Hall</dt><dd>{info.room}</dd>
        <dt>Scheduled</dt><dd>{info.start_time} – {info.end_time}</dd>
        <dt>Started</dt><dd>{info.actual_start || "—"}</dd>
        <dt>Ends</dt>
        <dd>
          {info.status === "ongoing" && info.expected_end > 0 ? clock(new Date(info.expected_end * 1000)) : "—"}
          {info.extra_minutes > 0 && ` (+${info.extra_minutes} min added)`}
        </dd>
        <dt>Ended</dt><dd>{info.actual_end || "—"}</dd>
        <dt>Present</dt><dd>{info.present} of {info.enrolled}</dd>
      </dl>

      <div className="row">
        {info.status === "scheduled" && <button onClick={() => act("start")}>▶ Start class</button>}
        {info.status === "ongoing" && (
          <>
            <button onClick={() => act("extend", 15)}>+15 min</button>
            <button onClick={() => act("extend", 30)}>+30 min</button>
            <button onClick={() => act("end")}>■ End class</button>
          </>
        )}
        {info.status === "completed" && <span>This class is finished.</span>}
        {info.status === "cancelled" && <span className="error">This class is cancelled.</span>}
      </div>

      {info.status !== "cancelled" && info.status !== "completed" && (
        <form className="checkin" onSubmit={checkIn}>
          <input ref={input} autoFocus inputMode="numeric" placeholder="Card number" aria-label="Card number"
            value={card} onChange={(e) => setCard(e.target.value.replace(/\D/g, "").slice(0, 12))} />
          <button>Check in</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      {result && (
        <div className="card" aria-live="polite">
          <h3>{result.name}</h3>
          <p>Card {result.student_id} · {result.grade}</p>
          <p><strong>
            {result.already ? `Already marked ${result.status}` : result.status === "late" ? "Marked late" : "Marked present"}
          </strong></p>
          {result.last_month_cents > 0 && <p className="warn">Last month due: {rs(result.last_month_cents)}</p>}
          {result.admission_cents > 0 && <p className="warn">Admission due: {rs(result.admission_cents)}</p>}
          {result.this_month_cents > 0 && <p>This month so far: {rs(result.this_month_cents)}</p>}
        </div>
      )}

      <h3>Students ({roll.length})</h3>
      {roll.map((s) => (
        <div className="roll-row" key={s.id}>
          <span>{s.present ? "✓" : "○"} {s.name} <small>#{s.id}</small></span>
          <button type="button" onClick={() => toggle(s)}>{s.present ? "Undo" : "Mark present"}</button>
        </div>
      ))}
    </div>
  );
}
