import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, Search } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { fonts, radius, useTheme } from "@/lib/theme";

/** One box to type a reference in, with its Go button inside. */
export function JumpField({
  value,
  onChange,
  onGo,
  label = "Jump to reference",
  hideLabel,
  hint,
  placeholder = "John 3:16 or Psalm 23",
}: {
  value: string;
  onChange: (value: string) => void;
  onGo: () => void;
  label?: string;
  hideLabel?: boolean;
  hint?: string;
  placeholder?: string;
}) {
  const t = useTheme();
  const ready = Boolean(value.trim());
  return (
    <View style={styles.field}>
      {hideLabel ? null : <Text style={[styles.label, { color: t.text }]}>{label}</Text>}
      <View style={[styles.box, { backgroundColor: t.surface, borderColor: t.line }]}>
        <Search color={t.text2} size={18} />
        <TextInput
          accessibilityLabel={label}
          accessibilityHint={hint}
          value={value}
          onChangeText={onChange}
          onSubmitEditing={() => {
            if (ready) onGo();
          }}
          placeholder={hideLabel ? `${label}, ${placeholder}` : placeholder}
          placeholderTextColor={t.text2}
          maxLength={60}
          autoCorrect={false}
          returnKeyType="go"
          style={[styles.input, { color: t.text }]}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Go to this reference"
          accessibilityState={{ disabled: !ready }}
          disabled={!ready}
          hitSlop={4}
          onPress={onGo}
          style={[styles.go, { backgroundColor: ready ? t.action : t.chip }]}
        >
          <ArrowRight color={ready ? t.onAction : t.text2} size={18} />
        </Pressable>
      </View>
      {hint ? <Text style={[styles.hint, { color: t.text2 }]}>{hint}</Text> : null}
    </View>
  );
}

/**
 * How to get anywhere in the Bible, always at the top of the reader: type a reference, step
 * to the one before or after, choose a book, chapter and verse, or change the translation.
 */
export function ReaderBar({
  draft,
  onDraft,
  onGo,
  passage,
  onPick,
  translation,
  onTranslation,
  onStep,
  canStep,
  unit,
}: {
  draft: string;
  onDraft: (value: string) => void;
  onGo: () => void;
  passage: string;
  onPick: () => void;
  /** Its short name; left out when there is only one. */
  translation?: string;
  onTranslation: () => void;
  onStep: (direction: 1 | -1) => void;
  canStep: (direction: 1 | -1) => boolean;
  unit: string;
}) {
  const t = useTheme();
  const step = (direction: 1 | -1) => {
    const Icon = direction === -1 ? ChevronLeft : ChevronRight;
    const able = canStep(direction);
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${direction === -1 ? "Previous" : "Next"} ${unit}`}
        accessibilityState={{ disabled: !able }}
        disabled={!able}
        onPress={() => onStep(direction)}
        style={[styles.step, { opacity: able ? 1 : 0.35 }]}
      >
        <Icon color={t.text} size={22} />
      </Pressable>
    );
  };
  return (
    <View style={[styles.bar, { backgroundColor: t.bg, borderBottomColor: t.line }]}>
      <JumpField hideLabel value={draft} onChange={onDraft} onGo={onGo} />
      <View style={styles.row}>
        {step(-1)}
        <Choice grow label={`${passage}. Choose a book, chapter and verse`} onPress={onPick}>
          {passage}
        </Choice>
        {step(1)}
        {translation ? (
          <Choice label={`Translation, ${translation}`} onPress={onTranslation}>
            {translation}
          </Choice>
        ) : null}
      </View>
    </View>
  );
}

function Choice({
  label,
  grow,
  onPress,
  children,
}: {
  label: string;
  grow?: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        grow ? styles.grow : styles.short,
        { backgroundColor: pressed ? t.panel : t.chip },
      ]}
    >
      <Text numberOfLines={1} style={[styles.choiceText, { color: t.text }]}>
        {children}
      </Text>
      <ChevronDown color={t.text2} size={16} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontFamily: fonts.uiSemibold, fontSize: 14, lineHeight: 19 },
  hint: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 },
  box: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingLeft: 14,
    paddingRight: 5,
  },
  input: { flex: 1, minWidth: 0, height: 48, padding: 0, fontFamily: fonts.ui, fontSize: 16 },
  go: {
    width: 40,
    height: 40,
    borderRadius: radius.input - 2,
    alignItems: "center",
    justifyContent: "center",
  },
  bar: {
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 2 },
  step: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  choice: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: radius.chip,
    paddingHorizontal: 14,
  },
  grow: { flex: 1, minWidth: 0 },
  short: { maxWidth: 120, marginLeft: 4 },
  choiceText: { flexShrink: 1, fontFamily: fonts.uiSemibold, fontSize: 15, lineHeight: 20 },
});
