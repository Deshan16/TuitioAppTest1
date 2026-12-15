import { Platform, Pressable, StyleSheet, Text } from "react-native";
import DateTimePicker, { DateTimePickerAndroid } from "@react-native-community/datetimepicker";
import { to12 } from "./api";
import { c } from "./theme";

const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};
const toHHMM = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// The phone's own clock picker. The value stays "HH:MM" for the server but is shown as AM/PM.
export default function TimeField({ value, onChange }: { value: string; onChange: (hhmm: string) => void }) {
  if (Platform.OS === "android") {
    return (
      <Pressable style={s.field} onPress={() => DateTimePickerAndroid.open({
        value: toDate(value), mode: "time", is24Hour: false,
        onChange: (e, d) => { if (e.type === "set" && d) onChange(toHHMM(d)); },
      })}>
        <Text style={s.text}>🕒  {to12(value)}</Text>
      </Pressable>
    );
  }
  return (
    <DateTimePicker value={toDate(value)} mode="time" display="compact" themeVariant="dark"
      onChange={(_, d) => { if (d) onChange(toHHMM(d)); }} />
  );
}

const s = StyleSheet.create({
  field: { backgroundColor: c.bg, borderWidth: 1, borderColor: c.line, borderRadius: 10, padding: 12 },
  text: { color: c.ink, fontSize: 20, fontWeight: "700" },
});
