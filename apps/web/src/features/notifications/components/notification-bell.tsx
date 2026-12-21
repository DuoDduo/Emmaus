"use client";

import Link from "next/link";
import { NAV_LINK_CLASSES } from "@/components/layout/app-header";
import { useChurch } from "@/features/church/church-context";
import { useUnreadCount } from "../api";

/** Header link to the notification centre, with the unread count. */
export function NotificationBell() {
  const { href } = useChurch();
  const { data } = useUnreadCount();
  const count = data?.count ?? 0;
  const label = count > 0 ? `Notifications, ${count} unread` : "Notifications";

  return (
    <Link href={href("notifications")} aria-label={label} className={NAV_LINK_CLASSES}>
      <span className="relative inline-flex items-center gap-1">
        <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor">
          <path
            strokeWidth="1.8"
            strokeLinecap="round"
            d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Zm4 4a2 2 0 0 0 4 0"
          />
        </svg>
        {count > 0 && (
          <span className="rounded-pill bg-action px-1.5 text-[11px] leading-4 text-on-action">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </span>
    </Link>
  );
}
