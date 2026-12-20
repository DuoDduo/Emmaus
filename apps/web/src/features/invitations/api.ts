"use client";

import type {
  CreateInvitationInput,
  Invitation,
  InvitationCreated,
  InvitationPreview,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { meKey } from "@/features/auth/api";
import { churchKeys } from "@/features/church/api";
import { useChurch } from "@/features/church/church-context";
import { api, del, post } from "@/lib/api-client";

/** Admins: open invitations for this church. */
export function useInvitations() {
  const church = useChurch();
  return useQuery({
    queryKey: ["invitations", church.slug],
    queryFn: () => api<Invitation[]>(church.api("/invitations")),
  });
}

export function useCreateInvitation() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateInvitationInput) =>
      post<InvitationCreated>(church.api("/invitations"), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["invitations", church.slug] });
      queryClient.invalidateQueries({ queryKey: churchKeys.onboarding(church.slug) });
    },
  });
}

export function useRevokeInvitation() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => del(church.api(`/invitations/${id}`)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["invitations", church.slug] }),
  });
}

/** What an invitation link is for. Works signed out; outside any church page. */
export function useInvitationPreview(token: string) {
  return useQuery({
    queryKey: ["invitation", token],
    queryFn: () => api<InvitationPreview>(`/invitations/${encodeURIComponent(token)}`),
    retry: false,
  });
}

export function useAcceptInvitation(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => post<{ slug: string }>(`/invitations/${encodeURIComponent(token)}/accept`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meKey }),
  });
}
