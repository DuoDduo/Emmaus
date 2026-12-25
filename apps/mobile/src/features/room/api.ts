import {
  JOIN_AGAIN_MS,
  type ChatMessage,
  type JoinResult,
  type MicPolicy,
  type RaisedHand,
  type Recording,
  type WaitingPerson,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { churchApi } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { api, send } from "@/lib/api-client";
import { useSessionCall } from "./guest";

/** The same calls as the website's room (apps/web/src/features/room/room-api.ts). The server
 * checks every one of them, whatever this screen shows. */

type Part = "chat" | "hands" | "waiting";

/** Changes normally arrive at once as `room.refresh` messages, so this can be slow. */
const SAFETY_NET_MS = 60_000;

function useRoomPath(sessionId: string) {
  const slug = useChurchSlug();
  const session = `/sessions/${encodeURIComponent(sessionId)}`;
  return {
    slug,
    join: churchApi(slug, `${session}/join`),
    path: (rest: string) => churchApi(slug, `${session}/room${rest}`),
  };
}

/** A place in the room. While waiting, asks again every few seconds until let in. The
 * token is kept only while this screen is open. */
export function useJoin(sessionId: string, enabled: boolean) {
  const { slug, join } = useRoomPath(sessionId);
  return useQuery({
    queryKey: ["room", slug, sessionId, "join"],
    queryFn: () => send<JoinResult>("POST", join),
    enabled,
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.status === "waiting" &&
      JOIN_AGAIN_MS[query.state.data.reason ?? "approval"],
  });
}

/** Reload one part of the room, after our own change or someone else's. */
export function useRefreshRoom(sessionId: string) {
  const slug = useChurchSlug();
  const queryClient = useQueryClient();
  return (part: Part) =>
    queryClient.invalidateQueries({ queryKey: ["room", slug, sessionId, part] });
}

function useRoomPart<T>(sessionId: string, part: Part, rest: string, every: number, on = true) {
  const slug = useChurchSlug();
  const call = useSessionCall(sessionId);
  return useQuery({
    queryKey: ["room", slug, sessionId, part],
    queryFn: () => call<T[]>("GET", `/room${rest}`),
    refetchInterval: every,
    enabled: on,
  });
}

export const useChat = (sessionId: string) =>
  useRoomPart<ChatMessage>(sessionId, "chat", "/messages", SAFETY_NET_MS);

export const useHands = (sessionId: string) =>
  useRoomPart<RaisedHand>(sessionId, "hands", "/hands", SAFETY_NET_MS);

/** Leaders: who is waiting to be let in. */
export const useWaiting = (sessionId: string, enabled: boolean) =>
  useRoomPart<WaitingPerson>(sessionId, "waiting", "/waiting", 4_000, enabled);

export function useSendChat(sessionId: string) {
  const call = useSessionCall(sessionId);
  const refresh = useRefreshRoom(sessionId);
  return useMutation({
    mutationFn: (body: string) => call<ChatMessage>("POST", "/room/messages", { body }),
    onSuccess: () => refresh("chat"),
  });
}

export function useDeleteChat(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  const refresh = useRefreshRoom(sessionId);
  return useMutation({
    mutationFn: (id: string) => send("DELETE", path(`/messages/${id}`)),
    onSuccess: () => refresh("chat"),
  });
}

export function useSetHand(sessionId: string) {
  const call = useSessionCall(sessionId);
  const refresh = useRefreshRoom(sessionId);
  return useMutation({
    mutationFn: (raised: boolean) => call("PUT", "/room/hand", { raised }),
    onSuccess: () => refresh("hands"),
  });
}

export function useLowerHand(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  const refresh = useRefreshRoom(sessionId);
  return useMutation({
    mutationFn: (profileId: string) => send("POST", path(`/hands/${profileId}/lower`)),
    onSuccess: () => refresh("hands"),
  });
}

/** Leaders: let one person in or turn them away; "all" lets in everyone waiting. */
export function useDecide(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  const refresh = useRefreshRoom(sessionId);
  return useMutation({
    mutationFn: ({ profileId, admit }: { profileId: string; admit: boolean }) =>
      send<unknown>(
        "POST",
        path(
          profileId === "all"
            ? "/waiting/admit-all"
            : `/waiting/${profileId}/${admit ? "admit" : "deny"}`,
        ),
      ),
    onSuccess: () => refresh("waiting"),
  });
}

/** Leaders: mute or remove someone, or say whether they may speak or share a screen. */
export type PersonAction =
  | { profileId: string; action: "mute" | "remove" }
  | { profileId: string; action: "speak" | "screen"; allowed: boolean };

export function usePersonAction(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  return useMutation({
    mutationFn: (input: PersonAction) =>
      send<unknown>(
        "POST",
        path(`/participants/${input.profileId}/${input.action}`),
        "allowed" in input ? { allowed: input.allowed } : undefined,
      ),
  });
}

/** Leaders: mute every guest's microphone at once (hosts keep theirs). */
export function useMuteAll(sessionId: string) {
  const { path } = useRoomPath(sessionId);
  return useMutation({ mutationFn: () => send<{ muted: number }>("POST", path("/mute-all")) });
}

/** Leaders: change who may use their microphone, for people here and joining later. */
export function useSetMicPolicy(sessionId: string) {
  const { slug, path } = useRoomPath(sessionId);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (micPolicy: MicPolicy) => send("PUT", path("/mic-policy"), { micPolicy }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sessions", slug, sessionId] }),
  });
}

/** Leaders: end the session for everyone. */
export function useEndRoom(sessionId: string) {
  const { slug, path } = useRoomPath(sessionId);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => send("POST", path("/end")),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["sessions", slug] }),
  });
}

/** Leaders: the recording running now, and starting or stopping one. */
export function useRoomRecording(sessionId: string, enabled: boolean) {
  const slug = useChurchSlug();
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: ["recordings", slug, "session", sessionId],
    queryFn: () =>
      api<Recording[]>(churchApi(slug, `/recordings?sessionId=${encodeURIComponent(sessionId)}`)),
    enabled,
    refetchInterval: 15_000,
  });
  const active = list.data?.find((recording) => recording.status === "recording");
  const toggle = useMutation({
    mutationFn: () =>
      active
        ? send<unknown>("POST", churchApi(slug, `/recordings/${active.id}/stop`))
        : send<unknown>("POST", churchApi(slug, "/recordings"), { sessionId }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["recordings", slug] }),
  });
  return { active: Boolean(active), ready: list.isSuccess, toggle };
}
