"use client";

import type { BiblePassage } from "@emmaus/shared";
import { useQuery } from "@tanstack/react-query";
import { useChurch } from "@/features/church/church-context";
import { api } from "@/lib/api-client";

/** Passage text for a reference. Cached for the visit; errors are shown, not retried. */
export function useBiblePassage(reference: string) {
  const { slug, api: path } = useChurch();
  return useQuery({
    queryKey: ["bible", slug, reference.trim().toLowerCase()],
    queryFn: () =>
      api<BiblePassage>(path(`/bible/passage?ref=${encodeURIComponent(reference.trim())}`)),
    enabled: reference.trim().length >= 2,
    staleTime: 60 * 60 * 1000,
    retry: false,
  });
}
