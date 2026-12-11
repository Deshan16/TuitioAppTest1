import { useCallback, useEffect, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { api, ApiError } from "./api";
import { courseLabel } from "./CourseCard";
import type { Course } from "./CourseCard";
import { today } from "./StudentDetail";

type Item = { id: number; name: string };
type Fee = { from_month: string; monthly_fee_cents: number; admission_fee_cents: number };
type Values = Record<string, string>;

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const LISTS = ["subjects", "grades", "classrooms", "teachers"] as const;

function Form({ button, save, children }: {
  button: string; save: (v: Values) => Promise<void>; children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    setBusy(true);
    try {
      await save(Object.fromEntries(new FormData(form)) as Values);
      form.reset();
    } catch {
      // the caller has already shown the error
    } finally {
      setBusy(false);
    }
  }
  return <form className="row" onSubmit={submit}>{children}<button disabled={busy}>{button}</button></form>;
}

const Select = ({ name, label, items }: { name: string; label: string; items: Item[] }) => (
  <select name={name} required defaultValue="">
    <option value="" disabled>{label}…</option>
    {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
  </select>
);

type Props = { tab: "Basics" | "Classes" | "Fees"; onExpired: () => void };

export default function Setup({ tab, onExpired }: Props) {
  const [lists, setLists] = useState<Record<string, Item[]>>({});
  const [courses, setCourses] = useState<Course[]>([]);
  const [fees, setFees] = useState<Record<number, Fee[]>>({});
  const [message, setMessage] = useState("");

  const fail = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) onExpired();
    else setMessage((err as Error).message);
  }, [onExpired]);

  const load = useCallback(async () => {
    try {
      const found = await Promise.all(LISTS.map((l) => api<Item[]>(`/${l}`)));
      setLists(Object.fromEntries(LISTS.map((l, i) => [l, found[i]])));
      const options = await api<Course[]>("/course-options");
      setCourses(options);
      const prices = await Promise.all(options.map((c) => api<Fee[]>(`/courses/${c.id}/fees`)));
      setFees(Object.fromEntries(options.map((c, i) => [c.id, prices[i]])));
    } catch (err) {
      fail(err);
    }
  }, [fail]);

  useEffect(() => { load(); }, [load]);

  async function send(path: string, body: object, method = "POST") {
    setMessage("");
    try {
      await api(path, body, method);
    } catch (err) {
      fail(err);
      throw err;
    }
    setMessage("Saved");
    await load();
  }

  return (
    <main>
      {message && <p className="message">{message}</p>}
      {tab === "Basics" && LISTS.map((l) => (
        <section className="card" key={l}>
          <h3>{l[0].toUpperCase() + l.slice(1)}</h3>
          <p>{lists[l]?.map((i) => i.name).join(", ") || "None yet"}</p>
          <Form button="Add" save={(v) =>
            send(`/${l}`, l === "teachers" ? { name: v.name, mobiles: [v.mobile] } : v)}>
            <input name="name" placeholder="Name" required />
            {l === "teachers" && <input name="mobile" placeholder="07XXXXXXXX" required />}
          </Form>
        </section>
      ))}

      {tab === "Classes" && <section className="card">
        <h3>New class</h3>
        <Form button="Add class" save={(v) => send("/courses", {
          subject_id: Number(v.subject), grade_id: Number(v.grade), teacher_id: Number(v.teacher),
          class_room_id: Number(v.room), weekday: Number(v.weekday),
          start_time: v.start, duration: Number(v.duration),
        })}>
          <Select name="subject" label="Subject" items={lists.subjects ?? []} />
          <Select name="grade" label="Grade" items={lists.grades ?? []} />
          <Select name="teacher" label="Teacher" items={lists.teachers ?? []} />
          <Select name="room" label="Classroom" items={lists.classrooms ?? []} />
          <Select name="weekday" label="Day" items={DAYS.map((name, i) => ({ id: i + 1, name }))} />
          <input name="start" type="time" required />
          <input name="duration" type="number" min="1" max="720" placeholder="Minutes" required />
        </Form>
      </section>}

      {tab === "Fees" && courses.map((c) => (
        <section className="card" key={c.id}>
          <h4>{courseLabel(c)}</h4>
          {fees[c.id]?.map((f) => (
            <p key={f.from_month}>
              From {f.from_month}: Rs. {f.monthly_fee_cents / 100} a month,
              Rs. {f.admission_fee_cents / 100} admission
            </p>
          ))}
          {fees[c.id]?.length === 0 && <p className="error">Fees not set</p>}
          <Form button="Set fees" save={(v) => send(`/courses/${c.id}/fees`, {
            from_month: v.from,
            monthly_fee_cents: Math.round(Number(v.monthly) * 100),
            admission_fee_cents: Math.round(Number(v.admission) * 100),
          }, "PUT")}>
            <input name="from" type="month" defaultValue={today().slice(0, 7)} required />
            <input name="monthly" type="number" min="0" placeholder="Monthly Rs." required />
            <input name="admission" type="number" min="0" placeholder="Admission Rs." required />
          </Form>
        </section>
      ))}
    </main>
  );
}
