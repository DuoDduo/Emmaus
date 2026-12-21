"use client";

import type { OrgRole } from "@emmaus/shared";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { useChurch } from "../church-context";

const SECTIONS: { path: string; label: string; minimum: OrgRole }[] = [
  { path: "admin", label: "Overview", minimum: "leader" },
  { path: "admin/sessions", label: "Sessions", minimum: "leader" },
  { path: "admin/announcements", label: "Announcements", minimum: "pastor" },
  { path: "admin/groups", label: "Groups", minimum: "pastor" },
  { path: "admin/reports", label: "Attendance", minimum: "pastor" },
  { path: "admin/members", label: "Members", minimum: "admin" },
  { path: "admin/branding", label: "Branding", minimum: "admin" },
  { path: "admin/billing", label: "Billing", minimum: "admin" },
  { path: "admin/settings", label: "Settings", minimum: "admin" },
  { path: "admin/audit", label: "Audit log", minimum: "admin" },
];

/** Tabs across the church admin area. Each tab shows only for roles that can use it. */
export function AdminNav() {
  const { href, can } = useChurch();
  const pathname = usePathname();

  return (
    <nav aria-label="Manage church" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
      {SECTIONS.filter((section) => can(section.minimum)).map((section) => {
        const target = href(section.path);
        const active =
          section.path === "admin" ? pathname === target : pathname.startsWith(target);
        return (
          <Link
            key={section.path}
            href={target}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-pill px-3 py-1.5 text-small font-semibold no-underline",
              active ? "bg-chip text-text" : "text-text-2 hover:bg-panel",
            )}
          >
            {section.label}
          </Link>
        );
      })}
    </nav>
  );
}
