"use client";

import type { SupportTicket, TicketCategory } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, post } from "@/lib/api-client";

export const supportKeys = {
  all: ["support"] as const,
  one: (id: string) => ["support", id] as const,
};

/** Your own requests to Emmaus support, newest first. */
export function useMySupport(enabled = true) {
  return useQuery({
    queryKey: supportKeys.all,
    queryFn: () => api<SupportTicket[]>("/support/tickets"),
    enabled,
    refetchInterval: 60_000,
  });
}

export function useMyTicket(id: string | null) {
  return useQuery({
    queryKey: supportKeys.one(id ?? ""),
    queryFn: () => api<SupportTicket>(`/support/tickets/${id}`),
    enabled: Boolean(id),
    refetchInterval: 30_000,
  });
}

export interface NewRequest {
  subject: string;
  category: TicketCategory;
  body: string;
  orgSlug?: string;
  page?: string;
}

export function useOpenRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: NewRequest) => post<SupportTicket>("/support/tickets", request),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: supportKeys.all }),
  });
}

export function useReplyToSupport(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: string) => post<SupportTicket>(`/support/tickets/${id}/messages`, { body }),
    onSuccess: (ticket) => {
      queryClient.setQueryData(supportKeys.one(id), ticket);
      void queryClient.invalidateQueries({ queryKey: supportKeys.all });
    },
  });
}

export function useResolveMine(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => post<SupportTicket>(`/support/tickets/${id}/resolve`),
    onSuccess: (ticket) => {
      queryClient.setQueryData(supportKeys.one(id), ticket);
      void queryClient.invalidateQueries({ queryKey: supportKeys.all });
    },
  });
}
