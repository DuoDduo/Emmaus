"use client";

import type { ChatMessage, RaisedHand, WaitingPerson } from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useChurch } from "@/features/church/church-context";
import { api, del, post } from "@/lib/api-client";

type Part = "chat" | "hands" | "waiting";

/** Cache keys for one session's room. Changes also arrive as `room.refresh` messages. */
export const roomKeys = {
  part: (slug: string, sessionId: string, part: Part) => ["room", slug, sessionId, part] as const,
};

function useRoomPath(sessionId: string) {
  const { slug, api: path } = useChurch();
  return { slug, path: (rest: string) => path(`/sessions/${sessionId}/room${rest}`) };
}

/** Reload one part of the room (after our own change, or someone else's). */
export function useRefreshRoom(sessionId: string) {
  const { slug } = useChurch();
  const queryClient = useQueryClient();
  return (part: Part) =>
    queryClient.invalidateQueries({ queryKey: roomKeys.part(slug, sessionId, part) });
}

export function useChat(sessionId: string) {
  const { slug, path } = useRoomPath(sessionId);
  return useQuery({
    queryKey: roomKeys.part(slug, sessionId, "chat"),
    queryFn: () => api<ChatMessage[]>(path("/messages")),
    refetchInterval: 10_000,
  });
}

export function useSendChat(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  const refresh = useRefreshRoom(sessionId);
  return useMutation({
    mutationFn: (body: string) => post<ChatMessage>(path("/messages"), { body }),
    onSuccess: () => refresh("chat"),
  });
}

export function useDeleteChat(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  const refresh = useRefreshRoom(sessionId);
  return useMutation({
    mutationFn: (messageId: string) => del(path(`/messages/${messageId}`)),
    onSuccess: () => refresh("chat"),
  });
}

export function useHands(sessionId: string) {
  const { slug, path } = useRoomPath(sessionId);
  return useQuery({
    queryKey: roomKeys.part(slug, sessionId, "hands"),
    queryFn: () => api<RaisedHand[]>(path("/hands")),
    refetchInterval: 10_000,
  });
}

export function useSetHand(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  const refresh = useRefreshRoom(sessionId);
  return useMutation({
    mutationFn: (raised: boolean) =>
      api<void>(path("/hand"), { method: "PUT", body: JSON.stringify({ raised }) }),
    onSuccess: () => refresh("hands"),
  });
}

export function useLowerHand(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  const refresh = useRefreshRoom(sessionId);
  return useMutation({
    mutationFn: (profileId: string) => post<void>(path(`/hands/${profileId}/lower`)),
    onSuccess: () => refresh("hands"),
  });
}

/** Leaders: who is waiting to be let in. Checked every 4 seconds. */
export function useWaiting(sessionId: string, enabled: boolean) {
  const { slug, path } = useRoomPath(sessionId);
  return useQuery({
    queryKey: roomKeys.part(slug, sessionId, "waiting"),
    queryFn: () => api<WaitingPerson[]>(path("/waiting")),
    refetchInterval: 4_000,
    enabled,
  });
}

/** Leaders: admit or deny one person ("all" admits everyone waiting). */
export function useDecide(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  const refresh = useRefreshRoom(sessionId);
  return useMutation({
    mutationFn: ({ profileId, admit }: { profileId: string; admit: boolean }) =>
      profileId === "all"
        ? post<unknown>(path("/waiting/admit-all"))
        : post<unknown>(path(`/waiting/${profileId}/${admit ? "admit" : "deny"}`)),
    onSuccess: () => refresh("waiting"),
  });
}

/** Leaders: mute someone's microphone, or remove them from the session. */
export function useParticipantAction(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  return useMutation({
    mutationFn: ({ profileId, action }: { profileId: string; action: "mute" | "remove" }) =>
      post<unknown>(path(`/participants/${profileId}/${action}`)),
  });
}

/** Leaders: end the session for everyone. */
export function useEndRoom(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  return useMutation({ mutationFn: () => post<void>(path("/end")) });
}
