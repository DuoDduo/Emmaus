import type { PersonAttendance } from "@emmaus/shared";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Select } from "@/components/form";
import { ShareTableButton } from "@/components/share-table-button";
import { Badge, Body, Button, Card, Segmented } from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import {
  useAttendanceReport,
  usePeopleAttendance,
  usePersonAttendance,
  type Period,
} from "@/features/manage/api";
import { formatDay, formatDuration, Line, Loaded, ManagePage } from "@/features/manage/parts";
import { formatTime } from "@/features/sessions/api";
import { fonts, useTheme } from "@/lib/theme";

const RANGES = [
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 3 months" },
  { value: "365", label: "Last 12 months" },
];

type Filter = "all" | "missing" | "never";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Everyone" },
  { value: "missing", label: "Missed 3 or more in a row" },
  { value: "never", label: "Did not come at all" },
];

// The same columns as the website's download.
const PEOPLE_HEADER = [
  "Name",
  "Role",
  "Came",
  "Expected",
  "Rate %",
  "Missed in a row",
  "Last came",
  "Minutes",
];

/** Someone who has been away for a while: worth a call. */
const AWAY = 3;

function matches(person: PersonAttendance, filter: Filter): boolean {
  if (filter === "missing") return person.missedInARow >= AWAY;
  if (filter === "never") return person.expected > 0 && person.attended === 0;
  return true;
}

/** Attendance over a period, from real records: nothing is estimated. */
export default function Reports() {
  const [days, setDays] = useState("30");
  const [tab, setTab] = useState<"people" | "sessions" | "guests">("people");
  // Rounded to the hour so the same period is not fetched again on every render.
  const period = useMemo(() => {
    const end = new Date();
    end.setHours(end.getHours() + 1, 0, 0, 0);
    const start = new Date(end.getTime() - Number(days) * 24 * 60 * 60 * 1000);
    return { since: start.toISOString(), until: end.toISOString() };
  }, [days]);

  return (
    <ManagePage title="Attendance" intro="Who came, over time." minimum="pastor">
      {() => (
        <>
          <Select label="Period" value={days} onChange={setDays} options={RANGES} />
          <Numbers period={period} />
          <Segmented
            value={tab}
            onChange={setTab}
            options={[
              { value: "people", label: "People" },
              { value: "sessions", label: "Sessions" },
              { value: "guests", label: "Guests" },
            ]}
          />
          {tab === "people" ? <People period={period} days={days} /> : null}
          {tab === "sessions" ? <Sessions period={period} /> : null}
          {tab === "guests" ? <Guests period={period} /> : null}
        </>
      )}
    </ManagePage>
  );
}

function Numbers({ period }: { period: Period }) {
  const t = useTheme();
  const report = useAttendanceReport(period);
  const held = usePeopleAttendance(period).data?.heldSessions;
  return (
    <Loaded query={report}>
      {(data) => (
        <View style={styles.numbers}>
          {[
            { label: "Sessions held", value: held ?? data.sessions.length },
            { label: "Attendances", value: data.totalAttendances },
            {
              label: `Different people, of ${data.activeMembers} active members`,
              value: data.uniqueAttendees,
            },
            { label: "Guest visits", value: data.guestVisits },
          ].map(({ label, value }) => (
            <Card key={label} style={styles.number}>
              <Text style={[styles.value, { color: t.text }]}>{value}</Text>
              <Text style={[styles.small, { color: t.text2 }]}>{label}</Text>
            </Card>
          ))}
        </View>
      )}
    </Loaded>
  );
}

function People({ period, days }: { period: Period; days: string }) {
  const people = usePeopleAttendance(period);
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string>();
  return (
    <>
      <Select label="Show" value={filter} onChange={setFilter} options={FILTERS} />
      <Loaded query={people}>
        {(data) => {
          const shown = data.members.filter((person) => matches(person, filter));
          if (!shown.length) return <Body muted>Nobody matches this view.</Body>;
          return (
            <>
              <ShareTableButton
                name={`attendance-people-${days}-days`}
                header={PEOPLE_HEADER}
                rows={() =>
                  shown.map((person) => [
                    person.displayName,
                    person.role,
                    person.attended,
                    person.expected,
                    person.rate,
                    person.missedInARow,
                    person.lastAttendedAt ? formatDay(person.lastAttendedAt) : "",
                    person.minutes,
                  ])
                }
              />
              <Card style={styles.list}>
                {shown.map((person, i) => {
                  const rate = person.expected ? ` (${person.rate}%)` : "";
                  const last = person.lastAttendedAt
                    ? `last came ${formatDay(person.lastAttendedAt)}`
                    : "not in this period";
                  return (
                    <Line
                      key={person.profileId}
                      title={person.displayName}
                      detail={`Came ${person.attended} of ${person.expected}${rate} · ${last}`}
                      last={i === shown.length - 1}
                    >
                      {person.missedInARow >= AWAY ? (
                        <Badge tone="warning" label={`Missed ${person.missedInARow} in a row`} />
                      ) : null}
                      <Button
                        label={open === person.profileId ? "Close" : "Details"}
                        size="sm"
                        variant="ghost"
                        accessibilityHint={person.displayName}
                        onPress={() =>
                          setOpen(open === person.profileId ? undefined : person.profileId)
                        }
                      />
                      {open === person.profileId ? (
                        <History profileId={person.profileId} period={period} />
                      ) : null}
                    </Line>
                  );
                })}
              </Card>
            </>
          );
        }}
      </Loaded>
      <Body muted>
        Each person is counted against the sessions held for them: church-wide ones and their
        groups' ones, from the day they joined.
      </Body>
    </>
  );
}

function History({ profileId, period }: { profileId: string; period: Period }) {
  const history = usePersonAttendance(profileId, period);
  return (
    <View style={styles.history}>
      <Loaded query={history}>
        {({ sessions }) =>
          sessions.length ? (
            <>
              {sessions.map((entry, i) => (
                <Line
                  key={entry.sessionId}
                  title={`${entry.title} · ${formatDay(entry.startsAt)}`}
                  detail={
                    !entry.attended
                      ? "Did not come"
                      : entry.source === "manual"
                        ? "Marked present"
                        : `Came at ${formatTime(entry.joinedAt ?? entry.startsAt)}` +
                          (entry.durationSeconds
                            ? ` · ${formatDuration(entry.durationSeconds)}`
                            : "")
                  }
                  last={i === sessions.length - 1}
                />
              ))}
            </>
          ) : (
            <Body muted>No sessions were held for them in this period.</Body>
          )
        }
      </Loaded>
    </View>
  );
}

function Sessions({ period }: { period: Period }) {
  const slug = useChurchSlug();
  const report = useAttendanceReport(period);
  return (
    <Loaded query={report}>
      {({ sessions }) =>
        sessions.length ? (
          <>
            <ShareTableButton
              name="attendance-sessions"
              header={["Session", "Date", "Status", "People"]}
              rows={() =>
                sessions.map((session) => [
                  session.title,
                  formatDay(session.startsAt),
                  session.status,
                  session.attendees,
                ])
              }
            />
            <Card style={styles.list}>
              {sessions.map((session, i) => (
                <Line
                  key={session.sessionId}
                  title={session.title}
                  detail={`${formatDay(session.startsAt)} · ${session.attendees} people`}
                  last={i === sessions.length - 1}
                >
                  {/* The only way back to a session that has ended. */}
                  <Button
                    label="Open"
                    size="sm"
                    variant="ghost"
                    accessibilityHint={session.title}
                    onPress={() =>
                      router.push({
                        pathname: "/c/[slug]/admin/sessions/[id]",
                        params: { slug, id: session.sessionId },
                      })
                    }
                  />
                </Line>
              ))}
            </Card>
            <Body muted>People counts include guests.</Body>
          </>
        ) : (
          <Body muted>No sessions in this period.</Body>
        )
      }
    </Loaded>
  );
}

function Guests({ period }: { period: Period }) {
  const people = usePeopleAttendance(period);
  return (
    <>
      <Body muted>
        People who joined with a name and email, without an account. They can create an account to
        become members.
      </Body>
      <Loaded query={people}>
        {({ guests }) =>
          guests.length ? (
            <>
              <ShareTableButton
                name="attendance-guests"
                header={["Name", "Email", "Visits", "Last visit", "Sessions"]}
                rows={() =>
                  guests.map((guest) => [
                    guest.displayName,
                    guest.email,
                    guest.visits,
                    formatDay(guest.lastVisitAt),
                    guest.sessions.join("; "),
                  ])
                }
              />
              <Card style={styles.list}>
                {guests.map((guest, i) => (
                  <Line
                    key={guest.email}
                    title={guest.displayName}
                    detail={`${guest.email} · ${guest.visits} visit${
                      guest.visits === 1 ? "" : "s"
                    } · last ${formatDay(guest.lastVisitAt)}`}
                    last={i === guests.length - 1}
                  />
                ))}
              </Card>
            </>
          ) : (
            <Body muted>No guests came in this period.</Body>
          )
        }
      </Loaded>
    </>
  );
}

const styles = StyleSheet.create({
  numbers: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  number: { flexBasis: "45%", flexGrow: 1, gap: 2, padding: 16 },
  value: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32 },
  small: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  list: { gap: 0, paddingVertical: 4 },
  history: { width: "100%" },
});
