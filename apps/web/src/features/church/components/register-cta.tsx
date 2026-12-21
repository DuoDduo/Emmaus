"use client";

import Link from "next/link";
import { buttonStyles } from "@/components/ui";
import { useMe } from "@/features/auth/api";
import { cn } from "@/lib/cn";

/** The header's "Bring your church" button. Hidden from people who belong to a church
 * but run none, so members are not invited to start their own. */
export function RegisterCta() {
  const me = useMe();
  const churches = me.data?.churches ?? [];
  const memberOnly = churches.length > 0 && !churches.some((church) => church.role === "owner");
  if (memberOnly) return null;
  return (
    <Link
      href="/register"
      className={cn(buttonStyles("primary", "sm"), "hidden shrink-0 md:inline-flex")}
    >
      Bring your church
    </Link>
  );
}
