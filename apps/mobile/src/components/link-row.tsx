import { ChevronRight, type LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Card } from "@/components/ui";
import { fonts, radius, useTheme } from "@/lib/theme";

/** Several LinkRows in one panel. */
export function LinkRows({ children }: { children: ReactNode }) {
  return <Card style={styles.rows}>{children}</Card>;
}

/** One place to go: an icon, its name, a line about it, and how many things wait there. */
export function LinkRow({
  icon: Icon,
  label,
  hint,
  count,
  last,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  hint?: string;
  /** Things that need this person. Nothing shows for 0. */
  count?: number;
  last?: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[label, hint, count ? `${count} waiting` : ""]
        .filter(Boolean)
        .join(". ")}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        !last && { borderBottomWidth: 1, borderBottomColor: t.line },
        pressed && { backgroundColor: t.panel },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: t.chip }]}>
        <Icon color={t.text} size={20} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.label, { color: t.text }]}>{label}</Text>
        {hint ? <Text style={[styles.hint, { color: t.text2 }]}>{hint}</Text> : null}
      </View>
      {count ? (
        <View style={[styles.count, { backgroundColor: t.accent }]}>
          <Text maxFontSizeMultiplier={1.2} style={[styles.countText, { color: t.onAccent }]}>
            {count > 99 ? "99+" : count}
          </Text>
        </View>
      ) : null}
      <ChevronRight color={t.text2} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rows: { padding: 0, gap: 0, overflow: "hidden" },
  row: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.input,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, minWidth: 0 },
  label: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 23 },
  hint: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  count: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  countText: { fontFamily: fonts.uiBold, fontSize: 13 },
});
