import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { api, ApiError, clock, ymd } from "./api";
import type { Session } from "./api";
import { Button } from "./ui";
import { c } from "./theme";

export default function SessionDetail({ initial, date, onBack, onSignOut }: {
  initial: Session; date: string; onBack: () => void; onSignOut: () => void;
}) {
  const [s, setS] = useState(initial);
  const [time, setTime] = useState(initial.start_time);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const all = await api<Session[]>(`/teacher/sessions?date=${date}`);
      const mine = all.find((x) => x.course_id === initial.course_id);
      if (mine) setS(mine);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onSignOut();
    }
  }, [date, initial.course_id, onSignOut]);

  useEffect(() => {
    const t = setInterval(refresh, 15000);
    return () => clearInterval(t);
  }, [refresh]);

  async function act(body: object, done: string) {
    setBusy(true);
    setMessage("");
    try {
      await api(`/teacher/courses/${s.course_id}/sessions/${date}`, body);
      setMessage(done);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return onSignOut();
      setMessage((e as Error).message);
    }
    await refresh();
    setBusy(false);
  }

  const isToday = date === ymd(new Date());
  const validTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const ends = s.status === "ongoing" && s.expected_end ? clock(new Date(s.expected_end * 1000)) : "—";

  return (
    <ScrollView style={st.screen} contentContainerStyle={{ padding: 16, gap: 10 }}>
      <Button title="← Back" quiet onPress={onBack} />
      <Text style={st.title}>{s.subject} · {s.grade}</Text>
      <Text style={st.muted}>{date} · {s.room}</Text>
      <View style={st.card}>
        <Text style={st.row}>Scheduled: {s.start_time} – {s.end_time}</Text>
        <Text style={st.row}>Started: {s.actual_start || "—"}</Text>
        <Text style={st.row}>Ends: {ends}{s.extra_minutes > 0 ? `  (+${s.extra_minutes} min added)` : ""}</Text>
        <Text style={st.row}>Present: {s.present} of {s.enrolled}</Text>
        <Text style={st.row}>Status: {s.status}</Text>
      </View>

      {s.status === "scheduled" && isToday && (
        <Button title="▶ Start class" disabled={busy} onPress={() => act({ action: "start" }, "Class started")} />
      )}
      {s.status === "ongoing" && (
        <>
          <Button title="+15 min" quiet disabled={busy} onPress={() => act({ action: "extend", minutes: 15 }, "Added 15 minutes")} />
          <Button title="+30 min" quiet disabled={busy} onPress={() => act({ action: "extend", minutes: 30 }, "Added 30 minutes")} />
          <Button title="■ End class" disabled={busy} onPress={() => act({ action: "end" }, "Class ended")} />
        </>
      )}
      {s.status === "scheduled" && (
        <View style={st.card}>
          <Text style={st.row}>Change the start time for {date}</Text>
          <TextInput style={st.input} value={time} onChangeText={setTime} placeholder="HH:MM, for example 16:30"
            placeholderTextColor={c.muted} keyboardType="numbers-and-punctuation" maxLength={5} />
          <Button title="Save new time" disabled={busy || !validTime || time === s.start_time}
            onPress={() => act({ action: "reschedule", start_time: time }, "Time changed. The front desk can see it.")} />
        </View>
      )}
      {s.status === "cancelled" && <Text style={st.muted}>This class is cancelled by the front desk.</Text>}
      {!!message && <Text style={st.message}>{message}</Text>}
    </ScrollView>
  );
}

const st = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg, paddingTop: 40 },
  title: { color: c.ink, fontSize: 24, fontWeight: "800" },
  muted: { color: c.muted },
  card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 14, gap: 6 },
  row: { color: c.ink, fontSize: 15 },
  input: { backgroundColor: c.bg, color: c.ink, borderWidth: 1, borderColor: c.line, borderRadius: 10, padding: 10, fontSize: 18 },
  message: { color: c.warn, fontWeight: "600" },
});
