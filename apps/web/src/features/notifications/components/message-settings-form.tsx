"use client";

import type { MessageSettings, MessageTemplate } from "@emmaus/shared";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button, Card, CardEyebrow, Input, LoadingRows, Textarea } from "@/components/ui";
import { ErrorText } from "@/components/ui/spinner-text";
import { useChurch } from "@/features/church/church-context";
import { readableTextOn } from "@/lib/contrast";
import { useMessageSettings, useSaveMessageSettings } from "../api";

type Kind = "reminder" | "cancelled";

/** The Emmaus wording, used whenever a field is left empty (the same as the API's). */
const DEFAULTS: Record<Kind, { title: string; body: string }> = {
  reminder: { title: "Reminder: {session}", body: "{session} starts {when}." },
  cancelled: { title: "Cancelled: {session}", body: "{session} on {when} is cancelled." },
};

const PLACEHOLDERS = [
  { code: "{name}", meaning: "the person's first name" },
  { code: "{church}", meaning: "your church's name" },
  { code: "{session}", meaning: "the session's title (reminders and cancellations)" },
  { code: "{when}", meaning: "its day and time, in your church's time zone" },
];

const EMPTY: MessageSettings = {
  senderName: null,
  replyTo: null,
  greeting: null,
  signature: null,
  reminder: { title: null, body: null },
  cancelled: { title: null, body: null },
};

const clean = (value: string | null) => (value && value.trim() ? value.trim() : null);

function fill(text: string, values: Record<string, string>) {
  return text.replace(/\{(name|church|session|when)\}/g, (all, key: string) => values[key] ?? all);
}

/** Admins: how the church's emails and notices read, with a preview of one email. */
export function MessageSettingsForm() {
  const settings = useMessageSettings();
  if (settings.isPending) return <LoadingRows rows={4} label="Loading your message settings" />;
  if (settings.isError) return <ErrorText>{settings.error.message}</ErrorText>;
  return <Editor initial={{ ...EMPTY, ...settings.data }} />;
}

function Editor({ initial }: { initial: MessageSettings }) {
  const { church } = useChurch();
  const save = useSaveMessageSettings();
  const [form, setForm] = useState<MessageSettings>(initial);

  const set = (key: "senderName" | "replyTo" | "greeting" | "signature", value: string) =>
    setForm((current) => ({ ...current, [key]: value }));
  const setTemplate = (kind: Kind, field: keyof MessageTemplate, value: string) =>
    setForm((current) => ({ ...current, [kind]: { ...current[kind], [field]: value } }));

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    save.mutate({
      senderName: clean(form.senderName),
      replyTo: clean(form.replyTo),
      greeting: clean(form.greeting),
      signature: clean(form.signature),
      reminder: { title: clean(form.reminder.title), body: clean(form.reminder.body) },
      cancelled: { title: clean(form.cancelled.title), body: clean(form.cancelled.body) },
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
      <form onSubmit={handleSubmit} className="flex flex-col gap-6">
        <Group
          title="From and replies"
          intro="Who your church's emails say they are from, and where replies go."
        >
          <Input
            label="Sender name"
            hint={`Leave empty to use “Emmaus”. For example: ${church.name}.`}
            maxLength={70}
            value={form.senderName ?? ""}
            onChange={(event) => set("senderName", event.target.value)}
          />
          <Input
            label="Replies go to"
            hint="An address your church reads, like your office email. Leave empty for none."
            type="email"
            maxLength={254}
            value={form.replyTo ?? ""}
            onChange={(event) => set("replyTo", event.target.value)}
          />
        </Group>

        <Group
          title="Every email"
          intro="Added to announcements, reminders and cancellations sent by email."
        >
          <Input
            label="Greeting"
            hint="The first line. For example: Hi {name},"
            maxLength={120}
            value={form.greeting ?? ""}
            onChange={(event) => set("greeting", event.target.value)}
          />
          <Textarea
            label="Sign-off"
            hint="The last lines. For example: Grace and peace, Pastor Ade"
            maxLength={500}
            value={form.signature ?? ""}
            onChange={(event) => set("signature", event.target.value)}
          />
        </Group>

        <TemplateGroup
          title="Session reminder"
          intro="Sent to people who asked to be reminded before a session."
          kind="reminder"
          value={form.reminder}
          onChange={setTemplate}
        />
        <TemplateGroup
          title="Session cancelled"
          intro="Sent to people who had a reminder for a session you cancel."
          kind="cancelled"
          value={form.cancelled}
          onChange={setTemplate}
        />

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save messages"}
          </Button>
          {save.isSuccess && (
            <p role="status" className="text-small text-success">
              Saved. New emails and notices will use this wording.
            </p>
          )}
          {save.isError && <ErrorText>{save.error.message}</ErrorText>}
        </div>
        <p className="text-small text-text-2">
          Announcements use your greeting and sign-off; you write their title and text each time on
          the Announcements page. Sign-in and password emails come from Emmaus.
        </p>
      </form>

      <aside className="flex flex-col gap-4 xl:sticky xl:top-24 xl:self-start">
        <Preview form={form} />
        <Card className="flex flex-col gap-2">
          <CardEyebrow>Words you can use</CardEyebrow>
          <dl className="flex flex-col gap-2 text-small">
            {PLACEHOLDERS.map((item) => (
              <div key={item.code}>
                <dt className="font-mono font-semibold">{item.code}</dt>
                <dd className="text-text-2">{item.meaning}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </aside>
    </div>
  );
}

function Group({ title, intro, children }: { title: string; intro: string; children: ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5">
      <legend className="px-1 text-title">{title}</legend>
      <p className="-mt-2 text-small text-text-2">{intro}</p>
      {children}
    </fieldset>
  );
}

function TemplateGroup({
  title,
  intro,
  kind,
  value,
  onChange,
}: {
  title: string;
  intro: string;
  kind: Kind;
  value: MessageTemplate;
  onChange: (kind: Kind, field: keyof MessageTemplate, value: string) => void;
}) {
  return (
    <Group title={title} intro={`${intro} Leave a field empty to keep the Emmaus wording.`}>
      <Input
        label="Title and email subject"
        maxLength={160}
        placeholder={DEFAULTS[kind].title}
        value={value.title ?? ""}
        onChange={(event) => onChange(kind, "title", event.target.value)}
      />
      <Textarea
        label="Message"
        maxLength={1000}
        placeholder={DEFAULTS[kind].body}
        value={value.body ?? ""}
        onChange={(event) => onChange(kind, "body", event.target.value)}
      />
    </Group>
  );
}

/** One reminder email as people would see it, filled with example values. */
function Preview({ form }: { form: MessageSettings }) {
  const { church } = useChurch();
  const values = {
    name: "Sam",
    church: church.name,
    session: "Bible study",
    when: "Sunday, 10:00 AM",
  };
  const title = fill(clean(form.reminder.title) ?? DEFAULTS.reminder.title, values);
  const body = fill(clean(form.reminder.body) ?? DEFAULTS.reminder.body, values);
  const greeting = clean(form.greeting);
  const signature = clean(form.signature);
  const replyTo = clean(form.replyTo);
  const color = church.brandColor ?? "#1F5C3A";

  return (
    <Card className="flex flex-col gap-3">
      <CardEyebrow>Preview: a reminder email</CardEyebrow>
      <p className="text-small text-text-2">
        From <strong className="text-text">{clean(form.senderName) ?? "Emmaus"}</strong>
        {replyTo && <> · replies go to {replyTo}</>}
      </p>
      <div className="flex flex-col gap-2 rounded-input border border-line bg-panel p-4 text-small">
        <p className="text-text-2">{church.name}</p>
        <p className="text-body font-semibold">{title}</p>
        {greeting && <p>{fill(greeting, values)}</p>}
        {body.split("\n").map((line, index) => (
          <p key={index}>{line}</p>
        ))}
        <span
          className="self-start rounded-full px-4 py-1.5 font-semibold"
          style={{ background: color, color: readableTextOn(color) }}
        >
          Open
        </span>
        {signature && <p className="whitespace-pre-line">{fill(signature, values)}</p>}
      </div>
      <p className="text-small text-text-2">
        Example values stand in for {"{name}"}, {"{session}"} and {"{when}"}.
      </p>
    </Card>
  );
}
