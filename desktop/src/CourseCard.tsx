import { useCallback, useEffect, useState } from "react";
import { api } from "./api";
import { today } from "./StudentDetail";

export type Course = {
  id: number; subject: string; grade: string; teacher: string; weekday: number; start_time: string;
  duration: number; room: string; left_on: string | null;
};

type Fees = {
  attended: number; monthly_fee_cents: number; monthly_paid_cents: number;
  monthly_balance_cents: number; admission_balance_cents: number;
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const courseLabel = (c: Course) =>
  `${c.subject} · ${c.grade} · ${c.teacher} · ${DAYS[c.weekday - 1]} ${c.start_time}`;
const rs = (cents: number) => `Rs. ${(cents / 100).toLocaleString("en-LK")}`;

type Props = { studentId: number; course: Course; month: string; fail: (err: unknown) => void; onChanged: () => void };

export default function CourseCard({ studentId, course, month, fail, onChanged }: Props) {
  const [leaving, setLeaving] = useState(false);
  const [fees, setFees] = useState<Fees | null>(null);
  const [date, setDate] = useState(today);
  const [message, setMessage] = useState("");
  const [confirm, setConfirm] = useState(""); // label of the payment awaiting a second click
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<Fees>(`/fees?student_id=${studentId}&course_id=${course.id}&month=${month}`)
      .then(setFees)
      .catch((err) => { setMessage((err as Error).message); fail(err); });
  }, [studentId, course.id, month, fail]);

  useEffect(load, [load]);

  async function send(path: string, body: object, done: string) {
    setBusy(true);
    setMessage("");
    setConfirm("");
    try {
      await api(path, { student_id: studentId, course_id: course.id, ...body });
      setMessage(done);
    } catch (err) {
      setMessage((err as Error).message);
      fail(err);
    } finally {
      load();
      setBusy(false);
    }
  }

  async function leave() {
    if (!leaving) return setLeaving(true);
    try {
      await api(`/students/${studentId}/courses/${course.id}`, {}, "DELETE");
      onChanged();
    } catch (err) {
      setMessage((err as Error).message);
      fail(err);
    }
  }

  const payButton = (label: string, kind: string, amount: number, advance = false) => {
    const text = `${label} ${rs(amount)}`;
    return (
      <button disabled={busy} onClick={() => confirm === text
        ? send("/payments", { kind, month, amount_cents: amount, advance }, "Payment saved")
        : setConfirm(text)}>
        {confirm === text ? `Confirm: ${text}` : text}
      </button>
    );
  };

  return (
    <section className="card">
      <h3>{courseLabel(course)}</h3>
      <div className="row">
        <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        <button disabled={busy} onClick={() => send("/attendance", { date }, `Present on ${date}`)}>
          Mark present
        </button>
      </div>
      {fees && (
        <>
          <p>
            Attended: {fees.attended} · Paid: {rs(fees.monthly_paid_cents)} ·{" "}
            {fees.monthly_balance_cents < 0
              ? `Credit: ${rs(-fees.monthly_balance_cents)}`
              : `Due: ${rs(fees.monthly_balance_cents)}`}
          </p>
          <div className="row">
            {fees.admission_balance_cents > 0 &&
              payButton("Pay admission", "admission", fees.admission_balance_cents)}
            {fees.monthly_balance_cents > 0 &&
              payButton("Pay due", "monthly", fees.monthly_balance_cents)}
            {month >= today().slice(0, 7) && fees.monthly_paid_cents === 0 &&
              fees.monthly_balance_cents < fees.monthly_fee_cents &&
              payButton("Pay full month in advance", "monthly", fees.monthly_fee_cents, true)}
          </div>
        </>
      )}
      {message && <p>{message}</p>}
      {course.left_on
        ? <p>Left on {course.left_on}</p>
        : <button onClick={leave}>{leaving ? "Confirm: remove from class" : "Remove from class"}</button>}
    </section>
  );
}
