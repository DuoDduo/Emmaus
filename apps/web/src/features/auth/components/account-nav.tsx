"use client";

import { UserRound } from "lucide-react";
import Link from "next/link";
import { NAV_LINK_CLASSES } from "@/components/layout/app-header";
import { buttonStyles } from "@/components/ui";
import { cn } from "@/lib/cn";
import { useAuth } from "../use-auth";

/** Right side of every header. Signed out: Sign in and Join. Signed in: churches and account. */
export function AccountNav({ compact = false }: { compact?: boolean }) {
  const { session, loading } = useAuth();

  if (loading) return null;

  if (!session) {
    return (
      <>
        <Link href="/sign-in" className={NAV_LINK_CLASSES}>
          Sign in
        </Link>
        {!compact && (
          <Link href="/sign-up" className={cn(buttonStyles("primary", "sm"), "shrink-0")}>
            Join
          </Link>
        )}
      </>
    );
  }

  return (
    <>
      <Link href="/churches" className={NAV_LINK_CLASSES}>
        Churches
      </Link>
      <Link
        href="/account"
        aria-label="Your account"
        className={cn(NAV_LINK_CLASSES, "inline-flex size-9 items-center justify-center p-0")}
      >
        <UserRound size={18} aria-hidden />
      </Link>
    </>
  );
}
