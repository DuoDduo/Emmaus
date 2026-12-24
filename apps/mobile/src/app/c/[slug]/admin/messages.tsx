import type { MessageSettings, MessageTemplate } from "@emmaus/shared";
import { useState } from "react";
import { Body, Button, Card, Message, SectionTitle, TextField } from "@/components/ui";
import { useMessageSettings, useSaveMessageSettings } from "@/features/manage/api";
import { Line, Loaded, ManagePage, Problem, Section } from "@/features/manage/parts";

type Kind = "reminder" | "cancelled";

/** The Emmaus wording, used whenever a field is left empty (the same as the API's). */
const DEFAULTS: Record<Kind, { title: string; body: string }> = {
  reminder: { title: "Reminder: {session}", body: "{session} starts {when}." },
  cancelled: { title: "Cancelled: {session}", body: "{session} on {when} is cancelled." },
};

const WORDS = [
  ["{name}", "the person's first name"],
  ["{church}", "your church's name"],
  ["{session}", "the session's title (reminders and cancellations)"],
  ["{when}", "its day and time, in your church's time zone"],
] as const;

const clean = (value: string | null | undefined) => value?.trim() || null;

/** How the church's own emails and notices read. */
export default function EmailWording() {
  const settings = useMessageSettings();
  return (
    <ManagePage
      title="Email wording"
      intro="How your church's emails and notices read."
      minimum="pastor"
    >
      {(church) => (
        <Loaded query={settings}>
          {(data) => <Editor initial={data} churchName={church.name} />}
        </Loaded>
      )}
    </ManagePage>
  );
}

function Editor({ initial, churchName }: { initial: MessageSettings; churchName: string }) {
  const save = useSaveMessageSettings();
  const [form, setForm] = useState(initial);
  const set = (key: "senderName" | "replyTo" | "greeting" | "signature") => (value: string) =>
    setForm((now) => ({ ...now, [key]: value }));
  const setTemplate = (kind: Kind, field: keyof MessageTemplate) => (value: string) =>
    setForm((now) => ({ ...now, [kind]: { ...now[kind], [field]: value } }));

  const template = (kind: Kind, title: string, intro: string) => (
    <Card>
      <SectionTitle title={title} />
      <Body muted>{intro} Leave a field empty to keep the Emmaus wording.</Body>
      <TextField
        label="Title and email subject"
        input={{
          value: form[kind]?.title ?? "",
          onChangeText: setTemplate(kind, "title"),
          maxLength: 160,
          placeholder: DEFAULTS[kind].title,
        }}
      />
      <TextField
        label="Message"
        input={{
          value: form[kind]?.body ?? "",
          onChangeText: setTemplate(kind, "body"),
          multiline: true,
          maxLength: 1000,
          placeholder: DEFAULTS[kind].body,
        }}
      />
    </Card>
  );

  const cleaned = (kind: Kind) => ({
    title: clean(form[kind]?.title),
    body: clean(form[kind]?.body),
  });

  return (
    <>
      <Card>
        <SectionTitle title="From and replies" />
        <TextField
          label="Sender name"
          hint={`Leave empty to use “Emmaus”. For example: ${churchName}.`}
          input={{
            value: form.senderName ?? "",
            onChangeText: set("senderName"),
            maxLength: 70,
          }}
        />
        <TextField
          label="Replies go to"
          hint="An address your church reads, like your office email. Leave empty for none."
          input={{
            value: form.replyTo ?? "",
            onChangeText: set("replyTo"),
            maxLength: 254,
            keyboardType: "email-address",
            autoCapitalize: "none",
            autoCorrect: false,
          }}
        />
      </Card>
      <Card>
        <SectionTitle title="Every email" />
        <TextField
          label="Greeting"
          hint="The first line. For example: Hi {name},"
          input={{ value: form.greeting ?? "", onChangeText: set("greeting"), maxLength: 120 }}
        />
        <TextField
          label="Sign-off"
          hint="The last lines. For example: Grace and peace, Pastor Ade"
          input={{
            value: form.signature ?? "",
            onChangeText: set("signature"),
            multiline: true,
            maxLength: 500,
          }}
        />
      </Card>
      {template(
        "reminder",
        "Session reminder",
        "Sent to people who asked to be reminded before a session.",
      )}
      {template(
        "cancelled",
        "Session cancelled",
        "Sent to people who had a reminder for a session you cancel.",
      )}
      <Problem errors={[save.error]} />
      <Message
        tone="ok"
        text={save.isSuccess ? "Saved. New emails and notices will use this wording." : undefined}
      />
      <Button
        label="Save messages"
        busy={save.isPending}
        onPress={() =>
          save.mutate({
            senderName: clean(form.senderName),
            replyTo: clean(form.replyTo),
            greeting: clean(form.greeting),
            signature: clean(form.signature),
            reminder: cleaned("reminder"),
            cancelled: cleaned("cancelled"),
          })
        }
      />
      <Section title="Words you can use">
        <Card style={{ gap: 0, paddingVertical: 4 }}>
          {WORDS.map(([code, meaning], i) => (
            <Line key={code} title={code} detail={meaning} last={i === WORDS.length - 1} />
          ))}
        </Card>
      </Section>
    </>
  );
}
