import type { GuestPass } from "@emmaus/shared";
import { createContext, useContext } from "react";
import { churchApi, useMe } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { api } from "@/lib/api-client";

/**
 * Someone in one session from its share link, with a name and email and no account. They
 * are in the same room as everyone else; only the addresses their calls go to differ
 * (/public/session-links/{token}/guests/{id}/...), each with their private key. The key is
 * kept in memory while the session is open, never saved or put in an address.
 */
export interface Guest {
  token: string;
  pass: GuestPass;
}

const GuestContext = createContext<Guest | null>(null);
export const GuestProvider = GuestContext.Provider;

/** The guest whose room this is, or null for a member of the church. */
export const useGuest = () => useContext(GuestContext);

export const linkApi = (token: string) => `/public/session-links/${encodeURIComponent(token)}`;

export function guestCall<T>(
  { token, pass }: Guest,
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  return api<T>(`${linkApi(token)}/guests/${encodeURIComponent(pass.guestId)}${path}`, {
    method,
    headers: { "X-Guest-Key": pass.key },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Calls the API about one session, as a member or as its guest. Guests' addresses are the
 * same without the "/room" part, and exist only for what guests may do. */
export function useSessionCall(sessionId: string) {
  const slug = useChurchSlug();
  const guest = useGuest();
  return <T = void,>(method: string, path: string, body?: unknown): Promise<T> =>
    guest
      ? guestCall<T>(guest, method, path.replace(/^\/room\//, "/"), body)
      : api<T>(churchApi(slug, `/sessions/${encodeURIComponent(sessionId)}${path}`), {
          method,
          body: body === undefined ? undefined : JSON.stringify(body),
        });
}

/** Reads the Bible as a member of the church, or as a session's guest. */
export function useBibleCall(slug: string) {
  const guest = useGuest();
  return <T,>(path: string): Promise<T> =>
    guest ? guestCall<T>(guest, "GET", path) : api<T>(churchApi(slug, path));
}

/** How this person is named in the room and its chat (app/core/identity.py). */
export function useMyId(): string | undefined {
  const guest = useGuest();
  const me = useMe().data;
  return guest ? `guest_${guest.pass.guestId}` : me?.id;
}
