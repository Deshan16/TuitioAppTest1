import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "./api";
import type { Grade, Student } from "./api";
import StudentDetail from "./StudentDetail";
import "./pages.css";

export default function Students({ onExpired }: { onExpired: () => void }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Student | null>(null);
  const [version, setVersion] = useState(0);

  const fail = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) onExpired();
    else setError((err as Error).message);
  }, [onExpired]);

  useEffect(() => { api<Grade[]>("/grades").then(setGrades).catch(fail); }, [fail]);

  useEffect(() => {
    let stale = false;
    api<Student[]>(`/students?q=${encodeURIComponent(search)}`)
      .then((list) => { if (!stale) setStudents(list); })
      .catch(fail);
    return () => { stale = true; };
  }, [search, version, fail]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      const made = await api<Student>("/students", {
        name: v.get("name"),
        grade_id: Number(v.get("grade")),
        mobiles: String(v.get("mobiles")).split(",").map((m) => m.trim()).filter(Boolean),
      });
      setMessage(`${made.name} added. Card number: ${made.id}`);
      setAdding(false);
      setVersion((n) => n + 1);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const gradeName = (id: number) => grades.find((g) => g.id === id)?.name ?? id;

  if (selected) {
    return <StudentDetail student={selected} onExpired={onExpired}
      onBack={() => { setSelected(null); setVersion((n) => n + 1); }} />;
  }

  return (
    <>
      <div className="toolbar">
        <input type="search" placeholder="Search students by name" value={search} autoFocus
          onChange={(e) => setSearch(e.target.value)} />
        <button onClick={() => { setAdding(!adding); setMessage(""); }}>
          {adding ? "Close" : "+ Add student"}
        </button>
      </div>
      {message && <p className="notice">{message}</p>}
      {error && <p className="error">{error}</p>}

      {adding && (
        <form className="card panel" onSubmit={add}>
          <h3>New student</h3>
          <div className="row">
            <input name="name" placeholder="Full name" required autoFocus />
            <select name="grade" required defaultValue="">
              <option value="" disabled>Grade…</option>
              {grades.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
            <input name="mobiles" placeholder="07XXXXXXXX (comma separated)" required />
            <button disabled={busy}>Save student</button>
          </div>
        </form>
      )}

      <table>
        <thead><tr><th>Card no.</th><th>Name</th><th>Grade</th><th>Mobile</th></tr></thead>
        <tbody>
          {students.map((s) => (
            <tr key={s.id} className="clickable" onClick={() => setSelected(s)}>
              <td>{s.id}</td><td>{s.name}</td><td>{gradeName(s.grade_id)}</td>
              <td>{s.mobiles.join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {students.length === 0 && <p>No students found.</p>}
    </>
  );
}
