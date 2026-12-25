"use client";

import type {
  AuditEntry,
  ChurchSearchResult,
  CreateOrganizationInput,
  Onboarding,
  Organization,
  OrganizationView,
  PublicOrganization,
  SlugCheck,
  UpdateOrganizationInput,
} from "@emmaus/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { meKey } from "@/features/auth/api";
import { api, patch, post } from "@/lib/api-client";
import { churchApi } from "@/lib/church-path";
import { shrinkPicture } from "@/lib/shrink-picture";

export const churchKeys = {
  view: (slug: string) => ["church", slug] as const,
  public: (slug: string) => ["church", slug, "public"] as const,
  onboarding: (slug: string) => ["church", slug, "onboarding"] as const,
  audit: (slug: string, action = "") => ["church", slug, "audit", action] as const,
};

/** The church and the caller's role in it. Errors (403, 404) are shown, not retried. */
export function useChurchView(slug: string) {
  return useQuery({
    queryKey: churchKeys.view(slug),
    queryFn: () => api<OrganizationView>(churchApi(slug)),
    retry: false,
  });
}

/** A church's public page, for people who are not members yet. */
export function usePublicChurch(slug: string, enabled = true) {
  return useQuery({
    queryKey: churchKeys.public(slug),
    queryFn: () => api<PublicOrganization>(`/public/orgs/${encodeURIComponent(slug)}`),
    enabled,
    retry: false,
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

export function useOnboarding(slug: string) {
  return useQuery({
    queryKey: churchKeys.onboarding(slug),
    queryFn: () => api<Onboarding>(churchApi(slug, "/onboarding")),
  });
}

export const AUDIT_PAGE = 50;

/** The church's audit log, newest first, a page at a time; `action` filters by text. */
export function useAuditLog(slug: string, action = "") {
  return useInfiniteQuery({
    queryKey: churchKeys.audit(slug, action),
    initialPageParam: "",
    queryFn: ({ pageParam }) => {
      const query = new URLSearchParams({ limit: String(AUDIT_PAGE) });
      if (pageParam) query.set("before", pageParam);
      if (action.trim()) query.set("action", action.trim());
      return api<AuditEntry[]>(churchApi(slug, `/audit?${query}`));
    },
    getNextPageParam: (last: AuditEntry[]) =>
      last.length < AUDIT_PAGE ? undefined : last[last.length - 1]?.createdAt,
  });
}

/** Admins: change the church's profile, branding or settings. */
export function useUpdateChurch(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateOrganizationInput) => patch<Organization>(churchApi(slug), input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: churchKeys.view(slug) });
      queryClient.invalidateQueries({ queryKey: churchKeys.onboarding(slug) });
      queryClient.invalidateQueries({ queryKey: meKey });
    },
  });
}

/** The church's logo: a picture from this device, made small first, or none. */
export function useChurchLogo(slug: string) {
  const queryClient = useQueryClient();
  const onSuccess = () => {
    queryClient.invalidateQueries({ queryKey: churchKeys.onboarding(slug) });
    queryClient.invalidateQueries({ queryKey: meKey });
    return queryClient.invalidateQueries({ queryKey: churchKeys.view(slug) });
  };
  const path = churchApi(slug, "/logo");
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const picture = await shrinkPicture(file);
      return api<Organization>(path, {
        method: "PUT",
        headers: { "Content-Type": picture.type },
        body: picture,
      });
    },
    onSuccess,
  });
  const remove = useMutation({
    mutationFn: () => api<Organization>(path, { method: "DELETE" }),
    onSuccess,
  });
  return { upload, remove };
}

/** Register a church; the caller becomes its owner. */
export function useRegisterChurch() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateOrganizationInput) => post<Organization>("/orgs", input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meKey }),
  });
}

/** Is a church address free? Only asked for well-formed addresses. */
export function useSlugCheck(slug: string, enabled: boolean) {
  return useQuery({
    queryKey: ["slug-check", slug],
    queryFn: () => api<SlugCheck>(`/orgs/check-slug?slug=${encodeURIComponent(slug)}`),
    enabled,
    staleTime: 10_000,
  });
}

/** Ask to join a church; an admin approves it. */
export function useJoinChurch(slug: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => post<{ status: string }>(churchApi(slug, "/join")),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: churchKeys.view(slug) });
      queryClient.invalidateQueries({ queryKey: meKey });
    },
  });
}
