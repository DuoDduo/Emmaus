"use client";

import { useAsk, useConfirm } from "@/components/ui/dialog-provider";
import {
  auditDetail,
  auditPhrase,
  auditTarget,
  STAFF_AUDIT_TOPICS,
  type ChurchStatus,
} from "@emmaus/shared";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Badge, Button, Input, LoadingRows, Select, Table, Td, Th } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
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
import { useDebounced } from "@/lib/use-debounced";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "Never");

const LIST = "divide-y divide-line rounded-card border border-line bg-surface px-4";

const STATUS_TONE: Record<string, "success" | "warning" | "error" | "neutral"> = {
  active: "success",
  pending: "warning",
  suspended: "error",
  declined: "neutral",
};

/** One section of the page: a heading on a rule, then its content. */
export function Panel({
  id,
  title,
  aside,
  children,
}: {
  id: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex scroll-mt-24 flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
        <h2 id={`${id}-title`} className="text-title">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** A check as a row: its figure, and a clear OK or Problem when it is pass-or-fail. */
function Check({ label, ok, detail }: { label: string; ok?: boolean; detail?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <span className="text-small">{label}</span>
      <span className="flex items-center gap-2">
        {detail && <span className="text-small tabular-nums text-text-2">{detail}</span>}
        {ok !== undefined && (
          <Badge tone={ok ? "success" : "error"}>{ok ? "OK" : "Problem"}</Badge>
        )}
      </span>
    </li>
  );
}

export function HealthPanel() {
  const health = usePlatformHealth();
  const data = health.data;
  return (
    <Panel
      id="health"
      title="Health"
      aside={data && <p className="text-small text-text-2">Checked {when(data.checkedAt)}</p>}
    >
      {health.isPending && <LoadingRows rows={1} />}
      {health.isError && <ErrorText>{health.error.message}</ErrorText>}
      {data && (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-2">
          <ul className={LIST}>
            <Check
              label="Database"
              ok={data.database}
              detail={data.database ? "reachable" : "not reachable"}
            />
            <Check label="Emails waiting to send" detail={String(data.emailsQueued)} />
            <Check
              label="Emails that failed"
              ok={data.emailsFailed === 0}
              detail={String(data.emailsFailed)}
            />
            <Check
              label="Reminders overdue (15+ min)"
              ok={data.remindersOverdue === 0}
              detail={String(data.remindersOverdue)}
            />
          </ul>
          <ul className={LIST}>
            {data.jobs.map((job) => (
              <li key={job.job} className="flex flex-col gap-0.5 py-2.5">
                <span className="flex items-center justify-between gap-3">
                  <span className="text-small font-semibold">{job.job}</span>
                  {job.ok === false ? (
                    <Badge tone="error">Failed</Badge>
                  ) : (
                    <span className="text-small text-text-2">last run {when(job.lastRunAt)}</span>
                  )}
                </span>
                {job.ok === false && <span className="text-small text-error">{job.error}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

export function ProvidersPanel() {
  const providers = useProviders();
  return (
    <Panel id="services" title="Services">
      {providers.isError && <ErrorText>{providers.error.message}</ErrorText>}
      <ul className={LIST}>
        {providers.data?.map((provider) => (
          <li
            key={provider.name}
            className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:gap-4"
          >
            <span className="w-32 shrink-0 text-small font-semibold">{provider.name}</span>
            <span className="flex-1 text-small text-text-2">{provider.note}</span>
            <Badge tone={provider.configured ? "success" : "warning"}>
              {provider.configured ? "Set up" : "Not set up"}
            </Badge>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function ChurchesPanel({
  onOpen,
  canAct,
}: {
  onOpen: (id: string) => void;
  canAct: boolean;
}) {
  const [search, setSearch] = useState("");
  const churches = usePlatformChurches(search);
  const ask = useAsk();
  const setStatus = useSetChurchStatus();

  async function change(id: string, name: string, status: ChurchStatus) {
    const reason = await ask({
      title: `Mark ${name} ${status}?`,
      body: "The reason is kept in the audit log.",
      label: "Reason",
      hint: "At least 3 characters.",
      confirmLabel: "Save",
      danger: status === "suspended",
    });
    if (!reason || reason.length < 3) return;
    setStatus.mutate({ id, status, reason });
  }

  return (
    <Panel id="churches" title="Churches">
      <div className="max-w-md">
        <Input
          label="Search churches"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {churches.isError && <ErrorText>{churches.error.message}</ErrorText>}
      {setStatus.isError && <ErrorText>{setStatus.error.message}</ErrorText>}
      {churches.data?.length === 0 && (
        <p className="text-small text-text-2">No churches match that search.</p>
      )}
      {churches.data && churches.data.length > 0 && (
        <Table>
          <thead>
            <tr>
              <Th>Church</Th>
              <Th className="text-right">Members</Th>
              <Th>Plan</Th>
              <Th>Status</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {churches.data.map((church) => (
              <tr key={church.id}>
                <Td>
                  <button
                    type="button"
                    onClick={() => onOpen(church.id)}
                    className="block text-left font-semibold underline-offset-2 hover:underline"
                  >
                    {church.name}
                  </button>
                  <span className="text-text-2">/c/{church.slug}</span>
                </Td>
                <Td className="text-right tabular-nums">{church.members}</Td>
                <Td>{church.planId ?? "No plan"}</Td>
                <Td>
                  <Badge tone={STATUS_TONE[church.status] ?? "neutral"}>{church.status}</Badge>
                </Td>
                <Td className="text-right">
                  {canAct && (
                    <ChurchAction
                      status={church.status}
                      onChange={(next) => change(church.id, church.name, next)}
                    />
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Panel>
  );
}

/** What staff can do with a church in its current state. */
function ChurchAction({
  status,
  onChange,
}: {
  status: ChurchStatus;
  onChange: (next: ChurchStatus) => void;
}) {
  if (status === "pending") {
    return (
      <Link
        href="/platform?view=applications"
        className="whitespace-nowrap text-small font-semibold"
      >
        See applications
      </Link>
    );
  }
  if (status === "declined") return null;
  if (status === "active") {
    return (
      <Button size="sm" variant="ghost" onClick={() => onChange("suspended")}>
        Suspend
      </Button>
    );
  }
  return (
    <Button size="sm" variant="secondary" onClick={() => onChange("active")}>
      Reactivate
    </Button>
  );
}

export function UsersPanel({
  onOpen,
  canAct,
  canDelete,
}: {
  onOpen: (id: string) => void;
  canAct: boolean;
  canDelete: boolean;
}) {
  const [search, setSearch] = useState("");
  const users = usePlatformUsers(search);
  const suspend = useSetUserSuspended();
  const ask = useAsk();
  const confirm = useConfirm();
  const remove = useDeleteUser();

  async function toggle(id: string, name: string, suspended: boolean) {
    if (!suspended) {
      suspend.mutate({ id, suspended: false });
      return;
    }
    const reason = await ask({
      title: `Suspend ${name}?`,
      body: "The reason is kept in the audit log.",
      label: "Reason",
      hint: "At least 3 characters.",
      confirmLabel: "Suspend",
      danger: true,
    });
    if (!reason || reason.length < 3) return;
    suspend.mutate({ id, suspended: true, reason });
  }

  return (
    <Panel id="accounts" title="People">
      <div className="max-w-md">
        <Input
          label="Search by name or email"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      {users.isError && <ErrorText>{users.error.message}</ErrorText>}
      {suspend.isError && <ErrorText>{suspend.error.message}</ErrorText>}
      {remove.isError && <ErrorText>{remove.error.message}</ErrorText>}
      {users.data?.length === 0 && (
        <p className="text-small text-text-2">No accounts match that search.</p>
      )}
      {users.data && users.data.length > 0 && (
        <Table>
          <thead>
            <tr>
              <Th>Person</Th>
              <Th className="text-right">Churches</Th>
              <Th>State</Th>
              <Th>
                <span className="sr-only">Actions</span>
              </Th>
            </tr>
          </thead>
          <tbody>
            {users.data.map((user) => {
              const plain = !user.isPlatformAdmin && !user.suspendedAt;
              return (
                <tr key={user.id}>
                  <Td>
                    <button
                      type="button"
                      onClick={() => onOpen(user.id)}
                      className="block text-left font-semibold underline-offset-2 hover:underline"
                    >
                      {user.displayName}
                    </button>
                    <span className="break-all text-text-2">{user.email}</span>
                  </Td>
                  <Td className="text-right tabular-nums">{user.churches}</Td>
                  <Td>
                    <span className="flex flex-col items-start gap-1">
                      {user.isPlatformAdmin && <Badge>Staff</Badge>}
                      {user.suspendedAt && <Badge tone="error">Suspended</Badge>}
                      {user.suspendedAt && user.suspendedReason && (
                        <span className="text-text-2">{user.suspendedReason}</span>
                      )}
                      {user.deletionRequestedAt && (
                        <Badge tone="warning">Asked to be deleted</Badge>
                      )}
                      {plain && !user.deletionRequestedAt && (
                        <span className="text-text-2">Active</span>
                      )}
                    </span>
                  </Td>
                  <Td>
                    <span className="flex flex-wrap justify-end gap-2">
                      {canDelete && user.deletionRequestedAt && !user.isPlatformAdmin && (
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={remove.isPending}
                          onClick={async () => {
                            const ok = await confirm({
                              title: `Delete ${user.displayName}'s account for good?`,
                              body: "This cannot be undone.",
                              confirmLabel: "Delete account",
                              danger: true,
                            });
                            if (ok) remove.mutate(user.id);
                          }}
                        >
                          Delete account
                        </Button>
                      )}
                      {canAct && !user.isPlatformAdmin && (
                        <Button
                          size="sm"
                          variant={user.suspendedAt ? "secondary" : "ghost"}
                          onClick={() => toggle(user.id, user.displayName, !user.suspendedAt)}
                        >
                          {user.suspendedAt ? "Reactivate" : "Suspend"}
                        </Button>
                      )}
                    </span>
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </Table>
      )}
    </Panel>
  );
}

export function AuditPanel() {
  const [topic, setTopic] = useState("");
  const audit = usePlatformAudit(topic);
  const entries = audit.data?.pages.flat() ?? [];
  return (
    <Panel id="audit" title="Activity log">
      <Select
        label="Show"
        value={topic}
        onChange={(event) => setTopic(event.target.value)}
        className="max-w-sm"
      >
        {STAFF_AUDIT_TOPICS.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
      {audit.isPending && <LoadingRows rows={3} />}
      {audit.isError && <ErrorText>{audit.error.message}</ErrorText>}
      {audit.isSuccess && entries.length === 0 && (
        <p className="text-small text-text-2">Nothing here yet.</p>
      )}
      {entries.length > 0 && (
        <Table>
          <thead>
            <tr>
              <Th>When</Th>
              <Th>What happened</Th>
              <Th>About</Th>
              <Th>Where</Th>
            </tr>
          </thead>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <Td className="whitespace-nowrap text-text-2">{when(entry.createdAt)}</Td>
                <Td>
                  <span className="block font-semibold first-letter:uppercase">
                    {auditPhrase(entry.action)}
                  </span>
                  {auditDetail(entry) && (
                    <span className="block text-text-2">{auditDetail(entry)}</span>
                  )}
                </Td>
                <Td className="text-text-2">{auditTarget(entry.targetType)}</Td>
                <Td className="text-text-2">{entry.orgId ? "A church" : "Emmaus"}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {audit.hasNextPage && (
        <Button
          variant="secondary"
          className="self-start"
          disabled={audit.isFetchingNextPage}
          onClick={() => audit.fetchNextPage()}
        >
          {audit.isFetchingNextPage ? "Loading…" : "Load older"}
        </Button>
      )}
    </Panel>
  );
}
