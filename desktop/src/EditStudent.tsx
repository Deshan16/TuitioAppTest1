import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api } from "./api";
import type { Grade, Student } from "./api";
import "./timetable.css";

type Props = { student: Student; onSaved: (s: Student) => void; fail: (err: unknown) => void };

// Details are read-only until staff choose to edit, to prevent accidental changes.
export default function EditStudent({ student, onSaved, fail }: Props) {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [editing, setEditing] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api<Grade[]>("/grades").then(setGrades).catch(fail); }, [fail]);

  function stop() {
    setEditing(false);
    setDirty(false);
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing || !dirty) return;
    const v = new FormData(e.currentTarget);
    setBusy(true);
    try {
      onSaved(await api<Student>(`/students/${student.id}`, {
        name: v.get("name"),
        grade_id: Number(v.get("grade")),
        mobiles: String(v.get("mobiles")).split(",").map((m) => m.trim()).filter(Boolean),
      }, "PUT"));
      stop();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }

  if (grades.length === 0) return null;
  return (
    // A new key resets the fields to the saved values after Cancel.
    <form key={String(editing)} className="row" onSubmit={submit} onChange={() => setDirty(true)}>
      <fieldset className="plain" disabled={!editing || busy}>
        <input name="name" aria-label="Name" defaultValue={student.name} required />
        <select name="grade" aria-label="Grade" defaultValue={student.grade_id}>
          {grades.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        <input name="mobiles" aria-label="Mobile numbers" defaultValue={student.mobiles.join(", ")} required />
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
  );
}
