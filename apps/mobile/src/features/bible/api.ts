import type { BibleNote, BiblePassage, BibleTranslations } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { churchApi } from "@/features/church/api";
import { useBibleCall } from "@/features/room/guest";
import { api } from "@/lib/api-client";

/** Translations this church's readers can choose, and the church's default. */
export function useTranslations(slug: string) {
  const read = useBibleCall(slug);
  return useQuery({
    queryKey: ["bible", slug, "translations"],
    queryFn: () => read<BibleTranslations>("/bible/translations"),
    staleTime: 60 * 60_000,
  });
}

/**
 * A passage exactly as the licensed Bible provider returned it, e.g. ref "John 3".
 * `bible` picks the translation (GET /bible/passage?ref=&bible=); left out, the server
 * uses the church default. Never filled in or substituted on the phone.
 */
export function usePassage(slug: string, reference: string, bible?: string) {
  const read = useBibleCall(slug);
  const query = new URLSearchParams({ ref: reference });
  if (bible) query.set("bible", bible);
  return useQuery({
    queryKey: ["bible", slug, "passage", reference, bible ?? ""],
    queryFn: () => read<BiblePassage>(`/bible/passage?${query}`),
    enabled: reference.trim().length >= 2,
    staleTime: 24 * 60 * 60_000,
    retry: false,
  });
}

/** The verse numbers a chapter has in this translation ("" is the church's default). */
export function useVerses(slug: string, book: string, chapter: number, translation: string) {
  const read = useBibleCall(slug);
  return useQuery({
    queryKey: ["bible-verses", slug, translation, book, chapter],
    queryFn: () => {
      const query = new URLSearchParams({ book, chapter: String(chapter) });
      if (translation) query.set("bible", translation);
      return read<{ verses: number[] }>(`/bible/verses?${query}`);
    },
    staleTime: 60 * 60_000,
    retry: false,
  });
}

const notesKey = (slug: string) => ["bible", slug, "notes"] as const;

/** The member's own notes and bookmarks in this church, newest first. */
export function useNotes(slug: string) {
  return useQuery({
    queryKey: notesKey(slug),
    queryFn: () => api<BibleNote[]>(churchApi(slug, "/bible/notes")),
  });
}

/** Save a note on a passage; with no body it is a bookmark. */
export function useAddNote(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { reference: string; body?: string }) =>
      api<BibleNote>(churchApi(slug, "/bible/notes"), {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notesKey(slug) }),
  });
}

/** Change the words of a note; with no words left it is a bookmark. */
export function useUpdateNote(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: string | null }) =>
      api<BibleNote>(churchApi(slug, `/bible/notes/${encodeURIComponent(id)}`), {
        method: "PATCH",
        body: JSON.stringify({ body }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notesKey(slug) }),
  });
}

export function useDeleteNote(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<void>(churchApi(slug, `/bible/notes/${encodeURIComponent(id)}`), { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notesKey(slug) }),
  });
}
