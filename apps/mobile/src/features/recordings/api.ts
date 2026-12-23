import type { PlaybackLink, Recording, RecordingDetail } from "@emmaus/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Linking } from "react-native";
import { churchApi } from "@/features/church/api";
import { api } from "@/lib/api-client";

/** While anything is still recording or processing, look again every 15 seconds. */
const untilReady = (query: { state: { data?: Recording[] } }) =>
  query.state.data?.some((r) => r.status === "recording" || r.status === "processing")
    ? 15_000
    : false;

/** The church library, newest first. Members see only finished, published items; the
 * server decides that, not the app. */
export function useRecordings(slug: string) {
  return useQuery({
    queryKey: ["recordings", slug],
    queryFn: () => api<Recording[]>(churchApi(slug, "/recordings")),
    refetchInterval: untilReady,
  });
}

export function useRecording(slug: string, id: string) {
  return useQuery({
    queryKey: ["recordings", slug, id],
    queryFn: () => api<RecordingDetail>(churchApi(slug, `/recordings/${encodeURIComponent(id)}`)),
    retry: false,
  });
}

/**
 * A private, signed playback link, asked for only when the member presses Play. Links
 * last an hour, so a cached one is used for at most 50 minutes.
 */
export function usePlaybackLink(slug: string, id: string, enabled: boolean) {
  return useQuery({
    queryKey: ["playback", slug, id],
    queryFn: () =>
      api<PlaybackLink>(churchApi(slug, `/recordings/${encodeURIComponent(id)}/playback`)),
    enabled,
    staleTime: 50 * 60_000,
    gcTime: 50 * 60_000,
  });
}

/** Opens a private one-hour link in the phone's browser, which saves the file. */
export function useDownload(slug: string, id: string) {
  return useMutation({
    mutationFn: async () => {
      const link = await api<PlaybackLink>(
        churchApi(slug, `/recordings/${encodeURIComponent(id)}/download`),
      );
      await Linking.openURL(link.url);
    },
  });
}

/** "1:02:05" or "12:40". */
export function formatDuration(seconds: number | null): string | null {
  if (seconds === null) return null;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
