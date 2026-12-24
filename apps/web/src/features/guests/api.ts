"use client";

import type {
  ChatMessage,
  GuestJoinResult,
  GuestPass,
  RaisedHand,
  SessionLinkPreview,
  StudyQuestion,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api-client";
import { ROOM_FALLBACK_POLL_MS } from "@/features/room/room-options";

/**
 * Guests join one session from its share link with a name and email, no account. The
 * private key from the API is kept in this browser tab only (sessionStorage), so closing
 * the tab ends the pass; asking again with the same email gives a new one.
 */

const storeKey = (token: string) => `emmaus:guest:${token}`;

/** The pass, plus the email the guest gave (so they can ask again in one tap). */
export type StoredPass = GuestPass & { email: string };

export function readPass(token: string): StoredPass | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(storeKey(token));
    return raw ? (JSON.parse(raw) as StoredPass) : null;
  } catch {
    return null;
  }
}

function savePass(token: string, pass: StoredPass | null) {
  if (pass) window.sessionStorage.setItem(storeKey(token), JSON.stringify(pass));
  else window.sessionStorage.removeItem(storeKey(token));
}

/** The pass saved in this tab, and a way to replace or forget it. */
export function useGuestPass(token: string) {
  const [pass, setPass] = useState<StoredPass | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    setPass(readPass(token));
    setLoaded(true);
  }, [token]);
  const update = useCallback(
    (next: StoredPass | null) => {
      savePass(token, next);
      setPass(next);
    },
    [token],
  );
  return { pass, loaded, setPass: update };
}

const base = (token: string) => `/public/session-links/${encodeURIComponent(token)}`;

export function guestFetch<T>(
  token: string,
  pass: GuestPass,
  path: string,
  init: RequestInit = {},
) {
  const headers = new Headers(init.headers);
  headers.set("X-Guest-Key", pass.key);
  return api<T>(`${base(token)}/guests/${pass.guestId}${path}`, { ...init, headers });
}

export function useGuestPreview(token: string) {
  return useQuery({
    queryKey: ["session-link", token],
    queryFn: () => api<SessionLinkPreview>(base(token)),
    retry: false,
  });
}

/** Asks to join. Someone coming back sends the `key` they have, so they need not wait. */
export function useAskToJoin(token: string) {
  return useMutation({
    mutationFn: ({ key, ...body }: { name: string; email: string; key?: string }) =>
      api<GuestPass>(`${base(token)}/guests`, {
        method: "POST",
        headers: key ? { "X-Guest-Key": key } : undefined,
        body: JSON.stringify(body),
      }),
  });
}

/** Asks for a room token; while a leader has not let the guest in, asks again often. */
export function useGuestJoin(token: string, pass: GuestPass | null) {
  return useQuery({
    queryKey: ["guest-join", token, pass?.guestId, pass?.key],
    queryFn: () => guestFetch<GuestJoinResult>(token, pass!, "/join", { method: "POST" }),
    enabled: Boolean(pass),
    staleTime: Infinity,
    retry: false,
    refetchInterval: (query) => (query.state.data?.status === "waiting" ? 3000 : false),
  });
}

const keys = {
  chat: (token: string) => ["guest-room", token, "chat"] as const,
  hands: (token: string) => ["guest-room", token, "hands"] as const,
  questions: (token: string) => ["guest-room", token, "questions"] as const,
};

export function useGuestRefresh(token: string) {
  const queryClient = useQueryClient();
  return (what: "chat" | "hands" | "questions") =>
    queryClient.invalidateQueries({ queryKey: keys[what](token) });
}

export function useGuestChat(token: string, pass: GuestPass) {
  return useQuery({
    queryKey: keys.chat(token),
    queryFn: () => guestFetch<ChatMessage[]>(token, pass, "/messages"),
    refetchInterval: ROOM_FALLBACK_POLL_MS,
  });
}

export function useGuestSendChat(token: string, pass: GuestPass) {
  const refresh = useGuestRefresh(token);
  return useMutation({
    mutationFn: (body: string) =>
      guestFetch<ChatMessage>(token, pass, "/messages", {
        method: "POST",
        body: JSON.stringify({ body }),
      }),
    onSuccess: () => refresh("chat"),
  });
}

export function useGuestHands(token: string, pass: GuestPass) {
  return useQuery({
    queryKey: keys.hands(token),
    queryFn: () => guestFetch<RaisedHand[]>(token, pass, "/hands"),
    refetchInterval: ROOM_FALLBACK_POLL_MS,
  });
}

export function useGuestSetHand(token: string, pass: GuestPass) {
  const refresh = useGuestRefresh(token);
  return useMutation({
    mutationFn: (raised: boolean) =>
      guestFetch<void>(token, pass, "/hand", { method: "PUT", body: JSON.stringify({ raised }) }),
    onSuccess: () => refresh("hands"),
  });
}

/** The session's question box, for a guest who has been let in. */
export function useGuestQuestions(token: string, pass: GuestPass) {
  return useQuery({
    queryKey: keys.questions(token),
    queryFn: () => guestFetch<StudyQuestion[]>(token, pass, "/questions"),
    refetchInterval: ROOM_FALLBACK_POLL_MS,
  });
}

export function useGuestAskQuestion(token: string, pass: GuestPass) {
  const refresh = useGuestRefresh(token);
  return useMutation({
    mutationFn: (input: { body: string; anonymous: boolean }) =>
      guestFetch<StudyQuestion>(token, pass, "/questions", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => refresh("questions"),
  });
}

export function useGuestVoteQuestion(token: string, pass: GuestPass) {
  const refresh = useGuestRefresh(token);
  return useMutation({
    mutationFn: ({ id, voted }: { id: string; voted: boolean }) =>
      guestFetch<StudyQuestion>(token, pass, `/questions/${id}/vote`, {
        method: "PUT",
        body: JSON.stringify({ voted }),
      }),
    onSuccess: () => refresh("questions"),
  });
}
