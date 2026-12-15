import { useCallback, useEffect, useState } from "react";
import { api, ApiError } from "./api";
import { openSession, sortSessions } from "./sessions";
import { today } from "./StudentDetail";
import "./sessions.css";

type Session = {
  course_id: number; subject: string; grade: string; teacher: string; room: string;
  start_time: string; end_time: string; status: string; actual_start: string;
  actual_end: string; note: string; present: number; enrolled: number;
  expected_end: number; extra_minutes: number;
};
type Contact = { name: string; mobiles: string[] };

const LABEL: Record<string, string> = {
  scheduled: "Not started", ongoing: "In progress", completed: "Finished", cancelled: "Cancelled",
};

function Card({ s, date, run }: { s: Session; date: string; run: (c: number, body: object) => Promise<void> }) {
  const [cancelling, setCancelling] = useState(false);
  const [note, setNote] = useState("");
  const [contacts, setContacts] = useState<Contact[] | null>(null);
  const isToday = date === today();
  const [openError, setOpenError] = useState("");

  const message = `ACME Institute: the ${s.subject} (${s.grade}) class on ${date} at ${s.start_time} is cancelled.${
    s.note || note ? ` ${s.note || note}` : ""}`;

  async function showContacts() {
    setContacts(await api<Contact[]>(`/courses/${s.course_id}/contacts?date=${date}`));
  }

  return (
    <article className={`session ${s.status}`}>
      <div className="session-head">
        <strong>{s.start_time} – {s.end_time} · {s.subject}</strong>
        <span className="chip">{LABEL[s.status]}</span>
      </div>
      <span>{s.grade} · {s.teacher} · {s.room}</span>
      <span>
        {s.present} of {s.enrolled} students present
        {s.actual_start && ` · started ${s.actual_start}`}{s.actual_end && ` · ended ${s.actual_end}`}
        {s.status === "ongoing" && s.expected_end > 0 &&
          ` · ends ${new Date(s.expected_end * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`}
      </span>
      {s.status === "cancelled" && s.note && <span>Reason: {s.note}</span>}

      <div className="row">
        {isToday && s.status !== "cancelled" && (
          <button type="button" onClick={() => openSession(s.course_id, date, `${s.subject} · ${s.grade}`)
            .catch((e) => setOpenError(String(e)))}>Open session</button>
        )}
        {s.status === "scheduled" && isToday && (
          <button onClick={() => run(s.course_id, { action: "start" })}>Start class</button>
        )}
        {s.status === "ongoing" && (
          <>
            <button onClick={() => run(s.course_id, { action: "extend", minutes: 15 })}>+15 min</button>
            <button onClick={() => run(s.course_id, { action: "extend", minutes: 30 })}>+30 min</button>
            <button onClick={() => run(s.course_id, { action: "end" })}>End class</button>
          </>
        )}
        {s.status === "scheduled" && !cancelling && (
          <button type="button" onClick={() => setCancelling(true)}>Cancel class…</button>
        )}
        {s.status === "cancelled" && (
          <>
            <button onClick={() => run(s.course_id, { action: "reinstate" })}>Reinstate</button>
            <button type="button" onClick={showContacts}>Students to inform</button>
          </>
        )}
      </div>

      {openError && <p className="error">{openError}</p>}

      {cancelling && (
        <div className="row">
          <input placeholder="Reason (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
          <button onClick={async () => {
            await run(s.course_id, { action: "cancel", note });
            setCancelling(false);
          }}>Confirm cancel</button>
          <button type="button" onClick={() => setCancelling(false)}>Keep class</button>
        </div>
      )}

      {contacts && (
        <div className="inform">
          <p>Send this message to {contacts.length} students:</p>
          <textarea readOnly value={message} rows={3} />
          <button type="button" onClick={() => navigator.clipboard.writeText(message)}>Copy message</button>
          <button type="button" onClick={() => navigator.clipboard.writeText(
            contacts.flatMap((c) => c.mobiles).join(", "))}>Copy all numbers</button>
          <ul>{contacts.map((c) => <li key={c.name}>{c.name}: {c.mobiles.join(", ") || "no number"}</li>)}</ul>
        </div>
      )}
    </article>
  );
}

export default function ClassControl({ onExpired }: { onExpired: () => void }) {
  const [date, setDate] = useState(today);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [error, setError] = useState("");
  const [autoEnd, setAutoEnd] = useState(false);

  useEffect(() => {
    api<{ auto_end: boolean }>("/settings").then((r) => setAutoEnd(r.auto_end)).catch(() => {});
  }, []);

  async function toggleAutoEnd(enabled: boolean) {
    setError("");
    try {
      await api("/settings/auto-end", { enabled }, "PUT");
      setAutoEnd(enabled);
    } catch (e) {
      setError(e instanceof ApiError && e.status === 403 ? "Only an admin can change this setting." : (e as Error).message);
    }
  }

  const fail = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) onExpired();
    else setError((e as Error).message);
  }, [onExpired]);

  const load = useCallback(() => {
    api<Session[]>(`/sessions?date=${date}`).then((l) => setSessions(sortSessions(l, date === today() ? new Date() : undefined))).catch(fail);
  }, [date, fail]);

  useEffect(load, [load]);

  async function run(course: number, body: { action?: string; force?: boolean }) {
    setError("");
    try {
      await api(`/courses/${course}/sessions/${date}`, body);
    } catch (e) {
      // Cancelling a class that already has students marked needs a second, deliberate click.
      if (body.action === "cancel" && e instanceof ApiError && e.status === 409 &&
          window.confirm(`${e.message}. Cancel anyway? Their attendance will not count towards fees.`)) {
        return run(course, { ...body, force: true });
      }
      fail(e);
    }
    load();
  }

  return (
    <div className="sessions">
      <label className="auto-end">
        <input type="checkbox" checked={autoEnd} onChange={(e) => toggleAutoEnd(e.target.checked)} />
        End each session automatically when its time is up
      </label>
      <div className="row">
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button type="button" onClick={() => setDate(today())}>Today</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {sessions.length === 0 && <p>No classes on this day.</p>}
      {sessions.map((s) => <Card key={`${s.course_id}-${date}`} s={s} date={date} run={run} />)}
    </div>
  );
}
