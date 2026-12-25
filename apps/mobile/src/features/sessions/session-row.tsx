import type { Session } from "@emmaus/shared";
import { router } from "expo-router";
import { Bell, BellRing, CalendarPlus } from "lucide-react-native";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { Badge, Button, Card, Message } from "@/components/ui";
import { useChurchView } from "@/features/church/api";
import {
  canJoinNow,
  formatTime,
  formatWhen,
  googleCalendarLink,
  KIND_LABELS,
  useCreateReminder,
  useMyReminders,
  useRegistration,
  useSetRegistration,
} from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";
import { fonts, radius, useTheme } from "@/lib/theme";

/** One session in a list: a calendar leaf, what it is, and what you can do about it. The
 * same rules as the website's card. Tapping the words opens the session. */
export function SessionRow({ slug, session }: { slug: string; session: Session }) {
  const t = useTheme();
  const live = session.status === "live";
  const start = new Date(session.startsAt);
  const open = () =>
    router.push({ pathname: "/c/[slug]/sessions/[id]", params: { slug, id: session.id } });

  return (
    <Card style={live && { borderColor: t.action }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          `${session.title}, ${KIND_LABELS[session.kind]}, ` +
          (live ? "live now" : formatWhen(session.startsAt))
        }
        onPress={open}
        style={({ pressed }) => [styles.top, { opacity: pressed ? 0.7 : 1 }]}
      >
        <View
          style={[
            styles.leaf,
            live
              ? { backgroundColor: t.action, borderColor: t.action }
              : { backgroundColor: t.bg, borderColor: t.line },
          ]}
        >
          <Text style={[styles.month, { color: live ? t.onAction : t.text }]}>
            {start.toLocaleDateString(undefined, { month: "short" })}
          </Text>
          <Text style={[styles.day, { color: live ? t.onAction : t.text }]}>
            {start.getDate()}
          </Text>
        </View>
        <View style={styles.text}>
          <View style={styles.kindRow}>
            <Text style={[styles.kind, { color: t.text2 }]}>{KIND_LABELS[session.kind]}</Text>
            {live ? <Badge tone="live" label="Live" /> : null}
            {session.status === "cancelled" ? <Badge tone="error" label="Cancelled" /> : null}
          </View>
          <Text style={[styles.title, { color: t.text }]}>{session.title}</Text>
          <Text style={[styles.meta, { color: t.text2 }]}>
            {[formatWhen(session.startsAt), session.passage].filter(Boolean).join(" · ")}
          </Text>
          {live && session.startedByName && session.startedAt ? (
            <Text style={[styles.started, { color: t.text }]}>
              {session.startedByName} started it at {formatTime(session.startedAt)}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {live ? (
        <View style={styles.actions}>
          <Button label="Join live" onPress={open} />
        </View>
      ) : session.status === "scheduled" ? (
        <Upcoming slug={slug} session={session} onJoin={open} />
      ) : null}
    </Card>
  );
}

/** What someone can do about a session that has not started. `featured` is for the one on
 * the church's home, where saying you will come is the main thing to do. */
export function Upcoming({
  slug,
  session,
  onJoin,
  featured,
}: {
  slug: string;
  session: Session;
  onJoin: () => void;
  featured?: boolean;
}) {
  const t = useTheme();
  const church = useChurchView(slug).data;
  const registration = useRegistration(slug, session.id);
  const setRegistration = useSetRegistration(slug, session.id);
  const reminders = useMyReminders(slug);
  const remind = useCreateReminder(slug);
  const r = registration.data;
  const reminded = reminders.data?.some((x) => x.sessionId === session.id);
  const left = r && r.capacity !== null ? r.capacity - r.registeredCount : null;
  const error = setRegistration.error ?? remind.error;

  return (
    <>
      <View style={styles.actions}>
        {r ? (
          <Button
            label={r.registered ? "You're coming" : r.full ? "Full" : "I'm coming"}
            size="sm"
            variant={
              r.registered ? "secondary" : featured && !canJoinNow(session) ? "primary" : "ghost"
            }
            disabled={r.full && !r.registered}
            busy={setRegistration.isPending}
            accessibilityHint={r.registered ? "Takes your name off the list" : undefined}
            onPress={() => setRegistration.mutate(!r.registered)}
          />
        ) : null}
        <Button
          label="Add to calendar"
          size="sm"
          variant="secondary"
          icon={CalendarPlus}
          accessibilityHint="Opens Google Calendar"
          onPress={() =>
            void Linking.openURL(googleCalendarLink(slug, church?.name, session)).catch(
              () => undefined,
            )
          }
        />
        {canJoinNow(session) ? (
          <Button label="Join" onPress={onJoin} />
        ) : (
          <Button
            label={reminded ? "Reminder set" : "Remind me"}
            size="sm"
            variant="secondary"
            icon={reminded ? BellRing : Bell}
            disabled={reminded || reminders.isPending}
            busy={remind.isPending}
            accessibilityHint="Emails you an hour before it starts"
            onPress={() =>
              remind.mutate({ sessionId: session.id, minutesBefore: 60, channel: "email" })
            }
          />
        )}
      </View>
      {left !== null && left > 0 && !r?.registered ? (
        <Text style={[styles.meta, { color: t.text2 }]}>
          {left} {left === 1 ? "place" : "places"} left
        </Text>
      ) : null}
      <Message text={error ? errorMessage(error) : undefined} />
    </>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  leaf: {
    width: 56,
    alignItems: "center",
    borderWidth: 1,
    borderRadius: radius.input,
    paddingVertical: 6,
  },
  month: {
    fontFamily: fonts.uiSemibold,
    fontSize: 11,
    lineHeight: 15,
    textTransform: "uppercase",
  },
  day: { fontFamily: fonts.display, fontSize: 27, lineHeight: 32 },
  text: { flex: 1, minWidth: 0, gap: 4 },
  kindRow: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  kind: {
    fontFamily: fonts.uiSemibold,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  title: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24 },
  meta: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 },
  started: { fontFamily: fonts.uiSemibold, fontSize: 14, lineHeight: 19 },
  actions: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
});
