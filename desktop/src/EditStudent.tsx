import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api } from "./api";
import type { Grade, Student } from "./api";

type Props = { student: Student; onSaved: (s: Student) => void; fail: (err: unknown) => void };

export default function EditStudent({ student, onSaved, fail }: Props) {
  const [grades, setGrades] = useState<Grade[]>([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => { api<Grade[]>("/grades").then(setGrades).catch(fail); }, [fail]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = new FormData(e.currentTarget);
    try {
      onSaved(await api<Student>(`/students/${student.id}`, {
        name: v.get("name"),
        grade_id: Number(v.get("grade")),
        mobiles: String(v.get("mobiles")).split(",").map((m) => m.trim()).filter(Boolean),
      }, "PUT"));
      setSaved(true);
    } catch (err) {
      fail(err);
    }
  }

  if (grades.length === 0) return null;
  return (
    <form className="row" onSubmit={submit} onChange={() => setSaved(false)}>
      <input name="name" defaultValue={student.name} required />
      <select name="grade" defaultValue={student.grade_id}>
        {grades.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
      </select>
      <input name="mobiles" defaultValue={student.mobiles.join(", ")} required />
      <button>{saved ? "Saved" : "Save changes"}</button>
    </form>
  );
}
