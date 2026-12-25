"use client";

import { MIC_POLICIES, SESSION_KINDS, type MicPolicy, type SessionKind } from "@emmaus/shared";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button, Card, Checkbox, Input, Select, Textarea } from "@/components/ui";
import { useChurch } from "@/features/church/church-context";
import { useCreateSession } from "../api";
import { KIND_LABELS } from "../kind-labels";
import { MIC_LABELS } from "../mic-labels";
import { MemberEntrySelect } from "./member-entry-select";

/** "2026-12-20T19:00", the value a datetime-local field expects, for now. */
function nowForInput(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

/** Checks the form in plain words before anything is sent. */
function findProblem(title: string, startsAt: string): string | undefined {
  if (title.trim().length < 3) return "Give the session a title (at least 3 letters).";
  if (!startsAt) return "Choose the day and time it starts.";
  return undefined;
}

/** Leaders plan a session: title, kind, who may use their microphone, start time,
 * passage and a short description. */
export function SessionForm() {
  const router = useRouter();
  const { href } = useChurch();
  const create = useCreateSession();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<SessionKind>("study");
  const [startsAt, setStartsAt] = useState("");
  const [passage, setPassage] = useState("");
  const [description, setDescription] = useState("");
  const [repeatWeekly, setRepeatWeekly] = useState(0);
  const [capacity, setCapacity] = useState("");
  const [micPolicy, setMicPolicy] = useState<MicPolicy>("open");
  const [membersWait, setMembersWait] = useState(false);
  const [allowGuests, setAllowGuests] = useState(false);
  const [problem, setProblem] = useState<string>();

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const found = findProblem(title, startsAt);
    setProblem(found);
    if (found) return;

    create.mutate(
      {
        title: title.trim(),
        kind,
        groupId: null,
        startsAt: new Date(startsAt).toISOString(),
        passage: passage.trim() || undefined,
        waitingRoom: true,
        membersWait,
        micPolicy,
        allowGuests,
        repeatWeekly,
        ...(Number(capacity) > 0 ? { capacity: Number(capacity) } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
      },
      { onSuccess: (session) => router.push(href(`admin/sessions/${session.id}`)) },
    );
  }

  const error = problem ?? (create.isError ? create.error.message : undefined);

  return (
    <Card className="max-w-lg">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Input
          label="Title"
          placeholder="Friday Bible study"
          maxLength={120}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
        <Select
          label="Kind of session"
          value={kind}
          onChange={(event) => setKind(event.target.value as SessionKind)}
        >
          {SESSION_KINDS.map((option) => (
            <option key={option} value={option}>
              {KIND_LABELS[option]}
            </option>
          ))}
        </Select>
        {kind !== "livestream" && (
          <Select
            label="Microphones"
            hint={MIC_LABELS[micPolicy].help}
            value={micPolicy}
            onChange={(event) => setMicPolicy(event.target.value as MicPolicy)}
          >
            {MIC_POLICIES.map((option) => (
              <option key={option} value={option}>
                {MIC_LABELS[option].label}
              </option>
            ))}
          </Select>
        )}
        <MemberEntrySelect membersWait={membersWait} onChange={setMembersWait} />
        <Checkbox
          label="Let guests join without an account"
          description="People who are not members can join from the share link with just their name and email. You still let them in from the waiting room. To become members, they create an account."
          checked={allowGuests}
          onChange={(event) => setAllowGuests(event.target.checked)}
        />
        <Input
          label="Starts"
          type="datetime-local"
          min={nowForInput()}
          value={startsAt}
          onChange={(event) => setStartsAt(event.target.value)}
        />
        <Input
          label="Passage (optional)"
          placeholder="Luke 24:13-35"
          maxLength={60}
          value={passage}
          onChange={(event) => setPassage(event.target.value)}
        />
        <Select
          label="Repeats"
          value={repeatWeekly}
          onChange={(event) => setRepeatWeekly(Number(event.target.value))}
        >
          <option value={0}>Does not repeat</option>
          {[3, 7, 11, 25].map((extra) => (
            <option key={extra} value={extra}>
              Every week, {extra + 1} times
            </option>
          ))}
        </Select>
        <Input
          label="Places (optional)"
          type="number"
          min={1}
          max={100000}
          placeholder="No limit"
          value={capacity}
          onChange={(event) => setCapacity(event.target.value)}
        />
        <Textarea
          label="Description (optional)"
          hint="What people should know or prepare."
          maxLength={2000}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />

        {error && (
          <p role="alert" className="text-small text-error">
            {error}
          </p>
        )}
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? "Saving…" : "Add to the schedule"}
        </Button>
      </form>
    </Card>
  );
}
