"use client";

import Link from "next/link";
import { Card } from "@/components/ui";
import { useMembers } from "@/features/members/api";
import { useRecordings } from "@/features/recordings/api";
import { useSessions } from "@/features/sessions/api";
import { useChurch } from "../church-context";
import { ManageShortcuts } from "./manage-shortcuts";
import { SetupChecklist } from "./setup-checklist";

function Stat({ label, value, href }: { label: string; value?: number; href: string }) {
  return (
    <Link href={href} className="no-underline">
      <Card className="flex flex-col gap-1 hover:bg-panel">
        <span className="text-small text-text-2">{label}</span>
        <span className="font-display text-h2 text-text">{value ?? "–"}</span>
      </Card>
    </Link>
  );
}

/** The admin overview: real counts from the API and the setup checklist. */
export function AdminOverview() {
  const { href, can } = useChurch();
  const isAdmin = can("admin");
  const isLeader = can("leader");
  const members = useMembers("active");
  const requests = useMembers("pending", isLeader);
  const sessions = useSessions();
  const recordings = useRecordings();

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Members" value={members.data?.length} href={href("directory")} />
        <Stat
          label="Upcoming sessions"
          value={sessions.data?.length}
          href={href("admin/sessions")}
        />
        <Stat label="Recordings" value={recordings.data?.length} href={href("library")} />
        {isLeader && (
          <Stat
            label="Waiting to join"
            value={requests.data?.length}
            href={href("admin/members")}
          />
        )}
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="text-title">Your tools</h2>
        <ManageShortcuts />
      </section>
      {isAdmin && <SetupChecklist />}
    </div>
  );
}
