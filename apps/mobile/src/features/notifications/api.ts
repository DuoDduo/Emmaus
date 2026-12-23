import type { AppNotification, NotificationPreferences, UnreadCount } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { churchApi } from "@/features/church/api";
import { api } from "@/lib/api-client";

const keys = {
  all: (slug: string) => ["notifications", slug] as const,
  unread: (slug: string) => ["notifications", slug, "unread"] as const,
  prefs: (slug: string) => ["notification-preferences", slug] as const,
};

/** The signed-in person's in-app notifications in this church, newest first. */
export function useNotifications(slug: string) {
  return useQuery({
    queryKey: keys.all(slug),
    queryFn: () => api<AppNotification[]>(churchApi(slug, "/notifications")),
  });
}

/** How many are unread; looked at again every minute while the app is open. */
export function useUnreadCount(slug: string) {
  return useQuery({
    queryKey: keys.unread(slug),
    queryFn: () => api<UnreadCount>(churchApi(slug, "/notifications/unread-count")),
    refetchInterval: 60_000,
  });
}

function useRefresh(slug: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: keys.all(slug) });
}

export function useMarkRead(slug: string) {
  const refresh = useRefresh(slug);
  return useMutation({
    mutationFn: (id: string) =>
      api<void>(churchApi(slug, `/notifications/${encodeURIComponent(id)}/read`), {
        method: "POST",
      }),
    onSuccess: refresh,
  });
}

export function useMarkAllRead(slug: string) {
  const refresh = useRefresh(slug);
  return useMutation({
    mutationFn: () => api<void>(churchApi(slug, "/notifications/read-all"), { method: "POST" }),
    onSuccess: refresh,
  });
}

/** Email reminders, email announcements and in-app notices, for this church. */
export function usePreferences(slug: string) {
  return useQuery({
    queryKey: keys.prefs(slug),
    queryFn: () => api<NotificationPreferences>(churchApi(slug, "/notification-preferences")),
  });
}

export function useUpdatePreferences(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Partial<NotificationPreferences>) =>
      api<NotificationPreferences>(churchApi(slug, "/notification-preferences"), {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    onSuccess: (prefs) => queryClient.setQueryData(keys.prefs(slug), prefs),
  });
}
