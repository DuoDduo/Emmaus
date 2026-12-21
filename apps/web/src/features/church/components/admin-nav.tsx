"use client";

import type { OrgRole } from "@emmaus/shared";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { useChurch } from "../church-context";

type Section = { path: string; label: string; minimum: OrgRole };

/** The admin pages in three groups, so a long list reads at a glance. */
const GROUPS: { title: string; sections: Section[] }[] = [
  {
    title: "Gatherings",
    sections: [
      { path: "admin", label: "Overview", minimum: "leader" },
      { path: "admin/sessions", label: "Sessions", minimum: "leader" },
      { path: "admin/announcements", label: "Announcements", minimum: "leader" },
    ],
  },
  {
    title: "People",
    sections: [
      { path: "admin/members", label: "Members", minimum: "leader" },
      { path: "admin/groups", label: "Groups", minimum: "pastor" },
      { path: "admin/reports", label: "Attendance", minimum: "pastor" },
    ],
  },
  {
    title: "Church",
    sections: [
      { path: "admin/branding", label: "Branding", minimum: "pastor" },
      { path: "admin/messages", label: "Messages", minimum: "pastor" },
      { path: "admin/billing", label: "Billing", minimum: "admin" },
      { path: "admin/settings", label: "Settings", minimum: "pastor" },
      { path: "admin/audit", label: "Audit log", minimum: "admin" },
    ],
  },
];

/**
 * The church admin's sections, shown only to roles that can use them. A row of
 * tabs on phones; a side list with group headings on wide screens.
 */
export function AdminNav() {
  const { href, can } = useChurch();
  const pathname = usePathname();

  const groups = GROUPS.map((group) => ({
    ...group,
    sections: group.sections.filter((section) => can(section.minimum)),
  })).filter((group) => group.sections.length > 0);

  return (
    <nav
      aria-label="Manage church"
      className={cn(
        "-mx-1 flex gap-1 overflow-x-auto pb-1 [scrollbar-width:thin]",
        "lg:mx-0 lg:flex-col lg:gap-5 lg:overflow-visible lg:pb-0",
      )}
    >
      {groups.map((group) => (
        <div key={group.title} className="flex shrink-0 gap-1 lg:flex-col">
          <p className="hidden px-3 pb-1 text-label font-semibold uppercase text-text-2 lg:block">
            {group.title}
          </p>
          {group.sections.map((section) => {
            const target = href(section.path);
            const active =
              section.path === "admin" ? pathname === target : pathname.startsWith(target);
            return (
              <Link
                key={section.path}
                href={target}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 shrink-0 items-center rounded-pill px-3 text-small font-semibold",
                  "no-underline lg:rounded-input",
                  active ? "bg-chip text-text" : "text-text-2 hover:bg-panel hover:text-text",
                )}
              >
                {section.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
