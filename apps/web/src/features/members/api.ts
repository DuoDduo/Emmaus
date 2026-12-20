"use client";

import type { Member, OrgRole } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { churchKeys } from "@/features/church/api";
import { useChurch } from "@/features/church/church-context";
import { api, del, patch, post } from "@/lib/api-client";

export const memberKeys = {
  list: (slug: string, status: "active" | "pending") => ["members", slug, status] as const,
};

/** The church directory. `pending` lists join requests (admins only). */
export function useMembers(status: "active" | "pending" = "active", enabled = true) {
  const church = useChurch();
  return useQuery({
    queryKey: memberKeys.list(church.slug, status),
    queryFn: () => api<Member[]>(church.api(`/members?status=${status}`)),
    enabled,
  });
}

/** Refreshes the directory, requests and setup checklist after any change. */
function useRefresh() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ["members", church.slug] });
    queryClient.invalidateQueries({ queryKey: churchKeys.onboarding(church.slug) });
  };
}

/** Admins: make someone a member, leader, pastor or (owners only) admin. */
export function useSetRole() {
  const church = useChurch();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ memberId, role }: { memberId: string; role: OrgRole }) =>
      patch<Member>(church.api(`/members/${memberId}`), { role }),
    onSuccess: refresh,
  });
}

/** Admins remove someone; anyone can remove themselves (leave). */
export function useRemoveMember() {
  const church = useChurch();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (memberId: string) => del(church.api(`/members/${memberId}`)),
    onSuccess: refresh,
  });
}

/** Admins: approve or decline a join request. */
export function useDecideRequest() {
  const church = useChurch();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ memberId, approve }: { memberId: string; approve: boolean }) =>
      post<void>(church.api(`/members/${memberId}/${approve ? "approve" : "decline"}`)),
    onSuccess: refresh,
  });
}
