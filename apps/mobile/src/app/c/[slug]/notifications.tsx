import type { AppNotification, NotificationPreferences } from "@emmaus/shared";
import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import {
  Body,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Message,
  PageTitle,
  Screen,
  TextLink,
} from "@/components/ui";
import { useChurchSlug } from "@/features/church/church-slug";
import {
  useMarkAllRead,
  useMarkRead,
  useNotifications,
  usePreferences,
  useUpdatePreferences,
} from "@/features/notifications/api";
import { formatWhen } from "@/features/sessions/api";
import { errorMessage } from "@/lib/api-client";
import { env } from "@/lib/env";
import { fonts, useTheme } from "@/lib/theme";

/** Notices from this church, newest first, then the person's choices about them. */
export default function Notifications() {
  const slug = useChurchSlug();
  const list = useNotifications(slug);
  const markAll = useMarkAllRead(slug);
  const unread = list.data?.filter((item) => !item.readAt).length ?? 0;

  return (
    <Screen refreshing={list.isRefetching} onRefresh={() => void list.refetch()}>
      <PageTitle title="Notifications" intro="Reminders and messages from your church." />
      {list.isPending ? (
        <LoadingState />
      ) : list.isError ? (
        <ErrorState message={errorMessage(list.error)} onRetry={() => void list.refetch()} />
      ) : list.data.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          message="Reminders and announcements from your church appear here."
        />
      ) : (
        <>
          <View style={styles.head}>
            <Body muted>{unread ? `${unread} unread` : "All read"}</Body>
            {unread ? (
              <TextLink label="Mark all as read" onPress={() => markAll.mutate()} />
            ) : null}
          </View>
          <Message text={markAll.isError ? errorMessage(markAll.error) : undefined} />
          <Card style={styles.list}>
            {list.data.map((item) => (
              <Notice key={item.id} slug={slug} item={item} />
            ))}
          </Card>
        </>
      )}
      <Preferences slug={slug} />
    </Screen>
  );
}

/** Opens the page a notice points to: in the app when it is one of the church's screens
 * here, otherwise on the website. Links are paths like /c/grace/sessions/123. */
function openLink(slug: string, link: string) {
  const base = `/c/${slug}`;
  const session = link.startsWith(`${base}/sessions/`)
    ? link.slice(`${base}/sessions/`.length)
    : "";
  if (session && !session.includes("/")) {
    router.push({ pathname: "/c/[slug]/sessions/[id]", params: { slug, id: session } });
  } else if (link === `${base}/schedule`) {
    router.dismissTo({ pathname: "/c/[slug]/schedule", params: { slug } });
  } else if (link === `${base}/admin`) {
    router.dismissTo({ pathname: "/c/[slug]/manage", params: { slug } });
  } else if (link.startsWith(`${base}/admin/`)) {
    router.push(link as Href);
  } else if (link.startsWith("/") && !link.startsWith("//")) {
    void WebBrowser.openBrowserAsync(`${env.webUrl}${link}`);
  }
}

function Notice({ slug, item }: { slug: string; item: AppNotification }) {
  const t = useTheme();
  const markRead = useMarkRead(slug);
  const unread = !item.readAt;
  // Announcements link to this very page, so there is nowhere further to go.
  const link = item.link === `/c/${slug}/notifications` ? null : item.link;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${unread ? "Unread. " : ""}${item.title}. ${item.body ?? ""}`}
      accessibilityHint={link ? "Opens it" : unread ? "Marks it as read" : undefined}
      onPress={() => {
        if (unread) markRead.mutate(item.id);
        if (link) openLink(slug, link);
      }}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      <View
        style={[
          styles.notice,
          { borderBottomColor: t.line },
          unread && { backgroundColor: t.panel },
        ]}
      >
        <View style={[styles.dot, { backgroundColor: unread ? t.action : "transparent" }]} />
        <View style={styles.text}>
          <Text style={[styles.title, { color: t.text }]}>{item.title}</Text>
          {item.body ? <Body muted>{item.body}</Body> : null}
          <Text style={[styles.time, { color: t.text2 }]}>{formatWhen(item.createdAt)}</Text>
        </View>
      </View>
    </Pressable>
  );
}

const CHOICES: { key: keyof NotificationPreferences; label: string; hint: string }[] = [
  {
    key: "emailReminders",
    label: "Email me session reminders",
    hint: "At the time you chose, and when a session goes live.",
  },
  {
    key: "emailAnnouncements",
    label: "Email me church announcements",
    hint: "Messages your pastors send to the whole church.",
  },
  {
    key: "inApp",
    label: "Show notifications in Emmaus",
    hint: "This list, and the count on the bell.",
  },
];

/** The person's own choices for this church. Each switch saves straight away. */
function Preferences({ slug }: { slug: string }) {
  const t = useTheme();
  const prefs = usePreferences(slug);
  const update = useUpdatePreferences(slug);
  const error = update.error ?? prefs.error;

  return (
    <Card style={styles.prefs}>
      <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
        Your choices
      </Text>
      {prefs.data
        ? CHOICES.map((choice) => (
            <View key={choice.key} style={styles.choice}>
              <View style={styles.text}>
                <Text style={[styles.title, { color: t.text }]}>{choice.label}</Text>
                <Text style={[styles.time, { color: t.text2 }]}>{choice.hint}</Text>
              </View>
              <Switch
                accessibilityLabel={choice.label}
                value={prefs.data[choice.key]}
                disabled={update.isPending}
                trackColor={{ true: t.action, false: t.line }}
                thumbColor={t.surface}
                onValueChange={(on) => update.mutate({ [choice.key]: on })}
              />
            </View>
          ))
        : null}
      {prefs.isPending ? <LoadingState /> : null}
      <Message text={error ? errorMessage(error) : undefined} />
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  list: { padding: 0, gap: 0, overflow: "hidden" },
  notice: { flexDirection: "row", gap: 12, padding: 16, borderBottomWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  text: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 22 },
  time: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 },
  prefs: { gap: 16 },
  heading: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24 },
  choice: { flexDirection: "row", alignItems: "center", gap: 12 },
});
