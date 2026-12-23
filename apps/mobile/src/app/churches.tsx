import type { MyChurch, OrgRole } from "@emmaus/shared";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import {
  Badge,
  Body,
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
} from "@/components/ui";
import { useAuth } from "@/features/auth/auth-provider";
import { canOpenChurch, useMe } from "@/features/church/api";
import { errorMessage } from "@/lib/api-client";
import { env } from "@/lib/env";
import { fonts, radius, useTheme } from "@/lib/theme";

/** How each church role is named on screen. Same words as the website. */
const ROLE_LABELS: Record<OrgRole, string> = {
  member: "Member",
  leader: "Leader",
  pastor: "Pastor",
  admin: "Admin",
  owner: "Owner",
};

/** The churches the signed-in person belongs to, from GET /me. */
export default function Churches() {
  const me = useMe();
  const { signOut } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  return (
    <Screen refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      {me.isPending ? (
        <LoadingState label="Loading your churches…" />
      ) : me.isError ? (
        <ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} />
      ) : me.data.churches.length === 0 ? (
        <>
          <EmptyState
            title="No churches yet"
            message="Find your church and ask to join on the Emmaus website. It will show here."
          />
          <Button
            label="Find a church on the website"
            variant="secondary"
            onPress={() => void WebBrowser.openBrowserAsync(`${env.webUrl}/join`)}
          />
        </>
      ) : (
        <>
          <Body muted>Signed in as {me.data.displayName}</Body>
          {me.data.churches.map((church) => (
            <ChurchRow key={church.id} church={church} />
          ))}
        </>
      )}

      <View style={styles.footer}>
        <Button
          label="Sign out"
          variant="secondary"
          busy={signingOut}
          accessibilityHint="Signs you out on this phone only"
          onPress={async () => {
            setSigningOut(true);
            try {
              await signOut();
            } finally {
              setSigningOut(false);
            }
          }}
        />
      </View>
    </Screen>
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
                : `/c/${church.slug}`}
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
      accessibilityLabel={`${church.name}, open schedule`}
      onPress={() => router.push({ pathname: "/c/[slug]", params: { slug: church.slug } })}
      style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
    >
      {content}
    </Pressable>
  );
}

/** The church's logo, or its first letter on its brand colour. */
function ChurchMark({ church }: { church: MyChurch }) {
  const t = useTheme();
  if (church.logoUrl) {
    return (
      <Image
        source={{ uri: church.logoUrl }}
        style={[styles.mark, { backgroundColor: t.panel }]}
        accessibilityIgnoresInvertColors
      />
    );
  }
  return (
    <View style={[styles.mark, { backgroundColor: church.brandColor ?? t.action }]}>
      <Text style={[styles.initial, { color: church.brandColor ? "#ffffff" : t.onAction }]}>
        {church.name.slice(0, 1).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  rowText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontFamily: fonts.display, fontSize: 18 },
  sub: { fontFamily: fonts.ui, fontSize: 14 },
  mark: {
    width: 48,
    height: 48,
    borderRadius: radius.card,
    alignItems: "center",
    justifyContent: "center",
  },
  initial: { fontFamily: fonts.display, fontSize: 22 },
  footer: { marginTop: "auto", paddingTop: 24 },
});
