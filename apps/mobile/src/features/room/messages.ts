import {
  decodeMessage,
  encodeMessage,
  hasRole,
  ORG_ROLES,
  type OrgRole,
  type RealtimeMessage,
  type Session,
} from "@emmaus/shared";
import { useDataChannel } from "@livekit/react-native";
import type { Participant } from "livekit-client";
import { useCallback } from "react";
import { useChurchView } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { useGuest } from "./guest";

/** What the room needs to know about its session. Guests are told no more than their
 * link shows, so they have no host or microphone setting here. */
export type RoomSession = Pick<Session, "id" | "title" | "kind" | "passage"> &
  Partial<Pick<Session, "hostId" | "micPolicy">>;

/** Whether this person leads here. Only decides which controls show; the server checks. */
export function useIsLeader(): boolean {
  const guest = useGuest();
  const role = useChurchView(useChurchSlug(), !guest).data?.myRole;
  return role !== undefined && hasRole(role, "leader");
}

/**
 * Whether the sender's room token says they lead. The server writes the role into each
 * token and people cannot change it, so a member or a guest cannot put a passage or a quiz
 * on everyone's screen by sending the message themselves.
 */
export function canLead(person: Pick<Participant, "metadata"> | undefined): boolean {
  if (!person?.metadata) return false;
  try {
    const role = (JSON.parse(person.metadata) as { role?: unknown }).role;
    return ORG_ROLES.includes(role as OrgRole) && hasRole(role as OrgRole, "leader");
  } catch {
    return false;
  }
}

/** Hosts always keep their microphone: everyone who leads, and the session's own host. */
export const isHost = (session: RoomSession, person: Participant) =>
  person.identity === session.hostId || canLead(person);

/** LiveKit's numbers for each kind of source, as they appear in permissions. */
const SOURCES = { camera: 1, microphone: 2, screen: 3 } as const;

/** Whether the room lets this person send this. An empty list means anything. */
export function mayUse(
  source: keyof typeof SOURCES,
  permissions: { canPublish?: boolean; canPublishSources?: number[] } | undefined,
): boolean {
  if (!permissions) return source !== "screen";
  if (permissions.canPublish === false) return false;
  const sources = permissions.canPublishSources ?? [];
  return sources.length === 0 || sources.includes(SOURCES[source]);
}

/**
 * Sends and receives Emmaus room messages (Bible moves, quiz questions...), the same ones
 * the website uses, so phones and computers share one room. Invalid messages are ignored.
 */
export function useRoomMessages(
  onMessage?: (message: RealtimeMessage, sender: Participant | undefined) => void,
) {
  const { send } = useDataChannel((received) => {
    const message = decodeMessage(received.payload);
    if (message) onMessage?.(message, received.from);
  });
  const broadcast = useCallback(
    (message: RealtimeMessage) => send(encodeMessage(message), { reliable: true }),
    [send],
  );
  /** Tell others to reload something. It is only a nudge (they also look now and then), so
   * a failure is not worth an error on screen. */
  const nudge = useCallback(
    (what: Extract<RealtimeMessage, { type: "room.refresh" }>["what"]) => {
      broadcast({ type: "room.refresh", what }).catch(() => undefined);
    },
    [broadcast],
  );
  return { broadcast, nudge };
}
