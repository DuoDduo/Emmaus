import type { Member } from "@emmaus/shared";
import { useState } from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageTitle,
  Screen,
  TextField,
} from "@/components/ui";
import { ROLE_LABELS, useMembers } from "@/features/church/api";
import { useChurchSlug } from "@/features/church/church-slug";
import { errorMessage } from "@/lib/api-client";
import { fonts, useTheme } from "@/lib/theme";

/** Everyone in the church, searchable. Emails show only for pastors and above, which the
 * server decides. */
export default function People() {
  const t = useTheme();
  const slug = useChurchSlug();
  const members = useMembers(slug);
  const [query, setQuery] = useState("");

  if (members.isPending || members.isError) {
    return (
      <Screen>
        {members.isPending ? (
          <LoadingState label="Loading people…" />
        ) : (
          <ErrorState
            message={errorMessage(members.error)}
            onRetry={() => void members.refetch()}
          />
        )}
      </Screen>
    );
  }

  const needle = query.trim().toLowerCase();
  const shown = members.data.filter((m) => m.displayName.toLowerCase().includes(needle));

  // A FlatList, because a large church can have thousands of people.
  return (
    <FlatList
      data={shown}
      keyExtractor={(member) => member.id}
      style={{ backgroundColor: t.bg }}
      contentContainerStyle={styles.list}
      keyboardShouldPersistTaps="handled"
      refreshing={members.isRefetching}
      onRefresh={() => void members.refetch()}
      ListHeaderComponent={
        <View style={styles.search}>
          <PageTitle title="People" intro="Everyone in this church." />
          <TextField
            label="Search people"
            input={{ value: query, onChangeText: setQuery, clearButtonMode: "while-editing" }}
          />
        </View>
      }
      ListEmptyComponent={<EmptyState title="No one matches" message="Try another name." />}
      renderItem={({ item }) => <Person member={item} />}
    />
  );
}

function Person({ member }: { member: Member }) {
  const t = useTheme();
  return (
    <View accessible>
      <Card style={styles.person}>
        <Text style={[styles.name, { color: t.text }]}>{member.displayName}</Text>
        <Text style={[styles.role, { color: t.text2 }]}>
          {[ROLE_LABELS[member.role], member.email].filter(Boolean).join(" · ")}
        </Text>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 40, gap: 12, flexGrow: 1 },
  search: { gap: 28, paddingBottom: 12 },
  person: { padding: 16, gap: 2 },
  name: { fontFamily: fonts.uiSemibold, fontSize: 16, lineHeight: 24 },
  role: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 },
});
