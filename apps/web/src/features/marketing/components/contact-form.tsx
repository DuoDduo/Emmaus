"use client";

import { useMutation } from "@tanstack/react-query";
import { CircleCheck, Send } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Button, Card, ErrorText, Input, Select, Textarea } from "@/components/ui";
import { useMe } from "@/features/auth/api";
import { post } from "@/lib/api-client";
import { SITE } from "@/lib/site";

/** The same list as Topic in apps/api/app/schemas/contact.py. */
const TOPICS = [
  "Registering my church",
  "Plans and pricing",
  "Help with my account",
  "A question",
  "Privacy request",
];

const EMPTY = { name: "", email: "", church: "", topic: TOPICS[0]!, message: "", website: "" };

/** Sends the message to the Emmaus inbox from the page itself; replies come by email. */
export function ContactForm() {
  const me = useMe();
  const [form, setForm] = useState(EMPTY);
  const send = useMutation({
    mutationFn: (body: typeof EMPTY) => post<{ accepted: boolean }>("/public/contact", body),
  });

  // The pricing page links here with the subject already chosen.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("topic") === "plans") {
      setForm((now) => ({ ...now, topic: "Plans and pricing" }));
    }
  }, []);

  // Signed in: fill in who they are, unless they have started typing.
  const { displayName, email } = me.data ?? {};
  useEffect(() => {
    setForm((now) => ({
      ...now,
      name: now.name || (displayName ?? ""),
      email: now.email || (email ?? ""),
    }));
  }, [displayName, email]);

  const change = (field: keyof typeof EMPTY) => (event: { target: { value: string } }) => {
    const { value } = event.target;
    setForm((now) => ({ ...now, [field]: value }));
  };

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!send.isPending) send.mutate(form);
  }

  if (send.isSuccess) {
    return (
      <Card className="flex flex-col items-start gap-4 self-start">
        <CircleCheck size={32} aria-hidden className="text-success" />
        <div role="status" className="flex flex-col gap-1">
          <p className="font-display text-title">Your message is on its way</p>
          <p className="text-body text-text-2">
            We will reply to {form.email}, usually within two working days.
          </p>
        </div>
        <Button
          variant="secondary"
          onClick={() => {
            setForm((now) => ({ ...now, message: "" }));
            send.reset();
          }}
        >
          Send another message
        </Button>
      </Card>
    );
  }

  return (
    <Card className="self-start">
      <form onSubmit={handleSubmit} className="relative flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Your name"
            required
            maxLength={80}
            autoComplete="name"
            value={form.name}
            onChange={change("name")}
          />
          <Input
            label="Your email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            value={form.email}
            onChange={change("email")}
          />
        </div>
        <Input
          label="Church (optional)"
          maxLength={120}
          autoComplete="organization"
          value={form.church}
          onChange={change("church")}
        />
        <Select label="What is it about?" value={form.topic} onChange={change("topic")}>
          {TOPICS.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </Select>
        <Textarea
          label="Message"
          required
          minLength={5}
          maxLength={3000}
          rows={6}
          value={form.message}
          onChange={change("message")}
        />
        {/* People never see this; robots fill it in and are ignored. */}
        <div aria-hidden className="sr-only">
          <input
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={form.website}
            onChange={change("website")}
          />
        </div>
        <Button type="submit" disabled={send.isPending} className="self-start">
          <Send size={16} aria-hidden /> {send.isPending ? "Sending…" : "Send message"}
        </Button>
        {send.isError && (
          <ErrorText>
            {`${send.error.message.replace(/\.$/, "")}. Or email ${SITE.contactEmail}.`}
          </ErrorText>
        )}
        <p className="text-small text-text-2">We use your details only to answer you.</p>
      </form>
    </Card>
  );
}
