/** How often a waiting screen asks again: a person a leader is about to let in, and one who
 * is early, when many people may be asking at once. */
export const JOIN_AGAIN_MS = { approval: 3000, not_started: 5000 } as const;

/** POST /sessions/:id/join. People who wait get no token. */
export interface JoinResult {
  status: "admitted" | "waiting";
  /** Why they wait: no leader has started yet, or a leader must let them in. */
  reason?: "not_started" | "approval" | null;
  token: string | null;
  url: string | null;
  /** Join with the microphone off (the session's microphone setting). */
  startMuted?: boolean;
}

/** `profileId` is the room identity: a member's profile id, or "guest_<id>" for a guest. */
export interface WaitingPerson {
  profileId: string;
  displayName: string;
  requestedAt: string;
  isGuest?: boolean;
}

export interface ChatMessage {
  id: string;
  profileId: string | null;
  displayName: string;
  body: string;
  createdAt: string;
}

export interface RaisedHand {
  profileId: string;
  displayName: string;
  raisedAt: string;
  isGuest?: boolean;
}
