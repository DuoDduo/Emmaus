"use client";

import type {
  ChurchStatus,
  PlatformAuditEntry,
  PlatformChurch,
  PlatformHealth,
  PlatformUser,
  ProviderStatus,
} from "@emmaus/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, del, patch, post } from "@/lib/api-client";

const key = (...parts: string[]) => ["platform", ...parts] as const;

export function usePlatformHealth() {
  return useQuery({
    queryKey: key("health"),
    queryFn: () => api<PlatformHealth>("/platform/health"),
    refetchInterval: 60_000,
  });
}

export function useProviders() {
  return useQuery({
    queryKey: key("providers"),
    queryFn: () => api<ProviderStatus[]>("/platform/providers"),
  });
}

export function usePlatformChurches(search: string) {
  return useQuery({
    queryKey: key("churches", search),
    queryFn: () => api<PlatformChurch[]>(`/platform/churches?q=${encodeURIComponent(search)}`),
  });
}

export function usePlatformUsers(search: string) {
  return useQuery({
    queryKey: key("users", search),
    queryFn: () => api<PlatformUser[]>(`/platform/users?q=${encodeURIComponent(search)}`),
  });
}

export const AUDIT_PAGE = 100;

/** The whole audit log, newest first, a page at a time; `action` filters by text. */
export function usePlatformAudit(action = "") {
  return useInfiniteQuery({
    queryKey: key("audit", action),
    initialPageParam: "",
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ limit: String(AUDIT_PAGE) });
      if (pageParam) query.set("before", pageParam);
      if (action.trim()) query.set("action", action.trim());
      return api<PlatformAuditEntry[]>(`/platform/audit?${query}`);
    },
    getNextPageParam: (last: PlatformAuditEntry[]) =>
      last.length < AUDIT_PAGE ? undefined : last[last.length - 1]?.createdAt,
  });
}

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["platform"] });
}

export function useSetChurchStatus() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, status, reason }: { id: string; status: ChurchStatus; reason: string }) =>
      patch<PlatformChurch>(`/platform/churches/${id}`, { status, reason }),
    onSuccess: refresh,
  });
}

/** Approve or decline a church that applied. A decline needs a reason. */
export function useReviewChurch() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, approve, reason }: { id: string; approve: boolean; reason?: string }) =>
      approve
        ? post<PlatformChurch>(`/platform/churches/${id}/approve`)
        : post<PlatformChurch>(`/platform/churches/${id}/decline`, { reason }),
    onSuccess: refresh,
  });
}

/** Deletes an account whose owner asked for it. Cannot be undone. */
export function useDeleteUser() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => del(`/platform/users/${id}`),
    onSuccess: refresh,
  });
}

export function useSetUserSuspended() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, suspended, reason }: { id: string; suspended: boolean; reason?: string }) =>
      patch<PlatformUser>(`/platform/users/${id}`, { suspended, reason }),
    onSuccess: refresh,
  });
}
