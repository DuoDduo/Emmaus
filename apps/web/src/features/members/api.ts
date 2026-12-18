"use client";

import type { Member, MemberRole } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, patch } from "@/lib/api-client";

const membersKey = ["members"] as const;

/** Everyone in the church (admins only). */
export function useMembers() {
  return useQuery({
    queryKey: membersKey,
    queryFn: () => api<Member[]>("/members"),
  });
}

interface RoleChange {
  memberId: string;
  role: MemberRole;
}

/** Admins: make someone a member, leader or admin. */
export function useSetRole() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ memberId, role }: RoleChange) =>
      patch<Member>(`/members/${memberId}`, { role }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: membersKey }),
  });
}
