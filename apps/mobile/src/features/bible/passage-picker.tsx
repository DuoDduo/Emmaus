import { useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "@/components/ui";
import { BOOKS } from "@/features/bible/books";
import { fonts, radius, useTheme } from "@/lib/theme";

/** A full-screen chooser: tap a book, then a chapter. Calls onPick("John 3"). */
export function PassagePicker({
  visible,
  onClose,
  onPick,
}: {
  visible: boolean;
  onClose: () => void;
  onPick: (reference: string) => void;
}) {
  const t = useTheme();
  const [book, setBook] = useState<number | null>(null);
  const chosen = book === null ? null : BOOKS[book]!;

  const close = () => {
    setBook(null);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={close}>
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={["top", "bottom"]}>
        <View style={[styles.head, { borderBottomColor: t.line }]}>
          <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
            {chosen ? chosen.name : "Choose a book"}
          </Text>
          <Pressable accessibilityRole="button" onPress={close} hitSlop={12}>
            <Text style={[styles.close, { color: t.link }]}>Close</Text>
          </Pressable>
        </View>

        {chosen ? (
          <View style={styles.body}>
            <Text style={[styles.hint, { color: t.text2 }]}>Choose a chapter</Text>
            <FlatList
              data={Array.from({ length: chosen.chapters }, (_, i) => i + 1)}
              keyExtractor={(n) => String(n)}
              numColumns={5}
              columnWrapperStyle={styles.gridRow}
              contentContainerStyle={styles.grid}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${chosen.name} chapter ${item}`}
                  onPress={() => {
                    onPick(`${chosen.name} ${item}`);
                    close();
                  }}
                  style={({ pressed }) => [
                    styles.cell,
                    { backgroundColor: t.surface, borderColor: t.line },
                    pressed && { backgroundColor: t.chip },
                  ]}
                >
                  <Text style={[styles.cellText, { color: t.text }]}>{item}</Text>
                </Pressable>
              )}
            />
            <Button label="Back to books" variant="secondary" onPress={() => setBook(null)} />
          </View>
        ) : (
          <FlatList
            data={BOOKS}
            keyExtractor={(b) => b.name}
            contentContainerStyle={styles.list}
            renderItem={({ item, index }) => (
              <Pressable
                accessibilityRole="button"
                onPress={() => setBook(index)}
                style={({ pressed }) => [
                  styles.bookRow,
                  { borderBottomColor: t.line },
                  pressed && { backgroundColor: t.chip },
                ]}
              >
                {index === 0 || index === 39 ? (
                  <Text style={[styles.testament, { color: t.text2 }]}>
                    {index === 0 ? "Old Testament" : "New Testament"}
                  </Text>
                ) : null}
                <Text style={[styles.bookName, { color: t.text }]}>{item.name}</Text>
              </Pressable>
            )}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  title: { fontFamily: fonts.display, fontSize: 24 },
  close: { fontFamily: fonts.uiSemibold, fontSize: 16 },
  body: { flex: 1, padding: 20, gap: 12 },
  hint: { fontFamily: fonts.uiMedium, fontSize: 15 },
  grid: { gap: 10, paddingBottom: 12 },
  gridRow: { gap: 10 },
  cell: {
    flex: 1,
    maxWidth: "18%",
    aspectRatio: 1,
    borderRadius: radius.card,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  cellText: { fontFamily: fonts.uiSemibold, fontSize: 17 },
  list: { paddingBottom: 24 },
  bookRow: {
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  testament: {
    fontFamily: fonts.uiSemibold,
    fontSize: 12,
    textTransform: "uppercase",
    marginBottom: 6,
  },
  bookName: { fontFamily: fonts.ui, fontSize: 17 },
});
