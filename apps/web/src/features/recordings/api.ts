"use client";

import type {
  Chapter,
  PlaybackLink,
  Recording,
  RecordingDetail,
  Series,
  StartUploadInput,
  UpdateRecordingInput,
  UploadTicket,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChurch } from "@/features/church/church-context";
import { api, del, patch, post } from "@/lib/api-client";

export const recordingKeys = {
  all: (slug: string) => ["recordings", slug] as const,
  forSession: (slug: string, sessionId: string) =>
    ["recordings", slug, "session", sessionId] as const,
};

/** This church's recordings library, newest first. */
/** While anything is still recording or processing, check again every 15 seconds. */
const UNTIL_READY = (query: { state: { data?: Recording[] } }) =>
  query.state.data?.some((item) => item.status === "recording" || item.status === "processing")
    ? 15_000
    : false;

export function useRecordings(seriesId?: string) {
  const church = useChurch();
  const query = seriesId ? `?seriesId=${seriesId}` : "";
  return useQuery({
    queryKey: [...recordingKeys.all(church.slug), seriesId ?? "all"],
    queryFn: () => api<Recording[]>(church.api(`/recordings${query}`)),
    refetchInterval: UNTIL_READY,
  });
}

/** Recordings of one session. Leaders also see ones still running or processing. */
export function useSessionRecordings(sessionId: string, enabled = true) {
  const church = useChurch();
  return useQuery({
    queryKey: recordingKeys.forSession(church.slug, sessionId),
    queryFn: () => api<Recording[]>(church.api(`/recordings?sessionId=${sessionId}`)),
    enabled,
    refetchInterval: UNTIL_READY,
  });
}

/**
 * A private playback link, fetched only when the member presses Watch.
 * Links last an hour, so it is refreshed after 50 minutes.
 */
export function usePlaybackLink(recordingId: string, enabled: boolean) {
  const church = useChurch();
  return useQuery({
    queryKey: ["playback", church.slug, recordingId],
    queryFn: () => api<PlaybackLink>(church.api(`/recordings/${recordingId}/playback`)),
    enabled,
    staleTime: 50 * 60 * 1000,
  });
}

/** Leaders: start recording a live session. */
export function useStartRecording() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) => post<Recording>(church.api("/recordings"), { sessionId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordingKeys.all(church.slug) }),
  });
}

export function useStopRecording() {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (recordingId: string) => post<void>(church.api(`/recordings/${recordingId}/stop`)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordingKeys.all(church.slug) }),
  });
}

/** One item with its chapters, loaded when it is opened. */
export function useRecording(recordingId: string, enabled: boolean) {
  const church = useChurch();
  return useQuery({
    queryKey: ["recordings", church.slug, "detail", recordingId],
    queryFn: () => api<RecordingDetail>(church.api(`/recordings/${recordingId}`)),
    enabled,
  });
}

function useLibraryMutation<TInput, TResult>(run: (input: TInput) => Promise<TResult>) {
  const church = useChurch();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: recordingKeys.all(church.slug) });
      void queryClient.invalidateQueries({ queryKey: ["series", church.slug] });
    },
  });
}

/** Leaders: title, speaker, description, series, published. */
export function useUpdateRecording(recordingId: string) {
  const church = useChurch();
  return useLibraryMutation((input: UpdateRecordingInput) =>
    patch<Recording>(church.api(`/recordings/${recordingId}`), input),
  );
}

export function useDeleteRecording() {
  const church = useChurch();
  return useLibraryMutation((recordingId: string) =>
    del(church.api(`/recordings/${recordingId}`)),
  );
}

export function useAddChapter(recordingId: string) {
  const church = useChurch();
  return useLibraryMutation((input: { title: string; startSeconds: number }) =>
    post<Chapter>(church.api(`/recordings/${recordingId}/chapters`), input),
  );
}

export function useDeleteChapter(recordingId: string) {
  const church = useChurch();
  return useLibraryMutation((chapterId: string) =>
    del(church.api(`/recordings/${recordingId}/chapters/${chapterId}`)),
  );
}

export function useSeries() {
  const church = useChurch();
  return useQuery({
    queryKey: ["series", church.slug],
    queryFn: () => api<Series[]>(church.api("/series")),
  });
}

export function useCreateSeries() {
  const church = useChurch();
  return useLibraryMutation((input: { title: string; description?: string }) =>
    post<Series>(church.api("/series"), input),
  );
}

export function useDeleteSeries() {
  const church = useChurch();
  return useLibraryMutation((seriesId: string) => del(church.api(`/series/${seriesId}`)));
}

/** PUTs the file straight to storage, reporting progress from 0 to 1. */
function putFile(url: string, file: File, onProgress: (share: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("PUT", url);
    request.setRequestHeader("Content-Type", file.type);
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () =>
      request.status >= 200 && request.status < 300
        ? resolve()
        : reject(new Error(`The upload failed (${request.status}). Try again.`));
    request.onerror = () => reject(new Error("The upload was interrupted. Try again."));
    request.send(file);
  });
}

/** Leaders: create the item, upload the file to storage, then mark it ready. */
export function useUploadMedia(onProgress: (share: number) => void) {
  const church = useChurch();
  return useLibraryMutation(
    async ({
      file,
      ...details
    }: Omit<StartUploadInput, "fileName" | "sizeBytes"> & {
      file: File;
    }) => {
      const ticket = await post<UploadTicket>(church.api("/recordings/uploads"), {
        ...details,
        fileName: file.name,
        sizeBytes: file.size,
      });
      await putFile(ticket.uploadUrl, file, onProgress);
      return post<Recording>(church.api(`/recordings/${ticket.recording.id}/complete`));
    },
  );
}

/** Members save a recording to their device: fetches a private download link (it names
 * the file) and starts the download. */
export function useDownloadRecording(recordingId: string) {
  const church = useChurch();
  return useMutation({
    mutationFn: () => api<PlaybackLink>(church.api(`/recordings/${recordingId}/download`)),
    onSuccess: (link) => {
      window.location.assign(link.url);
    },
  });
}
