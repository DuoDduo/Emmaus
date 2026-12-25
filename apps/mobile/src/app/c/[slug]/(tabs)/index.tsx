import type { OrganizationView, Session } from "@emmaus/shared";
import { router, useFocusEffect, type Href } from "expo-router";
import * as Linking from "expo-linking";
import { BellOff, BookOpen, LayoutDashboard, Users } from "lucide-react-native";
import { useCallback, useState, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ChurchMark } from "@/components/church-mark";
import { LinkRow, LinkRows } from "@/components/link-row";
import {
  Body,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Message,
  Screen,
  SectionTitle,
  Title,
} from "@/components/ui";
import { lastPassage } from "@/features/bible/last-read";
import { useChurchView, useMe, useMembers } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { NextUp, SessionLine } from "@/features/church/next-up";
import { WaitingToJoin } from "@/features/manage/waiting-to-join";
import { useRecordings } from "@/features/recordings/api";
import { RecordingRow } from "@/features/recordings/recording-row";
import {
  formatWhen,
  upcomingOf,
  useDeleteReminder,
  useMyReminders,
  useSessions,
} from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";
import { fonts, useTheme } from "@/lib/theme";

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
};

/** A church's home: who you are and where, the one session that matters now, what comes
 * after it, then everything else this church has for you.
 * Everything comes from the API; nothing is invented to fill space. */
export default function ChurchHome() {
  const t = useTheme();
  const slug = useChurchSlug();
  const me = useMe();
  const church = useChurchView(slug);
  const sessions = useSessions(slug);
  const recordings = useRecordings(slug);

  const refresh = () => {
    void church.refetch();
    void sessions.refetch();
    void recordings.refetch();
  };

  if (church.isPending) {
    return (
      <Screen>
        <LoadingState />
      </Screen>
    );
  }
  if (church.isError) {
    return (
      <Screen>
        <ErrorState message={errorMessage(church.error)} onRetry={refresh} />
      </Screen>
    );
  }

  const firstName = me.data?.displayName.split(" ")[0];
  const [next, ...rest] = upcomingOf(sessions.data);
  const later = rest.slice(0, 3);
  const latest = recordings.data?.filter((r) => r.status === "ready").slice(0, 3) ?? [];
  const leads = church.data.myRole !== "member";
  const words = church.data.welcomeMessage ?? church.data.tagline;
  const schedule: Href = { pathname: "/c/[slug]/schedule", params: { slug } };

  return (
    <Screen refreshing={church.isRefetching} onRefresh={refresh}>
      <View style={styles.welcome}>
        <View style={styles.identity}>
          <ChurchMark church={church.data} size={64} />
          <View style={styles.names}>
            <Text style={[styles.greeting, { color: t.text2 }]}>
              {firstName ? `${greeting()}, ${firstName}` : greeting()}
            </Text>
            <Title>{church.data.name}</Title>
          </View>
        </View>
        {words ? <Body muted>{words}</Body> : null}
      </View>

      <WaitingToJoin />

      {sessions.isPending ? (
        <LoadingState label="Loading sessions…" />
      ) : sessions.isError ? (
        <ErrorState
          message={errorMessage(sessions.error)}
          onRetry={() => void sessions.refetch()}
        />
      ) : next ? (
        <NextUp slug={slug} session={next} />
      ) : (
        <EmptyState
          title="Nothing planned yet"
          message={
            leads
              ? "Plan the first study, voice room or service, and everyone sees it here."
              : "When your church plans a study, prayer or service, it shows here."
          }
        >
          {leads ? (
            <Button
              label="Plan a session"
              onPress={() => router.push(`/c/${slug}/admin/sessions/new` as Href)}
            />
          ) : null}
        </EmptyState>
      )}

      {later.length ? (
        <Section title="After that" action={{ label: "Full schedule", href: schedule }}>
          <Card style={styles.lines}>
            {later.map((s, i) => (
              <SessionLine key={s.id} slug={slug} session={s} last={i === later.length - 1} />
            ))}
          </Card>
        </Section>
      ) : null}

      <Places slug={slug} leads={leads} />

      <Reminders slug={slug} sessions={sessions.data} />

      {latest.length ? (
        <Section
          title="Recently recorded"
          action={{ label: "Library", href: { pathname: "/c/[slug]/library", params: { slug } } }}
        >
          {latest.map((r) => (
            <RecordingRow key={r.id} slug={slug} recording={r} />
          ))}
        </Section>
      ) : null}

      <About church={church.data} />
    </Screen>
  );
}

/** The rest of the church, with where this person left off. */
function Places({ slug, leads }: { slug: string; leads: boolean }) {
  const people = useMembers(slug).data?.length;
  const [reading, setReading] = useState(lastPassage);
  // They may have read on in the Bible tab since.
  useFocusEffect(useCallback(() => setReading(lastPassage()), []));
  return (
    <LinkRows>
      <LinkRow
        icon={BookOpen}
        label="Read the Bible"
        hint={`Open at ${reading}`}
        onPress={() => router.navigate({ pathname: "/c/[slug]/bible", params: { slug } })}
      />
      <LinkRow
        icon={Users}
        label="People"
        hint={people ? `${people} in this church` : "Who is in this church"}
        onPress={() => router.navigate({ pathname: "/c/[slug]/people", params: { slug } })}
        last={!leads}
      />
      {leads ? (
        <LinkRow
          icon={LayoutDashboard}
          label="Manage"
          hint="Plan sessions, approve members, change settings"
          onPress={() => router.navigate({ pathname: "/c/[slug]/manage", params: { slug } })}
          last
        />
      ) : null}
    </LinkRows>
  );
}

/** Your upcoming email reminders. Hidden when there are none. */
function Reminders({ slug, sessions }: { slug: string; sessions?: Session[] }) {
  const t = useTheme();
  const reminders = useMyReminders(slug);
  const remove = useDeleteReminder(slug);
  if (!reminders.data?.length) return null;
  return (
    <Section title="Your reminders">
      {reminders.data.map((reminder) => (
        <Card key={reminder.id} style={styles.reminder}>
          <View style={styles.reminderText}>
            <Text style={[styles.strong, { color: t.text }]}>
              {sessions?.find((s) => s.id === reminder.sessionId)?.title ?? "A session"}
            </Text>
            <Body muted>Email at {formatWhen(reminder.remindAt)}</Body>
          </View>
          <Button
            label="Remove"
            icon={BellOff}
            size="sm"
            variant="ghost"
            onPress={() => remove.mutate(reminder.id)}
          />
        </Card>
      ))}
      <Message text={remove.isError ? errorMessage(remove.error) : undefined} />
    </Section>
  );
}

/** What the church is, where it meets and how to reach it. Hidden until it is filled in. */
function About({ church }: { church: OrganizationView }) {
  const t = useTheme();
  const where = [church.address, church.city, church.country].filter(Boolean).join(", ");
  const rows: { label: string; value: string; url?: string }[] = [];
  if (church.denomination) rows.push({ label: "Denomination", value: church.denomination });
  if (where) rows.push({ label: "Where we meet", value: where });
  if (church.phone) {
    rows.push({ label: "Phone", value: church.phone, url: `tel:${church.phone}` });
  }
  if (church.contactEmail) {
    rows.push({
      label: "Email",
      value: church.contactEmail,
      url: `mailto:${church.contactEmail}`,
    });
  }
  if (church.websiteUrl?.startsWith("https://")) {
    rows.push({
      label: "Website",
      value: church.websiteUrl.replace(/^https:\/\//, ""),
      url: church.websiteUrl,
    });
  }
  if (!church.description && rows.length === 0) return null;

  return (
    <Section title={`About ${church.name}`}>
      <Card>
        {church.description ? <Body>{church.description}</Body> : null}
        {rows.length ? (
          <View style={styles.aboutRows}>
            {rows.map((row) => (
              <View key={row.label} style={styles.aboutRow}>
                <Text style={[styles.aboutLabel, { color: t.text2 }]}>{row.label}</Text>
                <Text
                  accessibilityRole={row.url ? "link" : undefined}
                  onPress={
                    row.url
                      ? () => void Linking.openURL(row.url!).catch(() => undefined)
                      : undefined
                  }
                  style={[styles.aboutValue, { color: row.url ? t.link : t.text }]}
                >
                  {row.value}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: { label: string; href: Href };
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <SectionTitle
        title={title}
        action={
          action ? { label: action.label, onPress: () => router.push(action.href) } : undefined
        }
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  welcome: { gap: 14 },
  identity: { flexDirection: "row", alignItems: "center", gap: 16 },
  names: { flex: 1, minWidth: 0 },
  greeting: { fontFamily: fonts.uiMedium, fontSize: 15, lineHeight: 21 },
  lines: { padding: 0, gap: 0, overflow: "hidden" },
  section: { gap: 12 },
  strong: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 24 },
  aboutRow: { flexDirection: "row", gap: 12 },
  aboutLabel: { width: 110, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  aboutValue: { flex: 1, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  aboutRows: { gap: 10 },
  reminder: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  reminderText: { flex: 1, minWidth: 0 },
});
