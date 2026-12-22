"use client";

import {
  BookOpen,
  CalendarDays,
  Clapperboard,
  House,
  LayoutDashboard,
  type LucideIcon,
  Users,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { EmmausSymbol } from "@/components/brand/logo";
import { GUTTER } from "@/components/layout/gutter";
import { UserMenu } from "@/features/auth/components/user-menu";
import { NotificationBell } from "@/features/notifications/components/notification-bell";
import { cn } from "@/lib/cn";
import { useChurch } from "../church-context";
import { ChurchMark } from "./church-mark";

type Link = { href: string; label: string; icon: LucideIcon; exact?: boolean };

/**
 * The header inside a church. On the left, the Emmaus mark (back to the Emmaus home
 * page) and the church's own name and mark (its home). On wide screens the church's
 * pages sit in the middle with icons; on phones they are in the tab bar along the
 * bottom. On the right, notifications and the person's menu.
 */
export function ChurchHeader() {
  const { church, href, can } = useChurch();
  const pathname = usePathname();

  const links: Link[] = [
    { href: href(), label: "Home", icon: House, exact: true },
    { href: href("schedule"), label: "Schedule", icon: CalendarDays },
    { href: href("library"), label: "Library", icon: Clapperboard },
    { href: href("bible"), label: "Bible", icon: BookOpen },
    { href: href("directory"), label: "People", icon: Users },
  ];
  if (can("leader")) links.push({ href: href("admin"), label: "Manage", icon: LayoutDashboard });

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur-sm">
      {church.brandColor && (
        <div aria-hidden className="h-0.5" style={{ background: church.brandColor }} />
      )}
      <div className={cn("flex h-16 w-full items-center gap-3", GUTTER)}>
        <div className="flex min-w-0 flex-1 items-center gap-2 lg:flex-none">
          <Link
            href="/"
            aria-label="Emmaus home page"
            title="Emmaus home page"
            className="grid size-9 shrink-0 place-items-center rounded-input hover:bg-panel"
          >
            <EmmausSymbol size={24} />
          </Link>
          <span aria-hidden className="text-h2 font-light leading-none text-line">
            /
          </span>
          <Link
            href={href()}
            aria-label={`${church.name} home`}
            className="flex min-w-0 items-center gap-2 rounded-input py-1 pr-2 no-underline"
          >
            <ChurchMark
              name={church.name}
              logoUrl={church.logoUrl}
              brandColor={church.brandColor}
              size={30}
            />
            <span className="truncate font-display text-title text-text lg:max-w-56">
              {church.name}
            </span>
          </Link>
        </div>

        <nav aria-label="Church" className="hidden flex-1 justify-center lg:flex">
          <ul className="flex items-center gap-1 rounded-pill border border-line bg-bg p-1">
            {links.map((link) => {
              const Icon = link.icon;
              const current = link.exact
                ? pathname === link.href
                : pathname === link.href || pathname.startsWith(`${link.href}/`);
              return (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "inline-flex h-9 items-center gap-2 rounded-pill px-3.5 text-small",
                      "font-semibold no-underline transition-colors",
                      current
                        ? "bg-surface text-text shadow-[0_1px_2px_rgb(0_0_0/0.08)]"
                        : "text-text-2 hover:text-text",
                    )}
                  >
                    <Icon size={16} aria-hidden />
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex shrink-0 items-center gap-1 lg:flex-none">
          <NotificationBell />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
