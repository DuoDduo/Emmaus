"use client";

import { useLocalParticipant } from "@livekit/components-react";

/**
 * True when the local person joined as a leader. The API puts the role in the
 * token's metadata (see apps/api/app/services/room.py).
 * This only decides which controls to show; the API still checks every action.
 */
export function useIsLeader(): boolean {
  const { localParticipant } = useLocalParticipant();
  try {
    const metadata = JSON.parse(localParticipant.metadata || "{}") as { role?: string };
    return metadata.role === "leader" || metadata.role === "admin";
  } catch {
    return false;
  }
}
