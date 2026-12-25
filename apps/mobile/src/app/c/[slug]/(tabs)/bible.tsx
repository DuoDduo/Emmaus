import {
  adjacentChapter,
  passagePosition,
  passageReference,
  scriptureLines,
  type BibleNote,
  type BibleTranslation,
  type NavigationMode,
} from "@emmaus/shared";
import { Bookmark, ChevronLeft, ChevronRight } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Keyboard, Modal, Pressable, SectionList, StyleSheet, Text, View } from "react-native";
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
import {
  lastPassage,
  lastTranslation,
  saveLastPassage,
  saveLastTranslation,
} from "@/features/bible/last-read";
import { PassagePicker } from "@/features/bible/passage-picker";
import { ReaderBar } from "@/features/bible/reader-bar";
import { useChurchSlug } from "@/features/church/church-slug";
import { useScriptureStepper } from "@/features/room/scripture-navigation";
import { errorMessage } from "@/lib/api-client";
import { fonts, radius, useTheme } from "@/lib/theme";

/** Read any passage, bookmark it, and keep private notes on it. Getting somewhere comes
 * first, in a bar that never scrolls away. The words and the copyright line are shown exactly as the licensed Bible provider sends them. */
export default function Bible() {
  const t = useTheme();
  const slug = useChurchSlug();
  const [reference, setReference] = useState(lastPassage);
  const [draft, setDraft] = useState("");
  const [bible, setBible] = useState(lastTranslation);
  const [picking, setPicking] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const translations = useTranslations(slug);
  const passage = usePassage(slug, reference, bible);
  const shownReference = passage.data?.reference || reference;

  const stepper = useScriptureStepper(bible ?? "");
  const position = passagePosition(reference);
  const mode: NavigationMode = position?.end ? "range" : position?.start ? "verse" : "chapter";
  const unit = { chapter: "chapter", verse: "verse", range: "verses" }[mode];

  const list = translations.data?.translations ?? [];
  const current = list.find((x) => x.id === (bible ?? translations.data?.defaultId));

  function open(ref: string) {
    Keyboard.dismiss();
    setReference(ref);
    setDraft("");
    // Only a passage that can be found again is worth coming back to.
    if (passagePosition(ref)) saveLastPassage(ref);
  }

  async function step(direction: 1 | -1) {
    if (!position) return;
    const next = await stepper.step(position, mode, direction);
    if (next) open(passageReference(next));
  }
  const canStep = (direction: 1 | -1) =>
    position !== null &&
    !stepper.busy &&
    (mode !== "chapter" || adjacentChapter(position, direction) !== null);

  return (
    <View style={styles.page}>
      <ReaderBar
        draft={draft}
        onDraft={setDraft}
        onGo={() => open(draft.trim())}
        passage={shownReference}
        onPick={() => setPicking(true)}
        translation={
          list.length > 1 ? current?.abbreviation || current?.name || "Translation" : undefined
        }
        onTranslation={() => setChoosing(true)}
        onStep={(direction) => void step(direction)}
        canStep={canStep}
        unit={unit}
      />
      {/* A new key per passage starts each one at the top of the page. */}
      <Screen key={reference}>
        <View style={styles.top}>
          <Text accessibilityRole="header" style={[styles.reference, { color: t.text }]}>
            {shownReference}
          </Text>
          {position?.start ? (
            <TextLink
              label="Read the whole chapter"
              onPress={() =>
                open(passageReference({ book: position.book, chapter: position.chapter }))
              }
            />
          ) : null}
          <Message text={stepper.error} />
        </View>
        {passage.isPending ? (
          <LoadingState label="Opening the passage…" />
        ) : passage.isError ? (
          <ErrorState
            message={errorMessage(passage.error)}
            onRetry={() => void passage.refetch()}
          />
        ) : (
          <>
            <View style={styles.verses}>
              {scriptureLines(passage.data.text).map((line, i) => (
                <Text key={i} selectable style={[styles.scripture, { color: t.text }]}>
                  {line.number ? (
                    <Text style={[styles.number, { color: t.text2 }]}>{line.number} </Text>
                  ) : null}
                  {line.text}
                </Text>
              ))}
            </View>
            {passage.data.copyright ? (
              <Text style={[styles.copyright, { color: t.text2, borderTopColor: t.line }]}>
                {passage.data.copyright}
              </Text>
            ) : null}
          </>
        )}

        {position ? (
          <View style={styles.steps}>
            {([-1, 1] as const).map((direction) => {
              const chapter = adjacentChapter(position, direction);
              return (
                <Step
                  key={direction}
                  back={direction === -1}
                  label={
                    mode === "chapter" && chapter
                      ? passageReference(chapter)
                      : `${direction === -1 ? "Previous" : "Next"} ${unit}`
                  }
                  disabled={!canStep(direction)}
                  onPress={() => void step(direction)}
                />
              );
            })}
          </View>
        ) : null}

        {passage.data ? (
          <NoteForm slug={slug} reference={reference} shown={shownReference} />
        ) : null}
        <Notes slug={slug} current={reference} onOpen={open} />
      </Screen>

      <PassagePicker
        visible={picking}
        current={position}
        translation={bible ?? ""}
        onClose={() => setPicking(false)}
        onPick={open}
      />
      <TranslationPicker
        visible={choosing}
        translations={list}
        chosen={current?.id}
        onClose={() => setChoosing(false)}
        onChoose={(id) => {
          const next = id === translations.data?.defaultId ? undefined : id;
          setBible(next);
          saveLastTranslation(next);
          setChoosing(false);
        }}
      />
    </View>
  );
}

/** What comes before or after, under the words, where reading ends. */
function Step({
  label,
  back,
  disabled,
  onPress,
}: {
  label: string;
  back: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const t = useTheme();
  if (disabled) return <View />;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={back ? `Back to ${label}` : `On to ${label}`}
      onPress={onPress}
      style={styles.step}
    >
      {back ? <ChevronLeft color={t.link} size={20} /> : null}
      <Text style={[styles.chipText, { color: t.link }]}>{label}</Text>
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
  page: { flex: 1 },
  top: { gap: 4 },
  verses: { gap: 10 },
  number: { fontFamily: fonts.uiSemibold, fontSize: 13 },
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
