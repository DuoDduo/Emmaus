"use client";

import type { NotificationPreferences } from "@emmaus/shared";
import { Card, Checkbox } from "@/components/ui";
import { ErrorText, LoadingText } from "@/components/ui/spinner-text";
import { usePreferences, useUpdatePreferences } from "../api";

const CHOICES: { key: keyof NotificationPreferences; label: string; description: string }[] = [
  {
    key: "emailReminders",
    label: "Email me session reminders",
    description:
      "Sent at the time you chose when you asked to be reminded, and when a session goes live.",
  },
  {
    key: "emailAnnouncements",
    label: "Email me church announcements",
    description: "Messages your pastors send to the whole church.",
  },
  {
    key: "inApp",
    label: "Show notifications in Emmaus",
    description: "The list on this page and the count in the header.",
  },
];

/** The person's own choices for this church. Each box saves straight away. */
export function PreferencesForm() {
  const { data, isPending, isError, error } = usePreferences();
  const update = useUpdatePreferences();

  if (isPending) return <LoadingText />;
  if (isError) return <ErrorText>{error.message}</ErrorText>;

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="font-display text-title">Your choices</h2>
      {CHOICES.map((choice) => (
        <Checkbox
          key={choice.key}
          label={choice.label}
          description={choice.description}
          checked={data[choice.key]}
          disabled={update.isPending}
          onChange={(event) => update.mutate({ [choice.key]: event.target.checked })}
        />
      ))}
      {update.isError && <ErrorText>{update.error.message}</ErrorText>}
    </Card>
  );
}
