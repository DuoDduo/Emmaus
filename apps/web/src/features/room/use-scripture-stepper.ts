"use client";

import { BOOKS, stepPassage, type NavigationMode, type PassagePosition } from "@emmaus/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useBibleSource } from "./bible-api";

export function useScriptureStepper(translation: string | undefined) {
  const { key, get } = useBibleSource();
  const client = useQueryClient();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  function verses(book: number, chapter: number) {
    const id = BOOKS[book]!.id;
    const params = new URLSearchParams({ book: id, chapter: String(chapter) });
    if (translation) params.set("bible", translation);
    return client
      .fetchQuery({
        queryKey: ["bible-verses", key, translation ?? "", id, chapter],
        queryFn: () => get<{ verses: number[] }>(`/bible/verses?${params}`),
        staleTime: 3600000,
        retry: false,
      })
      .then((data) => data.verses);
  }
  async function step(p: PassagePosition, mode: NavigationMode, direction: 1 | -1) {
    setBusy(true);
    setError(undefined);
    try {
      return await stepPassage(p, mode, direction, verses);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not navigate this passage.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { verses, step, busy, error, clearError: () => setError(undefined) };
}
