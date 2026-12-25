import { router, type Href } from "expo-router";
import { Church, Link2, Search } from "lucide-react-native";
import { useEffect, useRef } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Initials } from "@/components/initials";
import { LinkRow, LinkRows } from "@/components/link-row";
import { EmmausSymbol } from "@/components/logo";
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  SectionTitle,
  Title,
} from "@/components/ui";
import { canOpenChurch, useMe } from "@/features/church/api";
import { ChurchCard, ChurchNotOpen, closedBecause } from "@/features/church/church-card";
import { takeAfterSignIn } from "@/lib/after-sign-in";
import { errorMessage } from "@/lib/api-client";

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

  const open = churches?.filter((church) => !closedBecause(church)) ?? [];
  const closed = churches?.filter(closedBecause) ?? [];

  return (
    <Screen
      edges={["top", "bottom"]}
      refreshing={me.isRefetching}
      onRefresh={() => void me.refetch()}
    >
      <View style={styles.top}>
        <EmmausSymbol size={32} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Your account"
          hitSlop={8}
          onPress={() => router.push("/account")}
        >
          <Initials name={me.data?.displayName ?? ""} />
        </Pressable>
      </View>
      {me.isPending ? (
        <LoadingState label="Loading your churches…" />
      ) : me.isError ? (
        <ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} />
      ) : me.data.churches.length === 0 ? (
        <FirstChurch />
      ) : (
        <>
          <Title>{open.length === 1 ? "Your church" : "Your churches"}</Title>
          {open.length ? (
            <View style={styles.list}>
              {open.map((church) => (
                <ChurchCard key={church.id} church={church} />
              ))}
            </View>
          ) : null}
          {closed.length ? (
            <View style={styles.list}>
              {open.length ? <SectionTitle title="Not open yet" /> : null}
              {closed.map((church) => (
                <ChurchNotOpen key={church.id} church={church} />
              ))}
            </View>
          ) : null}
        </>
      )}
      {me.data ? (
        <View style={styles.list}>
          {me.data.churches.length ? <SectionTitle title="Add a church" /> : null}
          <LinkRows>
            {me.data.churches.length ? (
              <LinkRow
                icon={Search}
                label="Find a church"
                hint="Search by name and ask to join"
                onPress={() => router.push("/find-church")}
              />
            ) : null}
            <LinkRow
              icon={Link2}
              label="Open an invitation link"
              hint="Your church sent you one"
              onPress={() => router.push("/open-link")}
            />
            <LinkRow
              icon={Church}
              label="Register a church"
              hint="For those who lead one"
              onPress={() => router.push("/register")}
              last
            />
          </LinkRows>
        </View>
      ) : null}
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
        "sent you."
      }
    >
      <Button label="Find your church" onPress={() => router.push("/find-church")} />
    </EmptyState>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  list: { gap: 14 },
});
