/** POST /sessions/:id/join. People in a waiting room get no token until admitted. */
export interface JoinResult {
  status: "admitted" | "waiting";
  token: string | null;
  url: string | null;
  /** Join with the microphone off (the session's microphone setting). */
  startMuted?: boolean;
}

export interface WaitingPerson {
  profileId: string;
  displayName: string;
  requestedAt: string;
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
}
