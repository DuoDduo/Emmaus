import type { Me, MyChurch, OrganizationView } from "@emmaus/shared";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/features/auth/auth-provider";
import { api } from "@/lib/api-client";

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
export function useChurchView(slug: string) {
  return useQuery({
    queryKey: ["church", slug],
    queryFn: () => api<OrganizationView>(churchApi(slug)),
    retry: false,
  });
}

/**
 * Whether a church row can be opened. As on the website: a church still in review or
 * declined by Emmaus staff has nothing inside yet, so it is shown but not tappable.
 */
export function canOpenChurch(church: MyChurch): boolean {
  return church.churchStatus !== "pending" && church.churchStatus !== "declined";
}
