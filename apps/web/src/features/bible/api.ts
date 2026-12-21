"use client";

import type { BibleNote } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChurch } from "@/features/church/church-context";
import { api, del, patch, post } from "@/lib/api-client";

const notesKey = (slug: string) => ["bible-notes", slug] as const;

/** Your own notes and bookmarks in this church, newest first. */
export function useBibleNotes() {
  const church = useChurch();
  return useQuery({
    queryKey: notesKey(church.slug),
    queryFn: () => api<BibleNote[]>(church.api("/bible/notes")),
  });
}

function useNotesMutation<TInput, TResult>(run: (input: TInput) => Promise<TResult>) {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: notesKey(church.slug) }),
  });
}

/** Leave out `body` to bookmark the passage. */
export function useCreateBibleNote() {
  const church = useChurch();
  return useNotesMutation((input: { reference: string; body?: string }) =>
    post<BibleNote>(church.api("/bible/notes"), input),
  );
}

export function useUpdateBibleNote() {
  const church = useChurch();
  return useNotesMutation(({ id, body }: { id: string; body: string | null }) =>
    patch<BibleNote>(church.api(`/bible/notes/${id}`), { body }),
  );
}

export function useDeleteBibleNote() {
  const church = useChurch();
  return useNotesMutation((id: string) => del(church.api(`/bible/notes/${id}`)));
}
