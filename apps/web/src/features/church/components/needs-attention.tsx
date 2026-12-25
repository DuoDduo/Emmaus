"use client";

import {
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  Radio,
  UserPlus,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Badge, Button, Card, ErrorText, LoadingText } from "@/components/ui";
import { useMembers } from "@/features/members/api";
import { useSessions } from "@/features/sessions/api";
import { cn } from "@/lib/cn";
import { formatSessionTime, startedLine } from "@/lib/format";
import { useChurch } from "../church-context";

/** What a leader should look at first: people waiting to be let in, and the session that is
 * live, next, or missing. All from the church's own records. */
export function NeedsAttention() {
  const { href } = useChurch();
  const requests = useMembers("pending");
  const planned = useSessions();
  const waiting = requests.data ?? [];
  const sessions = planned.data;
  const live = sessions?.filter((session) => session.status === "live") ?? [];
  const next = sessions?.find((session) => session.status === "scheduled");
  const failed = [requests, planned].filter((query) => query.isError && !query.data);
  if (failed.length > 0) {
    return (
      <Card className="flex flex-wrap items-center justify-between gap-3">
        <ErrorText>{failed[0]!.error!.message}</ErrorText>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => failed.forEach((query) => void query.refetch())}
        >
          Try again
        </Button>
      </Card>
    );
  }
  if (!sessions && waiting.length === 0) return <LoadingText />;

  return (
    <Card className="p-0">
      <ul className="divide-y divide-line">
        {live.map((session) => (
          <Row
            key={session.id}
            icon={Radio}
            title={session.title}
            detail={startedLine(session.startedByName, session.startedAt)}
            href={href(`sessions/${session.id}`)}
            badge={<Badge tone="live">Live</Badge>}
          />
        ))}
        {waiting.length > 0 && (
          <Row
            icon={UserPlus}
            title={
              waiting.length === 1
                ? "1 person is waiting to join"
                : `${waiting.length} people are waiting to join`
            }
            detail={names(waiting.map((person) => person.displayName))}
            href={href("admin/members")}
          />
        )}
        {next ? (
          <Row
            icon={CalendarDays}
            title={`Next: ${next.title}`}
            detail={formatSessionTime(next.startsAt)}
            href={href("admin/sessions")}
          />
        ) : (
          sessions && (
            <Row
              icon={CalendarPlus}
              title="Plan a session"
              detail="Nothing is planned yet"
              href={href("admin/sessions")}
            />
          )
        )}
      </ul>
    </Card>
  );
}

/** "Ada, Ben and 3 others" */
function names(all: string[]): string {
  if (all.length <= 2) return all.join(" and ");
  const rest = all.length - 2;
  return `${all[0]}, ${all[1]} and ${rest} ${rest === 1 ? "other" : "others"}`;
}

function Row({
  icon: Icon,
  title,
  detail,
  href,
  badge,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  href: string;
  badge?: ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className={cn(
          "flex items-center gap-4 px-4 py-3.5 text-text no-underline",
          "hover:bg-panel sm:px-5",
        )}
      >
        <Icon size={20} aria-hidden className="shrink-0 text-text-2" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-body font-semibold">{title}</span>
          <span className="truncate text-small text-text-2">{detail}</span>
        </span>
        {badge}
        <ChevronRight size={18} aria-hidden className="shrink-0 text-text-2" />
      </Link>
    </li>
  );
}
