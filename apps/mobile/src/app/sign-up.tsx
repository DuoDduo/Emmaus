import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import {
  Body,
  Button,
  Card,
  Message,
  PageTitle,
  Screen,
  TextField,
  TextLink,
} from "@/components/ui";
import { PasswordField, PasswordRules } from "@/features/auth/password-field";
import {
  authErrorMessage,
  EMAIL_PATTERN,
  meetsPasswordRules,
} from "@/features/auth/password-rules";
import { env } from "@/lib/env";
import { supabase } from "@/lib/supabase";
import { fonts, radius, useTheme } from "@/lib/theme";

type Path = "person" | "church";

/** The same choice as the website's sign-up. Everyone gets the same kind of account; this
 * only decides what comes next. */
const PATHS: { value: Path; title: string; body: string }[] = [
  {
    value: "person",
    title: "Join as an individual",
    body:
      "Attend your church's Bible studies, prayer and services. Next you search for your " +
      "church by name and ask to join.",
  },
  {
    value: "church",
    title: "Register a church",
    body:
      "For pastors and church leaders. Next you add your church's details, and Emmaus " +
      "reviews it.",
  },
];

/**
 * Create an Emmaus account, as on the website: name, email, password. Supabase emails a
 * confirmation link; after confirming, the person signs in here. Joining a church comes
 * next, from "Find a church".
 */
export default function SignUp() {
  const t = useTheme();
  const { as } = useLocalSearchParams<{ as?: string }>();
  const [path, setPath] = useState<Path>(as === "church" ? "church" : "person");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sentTo, setSentTo] = useState<string>();

  async function submit() {
    const cleanEmail = email.trim().toLowerCase();
    if (!name.trim()) return setError("Tell us your name, as your church knows you.");
    if (!EMAIL_PATTERN.test(cleanEmail)) return setError("Enter a valid email address.");
    if (!meetsPasswordRules(password)) {
      return setError("Your password needs a little more: see the list below it.");
    }
    setBusy(true);
    setError(undefined);
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        // The confirmation link opens the website, which signs the person in there too.
        emailRedirectTo: `${env.webUrl}${path === "church" ? "/register" : "/join"}`,
        // Read by the handle_new_user trigger in supabase/migrations.
        data: { full_name: name.trim() },
      },
    });
    setBusy(false);
    if (signUpError) return setError(authErrorMessage(signUpError.message));
    // With email confirmation turned off the person is signed in at once and the root
    // layout moves on by itself. Otherwise they confirm by email first.
    if (!data.session) setSentTo(cleanEmail);
  }

  if (sentTo) {
    return (
      <Screen>
        <PageTitle eyebrow="New to Emmaus" title="Check your email" />
        <Card style={styles.card}>
          <Body>
            We sent a confirmation link to {sentTo}. Open it and tap Confirm to finish creating
            your account.
          </Body>
          <Body muted>
            {path === "church"
              ? "Then add your church's details on the page it opens, or sign in here and choose " +
                "Register a church."
              : "Then sign in here to find your church and ask to join."}
          </Body>
          <Body muted>Can't see it? Look in your spam or promotions folder.</Body>
        </Card>
        <Button label="I've confirmed, sign in" onPress={() => router.replace("/sign-in")} />
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen>
        <PageTitle
          eyebrow="New to Emmaus"
          title="Join Emmaus"
          intro="One account for everyone: take part in your church, or register your church."
        />
        <Card>
          <Text style={[styles.legend, { color: t.text }]}>I want to</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="I want to" style={styles.paths}>
            {PATHS.map((option) => {
              const chosen = option.value === path;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: chosen }}
                  onPress={() => setPath(option.value)}
                  style={[
                    styles.path,
                    { borderColor: chosen ? t.action : t.line },
                    { backgroundColor: chosen ? t.chip : t.surface },
                  ]}
                >
                  <View style={[styles.radio, { borderColor: chosen ? t.action : t.text2 }]}>
                    {chosen ? (
                      <View style={[styles.radioOn, { backgroundColor: t.action }]} />
                    ) : null}
                  </View>
                  <View style={styles.pathText}>
                    <Text style={[styles.pathTitle, { color: t.text }]}>{option.title}</Text>
                    <Text style={[styles.rule, { color: t.text2 }]}>{option.body}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <TextField
            label="Your name"
            input={{
              value: name,
              onChangeText: setName,
              placeholder: "First and last name",
              autoComplete: "name",
              textContentType: "name",
              editable: !busy,
            }}
          />
          <TextField
            label="Email"
            input={{
              value: email,
              onChangeText: setEmail,
              placeholder: "you@example.com",
              autoCapitalize: "none",
              autoComplete: "email",
              autoCorrect: false,
              keyboardType: "email-address",
              textContentType: "emailAddress",
              editable: !busy,
            }}
          />
          <PasswordField
            label="Choose a password"
            value={password}
            onChange={setPassword}
            isNew
            disabled={busy}
          />
          <PasswordRules password={password} />
          <Message text={error} />
          <Button label="Join Emmaus" onPress={submit} busy={busy} />
          <View style={[styles.footer, { borderTopColor: t.line }]}>
            <Text style={[styles.rule, { color: t.text2 }]}>Already joined?</Text>
            <TextLink label="Sign in" onPress={() => router.replace("/sign-in")} />
          </View>
        </Card>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  legend: { fontFamily: fonts.uiSemibold, fontSize: 14, marginBottom: -8 },
  card: { gap: 10 },
  paths: { gap: 10 },
  path: {
    flexDirection: "row",
    gap: 12,
    borderWidth: 1,
    borderRadius: radius.input,
    padding: 12,
  },
  pathText: { flex: 1, gap: 2 },
  pathTitle: { fontFamily: fonts.uiSemibold, fontSize: 16 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    marginTop: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { width: 10, height: 10, borderRadius: 5 },
  rule: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 19 },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderTopWidth: 1,
    paddingTop: 12,
  },
});
