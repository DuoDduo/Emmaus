"use client";

import { BellOff } from "lucide-react";
import { Button, Card, EmptyState } from "@/components/ui";
import { formatSessionTime } from "@/lib/format";
import { useDeleteReminder, useMyReminders, useSessions } from "../api";

/** The member's upcoming reminders, each with a way to remove it. */
export function MyReminders() {
  const reminders = useMyReminders();
  const sessions = useSessions();
  const remove = useDeleteReminder();

  function titleOf(sessionId: string): string {
    return sessions.data?.find((session) => session.id === sessionId)?.title ?? "A session";
  }

  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-title">Your reminders</h2>

      {reminders.isPending && <p className="text-body text-text-2">Loading…</p>}
      {reminders.isError && (
        <p role="alert" className="text-body text-error">
          {reminders.error.message}
        </p>
      )}
      {reminders.data?.length === 0 && (
        <EmptyState
          title="No reminders"
          description="Tap Remind me on a session in the schedule to get an email before it starts."
        />
      )}

      <ul className="flex flex-col gap-2">
        {reminders.data?.map((reminder) => (
          <li key={reminder.id}>
            <Card className="flex items-center justify-between gap-4">
              <div className="flex flex-col gap-0.5">
                <p className="text-body font-semibold">{titleOf(reminder.sessionId)}</p>
                <p className="text-small text-text-2">
                  Email at {formatSessionTime(reminder.remindAt)}
                </p>
              </div>
              <Button
                variant="ghost"
                size="sm"
                disabled={remove.isPending}
                onClick={() => remove.mutate(reminder.id)}
              >
                <BellOff size={16} aria-hidden /> Remove
              </Button>
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
