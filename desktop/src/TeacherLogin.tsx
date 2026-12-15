import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError } from "./api";

type Login = { has_login: boolean; username: string; active: boolean };

// The teacher's phone-app login. Only admins can manage it, so others see nothing here.
export default function TeacherLogin({ teacherId, fail }: { teacherId: number; fail: (e: unknown) => void }) {
  const [login, setLogin] = useState<Login | null>(null);
  const [hidden, setHidden] = useState(false);
  const [message, setMessage] = useState("");
  const path = `/teachers/${teacherId}/login`;

  const handle = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 403) setHidden(true);
    else if (e instanceof ApiError && e.status !== 401) setMessage(e.message);
    else fail(e);
  }, [fail]);

  const load = useCallback(() => {
    api<Login>(path).then(setLogin).catch(handle);
  }, [path, handle]);

  useEffect(load, [load]);

  async function save(e: FormEvent<HTMLFormElement>, method: string) {
    e.preventDefault();
    const form = e.currentTarget;
    setMessage("");
    try {
      await api(path, Object.fromEntries(new FormData(form)), method);
      form.reset();
      setMessage(method === "POST" ? "Login created" : "Password changed");
      load();
    } catch (err) {
      handle(err);
    }
  }

  async function setActive(active: boolean) {
    setMessage("");
    try {
      await api(path, { active }, "PUT");
      load();
    } catch (err) {
      handle(err);
    }
  }

  if (hidden || !login) return null;
  return (
    <section className="card">
      <h3>Teacher app login</h3>
      {login.has_login ? (
        <>
          <p>Username: <strong>{login.username}</strong> · {login.active ? "Active" : "Disabled"}</p>
          <form className="row" onSubmit={(e) => save(e, "PUT")}>
            <input name="password" type="password" placeholder="New password (10+ characters)" minLength={10} required />
            <button>Reset password</button>
            <button type="button" onClick={() => setActive(!login.active)}>
              {login.active ? "Disable login" : "Enable login"}
            </button>
          </form>
        </>
      ) : (
        <form className="row" onSubmit={(e) => save(e, "POST")}>
          <input name="username" placeholder="Username" required />
          <input name="password" type="password" placeholder="Password (10+ characters)" minLength={10} required />
          <button>Create login</button>
        </form>
      )}
      {message && <p>{message}</p>}
    </section>
  );
}
