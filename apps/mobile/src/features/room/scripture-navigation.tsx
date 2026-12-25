import {
  adjacentChapter,
  BOOKS,
  passagePosition,
  passageReference,
  stepPassage,
  type NavigationMode,
  type PassagePosition,
} from "@emmaus/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, Text, View } from "react-native";
import { Select } from "@/components/form";
import { Button, Message, TextField } from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import { useBibleCall } from "./guest";
import { fonts, useTheme } from "@/lib/theme";

export function useScriptureStepper(translation: string) {
  const read = useBibleCall(useChurchSlug());
  const client = useQueryClient();
  const slug = useChurchSlug();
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
  return { step, busy, error };
}

/** Uses the same book structure and translation-specific verse lists as the web room. */
export function ScriptureNavigation({
  reference,
  translation,
  onPresent,
  onStop,
}: {
  reference: string | null;
  translation: string;
  onPresent: (reference: string) => Promise<void>;
  onStop: () => Promise<void>;
}) {
  const t = useTheme();
  const slug = useChurchSlug();
  const read = useBibleCall(slug);
  const [position, setPosition] = useState<PassagePosition>(
    () => passagePosition(reference ?? "") ?? { book: 0, chapter: 1 },
  );
  const [mode, setMode] = useState<NavigationMode>("chapter");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const stepper = useScriptureStepper(translation);
  const book = BOOKS[position.book]!;
  const verses = useQuery({
    queryKey: ["bible-verses", slug, translation, book.id, position.chapter],
    queryFn: () => {
      const params = new URLSearchParams({ book: book.id, chapter: String(position.chapter) });
      if (translation) params.set("bible", translation);
      return read<{ verses: number[] }>(`/bible/verses?${params}`);
    },
    enabled: mode !== "chapter",
    staleTime: 3600000,
    retry: false,
  });
  useEffect(() => {
    const next = passagePosition(reference ?? "");
    if (next) {
      setPosition(next);
      setMode(next.end ? "range" : next.start ? "verse" : "chapter");
    }
  }, [reference]);
  function select(p: PassagePosition, m = mode) {
    setMode(m);
    setPosition(m === "chapter" ? { book: p.book, chapter: p.chapter } : p);
    setError(undefined);
  }
  async function move(d: 1 | -1) {
    const next = await stepper.step(position, mode, d);
    if (next) select(next);
  }
  async function publish(stop = false) {
    Keyboard.dismiss();
    setSending(true);
    setError(undefined);
    try {
      await (stop ? onStop() : onPresent(passageReference(position)));
    } catch {
      setError("The room could not be updated. Check your connection and reference.");
    } finally {
      setSending(false);
    }
  }
  const numbers = verses.data?.verses ?? [];
  const start = position.start ?? numbers[0];
  return (
    <View style={styles.panel}>
      <Select
        label="Book"
        value={String(position.book)}
        options={BOOKS.map((b, i) => ({ value: String(i), label: b.name }))}
        onChange={(v) =>
          select({ book: Number(v), chapter: 1, ...(mode !== "chapter" ? { start: 1 } : {}) })
        }
      />
      <Select
        label="Chapter"
        value={String(position.chapter)}
        options={Array.from({ length: book.chapters }, (_, i) => ({
          value: String(i + 1),
          label: String(i + 1),
        }))}
        onChange={(v) =>
          select({
            book: position.book,
            chapter: Number(v),
            ...(mode !== "chapter" ? { start: 1 } : {}),
          })
        }
      />
      <Select
        label="Navigation"
        value={mode}
        options={[
          { value: "chapter", label: "Whole chapter" },
          { value: "verse", label: "Single verse" },
          { value: "range", label: "Verse range" },
        ]}
        onChange={(v) => {
          const m = v as NavigationMode;
          select(
            {
              book: position.book,
              chapter: position.chapter,
              ...(m !== "chapter" ? { start: start ?? 1 } : {}),
            },
            m,
          );
        }}
      />
      {mode !== "chapter" && (
        <>
          <Select
            label="Verse"
            value={numbers.includes(start ?? 0) ? String(start) : ""}
            options={numbers.map((n) => ({ value: String(n), label: String(n) }))}
            onChange={(v) =>
              select({ book: position.book, chapter: position.chapter, start: Number(v) })
            }
          />
          {mode === "range" && (
            <Select
              label="Through"
              value={String(position.end ?? start ?? "")}
              options={numbers
                .filter((n) => n >= (start ?? 1))
                .map((n) => ({ value: String(n), label: String(n) }))}
              onChange={(v) => select({ ...position, start, end: Number(v) })}
            />
          )}
          {verses.isPending && <Message text="Loading verses…" />}
          {verses.isError && <Message text="Verse selection is unavailable for this chapter." />}
        </>
      )}
      <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
        {passageReference(position)}
      </Text>
      <View style={styles.row}>
        {([-1, 1] as const).map((d) => (
          <Button
            key={d}
            size="sm"
            variant="secondary"
            label={d === -1 ? "Previous chapter" : "Next chapter"}
            disabled={!adjacentChapter(position, d)}
            onPress={() => select(adjacentChapter(position, d)!, "chapter")}
          />
        ))}
        {mode !== "chapter" &&
          ([-1, 1] as const).map((d) => (
            <Button
              key={d}
              size="sm"
              variant="secondary"
              label={d === -1 ? "Previous passage" : "Next passage"}
              disabled={stepper.busy || !numbers.length}
              onPress={() => void move(d)}
            />
          ))}
      </View>
      <TextField
        label="Jump to reference"
        input={{
          value: search,
          onChangeText: setSearch,
          placeholder: "John 3:16-18",
          autoCorrect: false,
          maxLength: 60,
        }}
      />
      <Button
        size="sm"
        variant="secondary"
        label="Go to reference"
        disabled={!search.trim()}
        onPress={() => {
          const p = passagePosition(search);
          if (!p) {
            setError("Enter a reference such as John 3:16-18.");
            return;
          }
          select(p, p.end ? "range" : p.start ? "verse" : "chapter");
          setSearch("");
          Keyboard.dismiss();
        }}
      />
      <Button
        label="Present to everyone"
        busy={sending}
        disabled={mode !== "chapter" && !numbers.includes(start ?? 0)}
        onPress={() => void publish()}
      />
      {reference && (
        <Button
          label="Stop presenting"
          variant="secondary"
          disabled={sending}
          onPress={() => void publish(true)}
        />
      )}
      <Message text={error || stepper.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 12 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  title: { fontFamily: fonts.display, fontSize: 20, lineHeight: 27 },
});
