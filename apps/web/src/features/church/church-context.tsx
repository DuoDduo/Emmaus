"use client";

import { hasRole, type OrganizationView, type OrgRole } from "@emmaus/shared";
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { churchApi, churchHref } from "@/lib/church-path";

interface ChurchContextValue {
  slug: string;
  church: OrganizationView;
  role: OrgRole;
  /** True if the signed-in person's role here is `minimum` or higher. */
  can: (minimum: OrgRole) => boolean;
  /** A web path inside this church, e.g. href("schedule"). */
  href: (path?: string) => string;
  /** An API path for this church, e.g. api("/sessions"). */
  api: (path?: string) => string;
}

const ChurchContext = createContext<ChurchContextValue | null>(null);

/** Makes the current church available to every component below it. */
export function ChurchProvider({
  church,
  children,
}: {
  church: OrganizationView;
  children: ReactNode;
}) {
  const value = useMemo<ChurchContextValue>(
    () => ({
      slug: church.slug,
      church,
      role: church.myRole,
      can: (minimum) => hasRole(church.myRole, minimum),
      href: (path) => churchHref(church.slug, path),
      api: (path) => churchApi(church.slug, path),
    }),
    [church],
  );
  return <ChurchContext.Provider value={value}>{children}</ChurchContext.Provider>;
}

/** The church this page belongs to, or null outside church pages (a guest's room). */
export function useOptionalChurch(): ChurchContextValue | null {
  return useContext(ChurchContext);
}

/** The church this page belongs to. Only usable under /c/[slug]. */
export function useChurch(): ChurchContextValue {
  const value = useContext(ChurchContext);
  if (!value) throw new Error("useChurch() must be used inside a church page (/c/[slug])");
  return value;
}
