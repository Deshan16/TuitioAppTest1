import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "./api";
import TeacherLogin from "./TeacherLogin";
import "./pages.css";
import "./timetable.css";

type Teacher = { id: number; name: string; mobiles: string[] };

const splitMobiles = (v: FormDataEntryValue | null) =>
  String(v ?? "").split(",").map((m) => m.trim()).filter(Boolean);

// Details stay read-only until staff choose to edit, like the student screen.
function TeacherDetail({ teacher, onBack, onSaved, fail }: {
  teacher: Teacher; onBack: () => void; onSaved: (t: Teacher) => void; fail: (e: unknown) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  const stop = () => { setEditing(false); setDirty(false); };

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing || !dirty) return;
    const v = new FormData(e.currentTarget);
    setBusy(true);
    try {
      onSaved(await api<Teacher>(`/teachers/${teacher.id}`, {
        name: v.get("name"), mobiles: splitMobiles(v.get("mobiles")),
      }, "PUT"));
      stop();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <p><button onClick={onBack}>← All teachers</button></p>
      <h3>{teacher.name} <small>#{teacher.id}</small></h3>
      <form key={String(editing)} className="row" onSubmit={submit} onChange={() => setDirty(true)}>
        <fieldset className="plain" disabled={!editing || busy}>
          <input name="name" aria-label="Name" defaultValue={teacher.name} required />
          <input name="mobiles" aria-label="Mobile numbers" placeholder="07XXXXXXXX (comma separated)"
            defaultValue={teacher.mobiles.join(", ")} />
        </fieldset>
        {editing ? (
          <>
            <button key="save" disabled={!dirty || busy}>Save changes</button>
            <button key="cancel" type="button" onClick={stop}>Cancel</button>
          </>
        ) : (
          <button key="edit" type="button" onClick={() => setEditing(true)}>✎ Edit details</button>
        )}
      </form>
      <TeacherLogin teacherId={teacher.id} fail={fail} />
    </>
  );
}

export default function Teachers({ onExpired }: { onExpired: () => void }) {
  const [teachers, setTeachers] = useState<Teacher[]>([]);
  const [filter, setFilter] = useState("");
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Teacher | null>(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  const fail = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) onExpired();
    else setError((err as Error).message);
  }, [onExpired]);

  useEffect(() => {
    api<Teacher[]>("/teachers").then(setTeachers).catch(fail);
  }, [version, fail]);

  async function add(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    try {
      await api("/teachers", { name: v.get("name"), mobiles: splitMobiles(v.get("mobiles")) });
      setAdding(false);
      setVersion((n) => n + 1);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  if (selected) {
    return <TeacherDetail teacher={selected} fail={fail}
      onBack={() => { setSelected(null); setVersion((n) => n + 1); }} onSaved={setSelected} />;
  }

  const q = filter.toLowerCase();
  const shown = teachers.filter((t) => `${t.name} ${t.mobiles.join(" ")}`.toLowerCase().includes(q));

  return (
    <>
      <div className="toolbar">
        <input type="search" placeholder="Search teachers by name or number" value={filter} autoFocus
          onChange={(e) => setFilter(e.target.value)} />
        <button onClick={() => setAdding(!adding)}>{adding ? "Close" : "+ Add teacher"}</button>
      </div>
      {error && <p className="error">{error}</p>}

      {adding && (
        <form className="card panel" onSubmit={add}>
          <h3>New teacher</h3>
          <div className="row">
            <input name="name" placeholder="Full name" required autoFocus />
            <input name="mobiles" placeholder="07XXXXXXXX (comma separated)" />
            <button disabled={busy}>Save teacher</button>
          </div>
        </form>
      )}

      <table>
        <thead><tr><th>ID</th><th>Name</th><th>Mobile</th></tr></thead>
        <tbody>
          {shown.map((t) => (
            <tr key={t.id} className="clickable" onClick={() => setSelected(t)}>
              <td>{t.id}</td><td>{t.name}</td><td>{t.mobiles.join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {shown.length === 0 && <p>No teachers found.</p>}
    </>
  );
}
