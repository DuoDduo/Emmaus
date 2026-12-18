"use client";

import type { ReactNode } from "react";
import { EmptyState } from "@/components/ui";
import { useMe } from "../api";

interface RequireRoleProps {
  minimum: "leader" | "admin";
  children: ReactNode;
}

/**
 * Shows its children only to leaders (or only admins). Use inside <RequireSignIn>.
 * This only hides screens; the API checks the role on every request.
 */
export function RequireRole({ minimum, children }: RequireRoleProps) {
  const { data: me, isPending, isError, error } = useMe();

  if (isPending) return <p className="text-body text-text-2">Loading…</p>;
  if (isError) {
    return (
      <p role="alert" className="text-body text-error">
        {error.message}
      </p>
    );
  }

  const allowed = minimum === "admin" ? me.role === "admin" : me.role !== "member";
  if (!allowed) {
    return (
      <EmptyState
        title={`This page is for church ${minimum}s`}
        description="Ask an admin if you need access."
      />
    );
  }
  return <>{children}</>;
}
