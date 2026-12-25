"use client";

import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useMembers } from "@/features/members/api";
import { cn } from "@/lib/cn";
import { ADMIN_GROUPS } from "../admin-sections";
import { useChurch } from "../church-context";

/**
 * The church admin's sections, shown only to roles that can use them, in their groups. On
 * wide screens a side list. On phones one button that names the page you are on and opens
 * the whole list, so no section hides off the edge of the screen.
 */
export function AdminNav() {
  const { href, can } = useChurch();
  const pathname = usePathname();
  const waiting = useMembers("pending", can("leader")).data?.length ?? 0;
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const groups = ADMIN_GROUPS.map((group) => ({
    ...group,
    sections: group.sections.filter((section) => can(section.minimum)),
  })).filter((group) => group.sections.length > 0);

  const isActive = (path: string) =>
    path === "admin" ? pathname === href(path) : pathname.startsWith(href(path));
  const current = groups.flatMap((group) => group.sections).find((s) => isActive(s.path));

  return (
    <nav aria-label="Manage church">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="admin-sections"
        onClick={() => setOpen(!open)}
        className={cn(
          "flex min-h-12 w-full items-center gap-3 rounded-input border border-line bg-surface",
          "px-4 text-left text-body font-semibold text-text lg:hidden",
        )}
      >
        <span className="min-w-0 flex-1 truncate">{current?.label ?? "All sections"}</span>
        {waiting > 0 && <Count waiting={waiting} />}
        <span className="text-small font-normal text-text-2">{open ? "Close" : "Menu"}</span>
        <ChevronDown size={18} aria-hidden className={cn("shrink-0", open && "rotate-180")} />
      </button>
      <div
        id="admin-sections"
        className={cn(
          "flex-col gap-5 lg:flex",
          open ? "mt-2 flex rounded-card border border-line bg-surface p-3" : "hidden",
          "lg:mt-0 lg:rounded-none lg:border-0 lg:bg-transparent lg:p-0",
        )}
      >
        {groups.map((group) => (
          <div key={group.title} className="flex flex-col gap-1">
            <p className="px-3 pb-1 text-label font-semibold uppercase text-text-2">
              {group.title}
            </p>
            {group.sections.map((section) => {
              const active = section === current;
              return (
                <Link
                  key={section.path}
                  href={href(section.path)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center justify-between gap-2 rounded-input px-3",
                    "text-small font-semibold no-underline lg:min-h-10",
                    active ? "bg-chip text-text" : "text-text-2 hover:bg-panel hover:text-text",
                  )}
                >
                  {section.label}
                  {section.path === "admin/members" && waiting > 0 && <Count waiting={waiting} />}
                </Link>
              );
            })}
          </div>
        ))}
      </div>
    </nav>
  );
}

/** How many people wait for an answer. */
function Count({ waiting }: { waiting: number }) {
  return (
    <span className="rounded-pill bg-accent px-2 text-small font-semibold text-on-accent">
      {waiting}
      <span className="sr-only"> waiting to join</span>
    </span>
  );
}
