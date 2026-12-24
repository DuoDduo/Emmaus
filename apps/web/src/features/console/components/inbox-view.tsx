"use client";

import {
  TICKET_CATEGORIES,
  type StaffMember,
  type StaffTicket,
  type TicketCategory,
  type TicketPriority,
  type TicketStatus,
} from "@emmaus/shared";
import { ArrowLeft, Lock } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  CardEyebrow,
  Checkbox,
  Input,
  LoadingRows,
  Select,
  Textarea,
} from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { cn } from "@/lib/cn";
import { SITE } from "@/lib/site";
import { useDebounced } from "@/lib/use-debounced";
import {
  type InboxStatus,
  type InboxView,
  useInbox,
  useStaff,
  useStaffReply,
  useStaffTicket,
  useTeams,
  useUpdateTicket,
} from "../api";
import {
  ago,
  atLeast,
  CATEGORY_LABELS,
  PRIORITY_LABELS,
  PRIORITY_TONES,
  STATUS_LABELS,
  STATUS_TONES,
  when,
} from "../format";
import { consoleHref } from "./console-nav";

const VIEWS: { id: InboxView; label: string }[] = [
  { id: "mine", label: "Mine" },
  { id: "unassigned", label: "Not taken" },
  { id: "teams", label: "My teams" },
  { id: "all", label: "All" },
];

const TAB = cn(
  "flex h-9 shrink-0 items-center rounded-pill px-3 text-small font-semibold",
  "text-text-2 hover:bg-panel hover:text-text",
);

/** The list of support requests, urgent first, then the longest waiting. */
export function InboxView() {
  const [view, setView] = useState<InboxView>("unassigned");
  const [status, setStatus] = useState<InboxStatus>("active");
  const [search, setSearch] = useState("");
  const query = useDebounced(search);
  const inbox = useInbox(view, status, query);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div
          role="tablist"
          aria-label="Whose requests"
          className="flex min-w-0 max-w-full gap-1 overflow-x-auto"
        >
          {VIEWS.map((item) => (
            <button
              key={item.id}
              role="tab"
              type="button"
              aria-selected={view === item.id}
              onClick={() => setView(item.id)}
              className={cn(TAB, view === item.id && "bg-chip text-text")}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-end gap-3">
          <div className="w-44">
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as InboxStatus)}
            >
              <option value="active">Still open</option>
              <option value="open">Needs a reply</option>
              <option value="pending">Waiting on them</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
              <option value="everything">Everything</option>
            </Select>
          </div>
          <div className="w-60">
            <Input
              label="Search"
              type="search"
              placeholder="Name, email, subject or #number"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>
      </div>

      {inbox.isPending && <LoadingRows rows={4} />}
      {inbox.isError && <ErrorText>{inbox.error.message}</ErrorText>}
      {inbox.data?.length === 0 && (
        <p className="rounded-card border border-dashed border-line px-4 py-8 text-center text-small text-text-2">
          Nothing here. {view === "unassigned" ? "Every open request has been taken." : ""}
        </p>
      )}
      {inbox.data && inbox.data.length > 0 && (
        <ul className="divide-y divide-line rounded-card border border-line bg-surface">
          {inbox.data.map((ticket) => (
            <li key={ticket.id}>
              <TicketRow ticket={ticket} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TicketRow({ ticket }: { ticket: StaffTicket }) {
  return (
    <Link
      href={consoleHref("support", ticket.id)}
      className="flex flex-col gap-1.5 px-4 py-3 no-underline hover:bg-panel sm:flex-row sm:items-center sm:gap-4"
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex items-center gap-2">
          {ticket.waitingOnStaff && (
            <span aria-label="Needs a reply" className="size-2 shrink-0 rounded-full bg-warning" />
          )}
          <span className="text-small text-text-2">#{ticket.number}</span>
          <span className="min-w-0 truncate text-body font-semibold text-text">
            {ticket.subject}
          </span>
        </span>
        <span className="min-w-0 truncate text-small text-text-2">
          {ticket.requesterName}
          {ticket.churchName ? ` · ${ticket.churchName}` : ""} · {CATEGORY_LABELS[ticket.category]}
        </span>
      </span>
      <span className="flex flex-wrap items-center gap-2 text-small text-text-2">
        {ticket.priority !== "normal" && (
          <Badge tone={PRIORITY_TONES[ticket.priority]}>{PRIORITY_LABELS[ticket.priority]}</Badge>
        )}
        <Badge tone={STATUS_TONES[ticket.status]}>{STATUS_LABELS[ticket.status]}</Badge>
        <span className="min-w-0 w-28 truncate">{ticket.assigneeName ?? "Not taken"}</span>
        <span className="w-20 text-right tabular-nums">{ago(ticket.updatedAt)}</span>
      </span>
    </Link>
  );
}

/** One request: the conversation, a reply box, and who holds it. */
export function TicketView({ id, me }: { id: string; me: StaffMember }) {
  const ticket = useStaffTicket(id);
  const staff = useStaff();
  const teams = useTeams();
  const update = useUpdateTicket(id);
  const canWork = atLeast(me.role, "agent");
  const canHandOut = atLeast(me.role, "admin");
  const data = ticket.data;

  if (ticket.isPending) return <LoadingRows rows={4} />;
  if (ticket.isError || !data) return <ErrorText>{ticket.error?.message ?? ""}</ErrorText>;

  return (
    <div className="flex flex-col gap-5">
      <Link
        href={consoleHref("support")}
        className="flex items-center gap-1.5 self-start text-small font-semibold no-underline"
      >
        <ArrowLeft size={16} aria-hidden /> Back to the inbox
      </Link>
      <div className="flex flex-col gap-1">
        <p className="text-small text-text-2">
          #{data.number} · opened {when(data.createdAt)}
        </p>
        <h2 className="text-h2">{data.subject}</h2>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <ol className="flex flex-col gap-3">
            {data.messages.map((message) => (
              <li
                key={message.id}
                className={cn(
                  "flex flex-col gap-1 rounded-card border p-4",
                  message.internal
                    ? "border-warning/40 bg-warning/8"
                    : message.fromStaff
                      ? "border-line bg-panel"
                      : "border-line bg-surface",
                )}
              >
                <span className="flex flex-wrap items-center gap-2 text-small">
                  <span className="font-semibold text-text">{message.authorName}</span>
                  {message.internal && (
                    <span className="flex items-center gap-1 font-semibold text-warning">
                      <Lock size={13} aria-hidden /> Internal note
                    </span>
                  )}
                  {message.fromStaff && !message.internal && (
                    <span className="text-text-2">Emmaus staff</span>
                  )}
                  <span className="ml-auto text-text-2">{when(message.createdAt)}</span>
                </span>
                <p className="whitespace-pre-wrap text-body text-text">{message.body}</p>
              </li>
            ))}
          </ol>
          {canWork ? (
            <ReplyBox
              id={id}
              requester={data.requesterName}
              hasAccount={data.requesterId !== null}
            />
          ) : (
            <p className="text-small text-text-2">
              Viewers can read requests but not answer them.
            </p>
          )}
        </div>

        <aside className="flex flex-col gap-4">
          <Card className="flex flex-col gap-3">
            <CardEyebrow>From</CardEyebrow>
            {data.requesterId ? (
              <Link
                href={consoleHref("people", data.requesterId)}
                className="font-semibold no-underline"
              >
                {data.requesterName}
              </Link>
            ) : (
              <span className="font-semibold">{data.requesterName}</span>
            )}
            {data.requesterEmail && (
              <span className="break-all text-small text-text-2">{data.requesterEmail}</span>
            )}
            {data.orgId && (
              <Link href={consoleHref("churches", data.orgId)} className="text-small">
                {data.churchName}
              </Link>
            )}
            {data.page && <span className="text-small text-text-2">Was on {data.page}</span>}
          </Card>

          <Card className="flex flex-col gap-3">
            <CardEyebrow>Handling</CardEyebrow>
            <Select
              label="Status"
              value={data.status}
              disabled={!canWork || update.isPending}
              onChange={(e) => update.mutate({ status: e.target.value as TicketStatus })}
            >
              {(Object.keys(STATUS_LABELS) as TicketStatus[]).map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABELS[status]}
                </option>
              ))}
            </Select>
            <Select
              label="Priority"
              value={data.priority}
              disabled={!canWork || update.isPending}
              onChange={(e) => update.mutate({ priority: e.target.value as TicketPriority })}
            >
              {(Object.keys(PRIORITY_LABELS) as TicketPriority[]).map((priority) => (
                <option key={priority} value={priority}>
                  {PRIORITY_LABELS[priority]}
                </option>
              ))}
            </Select>
            <Select
              label="Kind of request"
              value={data.category}
              disabled={!canWork || update.isPending}
              onChange={(e) => update.mutate({ category: e.target.value as TicketCategory })}
            >
              {TICKET_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {CATEGORY_LABELS[category]}
                </option>
              ))}
            </Select>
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
              <option value="">Not taken</option>
              {(staff.data ?? [])
                .filter((person) => person.role !== "viewer")
                .filter(
                  (person) =>
                    canHandOut ||
                    person.profileId === me.profileId ||
                    person.profileId === data.assigneeId,
                )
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

function ReplyBox({
  id,
  requester,
  hasAccount,
}: {
  id: string;
  requester: string;
  hasAccount: boolean;
}) {
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const reply = useStaffReply(id);
  return (
    <form
      className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!body.trim()) return;
        reply.mutate(
          { body: body.trim(), internal },
          {
            onSuccess: () => {
              setBody("");
              setInternal(false);
            },
          },
        );
      }}
    >
      <Textarea
        label={internal ? "Internal note" : `Reply to ${requester}`}
        hint={
          internal
            ? "Only Emmaus staff see notes."
            : hasAccount
              ? "They get this by email and see it under Help and support."
              : `They get this by email. If they write back, it goes to ${SITE.contactEmail}.`
        }
        value={body}
        maxLength={5000}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Checkbox
          label="Internal note"
          checked={internal}
          onChange={(e) => setInternal(e.target.checked)}
        />
        <Button type="submit" disabled={reply.isPending || !body.trim()}>
          {reply.isPending ? "Sending…" : internal ? "Add note" : "Send reply"}
        </Button>
      </div>
      {reply.isError && <ErrorText>{reply.error.message}</ErrorText>}
    </form>
  );
}
