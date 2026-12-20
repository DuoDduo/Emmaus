"use client";

import type {
  AuditEntry,
  CreateOrganizationInput,
  Onboarding,
  Organization,
  OrganizationView,
  PublicOrganization,
  SlugCheck,
  UpdateOrganizationInput,
} from "@emmaus/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { meKey } from "@/features/auth/api";
import { api, patch, post } from "@/lib/api-client";
import { churchApi } from "@/lib/church-path";

export const churchKeys = {
  view: (slug: string) => ["church", slug] as const,
  public: (slug: string) => ["church", slug, "public"] as const,
  onboarding: (slug: string) => ["church", slug, "onboarding"] as const,
  audit: (slug: string) => ["church", slug, "audit"] as const,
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

export function useOnboarding(slug: string) {
  return useQuery({
    queryKey: churchKeys.onboarding(slug),
    queryFn: () => api<Onboarding>(churchApi(slug, "/onboarding")),
  });
}

export function useAuditLog(slug: string) {
  return useQuery({
    queryKey: churchKeys.audit(slug),
    queryFn: () => api<AuditEntry[]>(churchApi(slug, "/audit")),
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
