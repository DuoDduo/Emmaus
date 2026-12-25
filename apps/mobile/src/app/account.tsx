import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { LogOut } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text } from "react-native";
import { confirm } from "@/components/dialog";
import {
  Body,
  Button,
  Card,
  ErrorState,
  LoadingState,
  Message,
  PageTitle,
  Screen,
  Segmented,
  TextField,
  TextLink,
} from "@/components/ui";
import { PasswordField, PasswordRules } from "@/features/auth/password-field";
import { useAuth } from "@/features/auth/auth-provider";
import { authErrorMessage, meetsPasswordRules } from "@/features/auth/password-rules";
import { useMe, useUpdateMe } from "@/features/church/api";
import { formatWhen } from "@/features/sessions/api";
import {
  downloadUpdate,
  installedVersion,
  updatesHere,
  useAppUpdate,
} from "@/features/updates/app-update";
import { api, errorMessage } from "@/lib/api-client";
import { env } from "@/lib/env";
import { supabase } from "@/lib/supabase";
import { fonts, useTheme } from "@/lib/theme";
import { setThemeChoice, useThemeChoice, type ThemeChoice } from "@/lib/theme-choice";

/** The person's own page, with the same parts as the website's /account. */
export default function Account() {
  const me = useMe();
  if (me.isPending) {
    return (
      <Screen>
        <LoadingState label="Loading your account…" />
      </Screen>
    );
  }
  if (me.isError) {
    return (
      <Screen>
        <ErrorState message={errorMessage(me.error)} onRetry={() => void me.refetch()} />
        <SignOut />
      </Screen>
    );
  }
  return (
    <Screen refreshing={me.isRefetching} onRefresh={() => void me.refetch()}>
      <PageTitle eyebrow="Account" title="Your account" />
      <Details name={me.data.displayName} email={me.data.email} />
      <Button
        label="Your churches"
        variant="secondary"
        onPress={() => router.dismissTo("/churches")}
      />
      <Colours />
      <Password />
      <SignOut />
      <Version />
      <DeleteAccount />
      <TextLink
        label="Privacy policy"
        onPress={() => void WebBrowser.openBrowserAsync(`${env.webUrl}/privacy`)}
      />
      <TextLink
        label="Terms"
        onPress={() => void WebBrowser.openBrowserAsync(`${env.webUrl}/terms`)}
      />
    </Screen>
  );
}

function Heading({ children }: { children: string }) {
  const t = useTheme();
  return (
    <Text accessibilityRole="header" style={[styles.heading, { color: t.text }]}>
      {children}
    </Text>
  );
}

function Details({ name, email }: { name: string; email: string | null }) {
  const update = useUpdateMe();
  // Undefined until the person starts typing, so the saved name shows first.
  const [draft, setDraft] = useState<string>();
  const value = draft ?? name;
  const clean = value.trim();

  return (
    <Card style={styles.card}>
      <Heading>Your details</Heading>
      {email ? <Body muted>Signed in as {email}</Body> : null}
      <TextField
        label="Your name"
        input={{ value, onChangeText: setDraft, maxLength: 60, autoComplete: "name" }}
      />
      <Message text={update.isError ? errorMessage(update.error) : undefined} />
      <Message tone="ok" text={update.isSuccess && draft === undefined ? "Saved." : undefined} />
      <Button
        label="Save name"
        variant="secondary"
        disabled={!clean || clean === name}
        busy={update.isPending}
        onPress={() =>
          update.mutate({ displayName: clean }, { onSuccess: () => setDraft(undefined) })
        }
      />
    </Card>
  );
}

function Colours() {
  const choice = useThemeChoice();
  return (
    <Card style={styles.card}>
      <Heading>Theme</Heading>
      <Segmented<ThemeChoice>
        value={choice}
        onChange={setThemeChoice}
        options={[
          { value: "system", label: "Phone" },
          { value: "light", label: "Light" },
          { value: "dark", label: "Dark" },
        ]}
      />
      <Body muted>Phone follows your phone's own light or dark setting.</Body>
    </Card>
  );
}

function Version() {
  const { check, newer } = useAppUpdate();
  if (!updatesHere) return <Body muted>Version {installedVersion}</Body>;
  return (
    <Card style={styles.card}>
      <Heading>App version</Heading>
      <Body>You have version {installedVersion}.</Body>
      {newer ? (
        <>
          <Body muted>Version {newer.version} is ready to download.</Body>
          <Button label="Download update" onPress={downloadUpdate} />
        </>
      ) : (
        <>
          <Message
            tone="ok"
            text={check.isSuccess && !check.isFetching ? "This is the newest version." : undefined}
          />
          <Message
            text={check.isError ? "Could not check for a new version. Try again." : undefined}
          />
          <Button
            label="Check for updates"
            variant="secondary"
            busy={check.isFetching}
            onPress={() => void check.refetch()}
          />
        </>
      )}
    </Card>
  );
}

function Password() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState(false);

  async function save() {
    setSaved(false);
    if (!meetsPasswordRules(password)) {
      setError("Your password needs a little more: see the list below it.");
      return;
    }
    if (password !== again) {
      setError("The two passwords do not match.");
      return;
    }
    setBusy(true);
    setError(undefined);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError(authErrorMessage(updateError.message));
      return;
    }
    setPassword("");
    setAgain("");
    setOpen(false);
    setSaved(true);
  }

  return (
    <Card style={styles.card}>
      <Heading>Password</Heading>
      <Body muted>Set or change the password you sign in with. Email codes keep working too.</Body>
      <Message tone="ok" text={saved ? "Password saved." : undefined} />
      {open ? (
        <>
          <PasswordField label="New password" value={password} onChange={setPassword} isNew />
          <PasswordRules password={password} />
          <PasswordField label="Type it again" value={again} onChange={setAgain} isNew />
          <Message text={error} />
          <Button label="Save password" busy={busy} onPress={() => void save()} />
        </>
      ) : (
        <Button label="Set a password" variant="secondary" onPress={() => setOpen(true)} />
      )}
    </Card>
  );
}

function SignOut() {
  const { signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function leave(everywhere: boolean) {
    setBusy(true);
    setError(undefined);
    try {
      await signOut(everywhere);
    } catch {
      setError("Could not sign out everywhere. Check your internet and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.card}>
      <Button
        label="Sign out"
        icon={LogOut}
        variant="secondary"
        busy={busy}
        accessibilityHint="Signs you out on this phone only"
        onPress={() => void leave(false)}
      />
      <TextLink
        label="Sign out on all devices"
        onPress={() =>
          confirm({
            title: "Sign out everywhere?",
            body: "You will need to sign in again on every device.",
            yes: "Sign out",
            danger: true,
            onYes: () => void leave(true),
          })
        }
      />
      <Message text={error} />
    </Card>
  );
}

interface DeletionStatus {
  requestedAt: string | null;
  reason: string | null;
}

/** Ask Emmaus to delete the account, or take the request back. App stores require this. */
function DeleteAccount() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const key = ["deletion-request", session?.user.id];
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const status = useQuery({
    queryKey: key,
    queryFn: () => api<DeletionStatus>("/me/deletion-request"),
  });
  const change = useMutation({
    mutationFn: (ask: boolean) =>
      ask
        ? api<DeletionStatus>("/me/deletion-request", {
            method: "POST",
            body: JSON.stringify({ reason: reason.trim() || undefined }),
          })
        : api<DeletionStatus>("/me/deletion-request", { method: "DELETE" }),
    onSuccess: (next) => queryClient.setQueryData(key, next),
  });
  const requestedAt = status.data?.requestedAt;
  const error = change.error ?? status.error;

  return (
    <Card style={styles.card}>
      <Heading>Delete your account</Heading>
      {requestedAt ? (
        <>
          <Body>
            You asked on {formatWhen(requestedAt)}. Emmaus staff will delete your account and
            everything that belongs to it. Changed your mind?
          </Body>
          <Button
            label="Keep my account"
            variant="secondary"
            busy={change.isPending}
            onPress={() => change.mutate(false)}
          />
        </>
      ) : (
        <>
          <Body muted>
            Your profile, notes, reminders and memberships are removed for good. If you own a
            church, hand it on or close it first.
          </Body>
          {open ? (
            <>
              <TextField
                label="Why are you leaving? (optional)"
                input={{ value: reason, onChangeText: setReason, multiline: true, maxLength: 500 }}
              />
              <Button
                label="Ask to delete my account"
                variant="danger"
                busy={change.isPending}
                onPress={() =>
                  confirm({
                    title: "Ask Emmaus to delete your account?",
                    body: "Until staff delete it, you can come back here and keep it.",
                    yes: "Ask to delete",
                    danger: true,
                    onYes: () => change.mutate(true),
                  })
                }
              />
            </>
          ) : (
            <TextLink label="Delete my account" onPress={() => setOpen(true)} />
          )}
        </>
      )}
      <Message text={error ? errorMessage(error) : undefined} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 16 },
  heading: { fontFamily: fonts.display, fontSize: 18, lineHeight: 24 },
});
