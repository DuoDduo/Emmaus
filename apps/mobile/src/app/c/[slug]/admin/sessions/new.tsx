import {
  MEMBER_ENTRY,
  memberEntryOf,
  MIC_POLICIES,
  SESSION_KINDS,
  type MicPolicy,
  type SessionKind,
} from "@emmaus/shared";
import { router } from "expo-router";
import { useState } from "react";
import { CheckRow, Select } from "@/components/form";
import { Button, Card, Message, TextField } from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import { useCreateSession } from "@/features/manage/api";
import { DayAndTime, ManagePage } from "@/features/manage/parts";
import { KIND_LABELS, MEMBER_ENTRY_OPTIONS, MIC_LABELS } from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";

const REPEATS = [
  { value: "0", label: "Does not repeat" },
  ...[3, 7, 11, 25].map((extra) => ({
    value: String(extra),
    label: `Every week, ${extra + 1} times`,
  })),
];

/** The next full hour, as a sensible starting point. */
function nextHour(): Date {
  const date = new Date();
  date.setHours(date.getHours() + 1, 0, 0, 0);
  return date;
}

/** Leaders plan a session: the same choices as on the website. */
export default function NewSession() {
  const slug = useChurchSlug();
  const create = useCreateSession();
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<SessionKind>("study");
  const [micPolicy, setMicPolicy] = useState<MicPolicy>("open");
  const [membersWait, setMembersWait] = useState(false);
  const [allowGuests, setAllowGuests] = useState(false);
  const [startsAt, setStartsAt] = useState(nextHour);
  const [passage, setPassage] = useState("");
  const [repeat, setRepeat] = useState("0");
  const [capacity, setCapacity] = useState("");
  const [description, setDescription] = useState("");
  const [problem, setProblem] = useState<string>();

  function submit() {
    if (title.trim().length < 3) {
      setProblem("Give the session a title (at least 3 letters).");
      return;
    }
    if (startsAt.getTime() < Date.now()) {
      setProblem("Choose a day and time that has not passed.");
      return;
    }
    setProblem(undefined);
    const places = Number(capacity);
    create.mutate(
      {
        title: title.trim(),
        kind,
        groupId: null,
        startsAt: startsAt.toISOString(),
        passage: passage.trim() || undefined,
        waitingRoom: true,
        membersWait,
        micPolicy,
        allowGuests,
        repeatWeekly: Number(repeat),
        ...(places > 0 ? { capacity: places } : {}),
        ...(description.trim() ? { description: description.trim() } : {}),
      },
      {
        onSuccess: (session) =>
          router.replace({
            pathname: "/c/[slug]/admin/sessions/[id]",
            params: { slug, id: session.id },
          }),
      },
    );
  }

  return (
    <ManagePage
      title="Plan a session"
      intro="It goes on the schedule for every member."
      minimum="leader"
    >
      {() => (
        <Card>
          <TextField
            label="Title"
            input={{
              value: title,
              onChangeText: setTitle,
              maxLength: 120,
              placeholder: "Friday Bible study",
            }}
          />
          <Select
            label="Kind of session"
            value={kind}
            onChange={setKind}
            options={SESSION_KINDS.map((value) => ({ value, label: KIND_LABELS[value] }))}
          />
          {kind !== "livestream" ? (
            <Select
              label="Microphones"
              hint={MIC_LABELS[micPolicy].help}
              value={micPolicy}
              onChange={setMicPolicy}
              options={MIC_POLICIES.map((value) => ({ value, label: MIC_LABELS[value].label }))}
            />
          ) : null}
          <DayAndTime value={startsAt} onChange={setStartsAt} />
          <Select label="Repeats" value={repeat} onChange={setRepeat} options={REPEATS} />
          <TextField
            label="Passage (optional)"
            input={{
              value: passage,
              onChangeText: setPassage,
              maxLength: 60,
              placeholder: "Luke 24:13-35",
            }}
          />
          <TextField
            label="Places (optional)"
            input={{
              value: capacity,
              onChangeText: (text) => setCapacity(text.replace(/\D/g, "")),
              keyboardType: "number-pad",
              maxLength: 6,
              placeholder: "No limit",
            }}
          />
          <TextField
            label="Description (optional)"
            hint="What people should know or prepare."
            input={{
              value: description,
              onChangeText: setDescription,
              multiline: true,
              maxLength: 2000,
            }}
          />
          <Select
            label="Who can come straight in?"
            hint={MEMBER_ENTRY[memberEntryOf(membersWait)].help}
            value={memberEntryOf(membersWait)}
            onChange={(value) => setMembersWait(value === "wait")}
            options={MEMBER_ENTRY_OPTIONS}
          />
          <CheckRow
            label="Let guests join without an account"
            description={
              "People who are not members can join from the share link with just their name " +
              "and email. You still let them in from the waiting room."
            }
            checked={allowGuests}
            onChange={setAllowGuests}
          />
          <Message text={problem ?? (create.isError ? errorMessage(create.error) : undefined)} />
          <Button label="Add to the schedule" busy={create.isPending} onPress={submit} />
        </Card>
      )}
    </ManagePage>
  );
}
