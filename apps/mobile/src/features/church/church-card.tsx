import type { MyChurch } from "@emmaus/shared";
import { router } from "expo-router";
import { CalendarDays, ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChurchMark } from "@/components/church-mark";
import { Badge, Card } from "@/components/ui";
import { ROLE_LABELS } from "@/features/church/api";
import { formatSoon, upcomingOf, useSessions } from "@/features/sessions/api";
import { fonts, palette, radius, useTheme } from "@/lib/theme";

const enter = (slug: string) => router.push({ pathname: "/c/[slug]", params: { slug } });

/** A church this person belongs to: its own colour and mark, their role, and what is live or
 * next there, one tap from the room. */
export function ChurchCard({ church }: { church: MyChurch }) {
  const t = useTheme();
  const role = ROLE_LABELS[church.role];
  return (
    <Card style={styles.card}>
      <View style={[styles.strip, { backgroundColor: church.brandColor ?? t.action }]} />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Open ${church.name}. You are ${role.toLowerCase()} here`}
        onPress={() => enter(church.slug)}
        style={({ pressed }) => [styles.church, pressed && { backgroundColor: t.panel }]}
      >
        <ChurchMark church={church} size={60} />
        <View style={styles.text}>
          <Text numberOfLines={3} style={[styles.name, { color: t.text }]}>
            {church.name}
          </Text>
          <Text style={[styles.small, { color: t.text2 }]}>{role}</Text>
        </View>
        <ChevronRight color={t.text2} size={22} />
      </Pressable>
      <NextThere slug={church.slug} />
    </Card>
  );
}

/** What is live or next in this church, from its own schedule. */
function NextThere({ slug }: { slug: string }) {
  const t = useTheme();
  const sessions = useSessions(slug);
  const [next] = upcomingOf(sessions.data);
  if (!next) {
    // A failure here is not worth an alarm: opening the church shows it, with Try again.
    const words = sessions.isPending
      ? "Checking the schedule…"
      : sessions.isError
        ? "The schedule did not load"
        : "Nothing planned yet";
    return (
      <View style={[styles.next, { borderTopColor: t.line }]}>
        <CalendarDays color={t.text2} size={18} />
        <Text style={[styles.small, styles.text, { color: t.text2 }]}>{words}</Text>
      </View>
    );
  }
  const live = next.status === "live";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={
        live
          ? `${next.title} is live now. Join`
          : `Next: ${next.title}, ${formatSoon(next.startsAt)}`
      }
      onPress={() =>
        // The church stays behind the session, so Back leads there.
        router.push(
          { pathname: "/c/[slug]/sessions/[id]", params: { slug, id: next.id } },
          { withAnchor: true },
        )
      }
      style={({ pressed }) => [
        styles.next,
        { borderTopColor: t.line },
        live && { backgroundColor: palette.forest, borderTopColor: palette.forest },
        pressed && { opacity: 0.85 },
      ]}
    >
      {live ? <View style={styles.dot} /> : <CalendarDays color={t.text2} size={18} />}
      <View style={styles.text}>
        <Text numberOfLines={1} style={[styles.title, { color: live ? palette.white : t.text }]}>
          {next.title}
        </Text>
        <Text style={[styles.small, { color: live ? palette.moss : t.text2 }]}>
          {live ? "Live now" : formatSoon(next.startsAt)}
        </Text>
      </View>
      {live ? (
        <View style={styles.join}>
          <Text style={styles.joinText}>Join</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/** Why a church cannot be opened, in a word and a sentence. Null when it can. */
export function closedBecause(church: MyChurch): { label: string; words: string } | null {
  switch (church.churchStatus) {
    case "pending":
      return {
        label: "In review",
        words: "We are reviewing your application. You will get an email.",
      };
    case "declined":
      return {
        label: "Declined",
        words: `Not approved: ${church.reviewNote ?? "see your email"}`,
      };
    case "suspended":
    case "deactivated":
      return {
        label: "Closed",
        words: "This church is closed on Emmaus for now. Support can tell you more.",
      };
  }
  if (church.status === "pending") {
    return { label: "Waiting", words: "You asked to join. A leader there will let you in." };
  }
  if (church.status === "suspended") {
    return { label: "Paused", words: "Your place here is paused. Ask one of its leaders." };
  }
  return null;
}

/** A church that has not let this person in yet, or that is not open on Emmaus. */
export function ChurchNotOpen({ church }: { church: MyChurch }) {
  const t = useTheme();
  const why = closedBecause(church);
  if (!why) return null;
  return (
    <View accessible>
      <Card style={styles.closed}>
        <ChurchMark church={church} size={44} />
        <View style={styles.text}>
          <Text numberOfLines={2} style={[styles.title, { color: t.text }]}>
            {church.name}
          </Text>
          <Text style={[styles.small, { color: t.text2 }]}>{why.words}</Text>
        </View>
        <Badge tone="warning" label={why.label} />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0, gap: 0, overflow: "hidden" },
  strip: { height: 4 },
  church: { flexDirection: "row", alignItems: "center", gap: 16, padding: 18 },
  text: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.display, fontSize: 21, lineHeight: 27 },
  small: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  next: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  title: { fontFamily: fonts.uiSemibold, fontSize: 15, lineHeight: 21 },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginHorizontal: 4,
    backgroundColor: palette.lime,
  },
  join: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 20,
    borderRadius: radius.button,
    backgroundColor: palette.lime,
  },
  joinText: { fontFamily: fonts.uiSemibold, fontSize: 15, color: palette.night },
  closed: { flexDirection: "row", alignItems: "center", gap: 14, padding: 16 },
});
