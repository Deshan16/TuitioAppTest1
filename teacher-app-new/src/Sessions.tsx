import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { api, ApiError, to12, ymd } from "./api";
import type { Session } from "./api";
import { Button } from "./ui";
import { c } from "./theme";

const LABEL: Record<string, string> = {
  scheduled: "Not started", ongoing: "In progress", completed: "Finished", cancelled: "Cancelled",
};

export default function Sessions({ onOpen, onSignOut }: {
  onOpen: (s: Session, date: string) => void; onSignOut: () => void;
}) {
  const [tomorrow, setTomorrow] = useState(false);
  const [list, setList] = useState<Session[]>([]);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const date = ymd(new Date(Date.now() + (tomorrow ? 86400000 : 0)));

  const load = useCallback(async () => {
    try {
      setList(await api<Session[]>(`/teacher/sessions?date=${date}`));
      setError("");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) onSignOut();
      else setError((e as Error).message);
    }
  }, [date, onSignOut]);

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <View style={s.screen}>
      <View style={s.head}>
        <Text style={s.title}>My classes</Text>
        <Button title="Sign out" quiet onPress={onSignOut} />
      </View>
      <View style={s.tabs}>
        <Button title="Today" quiet={tomorrow} onPress={() => setTomorrow(false)} />
        <Button title="Tomorrow" quiet={!tomorrow} onPress={() => setTomorrow(true)} />
      </View>
      {!!error && <Text style={s.error}>{error}</Text>}
      <FlatList
        data={list}
        keyExtractor={(x) => String(x.course_id)}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={c.lime}
          onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListEmptyComponent={<Text style={s.muted}>No classes {tomorrow ? "tomorrow" : "today"}.</Text>}
        renderItem={({ item }) => (
          <Pressable style={[s.card, item.status === "ongoing" && s.live]} onPress={() => onOpen(item, date)}>
            <Text style={s.time}>{to12(item.start_time)} – {to12(item.end_time)}{item.moved ? "  (changed)" : ""}</Text>
            <Text style={s.name}>{item.subject} · {item.grade}</Text>
            <Text style={s.muted}>{item.room} · {item.present}/{item.enrolled} present · {LABEL[item.status]}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg, paddingTop: 56, paddingHorizontal: 16 },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  title: { color: c.ink, fontSize: 24, fontWeight: "800" },
  tabs: { flexDirection: "row", gap: 8, marginBottom: 12 },
  card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.line, borderRadius: 12, padding: 14, marginBottom: 10 },
  live: { borderColor: c.lime },
  time: { color: c.lime, fontWeight: "700" },
  name: { color: c.ink, fontSize: 18, fontWeight: "700", marginVertical: 2 },
  muted: { color: c.muted },
  error: { color: c.danger, marginBottom: 8 },
});
