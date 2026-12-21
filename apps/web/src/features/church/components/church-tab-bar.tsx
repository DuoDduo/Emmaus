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
import { cn } from "@/lib/cn";
import { useChurch } from "../church-context";

type Tab = { href: string; label: string; icon: LucideIcon; exact?: boolean };

/**
 * The church's main pages as a bar along the bottom of phones and tablets, so
 * they are always in view instead of behind a menu. Leaders also get Manage.
 */
export function ChurchTabBar() {
  const { href, can } = useChurch();
  const pathname = usePathname();

  const tabs: Tab[] = [
    { href: href(), label: "Home", icon: House, exact: true },
    { href: href("schedule"), label: "Schedule", icon: CalendarDays },
    { href: href("bible"), label: "Bible", icon: BookOpen },
    { href: href("library"), label: "Library", icon: Clapperboard },
    { href: href("directory"), label: "People", icon: Users },
  ];
  if (can("leader")) tabs.push({ href: href("admin"), label: "Manage", icon: LayoutDashboard });

  return (
    <nav
      aria-label="Church"
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface lg:hidden",
        "pb-[env(safe-area-inset-bottom)]",
      )}
    >
      <ul className="mx-auto flex max-w-xl">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const current = tab.exact
            ? pathname === tab.href
            : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <li key={tab.href} className="min-w-0 flex-1">
              <Link
                href={tab.href}
                aria-current={current ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 no-underline",
                  "text-label font-semibold",
                  current ? "text-text" : "text-text-2 hover:text-text",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-12 items-center justify-center rounded-pill",
                    current && "bg-chip",
                  )}
                >
                  <Icon size={20} aria-hidden />
                </span>
                <span className="max-w-full truncate px-1">{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
