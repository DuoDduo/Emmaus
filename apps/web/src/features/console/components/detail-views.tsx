"use client";

import type { StaffMember, StaffTicket } from "@emmaus/shared";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Badge, Button, Card, CardEyebrow, LoadingRows } from "@/components/ui";
import { useAsk } from "@/components/ui/dialog-provider";
import { ErrorText } from "@/components/ui/spinner-text";
import { useSetChurchStatus, useSetUserSuspended } from "@/features/platform/api";
import { useChurchDetail, usePersonDetail } from "../api";
import { ago, atLeast, ROLE_LABELS, STATUS_LABELS, STATUS_TONES, when } from "../format";
import { consoleHref, type ConsoleView } from "./console-nav";

function Back({ view, label }: { view: ConsoleView; label: string }) {
  return (
    <Link
      href={consoleHref(view)}
      className="flex items-center gap-1.5 self-start text-small font-semibold no-underline"
    >
      <ArrowLeft size={16} aria-hidden /> {label}
    </Link>
  );
}

function Fact({ label, value }: { label: string; value: string | number }) {
  return (
    <Card className="flex flex-col gap-1">
      <CardEyebrow>{label}</CardEyebrow>
      <span className="text-body font-semibold text-text">{value}</span>
    </Card>
  );
}

function Requests({ tickets }: { tickets: StaffTicket[] }) {
  if (tickets.length === 0) {
    return <p className="text-small text-text-2">No support requests.</p>;
  }
  return (
    <ul className="divide-y divide-line rounded-card border border-line bg-surface">
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <Link
            href={consoleHref("support", ticket.id)}
            className="flex items-center justify-between gap-3 px-4 py-2.5 no-underline hover:bg-panel"
          >
            <span className="min-w-0 truncate text-small">
              <span className="text-text-2">#{ticket.number}</span>{" "}
              <span className="font-semibold text-text">{ticket.subject}</span>
            </span>
            <span className="flex shrink-0 items-center gap-2 text-small text-text-2">
              <Badge tone={STATUS_TONES[ticket.status]}>{STATUS_LABELS[ticket.status]}</Badge>
              {ago(ticket.updatedAt)}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function ChurchDetailView({ id, me }: { id: string; me: StaffMember }) {
  const church = useChurchDetail(id);
  const setStatus = useSetChurchStatus();
  const ask = useAsk();
  const data = church.data;
  if (church.isPending) return <LoadingRows rows={3} />;
  if (church.isError || !data) return <ErrorText>{church.error?.message ?? ""}</ErrorText>;
  const canAct = atLeast(me.role, "admin");

  async function change(status: "active" | "suspended") {
    const reason = await ask({
      title: status === "suspended" ? `Suspend ${data!.name}?` : `Reactivate ${data!.name}?`,
      body: "The reason is kept in the activity log.",
      label: "Reason",
      hint: "At least 3 characters.",
      confirmLabel: "Save",
      danger: status === "suspended",
    });
    if (!reason || reason.length < 3) return;
    setStatus.mutate({ id, status, reason }, { onSuccess: () => void church.refetch() });
  }

  return (
    <div className="flex flex-col gap-5">
      <Back view="churches" label="Back to churches" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-small text-text-2">/c/{data.slug}</p>
          <h2 className="text-h2">{data.name}</h2>
        </div>
        {canAct && data.status === "active" && (
          <Button variant="ghost" onClick={() => change("suspended")}>
            Suspend church
          </Button>
        )}
        {canAct && data.status === "suspended" && (
          <Button variant="secondary" onClick={() => change("active")}>
            Reactivate
          </Button>
        )}
      </div>
      {setStatus.isError && <ErrorText>{setStatus.error.message}</ErrorText>}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Fact label="Status" value={data.status} />
        <Fact label="Plan" value={data.planId ?? "None"} />
        <Fact label="Members" value={data.members} />
        <Fact label="Sessions in 30 days" value={data.sessionsLast30Days} />
      </div>
      <p className="text-small text-text-2">Joined Emmaus {when(data.createdAt)}.</p>
      <section className="flex flex-col gap-3">
        <h3 className="text-title">Leaders</h3>
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {data.leaders.map((person) => (
            <li key={person.profileId}>
              <Link
                href={consoleHref("people", person.profileId)}
                className="flex items-center justify-between gap-3 px-4 py-2.5 no-underline hover:bg-panel"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="text-small font-semibold text-text">{person.displayName}</span>
                  <span className="min-w-0 truncate text-small text-text-2">{person.email}</span>
                </span>
                <Badge>{person.role}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <section className="flex flex-col gap-3">
        <h3 className="text-title">Support requests</h3>
        <Requests tickets={data.tickets} />
      </section>
    </div>
  );
}

export function PersonDetailView({ id, me }: { id: string; me: StaffMember }) {
  const person = usePersonDetail(id);
  const suspend = useSetUserSuspended();
  const ask = useAsk();
  const data = person.data;
  if (person.isPending) return <LoadingRows rows={3} />;
  if (person.isError || !data) return <ErrorText>{person.error?.message ?? ""}</ErrorText>;
  const canAct = atLeast(me.role, "admin") && !data.staffRole;

  async function toggle() {
    if (data!.suspendedAt) {
      suspend.mutate({ id, suspended: false }, { onSuccess: () => void person.refetch() });
      return;
    }
    const reason = await ask({
      title: `Suspend ${data!.displayName}?`,
      body: "They can't use Emmaus until someone reactivates them. The reason is logged.",
      label: "Reason",
      hint: "At least 3 characters.",
      confirmLabel: "Suspend",
      danger: true,
    });
    if (!reason || reason.length < 3) return;
    suspend.mutate({ id, suspended: true, reason }, { onSuccess: () => void person.refetch() });
  }

  return (
    <div className="flex flex-col gap-5">
      <Back view="people" label="Back to people" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="break-all text-small text-text-2">{data.email}</p>
          <h2 className="text-h2">{data.displayName}</h2>
          <span className="flex flex-wrap gap-2">
            {data.staffRole && <Badge>Staff: {ROLE_LABELS[data.staffRole]}</Badge>}
            {data.suspendedAt && <Badge tone="error">Suspended</Badge>}
            {data.deletionRequestedAt && <Badge tone="warning">Asked to be deleted</Badge>}
          </span>
        </div>
        {canAct && (
          <Button variant={data.suspendedAt ? "secondary" : "ghost"} onClick={toggle}>
            {data.suspendedAt ? "Reactivate" : "Suspend"}
          </Button>
        )}
      </div>
      {suspend.isError && <ErrorText>{suspend.error.message}</ErrorText>}
      {data.suspendedAt && data.suspendedReason && (
        <p className="text-small text-text-2">Suspended: {data.suspendedReason}</p>
      )}
      <p className="text-small text-text-2">On Emmaus since {when(data.createdAt)}.</p>
      <section className="flex flex-col gap-3">
        <h3 className="text-title">Churches</h3>
        {data.churches.length === 0 ? (
          <p className="text-small text-text-2">Not in any church.</p>
        ) : (
          <ul className="divide-y divide-line rounded-card border border-line bg-surface">
            {data.churches.map((church) => (
              <li key={church.orgId}>
                <Link
                  href={consoleHref("churches", church.orgId)}
                  className="flex items-center justify-between gap-3 px-4 py-2.5 no-underline hover:bg-panel"
                >
                  <span className="text-small font-semibold text-text">{church.name}</span>
                  <span className="flex gap-2">
                    <Badge>{church.role}</Badge>
                    {church.status !== "active" && <Badge tone="warning">{church.status}</Badge>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="flex flex-col gap-3">
        <h3 className="text-title">Support requests</h3>
        <Requests tickets={data.tickets} />
      </section>
    </div>
  );
}
