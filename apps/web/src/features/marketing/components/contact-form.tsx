"use client";

import { Send } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button, Card, Input, Select, Textarea } from "@/components/ui";
import { SITE } from "@/lib/site";

const TOPICS = ["Registering my church", "Help with my account", "A question", "Privacy request"];

/**
 * Opens the visitor's own email app with the message filled in.
 * Nothing is stored by Emmaus. Needs NEXT_PUBLIC_CONTACT_EMAIL to be set.
 */
export function ContactForm() {
  const [name, setName] = useState("");
  const [church, setChurch] = useState("");
  const [topic, setTopic] = useState(TOPICS[0]!);
  const [message, setMessage] = useState("");
  const [opened, setOpened] = useState(false);

  if (!SITE.contactEmail) {
    return (
      <Card className="flex flex-col gap-2">
        <p className="font-display text-title">Contact details coming soon</p>
        <p className="text-body text-text-2">
          The contact address has not been set up yet. Please check back shortly.
        </p>
      </Card>
    );
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const subject = `${topic}${church ? ` · ${church}` : ""}`;
    const body = `${message}\n\n${name}${church ? `\n${church}` : ""}`;
    window.location.href =
      `mailto:${SITE.contactEmail}?subject=${encodeURIComponent(subject)}` +
      `&body=${encodeURIComponent(body)}`;
    setOpened(true);
  }

  return (
    <Card>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Your name"
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Input
            label="Church (optional)"
            maxLength={120}
            value={church}
            onChange={(event) => setChurch(event.target.value)}
          />
        </div>
        <Select
          label="What is it about?"
          value={topic}
          onChange={(event) => setTopic(event.target.value)}
        >
          {TOPICS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
        <Textarea
          label="Message"
          required
          maxLength={3000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
        <Button type="submit" className="self-start">
          <Send size={16} aria-hidden /> Write the email
        </Button>
        <p className="text-small text-text-2">
          This opens your email app with your message ready to send to {SITE.contactEmail}.
        </p>
        {opened && (
          <p role="status" className="text-small text-success">
            Your email app should now be open. If it did not open, write to{" "}
            <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.
          </p>
        )}
      </form>
    </Card>
  );
}
