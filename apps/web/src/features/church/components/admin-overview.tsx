"use client";

import Link from "next/link";
import { Card } from "@/components/ui";
import { useMembers } from "@/features/members/api";
import { useRecordings } from "@/features/recordings/api";
import { useSessions } from "@/features/sessions/api";
import { useChurch } from "../church-context";
import { ManageShortcuts } from "./manage-shortcuts";
import { NeedsAttention } from "./needs-attention";
import { SetupChecklist } from "./setup-checklist";

function Stat({ label, value, href }: { label: string; value?: number; href: string }) {
  return (
    <Link href={href} className="no-underline">
      <Card className="flex h-full flex-col gap-1 p-4 hover:bg-panel sm:p-5">
        <span className="text-small text-text-2">{label}</span>
        <span className="font-display text-h2 text-text">{value ?? "–"}</span>
      </Card>
    </Link>
  );
}

/** The admin overview: what needs doing, real counts from the API, the setup that is left,
 * and every tool. */
export function AdminOverview() {
  const { href, can } = useChurch();
  const isAdmin = can("admin");
  const members = useMembers("active");
  const sessions = useSessions();
  const recordings = useRecordings();

  return (
    <div className="flex flex-col gap-6">
      <NeedsAttention />
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Members" value={members.data?.length} href={href("admin/members")} />
        <Stat label="Upcoming" value={sessions.data?.length} href={href("admin/sessions")} />
        <Stat label="Recordings" value={recordings.data?.length} href={href("library")} />
      </div>
      {isAdmin && <SetupChecklist hideWhenDone />}
      <section className="flex flex-col gap-3">
        <h2 className="text-title">Your tools</h2>
        <ManageShortcuts />
      </section>
    </div>
  );
}
