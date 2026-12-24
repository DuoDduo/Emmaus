import { router } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from "react-native";
import { Button, Card, Message, PageTitle, Screen, TextField, TextLink } from "@/components/ui";
import { PasswordField } from "@/features/auth/password-field";
import { authErrorMessage, EMAIL_PATTERN } from "@/features/auth/password-rules";
import { env } from "@/lib/env";
import { supabase } from "@/lib/supabase";
import { fonts, useTheme } from "@/lib/theme";

const CODE_LENGTH = 6;
type Method = "code" | "password";

/**
 * Sign in, the same two ways as the website: a password, or an email (no password).
 * The code is in the branded sign-in email once its Supabase template includes
 * {{ .Token }} (see docs/mobile.md). Only existing accounts can sign in here.
 */
export default function SignIn() {
  const t = useTheme();
  const [method, setMethod] = useState<Method>("password");
  const [codeSent, setCodeSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [notice, setNotice] = useState<string>();

  function switchTo(next: Method) {
    setMethod(next);
    setCodeSent(false);
    setError(undefined);
    setNotice(undefined);
  }

  const cleanEmail = email.trim().toLowerCase();

  function start(): boolean {
    if (!EMAIL_PATTERN.test(cleanEmail)) {
      setError("Enter the email address you use for Emmaus.");
      return false;
    }
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    return true;
  }

  async function sendCode() {
    if (!start()) return;
    const { error: sendError } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: { shouldCreateUser: false },
    });
    setBusy(false);
    if (sendError) {
      setError(
        /signups not allowed|not found/i.test(sendError.message)
          ? "We could not find an account with that email. Create one first."
          : authErrorMessage(sendError.message),
      );
      return;
    }
    setCode("");
    setCodeSent(true);
    setNotice(`We sent a ${CODE_LENGTH}-digit code to ${cleanEmail}. It can take a minute.`);
  }

  async function verifyCode() {
    if (code.length !== CODE_LENGTH) {
      setError(`Enter all ${CODE_LENGTH} digits from the email.`);
      return;
    }
    setBusy(true);
    setError(undefined);
    const { error: verifyError } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: code,
      type: "email",
    });
    setBusy(false);
    if (verifyError) {
      setError(
        /expired/i.test(verifyError.message)
          ? "That code has expired. Ask for a new one."
          : "That code is not right. Check the latest email and try again.",
      );
    }
    // On success the root layout switches to the signed-in screens by itself.
  }

  async function signInWithPassword() {
    if (!start()) return;
    if (!password) {
      setBusy(false);
      setError("Enter your password.");
      return;
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    setBusy(false);
    if (signInError) setError(authErrorMessage(signInError.message));
  }

  async function forgotPassword() {
    if (!start()) return;
    // The reset link opens the website's reset page; the new password then works here.
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${env.webUrl}/reset-password`,
    });
    setBusy(false);
    if (resetError) {
      setError(authErrorMessage(resetError.message));
      return;
    }
    setNotice(
      `If ${cleanEmail} has an Emmaus account, we sent it a link to choose a new password. ` +
        "Open it, set the password, then come back and sign in.",
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <Screen edges={["bottom"]}>
        <PageTitle
          eyebrow="Welcome back"
          title={codeSent ? "Check your email" : "Sign in to Emmaus"}
          intro={
            codeSent
              ? undefined
              : "Use your email and password, or ask for a one-time sign-in code by email."
          }
        />

        {codeSent ? (
          <Card>
            <Message tone="ok" text={notice} />
            <TextField
              label={`${CODE_LENGTH}-digit code`}
              input={{
                value: code,
                onChangeText: (value) => setCode(value.replace(/\D/g, "").slice(0, CODE_LENGTH)),
                placeholder: "123456",
                keyboardType: "number-pad",
                autoComplete: "one-time-code",
                textContentType: "oneTimeCode",
                maxLength: CODE_LENGTH,
                onSubmitEditing: verifyCode,
                editable: !busy,
                autoFocus: true,
                style: styles.code,
              }}
            />
            <Message text={error} />
            <Button label="Sign in" onPress={verifyCode} busy={busy} />
            <Button label="Send a new code" variant="secondary" onPress={sendCode} />
            <TextLink label="Use a different email" onPress={() => switchTo("code")} />
          </Card>
        ) : (
          <Card>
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
            {method === "password" ? (
              <PasswordField
                label="Password"
                value={password}
                onChange={setPassword}
                disabled={busy}
                onSubmit={() => void signInWithPassword()}
              />
            ) : null}
            <Message text={error} />
            <Message tone="ok" text={notice} />
            {method === "password" ? (
              <>
                <TextLink label="Forgot your password?" onPress={forgotPassword} />
                <Button label="Sign in" onPress={signInWithPassword} busy={busy} />
                <TextLink
                  label="No password yet? Email me a sign-in code instead"
                  onPress={() => switchTo("code")}
                />
              </>
            ) : (
              <>
                <Button label="Email me a sign-in code" onPress={sendCode} busy={busy} />
                <TextLink
                  label="Sign in with a password instead"
                  onPress={() => switchTo("password")}
                />
              </>
            )}
            <View style={[styles.footer, { borderTopColor: t.line }]}>
              <Text style={[styles.footerText, { color: t.text2 }]}>New here?</Text>
              <TextLink label="Join Emmaus" onPress={() => router.replace("/sign-up")} />
            </View>
          </Card>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  code: { letterSpacing: 8, fontSize: 24, textAlign: "center", fontFamily: fonts.uiSemibold },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderTopWidth: 1,
    paddingTop: 12,
  },
  footerText: { fontFamily: fonts.ui, fontSize: 15 },
});
