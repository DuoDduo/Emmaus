import type {
  ChurchSearchResult,
  Me,
  Member,
  MyChurch,
  OrgRole,
  OrganizationView,
  UpdateProfileInput,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-provider";
import { api } from "@/lib/api-client";

/** How each church role is named on screen. Same words as the website. */
export const ROLE_LABELS: Record<OrgRole, string> = {
  member: "Member",
  leader: "Leader",
  pastor: "Pastor",
  admin: "Admin",
  owner: "Owner",
};

export const meKey = ["me"] as const;

/** Where a church's data lives in the API: /orgs/{slug}{path}. Same as the website. */
export function churchApi(slug: string, path = ""): string {
  return `/orgs/${encodeURIComponent(slug)}${path}`;
}

/** The signed-in person and their churches. Waits until someone is signed in. */
export function useMe() {
  const { session } = useAuth();
  return useQuery({
    queryKey: [...meKey, session?.user.id],
    queryFn: () => api<Me>("/me"),
    enabled: Boolean(session),
    staleTime: 60_000,
  });
}

/** The church and the caller's role in it. Errors (403, 404) are shown, not retried. */
export function useChurchView(slug: string, enabled = true) {
  return useQuery({
    queryKey: ["church", slug],
    queryFn: () => api<OrganizationView>(churchApi(slug)),
    enabled,
    retry: false,
  });
}

/** Change the signed-in person's display name (PATCH /me). */
export function useUpdateMe() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateProfileInput) =>
      api<Me>("/me", { method: "PATCH", body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meKey }),
  });
}

/** The church directory (active members). Emails show only for pastors and above,
 * decided by the server. */
export function useMembers(slug: string) {
  return useQuery({
    queryKey: ["members", slug],
    queryFn: () => api<Member[]>(churchApi(slug, "/members?status=active")),
  });
}

/** Churches with a public page whose name matches. Waits for two letters. */
export function useChurchSearch(query: string) {
  const q = query.trim();
  return useQuery({
    queryKey: ["church-search", q.toLowerCase()],
    queryFn: () => api<ChurchSearchResult[]>(`/public/orgs?q=${encodeURIComponent(q)}`),
    enabled: q.length >= 2,
    staleTime: 60_000,
  });
}

/** Ask to join a church; a leader approves it. */
export function useJoinChurch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (slug: string) =>
      api<{ status: string }>(churchApi(slug, "/join"), { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meKey }),
  });
}

/**
 * Whether a church row can be opened. As on the website: a church still in review or
 * declined by Emmaus staff has nothing inside yet, so it is shown but not tappable.
 */
export function canOpenChurch(church: MyChurch): boolean {
  return church.churchStatus !== "pending" && church.churchStatus !== "declined";
}
