"use client";

import { useState, type FormEvent } from "react";
import { Button, Card, Checkbox, Input, Textarea } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useAnnounce } from "../api";

/** Pastors and above: one message to every active member, in the app and by email. */
export function AnnouncementForm() {
  const announce = useAnnounce();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [sendEmail, setSendEmail] = useState(true);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (title.trim().length < 3 || !body.trim()) return;
    announce.mutate(
      { title: title.trim(), body: body.trim(), sendEmail },
      {
        onSuccess: () => {
          setTitle("");
          setBody("");
        },
      },
    );
  }

  return (
    <Card className="max-w-2xl">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label="Title"
          required
          minLength={3}
          maxLength={160}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Textarea
          label="Message"
          required
          maxLength={1000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
        />
        <Checkbox
          label="Also send by email"
          description="Only to members who have not turned announcement emails off."
          checked={sendEmail}
          onChange={(event) => setSendEmail(event.target.checked)}
        />
        {announce.isError && <ErrorText>{announce.error.message}</ErrorText>}
        {announce.isSuccess && (
          <p role="status" className="text-small text-success">
            Sent to {announce.data.recipients} members.
          </p>
        )}
        <Button type="submit" className="self-start" disabled={announce.isPending}>
          {announce.isPending ? "Sending…" : "Send announcement"}
        </Button>
      </form>
    </Card>
  );
}
