/** POST /sessions/:id/join. People in a waiting room get no token until admitted. */
export interface JoinResult {
  status: "admitted" | "waiting";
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
