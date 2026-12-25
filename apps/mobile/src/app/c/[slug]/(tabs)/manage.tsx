import type { OrgRole } from "@emmaus/shared";
import { router, type Href } from "expo-router";
import {
  CalendarPlus,
  ChartColumn,
  Circle,
  Megaphone,
  MessageSquareText,
  Palette,
  ScrollText,
  Settings,
  UserPlus,
  UsersRound,
  type LucideIcon,
} from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinkRow, LinkRows } from "@/components/link-row";
import { Body, Button, Card } from "@/components/ui";
import { useChurchView, useMembers } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { useJoinRequests, useOnboarding } from "@/features/manage/api";
import { ManagePage, Section } from "@/features/manage/parts";
import { WaitingToJoin } from "@/features/manage/waiting-to-join";
import { useRecordings } from "@/features/recordings/api";
import { useSessions } from "@/features/sessions/api";
import { fonts, useTheme } from "@/lib/theme";

interface Tool {
  page: string;
  label: string;
  hint: string;
  minimum: OrgRole;
  icon: LucideIcon;
}

const tool = (
  page: string,
  label: string,
  hint: string,
  minimum: OrgRole,
  icon: LucideIcon,
): Tool => ({ page, label, hint, minimum, icon });

/** The website's management pages (apps/web/src/features/church/admin-sections.ts), with the
 * same names and roles. Billing and library editing are left to the website. */
const TOOLS: { title: string; tools: Tool[] }[] = [
  {
    title: "Gatherings",
    tools: [
      tool("sessions", "Sessions", "Plan, share and run schedules", "leader", CalendarPlus),
      tool("announcements", "Announcements", "Message every member", "leader", Megaphone),
    ],
  },
  {
    title: "People",
    tools: [
      tool("members", "Members", "Join requests, invites and roles", "leader", UserPlus),
      tool("groups", "Groups", "Cells and ministries", "pastor", UsersRound),
      tool("reports", "Attendance", "Who came, over time", "pastor", ChartColumn),
    ],
  },
  {
    title: "Church",
    tools: [
      tool("branding", "Branding", "Logo, colour and welcome", "pastor", Palette),
      tool(
        "messages",
        "Email wording",
        "How your emails and notices read",
        "pastor",
        MessageSquareText,
      ),
      tool("settings", "Settings", "Church details and who can join", "pastor", Settings),
      tool("audit", "Audit log", "Who changed what", "admin", ScrollText),
    ],
  },
];

/** Church admin: what needs doing first, the numbers, and every tool this person's role has. */
export default function Manage() {
  const slug = useChurchSlug();
  const members = useMembers(slug);
  const role = useChurchView(slug).data?.myRole;
  const requests = useJoinRequests(role !== undefined && role !== "member");
  return (
    <ManagePage
      title="Manage"
      intro="Your church's sessions, people and settings."
      minimum="leader"
      refreshing={members.isRefetching}
      onRefresh={() => {
        void members.refetch();
        void requests.refetch();
      }}
    >
      {(_church, can) => (
        <>
          <Button
            label="Plan a session"
            icon={CalendarPlus}
            onPress={() => router.push(`/c/${slug}/admin/sessions/new` as Href)}
          />
          <WaitingToJoin />
          <Numbers slug={slug} />
          {can("admin") ? <Setup slug={slug} /> : null}
          {TOOLS.map(({ title, tools }) => {
            const mine = tools.filter((item) => can(item.minimum));
            if (!mine.length) return null;
            return (
              <Section key={title} title={title}>
                <LinkRows>
                  {mine.map((item, i) => (
                    <LinkRow
                      key={item.page}
                      icon={item.icon}
                      label={item.label}
                      hint={item.hint}
                      count={item.page === "members" ? requests.data?.length : undefined}
                      onPress={() => router.push(`/c/${slug}/admin/${item.page}` as Href)}
                      last={i === mine.length - 1}
                    />
                  ))}
                </LinkRows>
              </Section>
            );
          })}
          <Body muted>
            To upload a recording, or change its title, chapters or series, use the Library page of
            the Emmaus website.
          </Body>
          {can("admin") ? (
            <Body muted>Your church's plan and payments are not handled in the app.</Body>
          ) : null}
        </>
      )}
    </ManagePage>
  );
}

/** Counts from the church's own records, each leading to its page; a dash until loaded. */
function Numbers({ slug }: { slug: string }) {
  const t = useTheme();
  const values: { label: string; value: number | undefined; page: string }[] = [
    { label: "Members", value: useMembers(slug).data?.length, page: "admin/members" },
    { label: "Upcoming", value: useSessions(slug).data?.length, page: "admin/sessions" },
    { label: "Recordings", value: useRecordings(slug).data?.length, page: "library" },
  ];
  return (
    <Card style={styles.numbers}>
      {values.map(({ label, value, page }, i) => (
        <Pressable
          key={label}
          accessibilityRole="button"
          accessibilityLabel={`${value ?? "Loading"} ${label}`}
          onPress={() => router.navigate(`/c/${slug}/${page}` as Href)}
          style={({ pressed }) => [
            styles.number,
            i > 0 && { borderLeftWidth: 1, borderLeftColor: t.line },
            pressed && { backgroundColor: t.panel },
          ]}
        >
          <Text style={[styles.value, { color: t.text }]}>{value ?? "–"}</Text>
          <Text numberOfLines={1} style={[styles.small, { color: t.text2 }]}>
            {label}
          </Text>
        </Pressable>
      ))}
    </Card>
  );
}

/** Only what is left to set up, worked out by the server. Goes away once everything is done. */
function Setup({ slug }: { slug: string }) {
  const t = useTheme();
  const { data } = useOnboarding(true);
  if (!data || data.completed === data.total) return null;
  return (
    <Section title="Set up your church">
      <Card style={styles.tools}>
        <Text style={[styles.small, styles.progress, { color: t.text2 }]}>
          {data.completed} of {data.total} done
        </Text>
        {data.steps
          .filter((step) => !step.done)
          .map((step) => (
            <Pressable
              key={step.key}
              accessibilityRole="button"
              accessibilityLabel={`${step.title}, to do`}
              onPress={() => router.push(`/c/${slug}/${step.href}` as Href)}
              style={({ pressed }) => [styles.tool, pressed && { backgroundColor: t.panel }]}
            >
              <Circle color={t.text2} size={20} />
              <View style={styles.text}>
                <Text style={[styles.label, { color: t.text }]}>{step.title}</Text>
                <Text style={[styles.small, { color: t.text2 }]}>{step.description}</Text>
              </View>
            </Pressable>
          ))}
      </Card>
    </Section>
  );
}

const styles = StyleSheet.create({
  numbers: { flexDirection: "row", padding: 0, gap: 0, overflow: "hidden" },
  number: { flex: 1, minWidth: 0, paddingHorizontal: 14, paddingVertical: 14 },
  value: { fontFamily: fonts.display, fontSize: 28, lineHeight: 34 },
  small: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  progress: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 },
  tools: { padding: 0, gap: 0, overflow: "hidden" },
  tool: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  text: { flex: 1, minWidth: 0 },
  label: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 23 },
});
