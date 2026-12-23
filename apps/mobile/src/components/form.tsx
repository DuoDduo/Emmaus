import { Check, ChevronDown, X } from "lucide-react-native";
import { useState } from "react";
import { Alert, FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { fonts, radius, useTheme } from "@/lib/theme";

export interface Option<T extends string> {
  value: T;
  label: string;
}

/** A labelled choice from a list, which opens over the page. */
export function Select<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
  placeholder = "Choose…",
  disabled,
}: {
  label: string;
  hint?: string;
  value: T | "";
  options: Option<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const chosen = options.findIndex((option) => option.value === value);
  const shown = options[chosen]?.label ?? placeholder;

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: t.text }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${shown}`}
        accessibilityHint="Opens a list of choices"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={() => setOpen(true)}
        style={[
          styles.box,
          { borderColor: t.line, backgroundColor: t.surface, opacity: disabled ? 0.5 : 1 },
        ]}
      >
        <Text numberOfLines={1} style={[styles.value, { color: chosen >= 0 ? t.text : t.text2 }]}>
          {shown}
        </Text>
        <ChevronDown color={t.text2} size={18} />
      </Pressable>
      {hint ? <Text style={[styles.hint, { color: t.text2 }]}>{hint}</Text> : null}

      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
          <View style={[styles.head, { borderBottomColor: t.line }]}>
            <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
              {label}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              onPress={() => setOpen(false)}
              style={styles.close}
            >
              <X color={t.text} size={22} />
            </Pressable>
          </View>
          <FlatList
            data={options}
            keyExtractor={(option) => option.value}
            initialScrollIndex={chosen > 4 ? chosen - 2 : 0}
            getItemLayout={(_, i) => ({ length: ROW, offset: ROW * i, index: i })}
            renderItem={({ item }) => (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: item.value === value }}
                onPress={() => {
                  setOpen(false);
                  onChange(item.value);
                }}
                style={({ pressed }) => [
                  styles.option,
                  { borderBottomColor: t.line },
                  pressed && { backgroundColor: t.panel },
                ]}
              >
                <Text numberOfLines={1} style={[styles.value, { color: t.text }]}>
                  {item.label}
                </Text>
                {item.value === value ? <Check color={t.link} size={20} /> : null}
              </Pressable>
            )}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

/** A tick box with a line of explanation. */
export function CheckRow({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={[styles.check, { opacity: disabled ? 0.5 : 1 }]}
    >
      <View
        style={[
          styles.tick,
          { borderColor: checked ? t.action : t.text2 },
          checked && { backgroundColor: t.action },
        ]}
      >
        {checked ? <Check color={t.onAction} size={14} strokeWidth={3} /> : null}
      </View>
      <View style={styles.checkText}>
        <Text style={[styles.checkLabel, { color: t.text }]}>{label}</Text>
        {description ? <Text style={[styles.hint, { color: t.text2 }]}>{description}</Text> : null}
      </View>
    </Pressable>
  );
}

/** Asks before something that is hard to take back; runs `onYes` only if they agree. */
export function confirm(options: {
  title: string;
  body?: string;
  yes: string;
  no?: string;
  danger?: boolean;
  onYes: () => void;
}) {
  Alert.alert(options.title, options.body, [
    { text: options.no ?? "Cancel", style: "cancel" },
    {
      text: options.yes,
      style: options.danger ? "destructive" : "default",
      onPress: options.onYes,
    },
  ]);
}

const ROW = 56;

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontFamily: fonts.uiSemibold, fontSize: 14, lineHeight: 19 },
  box: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: 16,
  },
  value: { flex: 1, fontFamily: fonts.ui, fontSize: 16 },
  hint: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 20,
    paddingRight: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 20, lineHeight: 26 },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  option: {
    height: ROW,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 20,
    borderBottomWidth: 1,
  },
  check: { flexDirection: "row", gap: 12 },
  tick: {
    width: 22,
    height: 22,
    marginTop: 1,
    borderWidth: 1.5,
    borderRadius: 5,
    alignItems: "center",
    justifyContent: "center",
  },
  checkText: { flex: 1, gap: 2 },
  checkLabel: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 23 },
});
