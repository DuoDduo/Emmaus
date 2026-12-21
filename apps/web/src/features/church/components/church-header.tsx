"use client";

import { AppHeader, type NavLink } from "@/components/layout/app-header";
import { AccountNav } from "@/features/auth/components/account-nav";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { useChurch } from "../church-context";
import { ChurchMark } from "./church-mark";

/** The header inside a church: its own name and mark, and links by role (on phones the
 * same links are in the tab bar along the bottom, so there is no Menu button). */
export function ChurchHeader() {
  const { church, href, can } = useChurch();

  const links: NavLink[] = [
    { href: href(), label: "Home", wideOnly: true },
    { href: href("schedule"), label: "Schedule" },
    { href: href("library"), label: "Library" },
    { href: href("bible"), label: "Bible" },
    { href: href("directory"), label: "People", wideOnly: true },
  ];
  if (can("leader")) links.push({ href: href("admin"), label: "Manage" });

  return (
    <AppHeader
      homeHref={href()}
      identityLabel={`${church.name} home`}
      accentColor={church.brandColor}
      identity={
        <span className="flex min-w-0 items-center gap-2">
          <ChurchMark name={church.name} logoUrl={church.logoUrl} brandColor={church.brandColor} />
          <span className="hidden max-w-48 truncate font-display text-title text-text sm:inline">
            {church.name}
          </span>
        </span>
      }
      links={links}
      mobileMenu={false}
      account={
        <>
          <NotificationBell />
          <AccountNav />
        </>
      }
    />
  );
}
