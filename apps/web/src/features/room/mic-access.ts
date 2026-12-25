import type { Session } from "@emmaus/shared";

/** LiveKit's TrackSource values, as they appear in participant permissions. */
const MICROPHONE = 2;
const SCREEN_SHARE = 3;

interface Permissions {
  canPublish?: boolean;
  canPublishSources?: number[];
}

/** Whether these LiveKit permissions let the person turn their microphone on. An empty
 * list of sources means "anything", as LiveKit reads it. */
export function canUseMic(permissions: Permissions | undefined): boolean {
  if (!permissions) return false;
  if (permissions.canPublish === false) return false;
  const sources = permissions.canPublishSources ?? [];
  return sources.length === 0 || sources.includes(MICROPHONE);
}

/** Whether these permissions let the person share their screen. Hosts always can;
 * members and guests only after a host lets them (services/mics.py). */
export function canShareScreen(permissions: Permissions | undefined): boolean {
  if (!permissions || permissions.canPublish === false) return false;
  const sources = permissions.canPublishSources ?? [];
  return sources.length === 0 || sources.includes(SCREEN_SHARE);
}

const HOST_ROLES = new Set(["leader", "pastor", "admin", "owner"]);

/** Hosts always keep their microphone: every leader, pastor, admin and owner (their role is in the
 * LiveKit metadata the API puts in the token) and the session's own host. Matches
 * services/mics.py on the server. */
export function isHost(session: Session, identity: string, metadata: string | undefined): boolean {
  if (identity === session.hostId) return true;
  try {
    const role = (JSON.parse(metadata || "{}") as { role?: string }).role;
    return role ? HOST_ROLES.has(role) : false;
  } catch {
    return false;
  }
}
