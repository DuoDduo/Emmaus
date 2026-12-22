"use client";

import { TICKET_CATEGORIES, type TicketCategory } from "@emmaus/shared";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  Badge,
  Button,
  Card,
  CardTitle,
  Input,
  LoadingRows,
  Notice,
  Select,
  Textarea,
} from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useMe } from "@/features/auth/api";
import { CATEGORY_LABELS, when } from "@/features/console/format";
import { cn } from "@/lib/cn";
import {
  useMySupport,
  useMyTicket,
  useOpenRequest,
  useReplyToSupport,
  useResolveMine,
} from "../api";

/** The Emmaus page they came from, so staff can see where the problem was. */
function cameFrom(): string | undefined {
  try {
    const from = new URL(document.referrer);
    return from.origin === window.location.origin ? from.pathname.slice(0, 300) : undefined;
  } catch {
    return undefined;
  }
}

const STATUS: Record<string, { label: string; tone: "warning" | "neutral" | "success" }> = {
  open: { label: "With the Emmaus team", tone: "warning" },
  pending: { label: "We replied", tone: "success" },
  resolved: { label: "Sorted", tone: "neutral" },
  closed: { label: "Closed", tone: "neutral" },
};

/** Your requests to Emmaus support, a new one, or one conversation (`?id=`). */
export function SupportScreen() {
  const id = useSearchParams().get("id");
  return id ? <Conversation id={id} /> : <Requests />;
}

function Requests() {
  const mine = useMySupport();
  const [asking, setAsking] = useState(false);
  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {asking ? (
        <NewRequest onCancel={() => setAsking(false)} />
      ) : (
        <Button className="self-start" onClick={() => setAsking(true)}>
          Ask the Emmaus team
        </Button>
      )}
      <section className="flex flex-col gap-3">
        <h2 className="text-title">Your requests</h2>
        {mine.isPending && <LoadingRows rows={2} />}
        {mine.isError && <ErrorText>{mine.error.message}</ErrorText>}
        {mine.data?.length === 0 && (
          <p className="text-small text-text-2">You haven't asked anything yet.</p>
        )}
        {mine.data && mine.data.length > 0 && (
          <ul className="divide-y divide-line rounded-card border border-line bg-surface">
            {mine.data.map((ticket) => (
              <li key={ticket.id}>
                <Link
                  href={`/support?id=${ticket.id}`}
                  className="flex items-center justify-between gap-3 px-4 py-3 no-underline hover:bg-panel"
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="flex items-center gap-2">
                      {ticket.unread && (
                        <span
                          aria-label="New reply"
                          className="size-2 shrink-0 rounded-full bg-action"
                        />
                      )}
                      <span className="truncate text-body font-semibold text-text">
                        {ticket.subject}
                      </span>
                    </span>
                    <span className="text-small text-text-2">
                      #{ticket.number} · {CATEGORY_LABELS[ticket.category]}
                    </span>
                  </span>
                  <Badge tone={STATUS[ticket.status]?.tone ?? "neutral"}>
                    {ticket.unread ? "New reply" : (STATUS[ticket.status]?.label ?? ticket.status)}
                  </Badge>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function NewRequest({ onCancel }: { onCancel: () => void }) {
  const me = useMe().data;
  const router = useRouter();
  const open = useOpenRequest();
  const churches = (me?.churches ?? []).filter((church) => church.status === "active");
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState<TicketCategory>("question");
  const [orgSlug, setOrgSlug] = useState(churches[0]?.slug ?? "");
  const [body, setBody] = useState("");
  return (
    <Card>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          open.mutate(
            {
              subject: subject.trim(),
              category,
              body: body.trim(),
              orgSlug: orgSlug || undefined,
              page: cameFrom(),
            },
            { onSuccess: (ticket) => router.push(`/support?id=${ticket.id}`) },
          );
        }}
      >
        <CardTitle>What can we help with?</CardTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <Select
            label="About"
            value={category}
            onChange={(e) => setCategory(e.target.value as TicketCategory)}
          >
            {TICKET_CATEGORIES.map((option) => (
              <option key={option} value={option}>
                {CATEGORY_LABELS[option]}
              </option>
            ))}
          </Select>
          {churches.length > 0 && (
            <Select label="Church" value={orgSlug} onChange={(e) => setOrgSlug(e.target.value)}>
              {churches.map((church) => (
                <option key={church.slug} value={church.slug}>
                  {church.name}
                </option>
              ))}
              <option value="">Not about a church</option>
            </Select>
          )}
        </div>
        <Input
          label="Subject"
          required
          minLength={3}
          maxLength={140}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
        <Textarea
          label="Tell us more"
          hint="What happened, and what you expected. The more you say, the faster we can help."
          required
          maxLength={5000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            disabled={open.isPending || subject.trim().length < 3 || !body.trim()}
          >
            {open.isPending ? "Sending…" : "Send to Emmaus"}
          </Button>
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
        {open.isError && <ErrorText>{open.error.message}</ErrorText>}
      </form>
    </Card>
  );
}

function Conversation({ id }: { id: string }) {
  const ticket = useMyTicket(id);
  const reply = useReplyToSupport(id);
  const resolve = useResolveMine(id);
  const [body, setBody] = useState("");
  const data = ticket.data;
  if (ticket.isPending) return <LoadingRows rows={3} />;
  if (ticket.isError || !data) return <ErrorText>{ticket.error?.message ?? ""}</ErrorText>;
  const closed = data.status === "closed";

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <Link
        href="/support"
        className="flex items-center gap-1.5 self-start text-small font-semibold no-underline"
      >
        <ArrowLeft size={16} aria-hidden /> All your requests
      </Link>
      <div className="flex flex-col gap-1">
        <p className="text-small text-text-2">
          #{data.number} · {CATEGORY_LABELS[data.category]}
          {data.churchName ? ` · ${data.churchName}` : ""}
        </p>
        <h2 className="text-h2">{data.subject}</h2>
        <Badge tone={STATUS[data.status]?.tone ?? "neutral"}>
          {STATUS[data.status]?.label ?? data.status}
        </Badge>
      </div>
      <ol className="flex flex-col gap-3">
        {data.messages.map((message) => (
          <li
            key={message.id}
            className={cn(
              "flex flex-col gap-1 rounded-card border border-line p-4",
              message.fromStaff ? "bg-panel" : "bg-surface",
            )}
          >
            <span className="flex flex-wrap items-center gap-2 text-small">
              <span className="font-semibold text-text">
                {message.fromStaff ? `${message.authorName}, Emmaus` : "You"}
              </span>
              <span className="ml-auto text-text-2">{when(message.createdAt)}</span>
            </span>
            <p className="whitespace-pre-wrap text-body text-text">{message.body}</p>
          </li>
        ))}
      </ol>
      {closed ? (
        <Notice tone="info" title="This request is closed">
          Send a new request and the team will pick it up.
        </Notice>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!body.trim()) return;
            reply.mutate(body.trim(), { onSuccess: () => setBody("") });
          }}
        >
          <Textarea
            label="Reply"
            maxLength={5000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={reply.isPending || !body.trim()}>
              {reply.isPending ? "Sending…" : "Send reply"}
            </Button>
            {data.status !== "resolved" && (
              <Button
                type="button"
                variant="ghost"
                disabled={resolve.isPending}
                onClick={() => resolve.mutate()}
              >
                This is sorted
              </Button>
            )}
          </div>
          {(reply.isError || resolve.isError) && (
            <ErrorText>{(reply.error ?? resolve.error)?.message ?? ""}</ErrorText>
          )}
        </form>
      )}
    </div>
  );
}
