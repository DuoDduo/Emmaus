"use client";

import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { useMembers } from "@/features/members/api";
import { cn } from "@/lib/cn";
import { sectionsFor } from "../admin-sections";
import { useChurch } from "../church-context";

/**
 * Every management page this person's role can use, as tiles, so nothing hides
 * behind a menu. Members waiting to join show as a count on the Members tile.
 */
export function ManageShortcuts({ className }: { className?: string }) {
  const { href, can } = useChurch();
  const isLeader = can("leader");
  const requests = useMembers("pending", isLeader);
  if (!isLeader) return null;

  const waiting = requests.data?.length ?? 0;
  const sections = sectionsFor(can, { withOverview: false });

  return (
    <ul className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4", className)}>
      {sections.map((section) => {
        const Icon = section.icon;
        const count = section.path === "admin/members" ? waiting : 0;
        return (
          <li key={section.path}>
            <Link href={href(section.path)} className="block h-full no-underline">
              <Card className="flex h-full flex-col gap-2 p-4 hover:bg-panel">
                <span className="flex items-center justify-between gap-2">
                  <Icon size={20} aria-hidden className="text-text-2" />
                  {count > 0 && (
                    <Badge tone="warning" aria-label={`${count} waiting to join`}>
                      {count} waiting
                    </Badge>
                  )}
                </span>
                <span className="text-body font-semibold text-text">{section.label}</span>
                <span className="text-small text-text-2">{section.hint}</span>
              </Card>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
