import type { Session } from "@emmaus/shared";
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Card } from "@/components/ui";
import { canJoinNow, formatSoon, formatTime, KIND_LABELS } from "@/features/sessions/api";
import { Upcoming } from "@/features/sessions/session-row";
import { fonts, palette, radius, useTheme } from "@/lib/theme";

const openSession = (slug: string, id: string) =>
  router.push({ pathname: "/c/[slug]/sessions/[id]", params: { slug, id } });

/** The one session that matters now, large, on the brand's forest green: live, or next.
 * Forest and lime are used in both themes, so it always stands out from the page. */
export function NextUp({ slug, session }: { slug: string; session: Session }) {
  const live = session.status === "live";
  const open = () => openSession(slug, session.id);
  const label = live ? "Live now" : canJoinNow(session) ? "Starting soon" : "Next";
  const started =
    live && session.startedByName && session.startedAt
      ? `${session.startedByName} started it at ${formatTime(session.startedAt)}`
      : null;

  return (
    <Card style={styles.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          `${label}: ${session.title}, ${KIND_LABELS[session.kind]}, ` +
          (live ? "join" : formatSoon(session.startsAt))
        }
        onPress={open}
        style={({ pressed }) => [
          styles.head,
          { backgroundColor: pressed ? palette.forestHover : palette.forest },
        ]}
      >
        <View style={styles.labels}>
          <View style={live && styles.live}>
            <Text style={[styles.label, { color: live ? palette.night : palette.lime }]}>
              {label}
            </Text>
          </View>
          <Text style={styles.kind}>{KIND_LABELS[session.kind]}</Text>
        </View>
        <Text style={styles.title}>{session.title}</Text>
        <Text style={styles.detail}>
          {[live ? started : formatSoon(session.startsAt), session.passage]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        {live ? (
          <View style={styles.join}>
            <Text style={styles.joinText}>Join live</Text>
          </View>
        ) : null}
      </Pressable>
      {live ? null : (
        <View style={styles.actions}>
          <Upcoming featured slug={slug} session={session} onJoin={open} />
        </View>
      )}
    </Card>
  );
}

/** A later session on one line; everything about it is one tap away. */
export function SessionLine({
  slug,
  session,
  last,
}: {
  slug: string;
  session: Session;
  last: boolean;
}) {
  const t = useTheme();
  const live = session.status === "live";
  const start = new Date(session.startsAt);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${session.title}, ${live ? "live now" : formatSoon(session.startsAt)}`}
      onPress={() => openSession(slug, session.id)}
      style={({ pressed }) => [
        styles.line,
        !last && { borderBottomWidth: 1, borderBottomColor: t.line },
        pressed && { backgroundColor: t.panel },
      ]}
    >
      <View style={styles.date}>
        <Text style={[styles.weekday, { color: t.text2 }]}>
          {start.toLocaleDateString(undefined, { weekday: "short" })}
        </Text>
        <Text style={[styles.day, { color: t.text }]}>{start.getDate()}</Text>
      </View>
      <View style={styles.lineText}>
        <Text numberOfLines={2} style={[styles.lineTitle, { color: t.text }]}>
          {session.title}
        </Text>
        <Text style={[styles.lineDetail, { color: t.text2 }]}>
          {live ? "Live now" : formatTime(session.startsAt)} · {KIND_LABELS[session.kind]}
        </Text>
      </View>
      <ChevronRight color={t.text2} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { padding: 0, gap: 0, overflow: "hidden" },
  head: { padding: 20, gap: 6 },
  labels: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10 },
  live: { borderRadius: radius.chip, paddingHorizontal: 10, backgroundColor: palette.lime },
  label: { fontFamily: fonts.uiSemibold, fontSize: 13, lineHeight: 24 },
  kind: { fontFamily: fonts.uiMedium, fontSize: 13, lineHeight: 24, color: palette.line },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 32, color: palette.white },
  detail: { fontFamily: fonts.uiMedium, fontSize: 16, lineHeight: 23, color: palette.moss },
  join: {
    marginTop: 12,
    minHeight: 50,
    borderRadius: radius.button,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: palette.lime,
  },
  joinText: { fontFamily: fonts.uiSemibold, fontSize: 17, color: palette.night },
  actions: { padding: 16, gap: 12 },
  line: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  date: { width: 40, alignItems: "center" },
  weekday: { fontFamily: fonts.uiSemibold, fontSize: 12, lineHeight: 16 },
  day: { fontFamily: fonts.display, fontSize: 22, lineHeight: 27 },
  lineText: { flex: 1, minWidth: 0 },
  lineTitle: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 23 },
  lineDetail: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
});
