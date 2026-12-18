"use client";

import type { Me, UpdateProfileInput } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, patch } from "@/lib/api-client";
import { useAuth } from "./use-auth";

export const meKey = ["me"] as const;

/** The signed-in member's profile and role. Waits until someone is signed in. */
export function useMe() {
  const { session } = useAuth();
  return useQuery({
    queryKey: [...meKey, session?.user.id],
    queryFn: () => api<Me>("/me"),
    enabled: Boolean(session),
    staleTime: 5 * 60_000,
  });
}

/**
 * What the signed-in member may see. This only hides screens and buttons;
 * the API checks the role again on every request.
 */
export function useRole() {
  const { data: me } = useMe();
  return {
    me,
    isLeader: me?.role === "leader" || me?.role === "admin",
    isAdmin: me?.role === "admin",
  };
}

export function useUpdateMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) => patch<Me>("/me", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meKey }),
  });
}
