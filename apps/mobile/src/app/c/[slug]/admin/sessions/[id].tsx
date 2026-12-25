import {
  MEMBER_ENTRY,
  memberEntryOf,
  type AttendanceRecord,
  type CsvCell,
  type Session,
} from "@emmaus/shared";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { confirm } from "@/components/dialog";
import { CheckRow, Select } from "@/components/form";
import { ShareTableButton } from "@/components/share-table-button";
import { Badge, Body, Button, Card, TextLink } from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import {
  useAttendance,
  useMarkAttendance,
  useRegistrants,
  useSessionAction,
  useShareLink,
  useUpdateSession,
  type SessionAction,
} from "@/features/manage/api";
import {
  DayAndTime,
  formatDuration,
  Line,
  Loaded,
  ManagePage,
  Problem,
  Section,
} from "@/features/manage/parts";
import { QuestionBox } from "@/features/questions/question-box";
import { SessionQuizzes } from "@/features/quiz/quiz-setup";
import {
  formatTime,
  formatWhen,
  KIND_LABELS,
  MEMBER_ENTRY_OPTIONS,
  useSession,
} from "@/features/sessions/api";

const STATUS = { scheduled: "Scheduled", live: "Live", ended: "Ended", cancelled: "Cancelled" };

/** A leader's page for one session: open the room, share it, change it, see who came. */
export default function ManageSession() {
  const slug = useChurchSlug();
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const session = useSession(slug, id);
  const s = session.data;
  const about = s ? [KIND_LABELS[s.kind], formatWhen(s.startsAt), s.passage] : [];
  return (
    <ManagePage
      title={s?.title ?? "Session"}
      intro={about.filter(Boolean).join(" · ")}
      minimum="leader"
      refreshing={session.isRefetching}
      onRefresh={() => void session.refetch()}
    >
      {() => (
        <Loaded query={session}>
          {(data) => (
            <>
              <Badge
                tone={data.status === "live" ? "live" : "neutral"}
                label={STATUS[data.status]}
              />
              <Actions session={data} slug={slug} />
              {data.status === "scheduled" ? (
                <Reschedule key={data.startsAt} session={data} />
              ) : null}
              {data.status !== "cancelled" ? (
                <>
                  <Coming sessionId={id} />
                  <Attendance sessionId={id} />
                  <SessionQuizzes sessionId={id} />
                  <Section title="Questions for the study">
                    <QuestionBox sessionId={id} isLeader />
                  </Section>
                </>
              ) : null}
            </>
          )}
        </Loaded>
      )}
    </ManagePage>
  );
}

function Actions({ session, slug }: { session: Session; slug: string }) {
  const { id, status } = session;
  const act = useSessionAction(id);
  const share = useShareLink(id);
  const update = useUpdateSession(id);
  const live = status === "live";
  const open = live || status === "scheduled";
  const leave = () => router.back();
  const run = (action: SessionAction, after?: () => void) =>
    act.mutate(action, { onSuccess: after });

  return (
    <Card>
      {session.description ? <Body>{session.description}</Body> : null}
      {open ? (
        <>
          <Button
            label={live ? "Join the live session" : "Start the session"}
            onPress={() => router.push({ pathname: "/c/[slug]/room/[id]", params: { slug, id } })}
          />
          <Button
            label="Share link"
            variant="secondary"
            busy={share.isPending}
            onPress={() =>
              share.mutate(undefined, {
                onSuccess: ({ url }) => {
                  const message = `${session.title}, ${formatWhen(session.startsAt)}\n${url}`;
                  // Closing the share sheet without sending is not an error.
                  void Share.share({ message }).catch(() => undefined);
                },
              })
            }
          />
          <Select
            label="Who can come straight in?"
            hint={MEMBER_ENTRY[memberEntryOf(session.membersWait)].help}
            value={memberEntryOf(session.membersWait)}
            disabled={update.isPending}
            onChange={(value) => update.mutate({ membersWait: value === "wait" })}
            options={MEMBER_ENTRY_OPTIONS}
          />
          <CheckRow
            label="Let guests join without an account"
            description={
              "People who are not members can join from the share link with their name and " +
              "email. You let them in from the waiting room."
            }
            checked={session.allowGuests}
            disabled={update.isPending}
            onChange={(allowGuests) => update.mutate({ allowGuests })}
          />
        </>
      ) : null}

      <View style={styles.actions}>
        {live ? (
          <Button
            label="End session"
            size="sm"
            variant="secondary"
            disabled={act.isPending}
            onPress={() =>
              confirm({
                title: "End this session for everyone?",
                body: "Everyone leaves the room.",
                yes: "End session",
                danger: true,
                onYes: () => run("end"),
              })
            }
          />
        ) : null}
        {open ? (
          <Button
            label="Mark complete"
            size="sm"
            variant="secondary"
            disabled={act.isPending}
            onPress={() =>
              confirm({
                title: "Mark this session as complete?",
                body: live
                  ? "Everyone in the room is done, and it leaves the schedule."
                  : "It leaves the schedule and its reminders are not sent.",
                yes: "Mark complete",
                no: "Not yet",
                onYes: () => run("complete", leave),
              })
            }
          />
        ) : null}
        {status === "scheduled" ? (
          <Button
            label="Cancel session"
            size="sm"
            variant="secondary"
            disabled={act.isPending}
            onPress={() =>
              confirm({
                title: "Cancel this session?",
                body: "Members will no longer see it. People with a reminder are told.",
                yes: "Cancel session",
                no: "Keep it",
                danger: true,
                onYes: () => run("cancel", leave),
              })
            }
          />
        ) : null}
        {status === "scheduled" && session.recurrenceId ? (
          <Button
            label="Cancel this and later weeks"
            size="sm"
            variant="secondary"
            disabled={act.isPending}
            onPress={() =>
              confirm({
                title: "Cancel this and every later session in the series?",
                body: "Members will no longer see them.",
                yes: "Cancel the series",
                no: "Keep them",
                danger: true,
                onYes: () => run("cancel-series", leave),
              })
            }
          />
        ) : null}
        {!live ? (
          <Button
            label="Delete"
            size="sm"
            variant="ghost"
            disabled={act.isPending}
            onPress={() =>
              confirm({
                title: "Delete this session for good?",
                body:
                  "Its registrations, reminders and quizzes go too. People with a reminder " +
                  "are told. This cannot be undone.",
                yes: "Delete session",
                no: "Keep it",
                danger: true,
                onYes: () => run("delete", leave),
              })
            }
          />
        ) : null}
      </View>
      <Problem errors={[act.error, share.error, update.error]} />
    </Card>
  );
}

/** Move a planned session. Members' reminders move with it. */
function Reschedule({ session }: { session: Session }) {
  const update = useUpdateSession(session.id);
  const [when, setWhen] = useState(() => new Date(session.startsAt));
  const same = when.getTime() === new Date(session.startsAt).getTime();
  return (
    <Section title="Move it">
      <Card>
        <DayAndTime value={when} onChange={setWhen} />
        <Problem errors={[update.error]} />
        <Button
          label="Save new time"
          variant="secondary"
          disabled={same}
          busy={update.isPending}
          onPress={() => update.mutate({ startsAt: when.toISOString() })}
        />
        <Body muted>Members' reminders move with it.</Body>
      </Card>
    </Section>
  );
}

function Coming({ sessionId }: { sessionId: string }) {
  const registrants = useRegistrants(sessionId);
  return (
    <Section title="Who is coming">
      <Loaded query={registrants}>
        {(people) =>
          people.length ? (
            <Card style={styles.list}>
              {people.map((person, i) => (
                <Line
                  key={person.profileId}
                  title={person.displayName}
                  detail={`Said yes ${formatWhen(person.registeredAt)}`}
                  last={i === people.length - 1}
                />
              ))}
            </Card>
          ) : (
            <Body muted>Nobody has said they are coming yet.</Body>
          )
        }
      </Loaded>
    </Section>
  );
}

function describe(record: AttendanceRecord): string {
  if (record.source === "manual") return "Marked present by a leader";
  const parts = [`Joined ${formatTime(record.joinedAt)}`];
  if (record.durationSeconds > 0) parts.push(formatDuration(record.durationSeconds));
  if (record.visits > 1) parts.push(`came in ${record.visits} times`);
  if (!record.hereNow && record.leftAt) parts.push(`left ${formatTime(record.leftAt)}`);
  if (record.isGuest && record.email) parts.unshift(record.email);
  return parts.join(" · ");
}

// The same columns as the website's download.
const ATTENDANCE_HEADER = [
  "Name",
  "Type",
  "Email",
  "Status",
  "Joined",
  "Left",
  "Minutes in the room",
  "Visits",
];

function attendanceRows(
  present: AttendanceRecord[],
  absent: { displayName: string }[],
): CsvCell[][] {
  const when = (iso: string) => new Date(iso).toLocaleString();
  return [
    ...present.map((record) => [
      record.displayName,
      record.isGuest ? "Guest" : "Member",
      record.email ?? "",
      record.source === "manual" ? "Marked present" : "Came",
      record.source === "manual" ? "" : when(record.joinedAt),
      record.leftAt ? when(record.leftAt) : "",
      Math.round(record.durationSeconds / 60),
      record.visits,
    ]),
    ...absent.map((person) => [person.displayName, "Member", "", "Did not come", "", "", 0, 0]),
  ];
}

/** Who came. The live room records people itself; leaders add those there in person. */
function Attendance({ sessionId }: { sessionId: string }) {
  const attendance = useAttendance(sessionId);
  const mark = useMarkAttendance(sessionId);
  const [choice, setChoice] = useState("");
  const [showAbsent, setShowAbsent] = useState(false);

  const remove = (record: AttendanceRecord) =>
    confirm({
      title: `Take ${record.displayName} off the attendance?`,
      yes: "Remove",
      danger: true,
      onYes: () => mark.mutate({ profileId: record.profileId, present: false }),
    });

  return (
    <Section title="Attendance">
      <Loaded query={attendance}>
        {({ present, absent, expected }) => {
          const members = present.filter((record) => !record.isGuest).length;
          const guests = present.length - members;
          return (
            <>
              <Body muted>
                {present.length
                  ? `${members} of ${expected} members` +
                    (guests ? ` · ${guests} guest${guests === 1 ? "" : "s"}` : "")
                  : "Nobody has been recorded yet."}
              </Body>
              {present.length ? (
                <Card style={styles.list}>
                  {present.map((record, i) => (
                    <Line
                      key={record.profileId}
                      title={record.isGuest ? `${record.displayName} (guest)` : record.displayName}
                      detail={describe(record)}
                      last={i === present.length - 1}
                    >
                      {record.hereNow ? <Badge label="In the room" tone="live" /> : null}
                      {!record.isGuest ? (
                        <Button
                          label="Remove"
                          size="sm"
                          variant="ghost"
                          accessibilityHint={`Takes ${record.displayName} off the attendance`}
                          disabled={mark.isPending}
                          onPress={() => remove(record)}
                        />
                      ) : null}
                    </Line>
                  ))}
                </Card>
              ) : null}
              {absent.length ? (
                <Card>
                  <TextLink
                    label={`${showAbsent ? "Hide" : "Show"} who did not come (${absent.length})`}
                    onPress={() => setShowAbsent(!showAbsent)}
                  />
                  {showAbsent ? (
                    <Body muted>{absent.map((person) => person.displayName).join(", ")}</Body>
                  ) : null}
                  <Select
                    label="Someone was there in person"
                    placeholder="Choose a member…"
                    value={choice}
                    onChange={setChoice}
                    options={absent.map((person) => ({
                      value: person.profileId,
                      label: person.displayName,
                    }))}
                  />
                  <Button
                    label="Mark present"
                    size="sm"
                    disabled={!choice}
                    busy={mark.isPending}
                    onPress={() =>
                      mark.mutate(
                        { profileId: choice, present: true },
                        { onSuccess: () => setChoice("") },
                      )
                    }
                  />
                </Card>
              ) : null}
              <Problem errors={[mark.error]} />
              {present.length || absent.length ? (
                <ShareTableButton
                  name="attendance-session"
                  header={ATTENDANCE_HEADER}
                  rows={() => attendanceRows(present, absent)}
                />
              ) : null}
            </>
          );
        }}
      </Loaded>
    </Section>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  list: { gap: 0, paddingVertical: 4 },
});
