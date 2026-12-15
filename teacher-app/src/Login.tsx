import { useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { api, saveToken } from "./api";
import { Button } from "./ui";
import { c } from "./theme";

export default function Login({ onLogin }: { onLogin: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const { token } = await api<{ token: string }>("/auth/login", { username: username.trim(), password });
      await saveToken(token);
      onLogin();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <View style={s.box}>
      <Text style={s.title}>ACME Institute</Text>
      <Text style={s.sub}>Teacher sign in</Text>
      <TextInput style={s.input} placeholder="Username" placeholderTextColor={c.muted}
        autoCapitalize="none" autoCorrect={false} value={username} onChangeText={setUsername} />
      <TextInput style={s.input} placeholder="Password" placeholderTextColor={c.muted}
        secureTextEntry value={password} onChangeText={setPassword} />
      <Button title={busy ? "Signing in…" : "Sign in"} onPress={submit} disabled={busy || !username || !password} />
      {!!error && <Text style={s.error}>{error}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  box: { flex: 1, justifyContent: "center", padding: 28, gap: 12, backgroundColor: c.bg },
  title: { color: c.ink, fontSize: 28, fontWeight: "800" },
  sub: { color: c.muted, marginBottom: 12 },
  input: { backgroundColor: c.surface, color: c.ink, borderWidth: 1, borderColor: c.line, borderRadius: 10, padding: 12, fontSize: 16 },
  error: { color: c.danger },
});
