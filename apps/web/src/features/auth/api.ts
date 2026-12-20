"use client";

import type { Me, UpdateProfileInput } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, patch } from "@/lib/api-client";
import { useAuth } from "./use-auth";

export const meKey = ["me"] as const;

/** The signed-in person and their churches. Waits until someone is signed in. */
export function useMe() {
  const { session } = useAuth();
  return useQuery({
    queryKey: [...meKey, session?.user.id],
    queryFn: () => api<Me>("/me"),
    enabled: Boolean(session),
    staleTime: 60_000,
  });
}

export function useUpdateMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) => patch<Me>("/me", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meKey }),
  });
}
