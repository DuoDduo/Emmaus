"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "../use-auth";

/** Shows its children only to signed-in members; everyone else goes to /sign-in. */
export function RequireSignIn({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !session) router.replace("/sign-in");
  }, [loading, session, router]);

  if (loading || !session) {
    return <p className="text-body text-text-2">Loading…</p>;
  }
  return <>{children}</>;
}
