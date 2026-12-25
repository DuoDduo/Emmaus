import { BOOKS, passageReference, type PassagePosition } from "@emmaus/shared";
import { ChevronLeft, X } from "lucide-react-native";
import { useEffect, useState } from "react";
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ErrorState, LoadingState, Segmented } from "@/components/ui";
import { useVerses } from "@/features/bible/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { errorMessage } from "@/lib/api-client";
import { fonts, radius, useTheme } from "@/lib/theme";

/** How many books are in the Old Testament, which come first in BOOKS. */
const OLD = 39;

type Testament = "old" | "new";

/**
 * A full-screen chooser: book, then chapter, then the whole chapter or one verse. Opens on
 * the testament being read. Calls onPick("John 3") or onPick("John 3:16").
 */
export function PassagePicker({
  visible,
  current,
  translation,
  onClose,
  onPick,
}: {
  visible: boolean;
  current: PassagePosition | null;
  translation: string;
  onClose: () => void;
  onPick: (reference: string) => void;
}) {
  const t = useTheme();
  const [testament, setTestament] = useState<Testament>("new");
  const [book, setBook] = useState<number | null>(null);
  const [chapter, setChapter] = useState<number | null>(null);
  const place = book === null ? null : BOOKS[book]!;

  const reading = current?.book;
  useEffect(() => {
    if (!visible) return;
    setBook(null);
    setChapter(null);
    if (reading !== undefined) setTestament(reading < OLD ? "old" : "new");
  }, [visible, reading]);

  const back = () => {
    if (chapter !== null && place!.chapters > 1) setChapter(null);
    else if (book !== null) {
      setChapter(null);
      setBook(null);
    } else onClose();
  };
  const pick = (verse?: number) => {
    onPick(passageReference({ book: book!, chapter: chapter!, start: verse }));
    onClose();
  };
  const from = testament === "old" ? 0 : OLD;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={back}>
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }} edges={["top", "bottom"]}>
        <View style={[styles.head, { borderBottomColor: t.line }]}>
          {place ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={back}
              style={styles.icon}
            >
              <ChevronLeft color={t.text} size={24} />
            </Pressable>
          ) : (
            <View style={styles.inset} />
          )}
          <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
            {!place
              ? "Choose a book"
              : chapter === null
                ? place.name
                : passageReference({ book: book!, chapter })}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            onPress={onClose}
            style={styles.icon}
          >
            <X color={t.text} size={22} />
          </Pressable>
        </View>

        {!place ? (
          <>
            <View style={styles.testament}>
              <Segmented
                value={testament}
                onChange={setTestament}
                options={[
                  { value: "old", label: "Old Testament" },
                  { value: "new", label: "New Testament" },
                ]}
              />
            </View>
            <FlatList
              key={testament}
              data={testament === "old" ? BOOKS.slice(0, OLD) : BOOKS.slice(OLD)}
              keyExtractor={(b) => b.id}
              numColumns={2}
              initialNumToRender={OLD}
              columnWrapperStyle={styles.gap}
              contentContainerStyle={styles.grid}
              renderItem={({ item, index }) => (
                <Tile
                  wide
                  label={item.name}
                  current={from + index === reading}
                  onPress={() => {
                    setBook(from + index);
                    // Obadiah, Philemon and the like have one chapter: nothing to choose.
                    setChapter(item.chapters === 1 ? 1 : null);
                  }}
                />
              )}
            />
          </>
        ) : chapter === null ? (
          <Numbers
            hint="Choose a chapter"
            numbers={Array.from({ length: place.chapters }, (_, i) => i + 1)}
            current={book === reading ? current?.chapter : undefined}
            describe={(n) => `${place.name} chapter ${n}`}
            onPick={setChapter}
          />
        ) : (
          <Verses book={place.id} chapter={chapter} translation={translation} onPick={pick} />
        )}
      </SafeAreaView>
    </Modal>
  );
}

/** The whole chapter, or one of the verses this translation has. */
function Verses({
  book,
  chapter,
  translation,
  onPick,
}: {
  book: string;
  chapter: number;
  translation: string;
  onPick: (verse?: number) => void;
}) {
  const t = useTheme();
  const verses = useVerses(useChurchSlug(), book, chapter, translation);
  return (
    <View style={styles.body}>
      <Pressable
        accessibilityRole="button"
        onPress={() => onPick()}
        style={({ pressed }) => [
          styles.whole,
          { backgroundColor: t.action, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Text style={[styles.tileText, { color: t.onAction }]}>Read the whole chapter</Text>
      </Pressable>
      {verses.isPending ? (
        <LoadingState label="Loading verses…" />
      ) : verses.isError ? (
        <ErrorState message={errorMessage(verses.error)} onRetry={() => void verses.refetch()} />
      ) : (
        <Numbers
          hint="Or one verse"
          numbers={verses.data.verses}
          describe={(n) => `Verse ${n}`}
          onPick={onPick}
        />
      )}
    </View>
  );
}

function Numbers({
  hint,
  numbers,
  current,
  describe,
  onPick,
}: {
  hint: string;
  numbers: number[];
  current?: number;
  describe: (n: number) => string;
  onPick: (n: number) => void;
}) {
  const t = useTheme();
  return (
    <FlatList
      style={styles.flex}
      data={numbers}
      keyExtractor={String}
      numColumns={5}
      initialNumToRender={60}
      columnWrapperStyle={styles.gap}
      contentContainerStyle={styles.grid}
      ListHeaderComponent={<Text style={[styles.hint, { color: t.text2 }]}>{hint}</Text>}
      renderItem={({ item }) => (
        <Tile
          label={String(item)}
          describe={describe(item)}
          current={item === current}
          onPress={() => onPick(item)}
        />
      )}
    />
  );
}

function Tile({
  label,
  describe,
  wide,
  current,
  onPress,
}: {
  label: string;
  describe?: string;
  wide?: boolean;
  current: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={describe ?? label}
      accessibilityState={{ selected: current }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        wide ? styles.wide : styles.number,
        {
          backgroundColor: pressed || current ? t.chip : t.surface,
          borderColor: current ? t.action : t.line,
        },
      ]}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit={wide}
        minimumFontScale={0.8}
        style={[styles.tileText, { color: t.text }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  head: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  icon: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  inset: { width: 14 },
  title: { flex: 1, fontFamily: fonts.display, fontSize: 22, lineHeight: 28 },
  testament: { paddingHorizontal: 20, paddingTop: 16 },
  body: { flex: 1, paddingTop: 20 },
  hint: { fontFamily: fonts.uiMedium, fontSize: 15, lineHeight: 21, marginBottom: 2 },
  grid: { gap: 8, padding: 20 },
  gap: { gap: 8 },
  whole: {
    minHeight: 50,
    marginHorizontal: 20,
    borderRadius: radius.button,
    alignItems: "center",
    justifyContent: "center",
  },
  tile: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: radius.input,
    justifyContent: "center",
  },
  wide: { flex: 1, maxWidth: "49%", paddingHorizontal: 14 },
  number: { flex: 1, maxWidth: "18.6%", alignItems: "center" },
  tileText: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 22 },
});
