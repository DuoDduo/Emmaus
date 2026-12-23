import { useSyncExternalStore } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "@/components/ui";
import { fonts, radius, useTheme } from "@/lib/theme";

interface Question {
  title: string;
  body?: string;
  yes: string;
  no?: string;
  danger?: boolean;
  onYes: () => void;
  /** A second thing they could do instead, under the first. */
  other?: { label: string; danger?: boolean; onPress: () => void };
}

let current: Question | null = null;
const listeners = new Set<() => void>();

function show(question: Question | null) {
  current = question;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Asks before something that is hard to take back; runs `onYes` only if they agree. Drawn
 * by <Dialogs> in Emmaus's own look, not the phone's. */
export function confirm(question: Question) {
  show(question);
}

/** Where questions appear. Once, at the top of the app (see app/_layout.tsx). */
export function Dialogs() {
  const t = useTheme();
  const question = useSyncExternalStore(subscribe, () => current);
  if (!question) return null;
  const { title, body, yes, no = "Cancel", danger, onYes, other } = question;

  const close = () => show(null);
  // Close first: what they chose may ask something else.
  const choose = (action: () => void) => () => {
    close();
    action();
  };

  return (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={close}>
      <View style={styles.page}>
        <Pressable accessibilityLabel={no} onPress={close} style={styles.backdrop} />
        <View
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[styles.card, { backgroundColor: t.surface, borderColor: t.line }]}
        >
          <ScrollView contentContainerStyle={styles.words} style={styles.scroll}>
            <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
              {title}
            </Text>
            {body ? <Text style={[styles.body, { color: t.text2 }]}>{body}</Text> : null}
          </ScrollView>
          <View style={styles.actions}>
            <Button label={yes} variant={danger ? "danger" : "primary"} onPress={choose(onYes)} />
            {other ? (
              <Button
                label={other.label}
                variant={other.danger ? "danger" : "secondary"}
                onPress={choose(other.onPress)}
              />
            ) : null}
            <Button label={no} variant="ghost" onPress={close} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(8,16,12,0.72)" },
  card: {
    width: "100%",
    maxWidth: 400,
    maxHeight: "85%",
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 20,
    gap: 20,
  },
  scroll: { flexGrow: 0 },
  words: { gap: 8 },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 29 },
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 24 },
  actions: { gap: 8 },
});
