import {
  BOOKS,
  passagePosition,
  passageReference,
  stepPassage,
  type NavigationMode,
  type PassagePosition,
} from "@emmaus/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { Select } from "@/components/form";
import { Button, Message, TextField } from "@/components/ui";
import { useVerses } from "@/features/bible/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { useBibleCall } from "./guest";

export function useScriptureStepper(translation: string) {
  const slug = useChurchSlug();
  const read = useBibleCall(slug);
  const client = useQueryClient();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  function verses(book: number, chapter: number) {
    const id = BOOKS[book]!.id;
    const params = new URLSearchParams({ book: id, chapter: String(chapter) });
    if (translation) params.set("bible", translation);
    return client
      .fetchQuery({
        queryKey: ["bible-verses", slug, translation, id, chapter],
        queryFn: () => read<{ verses: number[] }>(`/bible/verses?${params}`),
        staleTime: 3600000,
        retry: false,
      })
      .then((data) => data.verses);
  }
  async function step(p: PassagePosition, mode: NavigationMode, d: 1 | -1) {
    setBusy(true);
    setError(undefined);
    try {
      return await stepPassage(p, mode, d, verses);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not navigate this passage.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { verses, step, busy, error };
}

/** Long enough to finish typing "John 3:16" before anything is looked up. */
const TYPING_MS = 400;
const ALL = { value: "0", label: "All" };
const option = (n: number) => ({ value: String(n), label: String(n) });

/**
 * Leaders choose a passage by typing it or from the lists, and one button shows it to
 * everyone, as on the website. Until then only they see it. `children` gets the chosen
 * passage to preview.
 */
export function ScriptureNavigation({
  initial,
  showing,
  presenting,
  translation,
  shared,
  onPresent,
  translations,
  children,
}: {
  initial: string | null;
  showing: string | null;
  presenting: boolean;
  /** The one this leader reads in, and the one the room sees now. */
  translation: string;
  shared: string;
  onPresent: (reference: string) => Promise<void>;
  translations: ReactNode;
  children: (reference: string) => ReactNode;
}) {
  const slug = useChurchSlug();
  const [position, setPosition] = useState<PassagePosition>(
    () => passagePosition(showing ?? initial ?? "") ?? { book: 0, chapter: 1 },
  );
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const { verses: findVerses } = useScriptureStepper(translation);
  const book = BOOKS[position.book]!;
  const verses = useVerses(slug, book.id, position.chapter, translation);
  const numbers = verses.data?.verses ?? [];
  const reference = passageReference(position);
  const already = presenting && !typed.trim() && showing === reference && shared === translation;

  // The arrows on the passage, or another leader, moved the room on.
  useEffect(() => {
    const next = passagePosition(showing ?? "");
    if (next) setPosition(next);
  }, [showing]);

  useEffect(() => {
    const next = passagePosition(typed);
    if (!next) return;
    const timer = setTimeout(() => setPosition(next), TYPING_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  function pick(next: PassagePosition) {
    setTyped("");
    setError(undefined);
    setPosition(next);
  }

  async function present() {
    if (sending || already) return;
    Keyboard.dismiss();
    const next = typed.trim() ? passagePosition(typed) : position;
    if (!next) return setError("Type a passage such as John 3:16-18.");
    setSending(true);
    setError(undefined);
    try {
      if (next.start) {
        const known = await findVerses(next.book, next.chapter);
        if (!known.includes(next.start) || (next.end && !known.includes(next.end))) {
          const chapter = passageReference({ book: next.book, chapter: next.chapter });
          setError(`${chapter} ends at verse ${known.at(-1)}.`);
          return;
        }
      }
      await onPresent(passageReference(next));
      setPosition(next);
      setTyped("");
    } catch {
      setError("The room did not get that. Check your connection and try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.panel}>
      <TextField
        label="Find a passage"
        input={{
          value: typed,
          onChangeText: (text) => {
            setTyped(text);
            setError(undefined);
          },
          onSubmitEditing: () => void present(),
          placeholder: "John 3:16-18",
          maxLength: 60,
          autoCorrect: false,
          returnKeyType: "go",
        }}
      />
      <Select
        label="Book"
        value={String(position.book)}
        options={BOOKS.map((b, i) => ({ value: String(i), label: b.name }))}
        onChange={(v) => pick({ book: Number(v), chapter: 1 })}
      />
      <View style={styles.row}>
        <View style={styles.third}>
          <Select
            label="Chapter"
            value={String(position.chapter)}
            options={Array.from({ length: book.chapters }, (_, i) => option(i + 1))}
            onChange={(v) => pick({ book: position.book, chapter: Number(v) })}
          />
        </View>
        <View style={styles.third}>
          <Select
            label="From verse"
            value={String(position.start ?? ALL.value)}
            options={[ALL, ...numbers.map(option)]}
            disabled={!numbers.length}
            onChange={(v) => {
              const start = Number(v) || undefined;
              pick({ book: position.book, chapter: position.chapter, ...(start && { start }) });
            }}
          />
        </View>
        <View style={styles.third}>
          <Select
            label="To verse"
            value={String(position.end ?? position.start ?? ALL.value)}
            options={
              position.start ? numbers.filter((n) => n >= position.start!).map(option) : [ALL]
            }
            disabled={!position.start || !numbers.length}
            onChange={(v) => {
              const { book: b, chapter, start } = position;
              const end = Number(v);
              pick({ book: b, chapter, start, ...(end !== start && { end }) });
            }}
          />
        </View>
      </View>
      <Button
        label={already ? "Everyone sees this" : "Show everyone"}
        busy={sending}
        disabled={already}
        onPress={() => void present()}
      />
      <Message text={error} />
      {translations}
      {children(reference)}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12 },
  row: { flexDirection: "row", gap: 8 },
  third: { flex: 1, minWidth: 0 },
});
