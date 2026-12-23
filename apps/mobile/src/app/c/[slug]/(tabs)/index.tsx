import type { OrganizationView, Session } from "@emmaus/shared";
import { router, type Href } from "expo-router";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { BellOff } from "lucide-react-native";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  Body,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Message,
  PageTitle,
  Screen,
  SectionTitle,
} from "@/components/ui";
import { useChurchView, useMe } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { useRecordings } from "@/features/recordings/api";
import { RecordingRow } from "@/features/recordings/recording-row";
import {
  formatWhen,
  useDeleteReminder,
  useMyReminders,
  useSessions,
} from "@/features/sessions/api";
import { SessionRow } from "@/features/sessions/session-row";
import { errorMessage } from "@/lib/api-client";
import { env } from "@/lib/env";
import { fonts, useTheme } from "@/lib/theme";

/** A church's home: a welcome, what is live or next, reminders, recordings
 * and the church's details.
 * Everything comes from the API; nothing is invented to fill space. */
export default function ChurchHome() {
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
  const open = sessions.data?.filter((s) => s.status === "live" || s.status === "scheduled") ?? [];
  // What is live now comes first, then the soonest.
  const upcoming = [
    ...open.filter((s) => s.status === "live"),
    ...open.filter((s) => s.status !== "live"),
  ].slice(0, 3);
  const latest = recordings.data?.filter((r) => r.status === "ready").slice(0, 3) ?? [];
  const leads = church.data.myRole !== "member";

  return (
    <Screen refreshing={church.isRefetching} onRefresh={refresh}>
      <PageTitle
        eyebrow={firstName ? `Welcome, ${firstName}` : undefined}
        title={church.data.name}
        intro={church.data.welcomeMessage ?? church.data.tagline ?? "Walk the Word together."}
      />

      <Section
        title="Coming up"
        action={{
          label: "Full schedule",
          href: { pathname: "/c/[slug]/schedule", params: { slug } },
        }}
      >
        {sessions.isPending ? (
          <LoadingState label="Loading sessions…" />
        ) : sessions.isError ? (
          <ErrorState
            message={errorMessage(sessions.error)}
            onRetry={() => void sessions.refetch()}
          />
        ) : upcoming.length ? (
          upcoming.map((s) => <SessionRow key={s.id} slug={slug} session={s} />)
        ) : (
          <EmptyState
            title="Nothing planned yet"
            message="When your church plans a study, prayer or service, it shows here."
          />
        )}
      </Section>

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

      {leads ? (
        <Section title={`Manage ${church.data.name}`}>
          <Card>
            <Body muted>Plan sessions, approve members and change settings on the website.</Body>
            <Button
              label="Open church admin"
              variant="secondary"
              onPress={() =>
                void WebBrowser.openBrowserAsync(
                  `${env.webUrl}/c/${encodeURIComponent(slug)}/admin`,
                )
              }
            />
          </Card>
        </Section>
      ) : null}
    </Screen>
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
  section: { gap: 12 },
  strong: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 24 },
  aboutRow: { flexDirection: "row", gap: 12 },
  aboutLabel: { width: 110, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  aboutValue: { flex: 1, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  aboutRows: { gap: 10 },
  reminder: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  reminderText: { flex: 1, minWidth: 0 },
});
