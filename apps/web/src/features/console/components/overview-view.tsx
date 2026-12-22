"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { LoadingRows, Notice } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { cn } from "@/lib/cn";
import { useOverview } from "../api";
import { consoleHref, type ConsoleView } from "./console-nav";

/** One figure that opens the page behind it. */
function Tile({
  view,
  label,
  value,
  detail,
  alert,
}: {
  view: ConsoleView;
  label: string;
  value: number;
  detail?: ReactNode;
  alert?: boolean;
}) {
  return (
    <Link
      href={consoleHref(view)}
      className={cn(
        "flex flex-col gap-1 rounded-card border bg-surface p-5 no-underline",
        "transition-colors hover:border-text-2",
        alert ? "border-warning/50" : "border-line",
      )}
    >
      <span className="text-label font-semibold uppercase text-text-2">{label}</span>
      <span className="font-display text-h2 tabular-nums text-text">{value}</span>
      {detail && <span className="text-small text-text-2">{detail}</span>}
    </Link>
  );
}

/** Where things stand: what needs staff today, then the size of Emmaus. */
export function OverviewView() {
  const overview = useOverview();
  const data = overview.data;
  if (overview.isPending) return <LoadingRows rows={3} />;
  if (overview.isError || !data) return <ErrorText>{overview.error?.message ?? ""}</ErrorText>;

  return (
    <div className="flex flex-col gap-8">
      {(data.jobsStale || data.errorsNew > 0 || data.ticketsUrgent > 0) && (
        <div className="flex flex-col gap-3">
          {data.ticketsUrgent > 0 && (
            <Notice
              tone="warning"
              title={`${data.ticketsUrgent} urgent or high-priority request${data.ticketsUrgent === 1 ? "" : "s"} open`}
              action={<Link href={consoleHref("support")}>Open the inbox</Link>}
            />
          )}
          {data.errorsNew > 0 && (
            <Notice
              tone="error"
              title={`${data.errorsNew} new error${data.errorsNew === 1 ? "" : "s"} nobody has looked at`}
              action={<Link href={consoleHref("errors")}>See the errors</Link>}
            />
          )}
          {data.jobsStale && (
            <Notice
              tone="warning"
              title="Background jobs haven't run in the last 30 minutes"
              action={<Link href={consoleHref("system")}>Check the system page</Link>}
            >
              Reminders and emails wait until they run again.
            </Notice>
          )}
        </div>
      )}

      <section className="flex flex-col gap-3">
        <h2 className="text-title">Needs staff</h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Tile
            view="support"
            label="Open requests"
            value={data.ticketsOpen}
            detail={`${data.ticketsUnassigned} not yet taken`}
            alert={data.ticketsUnassigned > 0}
          />
          <Tile view="support" label="Yours" value={data.ticketsMine} detail="Assigned to you" />
          <Tile
            view="errors"
            label="New errors"
            value={data.errorsNew}
            detail={`${data.errorsLastDay} seen in the last day`}
            alert={data.errorsNew > 0}
          />
          <Tile
            view="applications"
            label="Churches to review"
            value={data.churchesPending}
            alert={data.churchesPending > 0}
          />
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-title">Emmaus today</h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Tile
            view="churches"
            label="Active churches"
            value={data.churchesActive}
            detail={`${data.churchesSuspended} suspended`}
          />
          <Tile
            view="people"
            label="People"
            value={data.people}
            detail={`${data.peopleNewThisWeek} joined this week`}
          />
          <Tile view="people" label="Suspended accounts" value={data.peopleSuspended} />
          <Tile
            view="people"
            label="Asked to be deleted"
            value={data.deletionRequests}
            alert={data.deletionRequests > 0}
          />
        </div>
      </section>
    </div>
  );
}
