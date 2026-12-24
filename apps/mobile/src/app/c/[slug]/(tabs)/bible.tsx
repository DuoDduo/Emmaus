import type { BibleNote, BibleTranslation } from "@emmaus/shared";
import { Bookmark, BookOpen, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Modal, Pressable, SectionList, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { confirm } from "@/components/dialog";
import {
  Body,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Message,
  PageTitle,
  Screen,
  TextField,
  TextLink,
} from "@/components/ui";
import {
  useAddNote,
  useDeleteNote,
  useNotes,
  usePassage,
  useTranslations,
  useUpdateNote,
} from "@/features/bible/api";
import { chapterOf, stepChapter } from "@/features/bible/books";
import { PassagePicker } from "@/features/bible/passage-picker";
import { useChurchSlug } from "@/features/church/church-slug";
import { errorMessage } from "@/lib/api-client";
import { fonts, radius, useTheme } from "@/lib/theme";

/** The road to Emmaus: where the website's reader opens too. */
const FIRST_PASSAGE = "Luke 24:13-35";

/** Read any passage, bookmark it, and keep private notes on it. The words and the
 * copyright line are shown exactly as the licensed Bible provider sends them. */
export default function Bible() {
  const t = useTheme();
  const slug = useChurchSlug();
  const [reference, setReference] = useState(FIRST_PASSAGE);
  const [draft, setDraft] = useState("");
  const [bible, setBible] = useState<string>();
  const [picking, setPicking] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const translations = useTranslations(slug);
  const passage = usePassage(slug, reference, bible);
  const shownReference = passage.data?.reference || reference;

  const position = chapterOf(reference);
  const previous = position ? stepChapter(position, -1) : null;
  const next = position ? stepChapter(position, 1) : null;

  const list = translations.data?.translations ?? [];
  const current = list.find((x) => x.id === (bible ?? translations.data?.defaultId));

  function open(ref: string) {
    setReference(ref);
    setDraft("");
  }

  function read() {
    if (draft.trim()) open(draft.trim());
  }

  return (
    <>
      {/* A new key per passage starts each one at the top of the page. */}
      <Screen key={reference}>
        <PageTitle title="Bible" intro="Read, bookmark and keep your own notes." />
        <Card style={styles.find}>
          <TextField
            label="Passage"
            hint="A book, chapter and verses, e.g. John 3:16 or Psalm 23"
            input={{
              value: draft,
              onChangeText: setDraft,
              placeholder: reference,
              maxLength: 60,
              autoCorrect: false,
              returnKeyType: "go",
              onSubmitEditing: read,
            }}
          />
          <View style={styles.bar}>
            <Button label="Read" disabled={!draft.trim()} onPress={read} />
            <Button
              label="Choose a book"
              variant="secondary"
              icon={BookOpen}
              onPress={() => setPicking(true)}
            />
          </View>
          {list.length > 1 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Translation, ${current?.name ?? "church default"}`}
              accessibilityHint="Choose a translation"
              onPress={() => setChoosing(true)}
              style={[styles.select, { borderColor: t.line, backgroundColor: t.surface }]}
            >
              <Text numberOfLines={1} style={[styles.selectText, { color: t.text }]}>
                {current?.name ?? "Translation"}
              </Text>
              <ChevronDown color={t.text2} size={18} />
            </Pressable>
          ) : null}
        </Card>

        <Text accessibilityRole="header" style={[styles.reference, { color: t.text }]}>
          {shownReference}
        </Text>
        {passage.isPending ? (
          <LoadingState label="Opening the passage…" />
        ) : passage.isError ? (
          <ErrorState
            message={errorMessage(passage.error)}
            onRetry={() => void passage.refetch()}
          />
        ) : (
          <>
            <Text selectable style={[styles.scripture, { color: t.text }]}>
              {passage.data.text}
            </Text>
            {passage.data.copyright ? (
              <Text style={[styles.copyright, { color: t.text2, borderTopColor: t.line }]}>
                {passage.data.copyright}
              </Text>
            ) : null}
          </>
        )}

        {position ? (
          <View style={styles.steps}>
            <Step reference={previous} back onPress={open} />
            <Step reference={next} onPress={open} />
          </View>
        ) : null}

        {passage.data ? (
          <NoteForm slug={slug} reference={reference} shown={shownReference} />
        ) : null}
        <Notes slug={slug} current={reference} onOpen={open} />
      </Screen>

      <PassagePicker visible={picking} onClose={() => setPicking(false)} onPick={open} />
      <TranslationPicker
        visible={choosing}
        translations={list}
        chosen={current?.id}
        onClose={() => setChoosing(false)}
        onChoose={(id) => {
          setBible(id === translations.data?.defaultId ? undefined : id);
          setChoosing(false);
        }}
      />
    </>
  );
}

/** The chapter before or after. Empty at either end of the Bible. */
function Step({
  reference,
  back,
  onPress,
}: {
  reference: string | null;
  back?: boolean;
  onPress: (reference: string) => void;
}) {
  const t = useTheme();
  if (!reference) return <View />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${back ? "Previous" : "Next"} chapter, ${reference}`}
      onPress={() => onPress(reference)}
      style={styles.step}
    >
      {back ? <ChevronLeft color={t.link} size={20} /> : null}
      <Text style={[styles.chipText, { color: t.link }]}>{reference}</Text>
      {back ? null : <ChevronRight color={t.link} size={20} />}
    </Pressable>
  );
}

function NoteForm({ slug, reference, shown }: { slug: string; reference: string; shown: string }) {
  const t = useTheme();
  const add = useAddNote(slug);
  const [body, setBody] = useState("");
  const save = (text?: string) =>
    add.mutate({ reference, body: text?.trim() || undefined }, { onSuccess: () => setBody("") });

  return (
    <Card style={[styles.note, { backgroundColor: t.panel, borderColor: t.panel }]}>
      <TextField
        label={`Your note on ${shown}`}
        hint="Only you can see it."
        input={{
          value: body,
          multiline: true,
          maxLength: 4000,
          onChangeText: (text) => {
            setBody(text);
            if (add.isSuccess) add.reset();
          },
        }}
      />
      <Button
        label="Save note"
        disabled={!body.trim()}
        busy={add.isPending}
        onPress={() => save(body)}
      />
      <Button
        label="Bookmark"
        icon={Bookmark}
        variant="secondary"
        disabled={add.isPending}
        onPress={() => save()}
      />
      <Message tone="ok" text={add.isSuccess ? "Saved to your notes." : undefined} />
      <Message text={add.isError ? errorMessage(add.error) : undefined} />
    </Card>
  );
}

function Notes({
  slug,
  current,
  onOpen,
}: {
  slug: string;
  current: string;
  onOpen: (reference: string) => void;
}) {
  const t = useTheme();
  const notes = useNotes(slug);
  const remove = useDeleteNote(slug);

  const confirmRemove = (note: BibleNote) =>
    confirm({
      title: note.body === null ? "Remove this bookmark?" : "Remove this note?",
      yes: "Remove",
      danger: true,
      onYes: () => remove.mutate(note.id),
    });

  return (
    <View style={styles.notes}>
      <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
        My notes and bookmarks
      </Text>
      {notes.isPending ? <LoadingState /> : null}
      <Message text={notes.isError ? errorMessage(notes.error) : undefined} />
      <Message text={remove.isError ? errorMessage(remove.error) : undefined} />
      {notes.data?.length === 0 ? (
        <EmptyState
          title="Nothing saved yet"
          message="Bookmark a passage or write a note, and it is kept here."
        />
      ) : null}
      {notes.data?.map((note) => (
        <View
          key={note.id}
          style={[
            styles.saved,
            { borderLeftColor: note.reference === current ? t.action : t.line },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityHint="Opens this passage"
            onPress={() => onOpen(note.reference)}
            style={styles.savedHead}
          >
            {note.body === null ? <Bookmark color={t.link} size={16} /> : null}
            <Text style={[styles.chipText, { color: t.link }]}>{note.reference}</Text>
          </Pressable>
          <NoteWords slug={slug} note={note} onRemove={() => confirmRemove(note)} />
        </View>
      ))}
    </View>
  );
}

/** What a saved note says, with a box to change it. */
function NoteWords({
  slug,
  note,
  onRemove,
}: {
  slug: string;
  note: BibleNote;
  onRemove: () => void;
}) {
  const update = useUpdateNote(slug);
  // The words being typed; undefined while only reading.
  const [draft, setDraft] = useState<string>();

  if (draft === undefined) {
    return (
      <>
        {note.body ? <Body muted>{note.body}</Body> : null}
        <View style={styles.noteActions}>
          <TextLink
            label={note.body === null ? "Add a note" : "Edit"}
            onPress={() => setDraft(note.body ?? "")}
          />
          <TextLink label="Remove" onPress={onRemove} />
        </View>
      </>
    );
  }
  return (
    <>
      <TextField
        label={`Your note on ${note.reference}`}
        input={{ value: draft, multiline: true, maxLength: 4000, onChangeText: setDraft }}
      />
      <Message text={update.isError ? errorMessage(update.error) : undefined} />
      <Button
        label="Save note"
        busy={update.isPending}
        onPress={() =>
          update.mutate(
            { id: note.id, body: draft.trim() || null },
            { onSuccess: () => setDraft(undefined) },
          )
        }
      />
      <TextLink label="Cancel" onPress={() => setDraft(undefined)} />
    </>
  );
}

function TranslationPicker({
  visible,
  translations,
  chosen,
  onClose,
  onChoose,
}: {
  visible: boolean;
  translations: BibleTranslation[];
  chosen?: string;
  onClose: () => void;
  onChoose: (id: string) => void;
}) {
  const t = useTheme();
  const sections = useMemo(() => {
    const byLanguage = new Map<string, BibleTranslation[]>();
    for (const item of translations) {
      const language = item.language || "Other";
      byLanguage.set(language, [...(byLanguage.get(language) ?? []), item]);
    }
    return [...byLanguage].map(([title, data]) => ({ title, data }));
  }, [translations]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: t.bg }}>
        <View style={styles.pickerHead}>
          <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
            Choose a translation
          </Text>
          <TextLink label="Close" onPress={onClose} />
        </View>
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.pickerList}
          renderSectionHeader={({ section }) => (
            <Text style={[styles.language, { color: t.text2, backgroundColor: t.bg }]}>
              {section.title}
            </Text>
          )}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="radio"
              accessibilityState={{ checked: item.id === chosen }}
              onPress={() => onChoose(item.id)}
              style={[
                styles.translation,
                { borderColor: item.id === chosen ? t.action : t.line },
                { backgroundColor: item.id === chosen ? t.chip : t.surface },
              ]}
            >
              <Text style={[styles.chipText, { color: t.text }]}>{item.name}</Text>
              {item.abbreviation ? (
                <Text style={[styles.copyrightText, { color: t.text2 }]}>{item.abbreviation}</Text>
              ) : null}
            </Pressable>
          )}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  find: { padding: 16 },
  select: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderWidth: 1,
    borderRadius: radius.input,
    paddingHorizontal: 16,
  },
  selectText: { flex: 1, fontFamily: fonts.ui, fontSize: 16 },
  chipText: { fontFamily: fonts.uiSemibold, fontSize: 16 },
  reference: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34 },
  scripture: { fontFamily: fonts.scripture, fontSize: 20, lineHeight: 32 },
  copyright: {
    fontFamily: fonts.ui,
    fontSize: 13,
    lineHeight: 19,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  copyrightText: { fontFamily: fonts.ui, fontSize: 14 },
  steps: { flexDirection: "row", justifyContent: "space-between" },
  step: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44 },
  note: { gap: 12 },
  notes: { gap: 14, marginTop: 8 },
  noteActions: { flexDirection: "row", gap: 20 },
  heading: { fontFamily: fonts.display, fontSize: 20 },
  saved: { borderLeftWidth: 2, paddingLeft: 14, gap: 4 },
  savedHead: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 32 },
  pickerHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 20,
  },
  pickerList: { paddingHorizontal: 20, paddingBottom: 24, gap: 8 },
  language: { fontFamily: fonts.uiSemibold, fontSize: 14, paddingTop: 12, paddingBottom: 6 },
  translation: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 2 },
});
