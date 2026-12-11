import { useEffect, useState } from "react";
import { api } from "./api";
import { today } from "./StudentDetail";

type Row = {
  id: number; time: string; student: string; subject: string;
  kind: string; amount_cents: number; staff: string; void_reason: string;
};

const rs = (c: number) => `Rs. ${(c / 100).toLocaleString("en-LK")}`;

export default function Report() {
  const [date, setDate] = useState(today);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [cancelling, setCancelling] = useState<number | null>(null);
  const [reason, setReason] = useState("");

  async function cancel(id: number) {
    try {
      await api(`/payments/${id}/void`, { reason });
      setCancelling(null);
      setReason("");
      setVersion((v) => v + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  useEffect(() => {
    let stale = false;
    setRows([]);
    setError("");
    api<Row[]>(`/reports/collections?date=${date}`)
      .then((r) => { if (!stale) setRows(r); })
      .catch((e) => { if (!stale) setError(e.message); });
    return () => { stale = true; };
  }, [date, version]);

  const totals = new Map<string, number>();
  const valid = rows.filter((r) => !r.void_reason);
  valid.forEach((r) => totals.set(r.staff, (totals.get(r.staff) ?? 0) + r.amount_cents));

  return (
    <main>
      <h2>Daily collection</h2>
      <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      {error && <p className="error">{error}</p>}
      <p><strong>Total: {rs(valid.reduce((sum, r) => sum + r.amount_cents, 0))}</strong></p>
      {[...totals].map(([staff, total]) => <p key={staff}>{staff}: {rs(total)}</p>)}
      <table>
        <thead><tr><th>Time</th><th>Student</th><th>Class</th><th>Type</th><th>Amount</th><th>Taken by</th><th>Status</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className={r.void_reason ? "voided" : ""}>
              <td>{r.time}</td><td>{r.student}</td><td>{r.subject}</td>
              <td>{r.kind}</td><td>{rs(r.amount_cents)}</td><td>{r.staff}</td>
              <td>
                {r.void_reason ? `Cancelled: ${r.void_reason}` : cancelling === r.id ? (
                  <span className="row">
                    <input placeholder="Reason" value={reason} autoFocus
                      onChange={(e) => setReason(e.target.value)} />
                    <button disabled={!reason.trim()} onClick={() => cancel(r.id)}>Cancel payment</button>
                    <button onClick={() => setCancelling(null)}>Keep it</button>
                  </span>
                ) : (
                  <button onClick={() => { setCancelling(r.id); setReason(""); }}>Cancel…</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  );
}
