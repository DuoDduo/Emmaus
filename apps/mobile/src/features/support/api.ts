import type { SupportTicket, TicketCategory, TicketStatus } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-provider";
import { api, send } from "@/lib/api-client";

/** Same words as the website. */
export const CATEGORY_LABELS: Record<TicketCategory, string> = {
  question: "Question",
  problem: "Something isn't working",
  account: "My account",
  church: "My church",
  billing: "Plans and payments",
  feedback: "Idea or feedback",
};

export const STATUS_LABELS: Record<TicketStatus, string> = {
  open: "With the Emmaus team",
  pending: "We replied",
  resolved: "Sorted",
  closed: "Closed",
};

/** Keys include the person, so one account never sees another's requests from the cache. */
function useKeys() {
  const user = useAuth().session?.user.id;
  return {
    all: ["support", user] as const,
    one: (id: string) => ["support", user, id] as const,
  };
}

/** Your own requests to Emmaus support, newest first. */
export function useMySupport() {
  const keys = useKeys();
  return useQuery({
    queryKey: keys.all,
    queryFn: () => api<SupportTicket[]>("/support/tickets"),
    refetchInterval: 60_000,
  });
}

/** One conversation. Reading it clears its "New reply" mark, so the list is fetched again. */
export function useMyTicket(id: string) {
  const keys = useKeys();
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: keys.one(id),
    queryFn: async () => {
      const ticket = await api<SupportTicket>(`/support/tickets/${encodeURIComponent(id)}`);
      void queryClient.invalidateQueries({ queryKey: keys.all, exact: true });
      return ticket;
    },
    refetchInterval: 30_000,
  });
}

export interface NewRequest {
  subject: string;
  category: TicketCategory;
  body: string;
  orgSlug?: string;
}

export function useOpenRequest() {
  const keys = useKeys();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (request: NewRequest) => send<SupportTicket>("POST", "/support/tickets", request),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.all, exact: true }),
  });
}

/** Reply to one of your requests, or (with null) say it is sorted. */
export function useAnswerTicket(id: string) {
  const keys = useKeys();
  const queryClient = useQueryClient();
  const path = `/support/tickets/${encodeURIComponent(id)}`;
  return useMutation({
    mutationFn: (body: string | null) =>
      body === null
        ? send<SupportTicket>("POST", `${path}/resolve`)
        : send<SupportTicket>("POST", `${path}/messages`, { body }),
    onSuccess: (ticket) => {
      queryClient.setQueryData(keys.one(id), ticket);
      void queryClient.invalidateQueries({ queryKey: keys.all, exact: true });
    },
  });
}
