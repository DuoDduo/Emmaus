"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { LoadingText } from "@/components/ui/spinner-text";
import { useAuth } from "../use-auth";

/**
 * Shows its children only to signed-in people. Everyone else goes to /sign-in,
 * and comes back to this page afterwards.
 */
export function RequireSignIn({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!loading && !session) {
      // The address in full, so a plan chosen on the pricing page is still chosen afterwards.
      const here = pathname + window.location.search;
      router.replace(`/sign-in?next=${encodeURIComponent(here)}`);
    }
  }, [loading, session, router, pathname]);

  if (loading || !session) return <LoadingText />;
  return <>{children}</>;
}
