"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { ADMIN_GROUPS } from "../admin-sections";
import { useChurch } from "../church-context";

/**
 * The church admin's sections, shown only to roles that can use them. A row of
 * tabs on phones; a side list with group headings on wide screens.
 */
export function AdminNav() {
  const { href, can } = useChurch();
  const pathname = usePathname();

  const groups = ADMIN_GROUPS.map((group) => ({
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
