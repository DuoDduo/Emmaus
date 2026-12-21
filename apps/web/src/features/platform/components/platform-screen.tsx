"use client";

import type { ChurchStatus } from "@emmaus/shared";
import { useState } from "react";
import { Button, Card, CardEyebrow, Input } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { useMe } from "@/features/auth/api";
import {
  usePlatformAudit,
  usePlatformChurches,
  usePlatformHealth,
  usePlatformUsers,
  useProviders,
  useSetChurchStatus,
  useDeleteUser,
  useSetUserSuspended,
} from "../api";
import { ApplicationsPanel } from "./applications-panel";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "Never");

/** Emmaus staff only. The API checks platform_admins on every call. */
export function PlatformScreen() {
  const me = useMe();
  if (me.isPending) return <LoadingText>Checking your access…</LoadingText>;
  if (!me.data?.isPlatformAdmin) {
    return <p className="text-body text-text-2">This area is for Emmaus staff only.</p>;
  }
  return (
    <div className="flex flex-col gap-6">
      <HealthPanel />
      <ApplicationsPanel />
      <ProvidersPanel />
      <ChurchesPanel />
      <UsersPanel />
      <AuditPanel />
    </div>
  );
}

function HealthPanel() {
  const health = usePlatformHealth();
  const data = health.data;
  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Health</CardEyebrow>
      {health.isError && <ErrorText>{health.error.message}</ErrorText>}
      {data && (
        <>
          <ul className="grid gap-2 text-small sm:grid-cols-2">
            <li>Database: {data.database ? "reachable" : "NOT reachable"}</li>
            <li>Emails waiting: {data.emailsQueued}</li>
            <li>Emails failed: {data.emailsFailed}</li>
            <li>Reminders overdue (15+ min): {data.remindersOverdue}</li>
          </ul>
          <ul className="flex flex-col gap-1 text-small">
            {data.jobs.map((job) => (
              <li key={job.job}>
                <strong>{job.job}</strong>: last run {when(job.lastRunAt)}
                {job.ok === false && <span className="text-error"> · failed: {job.error}</span>}
              </li>
            ))}
          </ul>
          <p className="text-small text-text-2">Checked {when(data.checkedAt)}</p>
        </>
      )}
    </Card>
  );
}

function ProvidersPanel() {
  const providers = useProviders();
  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Services</CardEyebrow>
      {providers.isError && <ErrorText>{providers.error.message}</ErrorText>}
      <ul className="flex flex-col gap-1 text-small">
        {providers.data?.map((provider) => (
          <li key={provider.name}>
            <strong>{provider.name}</strong>: {provider.configured ? "set up" : "not set up"}
            <span className="text-text-2"> · {provider.note}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ChurchesPanel() {
  const [search, setSearch] = useState("");
  const churches = usePlatformChurches(search);
  const setStatus = useSetChurchStatus();

  function change(id: string, name: string, status: ChurchStatus) {
    const reason = window.prompt(`Reason for marking ${name} ${status}:`);
    if (!reason || reason.trim().length < 3) return;
    setStatus.mutate({ id, status, reason: reason.trim() });
  }

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Churches</CardEyebrow>
      <Input label="Search churches" value={search} onChange={(e) => setSearch(e.target.value)} />
      {churches.isError && <ErrorText>{churches.error.message}</ErrorText>}
      <ul className="flex flex-col gap-2">
        {churches.data?.map((church) => (
          <li key={church.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-small">
              <strong>{church.name}</strong> /{church.slug} · {church.members} members ·{" "}
              {church.planId ?? "no plan"} · {church.status}
            </span>
            {church.status === "pending" || church.status === "declined" ? (
              <span className="text-small text-text-2">
                {church.status === "pending" ? "See applications" : "Declined"}
              </span>
            ) : church.status === "active" ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => change(church.id, church.name, "suspended")}
              >
                Suspend
              </Button>
            ) : (
              <Button size="sm" onClick={() => change(church.id, church.name, "active")}>
                Reactivate
              </Button>
            )}
          </li>
        ))}
      </ul>
      {setStatus.isError && <ErrorText>{setStatus.error.message}</ErrorText>}
    </Card>
  );
}

function UsersPanel() {
  const [search, setSearch] = useState("");
  const users = usePlatformUsers(search);
  const suspend = useSetUserSuspended();
  const remove = useDeleteUser();

  function toggle(id: string, name: string, suspended: boolean) {
    if (!suspended) {
      suspend.mutate({ id, suspended: false });
      return;
    }
    const reason = window.prompt(`Reason for suspending ${name}:`);
    if (!reason || reason.trim().length < 3) return;
    suspend.mutate({ id, suspended: true, reason: reason.trim() });
  }

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Accounts</CardEyebrow>
      <Input
        label="Search by name or email"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      {users.isError && <ErrorText>{users.error.message}</ErrorText>}
      <ul className="flex flex-col gap-2">
        {users.data?.map((user) => (
          <li key={user.id} className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-small">
              <strong>{user.displayName}</strong> {user.email} · {user.churches} church(es)
              {user.isPlatformAdmin && " · staff"}
              {user.suspendedAt && (
                <span className="text-error"> · suspended: {user.suspendedReason}</span>
              )}
              {user.deletionRequestedAt && (
                <span className="text-error"> · asked to be deleted</span>
              )}
            </span>
            {user.deletionRequestedAt && !user.isPlatformAdmin && (
              <Button
                size="sm"
                variant="danger"
                disabled={remove.isPending}
                onClick={() => {
                  const question = `Delete ${user.displayName}'s account for good?`;
                  if (window.confirm(question)) remove.mutate(user.id);
                }}
              >
                Delete account
              </Button>
            )}
            {!user.isPlatformAdmin && (
              <Button
                size="sm"
                variant={user.suspendedAt ? "primary" : "ghost"}
                onClick={() => toggle(user.id, user.displayName, !user.suspendedAt)}
              >
                {user.suspendedAt ? "Reactivate" : "Suspend"}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {suspend.isError && <ErrorText>{suspend.error.message}</ErrorText>}
      {remove.isError && <ErrorText>{remove.error.message}</ErrorText>}
    </Card>
  );
}

function AuditPanel() {
  const audit = usePlatformAudit();
  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Audit log (latest 100)</CardEyebrow>
      {audit.isError && <ErrorText>{audit.error.message}</ErrorText>}
      <ul className="flex flex-col gap-1 text-small">
        {audit.data?.map((entry) => (
          <li key={entry.id}>
            <span className="text-text-2">{when(entry.createdAt)}</span> {entry.action}
            {entry.targetType && ` · ${entry.targetType} ${entry.targetId ?? ""}`}
            {entry.orgId ? "" : " · platform"}
          </li>
        ))}
      </ul>
    </Card>
  );
}
