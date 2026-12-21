"use client";

import Link from "next/link";
import { Button, Card, EmptyState } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { cn } from "@/lib/cn";
import { formatSessionTime } from "@/lib/format";
import { useMarkAllRead, useMarkRead, useNotifications } from "../api";

/** The notification centre: newest first, unread ones marked, one tap to open. */
export function NotificationList() {
  const { data: items, isPending, isError, error } = useNotifications();
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;
  if (items.length === 0) {
    return (
      <EmptyState
        title="No notifications yet"
        description="Reminders and announcements from your church appear here."
      />
    );
  }
  const unread = items.filter((item) => !item.readAt).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-small text-text-2">{unread} unread</p>
        <Button
          variant="secondary"
          size="sm"
          disabled={unread === 0 || markAll.isPending}
          onClick={() => markAll.mutate()}
        >
          Mark all as read
        </Button>
      </div>
      <Card className="p-0">
        <ol className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.id} className={cn("flex gap-3 p-4", !item.readAt && "bg-panel")}>
              <span
                aria-hidden
                className={cn(
                  "mt-2 size-2 shrink-0 rounded-full",
                  item.readAt ? "bg-transparent" : "bg-action",
                )}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="font-semibold text-text">
                  {item.title}
                  {!item.readAt && <span className="sr-only"> (unread)</span>}
                </p>
                {item.body && <p className="text-body text-text-2">{item.body}</p>}
                <div className="flex flex-wrap items-center gap-3 text-small">
                  <time dateTime={item.createdAt} className="text-text-2">
                    {formatSessionTime(item.createdAt)}
                  </time>
                  {item.link && (
                    <Link
                      href={item.link}
                      onClick={() => !item.readAt && markRead.mutate(item.id)}
                    >
                      Open
                    </Link>
                  )}
                  {!item.readAt && (
                    <button
                      type="button"
                      className="font-semibold text-text-2 underline"
                      onClick={() => markRead.mutate(item.id)}
                    >
                      Mark as read
                    </button>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
