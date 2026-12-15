import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "./api";
import "./checkin.css";

type Class = {
  course_id: number; subject: string; teacher: string; room: string;
  start_time: string; end_time: string; present: boolean; status: string; late: boolean;
  this_month_cents: number; last_month_cents: number; admission_cents: number;
};
type Result = { student_id: number; name: string; grade: string; classes: Class[] };

const rs = (c: number) => `Rs. ${(c / 100).toLocaleString("en-LK")}`;

export default function CheckIn({ onExpired }: { onExpired: () => void }) {
  const [card, setCard] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);

  // A USB barcode or QR scanner types the number and presses Enter, like a keyboard.
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy.current || !card) return;
    busy.current = true;
    setResult(null);
    setError("");
    try {
      setResult(await api<Result>("/checkins", { card: Number(card) }));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) onExpired();
      else setError((err as Error).message);
    } finally {
      busy.current = false;
      setCard("");
      input.current?.focus(); // ready for the next student
    }
  }

  return (
    <div className="checkin">
      <form onSubmit={submit}>
        <input ref={input} autoFocus inputMode="numeric" placeholder="Card number"
          aria-label="Card number" value={card}
          onChange={(e) => setCard(e.target.value.replace(/\D/g, "").slice(0, 12))} />
        <button>Check in</button>
      </form>
      {error && <p className="checkin-warn" role="alert">{error}</p>}
      {result && (
        <section aria-live="polite">
          <h2>{result.name}</h2>
          <p>Card {result.student_id} · {result.grade}</p>
          {result.classes.length === 0 && <p className="checkin-warn">No classes today.</p>}
          {result.classes.map((c) => (
            <article key={c.course_id} className={c.status === "cancelled" ? "off" : c.present ? "here" : ""}>
              <strong>{c.start_time} – {c.end_time} · {c.subject}</strong>
              <span>{c.teacher} · {c.room}</span>
              {c.status === "cancelled"
                ? <span className="checkin-stop">CLASS CANCELLED — ask the student to go home</span>
                : <span>{c.present ? (c.late ? "✓ Marked late" : "✓ Marked present")
                    : c.status === "completed" ? "Class already finished" : "Not marked"}</span>}
              {c.last_month_cents > 0 && <span className="checkin-warn">Last month due: {rs(c.last_month_cents)}</span>}
              {c.admission_cents > 0 && <span className="checkin-warn">Admission due: {rs(c.admission_cents)}</span>}
              {c.this_month_cents > 0 && <span>This month so far: {rs(c.this_month_cents)}</span>}
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
