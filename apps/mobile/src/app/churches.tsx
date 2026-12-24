import type { MyChurch } from "@emmaus/shared";
import { router, type Href } from "expo-router";
import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ChurchMark } from "@/components/church-mark";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PageTitle,
  Screen,
  TextLink,
} from "@/components/ui";
import { canOpenChurch, ROLE_LABELS, useMe } from "@/features/church/api";
import { takeAfterSignIn } from "@/lib/after-sign-in";
import { errorMessage } from "@/lib/api-client";
import { fonts, useTheme } from "@/lib/theme";

/**
 * After signing in: the person's churches, or, for someone new, the step that finds
 * theirs. Someone in exactly one church is taken straight inside; Back returns here.
 * Someone who was following a link when they signed in continues to it.
 */
export default function Churches() {
  const me = useMe();
  const entered = useRef(false);
  const churches = me.data?.churches;

  useEffect(() => {
    if (entered.current) return;
    const wanted = takeAfterSignIn();
    if (wanted && wanted !== "/churches") {
      entered.current = true;
      router.push(wanted as Href, { withAnchor: true });
      return;
    }
    if (!churches) return;
    entered.current = true;
    const [only] = churches;
    if (churches.length === 1 && only?.status === "active" && canOpenChurch(only)) {
      router.push({ pathname: "/c/[slug]", params: { slug: only.slug } });
    }
  }, [churches]);

  return (
    <Screen
      edges={["top", "bottom"]}
      refreshing={me.isRefetching}
      onRefresh={() => void me.refetch()}
    >
      <PageTitle eyebrow="Signed in" title="Your churches" />
      {me.isPending ? (
        <LoadingState label="Loading your churches…" />
      ) : me.isError ? (
        <ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} />
      ) : me.data.churches.length === 0 ? (
        <FirstChurch />
      ) : (
        <>
          <View style={styles.list}>
            {me.data.churches.map((church) => (
              <ChurchRow key={church.id} church={church} />
            ))}
          </View>
          <Button
            label="Join another church"
            variant="secondary"
            onPress={() => router.push("/find-church")}
          />
        </>
      )}
      <View style={styles.footer}>
        <TextLink label="Open an invitation link" onPress={() => router.push("/open-link")} />
        <TextLink label="Your account" onPress={() => router.push("/account")} />
      </View>
    </Screen>
  );
}

/** Someone new: find a church, use an invitation, or register one. */
function FirstChurch() {
  return (
    <EmptyState
      title="You are not in a church on Emmaus yet"
      message={
        "Find your church by name and ask to join, or open the invitation link your church " +
        "sent you. Leading a church? Register it."
      }
    >
      <Button label="Find your church" onPress={() => router.push("/find-church")} />
      <Button
        label="Register a church"
        variant="secondary"
        onPress={() => router.push("/register")}
      />
    </EmptyState>
  );
}

function ChurchRow({ church }: { church: MyChurch }) {
  const t = useTheme();
  const open = canOpenChurch(church);
  const inReview = church.churchStatus === "pending";
  const declined = church.churchStatus === "declined";
  const waiting = church.status === "pending";

  const content = (
    <Card style={styles.row}>
      <ChurchMark church={church} />
      <View style={styles.rowText}>
        <Text numberOfLines={1} style={[styles.name, { color: t.text }]}>
          {church.name}
        </Text>
        <Text numberOfLines={2} style={[styles.sub, { color: t.text2 }]}>
          {inReview
            ? "We are reviewing your application"
            : declined
              ? `Not approved: ${church.reviewNote ?? "see your email"}`
              : waiting
                ? "Waiting for the church to let you in"
                : "Open your church"}
        </Text>
      </View>
      {inReview || declined ? (
        <Badge tone="warning" label={inReview ? "In review" : "Declined"} />
      ) : (
        <Badge
          tone={waiting ? "warning" : "neutral"}
          label={waiting ? "Waiting" : ROLE_LABELS[church.role]}
        />
      )}
    </Card>
  );

  // In review or declined: shown, but there is nothing inside to open yet.
  if (!open) return <View accessible>{content}</View>;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${church.name}, open`}
      onPress={() => router.push({ pathname: "/c/[slug]", params: { slug: church.slug } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, padding: 16 },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.display, fontSize: 18 },
  sub: { fontFamily: fonts.ui, fontSize: 14 },
  footer: { marginTop: "auto", paddingTop: 24, gap: 8 },
});
