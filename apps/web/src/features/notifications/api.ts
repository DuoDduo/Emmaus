"use client";

import type {
  AnnouncementResult,
  AppNotification,
  CreateAnnouncementInput,
  NotificationPreferences,
  UnreadCount,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChurch } from "@/features/church/church-context";
import { api, patch, post } from "@/lib/api-client";

export const notificationKeys = {
  all: (slug: string) => ["notifications", slug] as const,
  unread: (slug: string) => ["notifications", slug, "unread"] as const,
  prefs: (slug: string) => ["notification-preferences", slug] as const,
};

/** The latest 50 notifications for the signed-in person in this church. */
export function useNotifications() {
  const { slug, api: path } = useChurch();
  return useQuery({
    queryKey: notificationKeys.all(slug),
    queryFn: () => api<AppNotification[]>(path("/notifications")),
  });
}

/** How many are unread. Checked every minute while the page is open. */
export function useUnreadCount() {
  const { slug, api: path } = useChurch();
  return useQuery({
    queryKey: notificationKeys.unread(slug),
    queryFn: () => api<UnreadCount>(path("/notifications/unread-count")),
    refetchInterval: 60_000,
  });
}

function useRefresh() {
  const { slug } = useChurch();
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: notificationKeys.all(slug) });
}

export function useMarkRead() {
  const { api: path } = useChurch();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => post<void>(path(`/notifications/${id}/read`)),
    onSuccess: refresh,
  });
}

export function useMarkAllRead() {
  const { api: path } = useChurch();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: () => post<void>(path("/notifications/read-all")),
    onSuccess: refresh,
  });
}

export function usePreferences() {
  const { slug, api: path } = useChurch();
  return useQuery({
    queryKey: notificationKeys.prefs(slug),
    queryFn: () => api<NotificationPreferences>(path("/notification-preferences")),
  });
}

export function useUpdatePreferences() {
  const { slug, api: path } = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<NotificationPreferences>) =>
      patch<NotificationPreferences>(path("/notification-preferences"), input),
    onSuccess: (data) => queryClient.setQueryData(notificationKeys.prefs(slug), data),
  });
}

/** Pastors and above: a message to every active member. */
export function useAnnounce() {
  const { api: path } = useChurch();
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (input: CreateAnnouncementInput) =>
      post<AnnouncementResult>(path("/announcements"), input),
    onSuccess: refresh,
  });
}
