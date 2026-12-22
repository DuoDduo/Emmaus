"use client";

import type {
  AppErrorEntry,
  ChurchDetail,
  ConsoleOverview,
  ErrorStatus,
  PersonDetail,
  StaffInvite,
  StaffInviteCreated,
  StaffInvitePreview,
  StaffMe,
  StaffMember,
  StaffRole,
  StaffTicket,
  Team,
  TicketCategory,
  TicketPriority,
  TicketStatus,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, del, patch, post } from "@/lib/api-client";

const key = (...parts: string[]) => ["platform", ...parts] as const;

function useRefresh() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["platform"] });
}

/** The signed-in member of staff: role, title, teams and whether they have entered
 * their two-step code. 403 for everyone else. */
export function useStaffMe() {
  return useQuery({
    queryKey: key("me"),
    queryFn: () => api<StaffMe>("/platform/me"),
    retry: false,
  });
}

export function useOverview(enabled = true) {
  return useQuery({
    queryKey: key("overview"),
    queryFn: () => api<ConsoleOverview>("/platform/overview"),
    refetchInterval: 60_000,
    enabled,
  });
}

/** Reloads everything in the console, e.g. after the two-step code is entered. */
export function useRefreshConsole() {
  return useRefresh();
}

// --- Staff and teams -----------------------------------------------------------------

export function useStaff() {
  return useQuery({
    queryKey: key("staff"),
    queryFn: () => api<StaffMember[]>("/platform/staff"),
  });
}

export function useTeams() {
  return useQuery({ queryKey: key("teams"), queryFn: () => api<Team[]>("/platform/teams") });
}

export function useStaffInvites() {
  return useQuery({
    queryKey: key("invites"),
    queryFn: () => api<StaffInvite[]>("/platform/staff/invites"),
  });
}

export function useInviteStaff() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: { email: string; role: StaffRole; title?: string; teamIds: string[] }) =>
      post<StaffInviteCreated>("/platform/staff/invites", body),
    onSuccess: refresh,
  });
}

export function useWithdrawInvite() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => del(`/platform/staff/invites/${id}`),
    onSuccess: refresh,
  });
}

export function useResetTwoStep() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => post<void>(`/platform/staff/${id}/reset-two-step`),
    onSuccess: refresh,
  });
}

export function useUpdateStaff() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({
      id,
      ...body
    }: {
      id: string;
      role?: StaffRole;
      title?: string | null;
      teamIds?: string[];
    }) => patch<StaffMember>(`/platform/staff/${id}`, body),
    onSuccess: refresh,
  });
}

export function useRemoveStaff() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => del(`/platform/staff/${id}`),
    onSuccess: refresh,
  });
}

export function useSaveTeam() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, ...body }: { id?: string; name: string; description?: string | null }) =>
      id ? patch<Team>(`/platform/teams/${id}`, body) : post<Team>("/platform/teams", body),
    onSuccess: refresh,
  });
}

export function useDeleteTeam() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => del(`/platform/teams/${id}`),
    onSuccess: refresh,
  });
}

// --- Support inbox ---------------------------------------------------------------------

export type InboxView = "mine" | "unassigned" | "teams" | "all";
export type InboxStatus = "active" | TicketStatus | "everything";

export function useInbox(view: InboxView, status: InboxStatus, search: string) {
  return useQuery({
    queryKey: key("support", view, status, search),
    queryFn: () => {
      const query = new URLSearchParams({ view, status });
      if (search.trim()) query.set("q", search.trim());
      return api<StaffTicket[]>(`/platform/support?${query}`);
    },
    refetchInterval: 30_000,
  });
}

export function useStaffTicket(id: string | null) {
  return useQuery({
    queryKey: key("support", "one", id ?? ""),
    queryFn: () => api<StaffTicket>(`/platform/support/${id}`),
    enabled: Boolean(id),
    refetchInterval: 30_000,
  });
}

export function useStaffReply(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: { body: string; internal: boolean }) =>
      post<StaffTicket>(`/platform/support/${id}/messages`, body),
    onSuccess: refresh,
  });
}

export interface TicketChange {
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: TicketCategory;
  assigneeId?: string;
  teamId?: string;
  unassign?: boolean;
  clearTeam?: boolean;
}

export function useUpdateTicket(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (change: TicketChange) => patch<StaffTicket>(`/platform/support/${id}`, change),
    onSuccess: refresh,
  });
}

// --- Errors ---------------------------------------------------------------------------

export function useErrors(status: "active" | ErrorStatus | "all") {
  return useQuery({
    queryKey: key("errors", status),
    queryFn: () => api<AppErrorEntry[]>(`/platform/errors?status=${status}`),
    refetchInterval: 60_000,
  });
}

export function useErrorEntry(id: string | null) {
  return useQuery({
    queryKey: key("errors", "one", id ?? ""),
    queryFn: () => api<AppErrorEntry>(`/platform/errors/${id}`),
    enabled: Boolean(id),
  });
}

export function useUpdateError(id: string) {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (change: {
      status?: ErrorStatus;
      assigneeId?: string;
      teamId?: string;
      unassign?: boolean;
      clearTeam?: boolean;
    }) => patch<AppErrorEntry>(`/platform/errors/${id}`, change),
    onSuccess: refresh,
  });
}

// --- Detail pages ---------------------------------------------------------------------

export function useChurchDetail(id: string | null) {
  return useQuery({
    queryKey: key("church", id ?? ""),
    queryFn: () => api<ChurchDetail>(`/platform/churches/${id}/detail`),
    enabled: Boolean(id),
  });
}

export function usePersonDetail(id: string | null) {
  return useQuery({
    queryKey: key("person", id ?? ""),
    queryFn: () => api<PersonDetail>(`/platform/users/${id}/detail`),
    enabled: Boolean(id),
  });
}

// --- Joining the staff from an invitation link -------------------------------------------

/** What a staff invitation link is for. Works signed out. */
export function useStaffInvitePreview(token: string) {
  return useQuery({
    queryKey: ["staff-invite", token],
    queryFn: () => api<StaffInvitePreview>(`/staff-invites/${encodeURIComponent(token)}`),
    retry: false,
  });
}

export function useAcceptStaffInvite(token: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => post<void>(`/staff-invites/${encodeURIComponent(token)}/accept`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["platform"] }),
  });
}
