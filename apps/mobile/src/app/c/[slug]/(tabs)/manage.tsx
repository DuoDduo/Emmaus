import type { OrgRole } from "@emmaus/shared";
import { router, type Href } from "expo-router";
import {
  CalendarPlus,
  ChartColumn,
  ChevronRight,
  Circle,
  CircleCheck,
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
import { Body, Card } from "@/components/ui";
import { useMembers } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { useJoinRequests, useOnboarding } from "@/features/manage/api";
import { ManagePage, Section } from "@/features/manage/parts";
import { useRecordings } from "@/features/recordings/api";
import { useSessions } from "@/features/sessions/api";
import { fonts, radius, useTheme } from "@/lib/theme";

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

/** Church admin: the numbers, what needs doing, and every tool this person's role has. */
export default function Manage() {
  const slug = useChurchSlug();
  const members = useMembers(slug);
  return (
    <ManagePage
      title="Manage"
      intro="Your church's sessions, people and settings."
      minimum="leader"
      refreshing={members.isRefetching}
      onRefresh={() => void members.refetch()}
    >
      {(_church, can) => (
        <>
          <Numbers slug={slug} />
          {can("admin") ? <Setup slug={slug} /> : null}
          {TOOLS.map(({ title, tools }) => {
            const mine = tools.filter((item) => can(item.minimum));
            if (!mine.length) return null;
            return (
              <Section key={title} title={title}>
                <Card style={styles.tools}>
                  {mine.map((item, i) => (
                    <ToolRow
                      key={item.page}
                      tool={item}
                      slug={slug}
                      last={i === mine.length - 1}
                    />
                  ))}
                </Card>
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

/** Counts from the church's own records; a dash until each has loaded. */
function Numbers({ slug }: { slug: string }) {
  const t = useTheme();
  const values: [string, number | undefined][] = [
    ["Members", useMembers(slug).data?.length],
    ["Upcoming sessions", useSessions(slug).data?.length],
    ["Recordings", useRecordings(slug).data?.length],
    ["Waiting to join", useJoinRequests().data?.length],
  ];
  return (
    <View style={styles.numbers}>
      {values.map(([label, value]) => (
        <Card key={label} style={styles.number}>
          <Text style={[styles.value, { color: t.text }]}>{value ?? "–"}</Text>
          <Text style={[styles.small, { color: t.text2 }]}>{label}</Text>
        </Card>
      ))}
    </View>
  );
}

/** What is left to set up, worked out by the server. Goes away once everything is done. */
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
        {data.steps.map((step) => {
          const Icon = step.done ? CircleCheck : Circle;
          return (
            <Pressable
              key={step.key}
              accessibilityRole="button"
              accessibilityLabel={`${step.title}, ${step.done ? "done" : "to do"}`}
              onPress={() => router.push(`/c/${slug}/${step.href}` as Href)}
              style={({ pressed }) => [styles.tool, pressed && { backgroundColor: t.panel }]}
            >
              <Icon color={step.done ? t.success : t.text2} size={20} />
              <View style={styles.text}>
                <Text style={[styles.label, { color: t.text }]}>{step.title}</Text>
                <Text style={[styles.small, { color: t.text2 }]}>{step.description}</Text>
              </View>
            </Pressable>
          );
        })}
      </Card>
    </Section>
  );
}

function ToolRow({ tool: item, slug, last }: { tool: Tool; slug: string; last: boolean }) {
  const t = useTheme();
  const { icon: Icon, label, hint, page } = item;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${hint}`}
      onPress={() => router.push(`/c/${slug}/admin/${page}` as Href)}
      style={({ pressed }) => [
        styles.tool,
        !last && { borderBottomWidth: 1, borderBottomColor: t.line },
        pressed && { backgroundColor: t.panel },
      ]}
    >
      <View style={[styles.icon, { backgroundColor: t.chip }]}>
        <Icon color={t.text} size={20} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.label, { color: t.text }]}>{label}</Text>
        <Text style={[styles.small, { color: t.text2 }]}>{hint}</Text>
      </View>
      <ChevronRight color={t.text2} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  numbers: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  number: { flexBasis: "45%", flexGrow: 1, gap: 2, padding: 16 },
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
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.input,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { flex: 1, minWidth: 0 },
  label: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 23 },
});
