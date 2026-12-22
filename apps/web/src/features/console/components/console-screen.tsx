"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LoadingText } from "@/components/ui/spinner-text";
import { ApplicationsPanel } from "@/features/platform/components/applications-panel";
import {
  AuditPanel,
  ChurchesPanel,
  HealthPanel,
  ProvidersPanel,
  UsersPanel,
} from "@/features/platform/components/platform-panels";
import { cn } from "@/lib/cn";
import { useRouter } from "next/navigation";
import { ApiError } from "@/lib/api-client";
import { useOverview, useStaffMe } from "../api";
import { atLeast, ROLE_LABELS } from "../format";
import { consoleHref, isView, VIEWS, type ConsoleView } from "./console-nav";
import { ChurchDetailView, PersonDetailView } from "./detail-views";
import { ErrorDetail, ErrorsView } from "./errors-view";
import { InboxView, TicketView } from "./inbox-view";
import { OverviewView } from "./overview-view";
import { StaffView } from "./staff-view";
import { TwoStepGate } from "./two-step-gate";

const NAV_LINK = cn(
  "flex h-10 shrink-0 items-center justify-between gap-3 rounded-input px-3",
  "text-small font-semibold text-text-2 no-underline hover:bg-panel hover:text-text",
);

/** Emmaus's internal control panel. Every call is checked by the API, by role. */
export function ConsoleScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const raw = params.get("view");
  const view: ConsoleView = isView(raw) ? raw : "overview";
  const id = params.get("id");
  const me = useStaffMe();
  const overview = useOverview(me.data?.twoStepDone === true);

  if (me.isPending) return <LoadingText>Checking your access…</LoadingText>;
  if (me.isError || !me.data) {
    const notStaff = me.error instanceof ApiError && me.error.status === 403;
    return (
      <p className="text-body text-text-2">
        {notStaff ? "This area is for Emmaus staff only." : me.error?.message}
      </p>
    );
  }
  const staff = me.data;
  if (!staff.twoStepDone) return <TwoStepGate />;
  const counts: Partial<Record<ConsoleView, number>> = overview.data
    ? {
        support: overview.data.ticketsOpen,
        errors: overview.data.errorsNew,
        applications: overview.data.churchesPending,
      }
    : {};
  const open = (target: ConsoleView) => (targetId: string) =>
    router.push(consoleHref(target, targetId));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8 break-words lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
      <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-24 lg:self-start">
        <div className="hidden flex-col gap-0.5 px-3 lg:flex">
          <span className="text-small font-semibold text-text">{staff.displayName}</span>
          <span className="text-small text-text-2">
            {ROLE_LABELS[staff.role]}
            {staff.title ? ` · ${staff.title}` : ""}
          </span>
        </div>
        <nav
          aria-label="Console sections"
          className="-mx-1 flex gap-1 overflow-x-auto lg:flex-col"
        >
          {VIEWS.map((item) => (
            <Link
              key={item.id}
              href={consoleHref(item.id)}
              aria-current={view === item.id ? "page" : undefined}
              className={cn(NAV_LINK, view === item.id && "bg-chip text-text")}
            >
              {item.label}
              {counts[item.id] ? (
                <span className="rounded-pill bg-action px-2 text-label font-semibold tabular-nums text-on-action">
                  {counts[item.id]}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>
      </div>

      <div className="min-w-0">
        {view === "overview" && <OverviewView />}
        {view === "support" && (id ? <TicketView id={id} me={staff} /> : <InboxView />)}
        {view === "errors" && (id ? <ErrorDetail id={id} me={staff} /> : <ErrorsView />)}
        {view === "churches" &&
          (id ? (
            <ChurchDetailView id={id} me={staff} />
          ) : (
            <ChurchesPanel onOpen={open("churches")} canAct={atLeast(staff.role, "admin")} />
          ))}
        {view === "people" &&
          (id ? (
            <PersonDetailView id={id} me={staff} />
          ) : (
            <UsersPanel
              onOpen={open("people")}
              canAct={atLeast(staff.role, "admin")}
              canDelete={staff.role === "owner"}
            />
          ))}
        {view === "applications" &&
          (atLeast(staff.role, "admin") ? (
            <ApplicationsPanel />
          ) : (
            <p className="text-body text-text-2">Church applications are reviewed by admins.</p>
          ))}
        {view === "staff" && <StaffView me={staff} />}
        {view === "activity" && <AuditPanel />}
        {view === "system" && (
          <div className="flex flex-col gap-12">
            <HealthPanel />
            <ProvidersPanel />
          </div>
        )}
      </div>
    </div>
  );
}
