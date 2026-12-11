import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "./api";

type Account = { id: number; username: string; role: string; active: boolean };

export default function Staff({ onExpired }: { onExpired: () => void }) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [message, setMessage] = useState("");

  const fail = useCallback((err: unknown) => {
    if (err instanceof ApiError && err.status === 401) onExpired();
    else setMessage((err as Error).message);
  }, [onExpired]);

  const load = useCallback(() => {
    api<Account[]>("/staff").then(setAccounts).catch(fail);
  }, [fail]);

  useEffect(load, [load]);

  async function save(e: FormEvent<HTMLFormElement>, path: string, method: string) {
    e.preventDefault();
    const form = e.currentTarget;
    setMessage("");
    try {
      await api(path, Object.fromEntries(new FormData(form)), method);
      form.reset();
      setMessage("Saved");
      load();
    } catch (err) {
      fail(err);
    }
  }

  async function setActive(a: Account) {
    setMessage("");
    try {
      await api(`/staff/${a.id}`, { active: !a.active }, "PUT");
      load();
    } catch (err) {
      fail(err);
    }
  }

  return (
    <main>
      <section className="card">
        <h3>Staff accounts</h3>
        <form className="row" onSubmit={(e) => save(e, "/staff", "POST")}>
          <input name="username" placeholder="Username" required />
          <input name="password" type="password" placeholder="Password (10+ characters)" minLength={10} required />
          <select name="role" defaultValue="front_desk">
            <option value="front_desk">Front desk</option>
            <option value="admin">Admin</option>
          </select>
          <button>Add account</button>
        </form>
        {message && <p>{message}</p>}
        {accounts.map((a) => (
          <form className="row" key={a.id} onSubmit={(e) => save(e, `/staff/${a.id}`, "PUT")}>
            <span>{a.username} ({a.role}){a.active ? "" : " · disabled"}</span>
            <input name="password" type="password" placeholder="New password" minLength={10} required />
            <button>Reset password</button>
            <button type="button" onClick={() => setActive(a)}>{a.active ? "Disable" : "Enable"}</button>
          </form>
        ))}
      </section>
    </main>
  );
}
