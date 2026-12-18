"use client";

import { Bell, BellRing } from "lucide-react";
import { Button } from "@/components/ui";
import { useCreateReminder } from "../api";

/** One tap to get an email an hour before the session starts. */
export function ReminderButton({ sessionId }: { sessionId: string }) {
  const reminder = useCreateReminder();

  if (reminder.isSuccess) {
    return (
      <Button variant="secondary" size="sm" disabled>
        <BellRing size={16} aria-hidden /> Reminder set
      </Button>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button
        variant="secondary"
        size="sm"
        disabled={reminder.isPending}
        onClick={() => reminder.mutate({ sessionId, minutesBefore: 60, channel: "email" })}
      >
        <Bell size={16} aria-hidden /> Remind me
      </Button>
      {reminder.isError && (
        <p role="alert" className="text-small text-error">
          {reminder.error.message}
        </p>
      )}
    </div>
  );
}
