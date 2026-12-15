import { Pressable, StyleSheet, Text } from "react-native";
import { c } from "./theme";

export function Button({ title, onPress, quiet, disabled }: {
  title: string; onPress: () => void; quiet?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled}
      style={({ pressed }) => [s.btn, quiet && s.quiet, pressed && { opacity: 0.7 }, disabled && { opacity: 0.4 }]}>
      <Text style={[s.text, quiet && { color: c.ink }]}>{title}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  btn: { backgroundColor: c.limeDark, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 10, alignItems: "center" },
  quiet: { backgroundColor: c.raised, borderWidth: 1, borderColor: c.line },
  text: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
