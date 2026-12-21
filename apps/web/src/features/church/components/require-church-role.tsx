"use client";

import type { OrgRole } from "@emmaus/shared";
import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui";
import { useChurch } from "../church-context";

const ROLE_NAMES: Record<OrgRole, string> = {
  member: "members",
  leader: "leaders",
  pastor: "pastors",
  admin: "admins",
  owner: "the owner",
};

/**
 * Shows its children only to people with `minimum` role or above in this church.
 * This only hides screens; the API checks the role again on every request.
 * Pass `fallback` (for example null) to show something else instead of the notice.
 */
export function RequireChurchRole({
  minimum,
  children,
  fallback,
}: {
  minimum: OrgRole;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { can } = useChurch();
  if (!can(minimum)) {
    if (fallback !== undefined) return <>{fallback}</>;
    return (
      <EmptyState
        title={`This page is for church ${ROLE_NAMES[minimum]}`}
        description="Ask a church admin if you need access."
      />
    );
  }
  return <>{children}</>;
}
