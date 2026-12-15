import logoFull from "./assets/logo-full.png";
import { useState } from "react";
import type { FormEvent } from "react";
import { api, setToken } from "./api";

export default function Login({ onLogin }: { onLogin: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { token } = await api<{ token: string }>("/auth/login", { username, password });
      setToken(token);
      onLogin();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form className="login" onSubmit={submit}>
      <img className="login-logo" src={logoFull} alt="ACME Institute" />
      <h1>Tuition Manager</h1>
      <input placeholder="Username" value={username} autoFocus required
        onChange={(e) => setUsername(e.target.value)} />
      <input placeholder="Password" type="password" value={password} required
        onChange={(e) => setPassword(e.target.value)} />
      <button disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
