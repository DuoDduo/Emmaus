"use client";

import { UserRound } from "lucide-react";
import Link from "next/link";
import { NAV_LINK_CLASSES } from "@/components/layout/app-header";
import { buttonStyles } from "@/components/ui";
import { cn } from "@/lib/cn";
import { useRole } from "../api";
import { useAuth } from "../use-auth";

/**
 * The right side of the header. Signed out: Sign in and Join.
 * Signed in: leader and admin links, then the member's profile.
 */
export function AccountNav() {
  const { session, loading } = useAuth();
  const { isLeader, isAdmin } = useRole();

  if (loading) return null;

  if (!session) {
    return (
      <>
        <Link href="/sign-in" className={NAV_LINK_CLASSES}>
          Sign in
        </Link>
        <Link href="/sign-up" className={buttonStyles("primary", "sm")}>
          Join
        </Link>
      </>
    );
  }

  return (
    <>
      {isLeader && (
        <Link href="/schedule/new" className={NAV_LINK_CLASSES}>
          Plan
        </Link>
      )}
      {isAdmin && (
        <Link href="/members" className={NAV_LINK_CLASSES}>
          Members
        </Link>
      )}
      <Link
        href="/profile"
        aria-label="Your profile"
        className={cn(NAV_LINK_CLASSES, "inline-flex size-9 items-center justify-center p-0")}
      >
        <UserRound size={18} aria-hidden />
      </Link>
    </>
  );
}
