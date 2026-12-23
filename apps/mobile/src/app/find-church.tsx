import type { ChurchSearchResult, MyChurch } from "@emmaus/shared";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ChurchMark } from "@/components/church-mark";
import {
  Badge,
  Body,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Message,
  PageTitle,
  Screen,
  TextField,
} from "@/components/ui";
import { useChurchSearch, useJoinChurch, useMe } from "@/features/church/api";
import { errorMessage } from "@/lib/api-client";
import { env } from "@/lib/env";
import { fonts, useTheme } from "@/lib/theme";

/** Search for a church by name and ask to join. Only churches with a public page are
 * listed; private churches join by invitation link. Same rules as the website's /join. */
export default function FindChurch() {
  const me = useMe();
  const [query, setQuery] = useState("");
  const [settled, setSettled] = useState("");
  const results = useChurchSearch(settled);
  const typedEnough = settled.trim().length >= 2;

  // Wait until typing pauses, so each letter is not its own search.
  useEffect(() => {
    const timer = setTimeout(() => setSettled(query), 300);
    return () => clearTimeout(timer);
  }, [query]);

  return (
    <Screen>
      <PageTitle
        eyebrow="Join as an individual"
        title="Find your church"
        intro="Search for the church you attend, then ask to join. A church admin lets you in."
      />
      <TextField
        label="Your church's name"
        hint="Type at least two letters."
        input={{
          value: query,
          onChangeText: setQuery,
          placeholder: "For example: Grace Chapel",
          autoFocus: true,
          autoCorrect: false,
          returnKeyType: "search",
          clearButtonMode: "while-editing",
        }}
      />

      {!typedEnough ? null : results.isPending ? (
        <LoadingState label="Searching…" />
      ) : results.isError ? (
        <ErrorState message={errorMessage(results.error)} onRetry={() => void results.refetch()} />
      ) : results.data.length === 0 ? (
        <EmptyState
          title="No church found by that name"
          message={
            "Check the spelling, or try part of the name. Some churches are private: ask a " +
            "leader there for an invitation link."
          }
        >
          <Button
            label="Register your church instead"
            variant="secondary"
            accessibilityHint="Opens the Emmaus website"
            onPress={() => void WebBrowser.openBrowserAsync(`${env.webUrl}/register`)}
          />
        </EmptyState>
      ) : (
        results.data.map((church) => (
          <Result
            key={church.id}
            church={church}
            mine={me.data?.churches.find((m) => m.id === church.id)}
          />
        ))
      )}
    </Screen>
  );
}

/** One church, with the next step for this person. */
function Result({ church, mine }: { church: ChurchSearchResult; mine?: MyChurch }) {
  const t = useTheme();
  const join = useJoinChurch();
  const where = [church.city, church.country].filter(Boolean).join(", ");
  const place = [where, church.denomination].filter(Boolean).join(" · ") || church.tagline;
  const open = () => router.push({ pathname: "/c/[slug]", params: { slug: church.slug } });

  function action() {
    if (mine?.status === "active") {
      return <Button label="Open" variant="secondary" onPress={open} />;
    }
    if (mine?.status === "pending" || join.data?.status === "pending") {
      return (
        <View style={styles.sent}>
          <Badge tone="warning" label="Request sent" />
          <Body muted>A church admin will let you in. You will see it in Your churches.</Body>
        </View>
      );
    }
    if (!church.allowJoinRequests) {
      return (
        <View style={styles.sent}>
          <Badge label="By invitation" />
          <Body muted>Ask a leader there for an invitation link.</Body>
        </View>
      );
    }
    return (
      <Button
        label="Ask to join"
        busy={join.isPending}
        onPress={() =>
          join.mutate(church.slug, {
            onSuccess: (result) => {
              if (result.status === "active") open();
            },
          })
        }
      />
    );
  }

  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <ChurchMark church={church} />
        <View style={styles.text}>
          <Text style={[styles.name, { color: t.text }]}>{church.name}</Text>
          {place ? <Text style={[styles.place, { color: t.text2 }]}>{place}</Text> : null}
        </View>
      </View>
      {action()}
      <Message text={join.isError ? errorMessage(join.error) : undefined} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.display, fontSize: 18 },
  place: { fontFamily: fonts.ui, fontSize: 14 },
  sent: { gap: 6 },
});
