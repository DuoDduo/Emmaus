import type { PublicOrganization, SessionLinkPreview } from "@emmaus/shared";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ChurchMark } from "@/components/church-mark";
import { Body, Button, Card, ErrorState, LoadingState, Screen, TextLink } from "@/components/ui";
import { useAuth } from "@/features/auth/auth-provider";
import { formatWhen, KIND_LABELS } from "@/features/sessions/api";
import { goAfterSignIn } from "@/lib/after-sign-in";
import { ApiError, errorMessage } from "@/lib/api-client";
import { fonts, useTheme } from "@/lib/theme";

/** Leaves an invitation: back to where the person was, or into Emmaus. */
export function leaveInvitation() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

/** Goes into the church, with its tabs underneath and nothing of the invitation left. */
export function enterChurch(path: string) {
  goAfterSignIn(path);
  if (router.canDismiss()) router.dismissAll();
  router.replace("/");
}

/** The page around an invitation, once it is known which church it is for. */
export function InvitationPage({
  church,
  eyebrow,
  title,
  children,
}: {
  church: PublicOrganization;
  eyebrow: string;
  title: string;
  children: ReactNode;
}) {
  const t = useTheme();
  return (
    <Screen edges={["top", "bottom"]}>
      <Card>
        <View style={styles.head}>
          <ChurchMark church={church} />
          <View style={styles.text}>
            <Text style={[styles.eyebrow, { color: t.text2 }]}>{eyebrow}</Text>
            <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
              {title}
            </Text>
          </View>
        </View>
        {children}
      </Card>
      <TextLink label="Not now" onPress={leaveInvitation} />
    </Screen>
  );
}

/** The same page for one session: its church, name, time and passage. */
export function SessionInvitationPage({
  preview: { church, session },
  children,
}: {
  preview: SessionLinkPreview;
  children: ReactNode;
}) {
  return (
    <InvitationPage church={church} eyebrow={church.name} title={session.title}>
      <Body muted>
        {[KIND_LABELS[session.kind], formatWhen(session.startsAt), session.passage]
          .filter(Boolean)
          .join(" · ")}
      </Body>
      {children}
    </InvitationPage>
  );
}

/** While the invitation loads, and when it cannot be opened. */
export function InvitationWaiting({ error, retry }: { error: Error | null; retry: () => void }) {
  const t = useTheme();
  const wrongLink = error instanceof ApiError && [404, 422].includes(error.status);
  return (
    <Screen edges={["top", "bottom"]}>
      {!error ? (
        <LoadingState label="Opening your invitation…" />
      ) : wrongLink ? (
        <Card>
          <Text accessibilityRole="header" style={[styles.title, { color: t.text }]}>
            This link does not work
          </Text>
          <Body muted>Check you copied the whole link, or ask your church for a new one.</Body>
        </Card>
      ) : (
        <ErrorState message={errorMessage(error)} onRetry={retry} />
      )}
      {error ? <Button label="Close" variant="secondary" onPress={leaveInvitation} /> : null}
    </Screen>
  );
}

/** Someone signed out: both ways in. Afterwards they come back to this same page. */
export function SignInFirst({ newLabel }: { newLabel: string }) {
  return (
    <>
      <Button label={newLabel} onPress={() => router.push("/sign-up")} />
      <Button
        label="I have an account: sign in"
        variant="secondary"
        onPress={() => router.push("/sign-in")}
      />
    </>
  );
}

export function SignedInAs({ onChange }: { onChange: () => void }) {
  const { session, signOut } = useAuth();
  return (
    <>
      <Body muted>Signed in as {session?.user.email}.</Body>
      <TextLink
        label="Use another account"
        onPress={() => void signOut().then(onChange, () => undefined)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", gap: 12 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  eyebrow: { fontFamily: fonts.uiSemibold, fontSize: 14, lineHeight: 19 },
  title: { fontFamily: fonts.display, fontSize: 22, lineHeight: 29 },
});
