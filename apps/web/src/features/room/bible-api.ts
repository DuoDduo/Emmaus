"use client";

import {
  adjacentChapter,
  passagePosition,
  passageReference,
  type BiblePassage,
  type BibleTranslations,
} from "@emmaus/shared";
import { queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from "react";
import { useOptionalChurch } from "@/features/church/church-context";
import { api } from "@/lib/api-client";

/** Where Bible text comes from. Members read through their church; a guest's room gives
 * its own, which goes through their pass to that one session. */
export interface BibleSource {
  key: string;
  get: <T>(path: string) => Promise<T>;
}

export const BibleSourceContext = createContext<BibleSource | null>(null);

export function useBibleSource(): BibleSource {
  const given = useContext(BibleSourceContext);
  const church = useOptionalChurch();
  if (given) return given;
  if (!church) throw new Error("The Bible needs a church page or a guest's room around it");
  return { key: church.slug, get: (path) => api(church.api(path)) };
}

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
  const { key, get } = useBibleSource();
  return useQuery({
    queryKey: ["bible-translations", key],
    queryFn: () => get<BibleTranslations>("/bible/translations"),
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}

/** Passage text for a reference in the chosen translation, or in `translation` when given
 * (a room follows the presenter's; "" is the church's default). Cached for the visit;
 * errors are shown, not retried. */
export function useBiblePassage(reference: string, translation?: string) {
  const source = useBibleSource();
  const [chosen] = useChosenTranslation();
  return useQuery(passageQuery(source, reference, translation ?? chosen));
}

const AHEAD_MS = 2000;
const AHEAD_SPREAD_MS = 8000;

/** Gets the chapter after this one a little early, so moving on is instant. Each screen
 * waits its own few seconds, so a full room does not ask all at once. */
export function usePassageAhead(reference: string | undefined, translation?: string) {
  const source = useBibleSource();
  const [chosen] = useChosenTranslation();
  const client = useQueryClient();
  const bible = translation ?? chosen;
  const latest = useRef(source);
  latest.current = source;
  useEffect(() => {
    const here = passagePosition(reference ?? "");
    const next = here && !here.start ? adjacentChapter(here, 1) : null;
    if (!next) return;
    const timer = setTimeout(
      () => void client.prefetchQuery(passageQuery(latest.current, passageReference(next), bible)),
      AHEAD_MS + Math.random() * AHEAD_SPREAD_MS,
    );
    return () => clearTimeout(timer);
  }, [reference, bible, client]);
}

function passageQuery({ key, get }: BibleSource, reference: string, bible: string) {
  const query = `ref=${encodeURIComponent(reference.trim())}${
    bible ? `&bible=${encodeURIComponent(bible)}` : ""
  }`;
  return queryOptions({
    queryKey: ["bible", key, bible, reference.trim().toLowerCase()],
    queryFn: () => get<BiblePassage>(`/bible/passage?${query}`),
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
