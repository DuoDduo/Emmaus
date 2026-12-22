"use client";

import type { BiblePassage, BibleTranslations } from "@emmaus/shared";
import { useQuery } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { useChurch } from "@/features/church/church-context";
import { api } from "@/lib/api-client";

const STORAGE_KEY = "emmaus.bibleTranslation";
const listeners = new Set<() => void>();

function readChoice(): string {
  try {
    return window.localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

/** The reader's chosen translation, kept on this device ("" means the default). Every
 * Bible on the page (reader and room panel) follows the same choice. */
export function useChosenTranslation(): [string, (id: string) => void] {
  const chosen = useSyncExternalStore(subscribe, readChoice, () => "");
  function choose(id: string) {
    try {
      if (id) window.localStorage.setItem(STORAGE_KEY, id);
      else window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Private browsing: the choice lasts until the page closes.
    }
    listeners.forEach((listener) => listener());
  }
  return [chosen, choose];
}

/** The translations this deployment's API.Bible key includes, the default first. */
export function useBibleTranslations() {
  const { slug, api: path } = useChurch();
  return useQuery({
    queryKey: ["bible-translations", slug],
    queryFn: () => api<BibleTranslations>(path("/bible/translations")),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}

/** Passage text for a reference in the chosen translation, or in `translation` when given
 * (a room follows the presenter's; "" is the church's default). Cached for the visit;
 * errors are shown, not retried. */
export function useBiblePassage(reference: string, translation?: string) {
  const { slug, api: path } = useChurch();
  const [chosen] = useChosenTranslation();
  const bible = translation ?? chosen;
  const query = `ref=${encodeURIComponent(reference.trim())}${
    bible ? `&bible=${encodeURIComponent(bible)}` : ""
  }`;
  return useQuery({
    queryKey: ["bible", slug, bible, reference.trim().toLowerCase()],
    queryFn: () => api<BiblePassage>(path(`/bible/passage?${query}`)),
    enabled: reference.trim().length >= 2,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}

/** A translation's short name, such as "KJV", for labels. Empty while unknown. */
export function useTranslationName(id: string | undefined): string {
  const list = useBibleTranslations();
  if (!id) return "";
  const found = list.data?.translations.find((t) => t.id === id);
  return found ? found.abbreviation || found.name : "";
}
