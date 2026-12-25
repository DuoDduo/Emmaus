import { ORG_ROLES, type Member } from "@emmaus/shared";
import { Mail } from "lucide-react-native";
import { useMemo, useState } from "react";
import { Linking, Pressable, SectionList, StyleSheet, Text, View } from "react-native";
import { Initials } from "@/components/initials";
import {
  Badge,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  Segmented,
  TextField,
  Title,
} from "@/components/ui";
import { ROLE_LABELS, useMe, useMembers } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { WaitingToJoin } from "@/features/manage/waiting-to-join";
import { errorMessage } from "@/lib/api-client";
import { fonts, useTheme } from "@/lib/theme";

type Filter = "all" | "leaders" | "members";

const leads = (member: Member) => member.role !== "member";
const byRoleThenName = (a: Member, b: Member) =>
  ORG_ROLES.indexOf(b.role) - ORG_ROLES.indexOf(a.role) ||
  a.displayName.localeCompare(b.displayName);

/** Everyone in the church: who leads it first, then everyone else by name. Emails show only
 * for pastors and above, which the server decides. */
export default function People() {
  const t = useTheme();
  const slug = useChurchSlug();
  const members = useMembers(slug);
  const me = useMe().data?.id;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const all = members.data;

  const sections = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const found = (all ?? [])
      .filter((m) => m.displayName.toLowerCase().includes(needle))
      .sort(byRoleThenName);
    return [
      { title: "Leaders", data: filter === "members" ? [] : found.filter(leads) },
      { title: "Members", data: filter === "leaders" ? [] : found.filter((m) => !leads(m)) },
    ].filter((section) => section.data.length);
  }, [all, query, filter]);

  if (!all) {
    return (
      <Screen>
        {members.isError ? (
          <ErrorState
            message={errorMessage(members.error)}
            onRetry={() => void members.refetch()}
          />
        ) : (
          <LoadingState label="Loading people…" />
        )}
      </Screen>
    );
  }

  const leaders = all.filter(leads).length;
  // A virtual list, because a large church can have thousands of people.
  return (
    <SectionList
      sections={sections}
      keyExtractor={(member) => member.id}
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      stickySectionHeadersEnabled={false}
      refreshing={members.isRefetching}
      onRefresh={() => void members.refetch()}
      ListHeaderComponent={
        <View style={styles.head}>
          <Title>People</Title>
          <WaitingToJoin />
          <TextField
            label="Search people"
            input={{
              value: query,
              onChangeText: setQuery,
              placeholder: "Type a name",
              autoCorrect: false,
              clearButtonMode: "while-editing",
              returnKeyType: "search",
            }}
          />
          <Segmented
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: `All ${all.length}` },
              { value: "leaders", label: `Leaders ${leaders}` },
              { value: "members", label: `Members ${all.length - leaders}` },
            ]}
          />
        </View>
      }
      ListEmptyComponent={
        query.trim() ? (
          <EmptyState title="No one matches" message="Try another name, or look in All." />
        ) : (
          <EmptyState title="No one here yet" message="People appear here once they join." />
        )
      }
      renderSectionHeader={({ section }) => (
        <Text accessibilityRole="header" style={[styles.section, { color: t.text }]}>
          {section.title}
        </Text>
      )}
      renderItem={({ item, index, section }) => (
        <Person member={item} isMe={item.id === me} last={index === section.data.length - 1} />
      )}
    />
  );
}

function Person({ member, isMe, last }: { member: Member; isMe: boolean; last: boolean }) {
  const t = useTheme();
  return (
    <View style={[styles.person, !last && { borderBottomWidth: 1, borderBottomColor: t.line }]}>
      <View accessible style={styles.who}>
        <Initials name={member.displayName} />
        <View style={styles.text}>
          <Text style={[styles.name, { color: t.text }]}>
            {member.displayName}
            {isMe ? " (you)" : ""}
          </Text>
          {member.email ? (
            <Text numberOfLines={1} style={[styles.email, { color: t.text2 }]}>
              {member.email}
            </Text>
          ) : null}
        </View>
        {leads(member) ? (
          <View>
            <Badge label={ROLE_LABELS[member.role]} />
          </View>
        ) : null}
      </View>
      {member.email && !isMe ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Email ${member.displayName}`}
          onPress={() => void Linking.openURL(`mailto:${member.email}`).catch(() => undefined)}
          style={styles.mail}
        >
          <Mail color={t.link} size={20} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40, flexGrow: 1 },
  head: { gap: 18, paddingBottom: 8 },
  section: {
    fontFamily: fonts.uiSemibold,
    fontSize: 18,
    lineHeight: 24,
    paddingTop: 18,
    paddingBottom: 6,
  },
  person: { minHeight: 68, flexDirection: "row", alignItems: "center", gap: 8 },
  who: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 12,
  },
  text: { flex: 1, minWidth: 0 },
  name: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 23 },
  email: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20 },
  mail: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
});
