import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "./api";
import type { Grade, Student } from "./api";
import StudentDetail from "./StudentDetail";

export default function Students({ onExpired }: { onExpired: () => void }) {
  const [students, setStudents] = useState<Student[]>([]);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [search, setSearch] = useState("");
  const [name, setName] = useState("");
  const [gradeId, setGradeId] = useState("");
  const [mobile, setMobile] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Student | null>(null);
  const [version, setVersion] = useState(0); // bump to reload the list

  const fail = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) onExpired();
    else setError((err as Error).message);
  }, [onExpired]);

  useEffect(() => {
    api<Grade[]>("/grades").then(setGrades).catch(fail);
  }, [fail]);

  useEffect(() => {
    let stale = false; // ignore replies to older searches
    api<Student[]>(`/students?q=${encodeURIComponent(search)}`)
      .then((list) => { if (!stale) setStudents(list); })
      .catch(fail);
    return () => { stale = true; };
  }, [search, version, fail]);

  async function add(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/students", { name, grade_id: Number(gradeId), mobiles: [mobile] });
      setName("");
      setMobile("");
      setVersion((v) => v + 1);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  const gradeName = (id: number) => grades.find((g) => g.id === id)?.name ?? id;

  if (selected) {
    return <StudentDetail student={selected} onBack={() => { setSelected(null); setVersion((v) => v + 1); }} onExpired={onExpired} />;
  }

  return (
    <main>
      <h2>Students</h2>
      <form className="row" onSubmit={add}>
        <input placeholder="Student name" value={name} required
          onChange={(e) => setName(e.target.value)} />
        <select value={gradeId} required onChange={(e) => setGradeId(e.target.value)}>
          <option value="">Grade…</option>
          {grades.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <input placeholder="07XXXXXXXX" value={mobile} required
          onChange={(e) => setMobile(e.target.value)} />
        <button disabled={busy}>Add student</button>
      </form>
      {error && <p className="error">{error}</p>}

      <input type="search" placeholder="Search by name" value={search}
        onChange={(e) => setSearch(e.target.value)} />
      <table>
        <thead><tr><th>ID</th><th>Name</th><th>Grade</th><th>Mobile</th></tr></thead>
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
    </main>
  );
}
