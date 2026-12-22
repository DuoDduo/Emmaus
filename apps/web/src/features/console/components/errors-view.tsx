"use client";

import type { ErrorStatus, StaffMember } from "@emmaus/shared";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Card, CardEyebrow, LoadingRows, Select } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useErrorEntry, useErrors, useStaff, useTeams, useUpdateError } from "../api";
import { ago, atLeast, ERROR_LABELS, ERROR_TONES, when } from "../format";
import { consoleHref } from "./console-nav";

type Filter = "active" | ErrorStatus | "all";

/** Errors from the API and people's browsers, the same error counted once. */
export function ErrorsView() {
  const [filter, setFilter] = useState<Filter>("active");
  const errors = useErrors(filter);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-xl text-small text-text-2">
          Owners, admins and the Engineering team get an email the first time an error appears, and
          again if one marked fixed comes back.
        </p>
        <div className="w-48">
          <Select
            label="Show"
            value={filter}
            onChange={(e) => setFilter(e.target.value as Filter)}
          >
            <option value="active">Not fixed yet</option>
            <option value="new">New</option>
            <option value="investigating">Being looked at</option>
            <option value="resolved">Fixed</option>
            <option value="ignored">Ignored</option>
            <option value="all">All</option>
          </Select>
        </div>
      </div>
      {errors.isPending && <LoadingRows rows={4} />}
      {errors.isError && <ErrorText>{errors.error.message}</ErrorText>}
      {errors.data?.length === 0 && (
        <p className="rounded-card border border-dashed border-line px-4 py-8 text-center text-small text-text-2">
          No errors here.
        </p>
      )}
      {errors.data && errors.data.length > 0 && (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {errors.data.map((entry) => (
            <li key={entry.id}>
              <Link
                href={consoleHref("errors", entry.id)}
                className="flex flex-col gap-1 px-4 py-3 no-underline hover:bg-panel sm:flex-row sm:items-center sm:gap-4"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-2">
                    <Badge>{entry.source === "api" ? "Server" : "Browser"}</Badge>
                    <span className="min-w-0 truncate text-body font-semibold text-text">
                      {entry.kind}: {entry.message}
                    </span>
                  </span>
                  <span className="min-w-0 truncate text-small text-text-2">
                    {entry.location ?? "Unknown place"}
                    {entry.assigneeName ? ` · ${entry.assigneeName}` : ""}
                  </span>
                </span>
                <span className="flex items-center gap-3 text-small text-text-2">
                  <span className="tabular-nums">{entry.occurrences}×</span>
                  <Badge tone={ERROR_TONES[entry.status]}>{ERROR_LABELS[entry.status]}</Badge>
                  <span className="w-20 text-right">{ago(entry.lastSeenAt)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One error: what happened, where, how often, and who is on it. */
export function ErrorDetail({ id, me }: { id: string; me: StaffMember }) {
  const entry = useErrorEntry(id);
  const staff = useStaff();
  const teams = useTeams();
  const update = useUpdateError(id);
  const canWork = atLeast(me.role, "agent");
  const data = entry.data;
  if (entry.isPending) return <LoadingRows rows={3} />;
  if (entry.isError || !data) return <ErrorText>{entry.error?.message ?? ""}</ErrorText>;

  return (
    <div className="flex flex-col gap-5">
      <Link
        href={consoleHref("errors")}
        className="flex items-center gap-1.5 self-start text-small font-semibold no-underline"
      >
        <ArrowLeft size={16} aria-hidden /> Back to errors
      </Link>
      <div className="flex flex-col gap-1">
        <p className="text-small text-text-2">
          {data.source === "api" ? "Server" : "Browser"} · {data.location ?? "Unknown place"}
        </p>
        <h2 className="text-h2 break-words">{data.kind}</h2>
        <p className="text-body text-text">{data.message}</p>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-3">
            <Card className="flex flex-col gap-1">
              <CardEyebrow>Times seen</CardEyebrow>
              <span className="font-display text-h2 tabular-nums">{data.occurrences}</span>
            </Card>
            <Card className="flex flex-col gap-1">
              <CardEyebrow>First</CardEyebrow>
              <span className="text-small">{when(data.firstSeenAt)}</span>
            </Card>
            <Card className="flex flex-col gap-1">
              <CardEyebrow>Last</CardEyebrow>
              <span className="text-small">{when(data.lastSeenAt)}</span>
            </Card>
          </div>
          {data.lastChurchName && (
            <p className="text-small text-text-2">Last seen at {data.lastChurchName}.</p>
          )}
          {data.detail ? (
            <pre className="max-h-[28rem] overflow-auto rounded-card border border-line bg-panel p-4 text-xs leading-relaxed text-text">
              {data.detail}
            </pre>
          ) : (
            <p className="text-small text-text-2">No further detail was sent.</p>
          )}
        </div>
        <aside>
          <Card className="flex flex-col gap-3">
            <CardEyebrow>Handling</CardEyebrow>
            <Badge tone={ERROR_TONES[data.status]}>{ERROR_LABELS[data.status]}</Badge>
            {canWork && (
              <div className="flex flex-wrap gap-2">
                {data.status !== "investigating" && data.status !== "resolved" && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      update.mutate({ status: "investigating", assigneeId: me.profileId })
                    }
                  >
                    I'm on it
                  </Button>
                )}
                {data.status !== "resolved" && (
                  <Button size="sm" onClick={() => update.mutate({ status: "resolved" })}>
                    Mark fixed
                  </Button>
                )}
                {data.status !== "ignored" && data.status !== "resolved" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => update.mutate({ status: "ignored" })}
                  >
                    Ignore
                  </Button>
                )}
                {(data.status === "resolved" || data.status === "ignored") && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => update.mutate({ status: "new" })}
                  >
                    Open again
                  </Button>
                )}
              </div>
            )}
            <Select
              label="Assigned to"
              value={data.assigneeId ?? ""}
              disabled={!canWork || update.isPending}
              onChange={(e) =>
                e.target.value
                  ? update.mutate({ assigneeId: e.target.value })
                  : update.mutate({ unassign: true })
              }
            >
              <option value="">Nobody</option>
              {(staff.data ?? [])
                .filter((person) => person.role !== "viewer")
                .map((person) => (
                  <option key={person.profileId} value={person.profileId}>
                    {person.profileId === me.profileId ? "Me" : person.displayName}
                  </option>
                ))}
            </Select>
            <Select
              label="Team"
              value={data.teamId ?? ""}
              disabled={!canWork || update.isPending}
              onChange={(e) =>
                e.target.value
                  ? update.mutate({ teamId: e.target.value })
                  : update.mutate({ clearTeam: true })
              }
            >
              <option value="">No team</option>
              {(teams.data ?? []).map((team) => (
                <option key={team.id} value={team.id}>
                  {team.name}
                </option>
              ))}
            </Select>
            {update.isError && <ErrorText>{update.error.message}</ErrorText>}
          </Card>
        </aside>
      </div>
    </div>
  );
}
